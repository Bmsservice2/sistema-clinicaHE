import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { consentimentos, conversas, iaChamadas, pacientes, reativacaoContatos, reativacaoLotes, sincronizacoes, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import type { ClaudeCliente } from "../connectors/claude/cliente.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import type { AgendaDetalhe } from "../connectors/medx/tipos.js";
import { inicioDoDia } from "../lib/datas.js";
import { normalizarTelefone, variacoesTelefone } from "../lib/telefone.js";
import type { Fila } from "../queue/fila.js";
import { EnvioBloqueado, enviarTemplate, optOutPara } from "./atendimento.js";
import { montarBase as montarBaseIa } from "./ia.js";
import { lerRegra } from "./regras.js";
import { atualizarRetornos } from "./retornos.js";
import { primeiroNome } from "./reabordagem.js";
import { quantosParametros, renderizarTemplate, templatesProntos } from "./templates.js";
import { isoBrasilia } from "./sincronizacao.js";

/**
 * Reativação (T4 · etapa 1).
 * R1 · base "sem retorno": agenda do MedX dos últimos meses (quem veio, quem faltou) cruzada
 *      com a agenda futura (sai quem já tem consulta) e priorizada pela última consulta.
 * R2 · lote do dia: modelo aprovado + frase da IA, aprovação do lote e limite diário da Meta.
 * R3 · respostas classificadas: agendar, objeção, dúvida, opt-out.
 * R4 · funil e medição: consultas retomadas × ticket médio.
 */

const DIA = 86400_000;
const COMPARECEU = new Set([2, 10, 11]);
const FALTOU_DESMARCOU = new Set([0, 3, 12]);

export class ErroReativacao extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

// ───────────── R1 · base ─────────────

export interface Candidato {
  pacienteMedxId: number;
  nome: string;
  segmento: "A" | "B" | "C";
  prioridade: number;
  ultimaConsultaEm: Date | null;
  ultimoAgendamentoEm: Date;
  ultimoStatus: number;
  vezesCompareceu: number;
  motivoExclusao: string | null;
}

/**
 * Consolida a agenda passada por paciente e decide quem entra. Puro (testável).
 * prioridade menor = mais acima na lista.
 */
export function consolidarBase(passado: AgendaDetalhe[], comConsultaFutura: Set<number>, agora: Date, diasSemRetorno: number): Candidato[] {
  const porPaciente = new Map<number, { nome: string; ult: AgendaDetalhe; ultConsulta: Date | null; vezes: number; faltas: number }>();
  for (const a of passado) {
    const id = a.paciente?.id;
    if (id == null || new Date(a.inicio) > agora) continue;
    const st = a.status?.id ?? 1;
    const p = porPaciente.get(id) ?? { nome: a.paciente?.nome ?? "Paciente", ult: a, ultConsulta: null, vezes: 0, faltas: 0 };
    if (new Date(a.inicio) >= new Date(p.ult.inicio)) p.ult = a;
    if (COMPARECEU.has(st)) {
      p.vezes++;
      if (!p.ultConsulta || new Date(a.inicio) > p.ultConsulta) p.ultConsulta = new Date(a.inicio);
    }
    if (FALTOU_DESMARCOU.has(st)) p.faltas++;
    if (a.paciente?.nome) p.nome = a.paciente.nome;
    porPaciente.set(id, p);
  }

  const out: Candidato[] = [];
  for (const [id, p] of porPaciente) {
    const ultimoAg = new Date(p.ult.inicio);
    const st = p.ult.status?.id ?? 1;
    let segmento: Candidato["segmento"];
    let referencia: Date;
    if (p.ultConsulta) {
      const meses = (agora.getTime() - p.ultConsulta.getTime()) / (30 * DIA);
      segmento = meses <= 6 ? "A" : "B";
      referencia = p.ultConsulta;
    } else {
      segmento = "C";
      referencia = ultimoAg;
    }
    let motivo: string | null = null;
    if (comConsultaFutura.has(id)) motivo = "tem_consulta_marcada";
    else if (p.ultConsulta && agora.getTime() - p.ultConsulta.getTime() < diasSemRetorno * DIA) motivo = "consultou_recentemente";
    else if (!p.ultConsulta && !p.faltas) motivo = "sem_historico";
    else if (!p.ultConsulta && agora.getTime() - ultimoAg.getTime() < 7 * DIA) motivo = "faltou_ha_poucos_dias";
    // Dentro do segmento, mais recente primeiro (quanto mais recente o último contato, mais fácil o retorno).
    const dias = Math.max(0, Math.floor((agora.getTime() - referencia.getTime()) / DIA));
    const prioridade = { A: 0, B: 100_000, C: 200_000 }[segmento] + Math.min(dias, 99_999);
    out.push({
      pacienteMedxId: id,
      nome: p.nome,
      segmento,
      prioridade,
      ultimaConsultaEm: p.ultConsulta,
      ultimoAgendamentoEm: ultimoAg,
      ultimoStatus: st,
      vezesCompareceu: p.vezes,
      motivoExclusao: motivo,
    });
  }
  return out.sort((a, b) => a.prioridade - b.prioridade);
}

async function janelas(medx: MedxCliente, de: Date, ate: Date, aoLer?: (n: number) => void) {
  const out: AgendaDetalhe[] = [];
  for (let ini = de; ini < ate; ini = new Date(ini.getTime() + 30 * DIA)) {
    const fim = new Date(Math.min(ini.getTime() + 30 * DIA, ate.getTime()));
    for await (const a of medx.agendaDetalhada({ inicio: isoBrasilia(ini), fim: isoBrasilia(fim), limit: 100 })) out.push(a);
    aoLer?.(out.length);
  }
  return out;
}

/** Job do worker: monta (ou atualiza) a base. Respeita o ritmo do MedX; pode levar alguns minutos. */
export async function montarBaseReativacao(db: Db, medx: MedxCliente, agora = new Date()) {
  const meses = await lerRegra(db, "reativacao.meses_atras");
  const diasSemRetorno = await lerRegra(db, "reativacao.dias_sem_retorno");
  const carencia = await lerRegra(db, "reativacao.carencia_dias");
  const progresso = async (resumo: string, ok: boolean | null = null) =>
    db
      .insert(sincronizacoes)
      .values({ chave: "reativacao.base", executadaEm: new Date(), ok, resumo })
      .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok, resumo } });

  await progresso("lendo a agenda dos últimos meses no MedX…");
  const passado = await janelas(medx, new Date(agora.getTime() - meses * 30 * DIA), agora);
  await progresso(`agenda passada lida (${passado.length}); lendo a agenda futura…`);
  const futuro = await janelas(medx, agora, new Date(agora.getTime() + 180 * DIA));
  const comFutura = new Set(futuro.filter((a) => a.status?.id !== 0 && a.paciente?.id != null).map((a) => a.paciente!.id));
  const candidatos = consolidarBase(passado, comFutura, agora, diasSemRetorno);

  let i = 0;
  for (const c of candidatos) {
    i++;
    if (i % 50 === 0) await progresso(`conferindo telefones e consentimento: ${i} de ${candidatos.length}`);
    const [atual] = await db.select().from(reativacaoContatos).where(eq(reativacaoContatos.pacienteMedxId, c.pacienteMedxId));
    // Quem já está no fluxo (lote, enviado, respondeu…) não é mexido.
    if (atual && !["elegivel", "excluido"].includes(atual.situacao)) continue;

    let motivo = c.motivoExclusao;
    let [pac] = await db.select().from(pacientes).where(eq(pacientes.medxId, c.pacienteMedxId));
    if (!motivo && (!pac || pac.telefones.length === 0)) {
      try {
        const f = await medx.ficha(c.pacienteMedxId);
        const d = f.dados as Record<string, string | null | undefined>;
        const tels = [d.celular, d.telefoneResidencial, d.telefoneResidencialAlternativo, d.telefoneComercial]
          .map(normalizarTelefone)
          .filter((t): t is string => !!t);
        [pac] = await db
          .insert(pacientes)
          .values({ medxId: c.pacienteMedxId, nome: (d.nome as string) ?? c.nome, nomeSocial: d.nomeSocial ?? null, telefones: [...new Set(tels)], email: d.email ?? null, origem: "medx", sincronizadoEm: new Date() })
          .onConflictDoUpdate({ target: pacientes.medxId, set: { telefones: [...new Set(tels)], sincronizadoEm: new Date() } })
          .returning();
      } catch {
        motivo = "ficha_indisponivel";
      }
    }
    // Celular primeiro (12–13 dígitos com 9): WhatsApp.
    const telefone = pac?.telefones.find((t) => t.length === 13) ?? pac?.telefones[0] ?? null;
    if (!motivo && !telefone) motivo = "sem_telefone";
    if (!motivo && telefone) {
      const vars = variacoesTelefone(telefone);
      const [conv] = await db.select().from(conversas).where(inArray(conversas.telefone, vars)).limit(1);
      if (conv?.optOut || (await optOutPara(db, telefone, "reativacao")) || (await optOutPara(db, telefone, "marketing"))) motivo = "opt_out";
      else if (conv?.ultimaMensagemEm && agora.getTime() - conv.ultimaMensagemEm.getTime() < carencia * DIA) motivo = "contato_recente";
    }

    const valores = {
      pacienteMedxId: c.pacienteMedxId,
      pacienteId: pac?.id ?? null,
      nome: pac?.nomeSocial ?? pac?.nome ?? c.nome,
      telefone,
      segmento: c.segmento,
      prioridade: c.prioridade,
      ultimaConsultaEm: c.ultimaConsultaEm,
      ultimoAgendamentoEm: c.ultimoAgendamentoEm,
      ultimoStatus: c.ultimoStatus,
      vezesCompareceu: c.vezesCompareceu,
      situacao: motivo ? "excluido" : "elegivel",
      motivoExclusao: motivo,
      montadoEm: new Date(),
      atualizadoEm: new Date(),
    };
    await db.insert(reativacaoContatos).values(valores).onConflictDoUpdate({ target: reativacaoContatos.pacienteMedxId, set: valores });
  }
  // A5: quem está no ciclo de retorno vai para o lembrete de retorno (e sai da reativação).
  const ret = await atualizarRetornos(db, medx, candidatos, comFutura, agora);
  const [r] = await db
    .select({ elegiveis: sql<number>`(count(*) filter (where ${reativacaoContatos.situacao} = 'elegivel'))::int`, total: sql<number>`count(*)::int` })
    .from(reativacaoContatos);
  const resumo = `${passado.length} agendamentos lidos · ${candidatos.length} pacientes · ${r?.elegiveis ?? 0} elegíveis · ${ret.novos} retornos no ciclo`;
  await progresso(resumo, true);
  return { agendamentos: passado.length, pacientes: candidatos.length, elegiveis: r?.elegiveis ?? 0 };
}

// ───────────── R2 · lote ─────────────

const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesDe = (d: Date | null) => (d ? MES[new Date(d.getTime() - 3 * 3600_000).getUTCMonth()]! : null);

/** Frase padrão do {{2}} quando a IA não está disponível. */
export function frasePadrao(segmento: string, ultimaConsulta: Date | null) {
  if (segmento === "A") return ultimaConsulta ? `Faz um tempinho desde a sua última consulta, em ${mesDe(ultimaConsulta)}.` : "Faz um tempinho desde a sua última consulta.";
  if (segmento === "B") return "Já faz alguns meses desde a sua última consulta com a gente.";
  return "A gente ainda quer muito te receber aqui na clínica.";
}

export async function enviadosHoje(db: Db, agora = new Date()) {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(reativacaoContatos)
    .where(gte(reativacaoContatos.enviadoEm, inicioDoDia(agora)));
  return r?.n ?? 0;
}

export async function montarLote(db: Db, claude: ClaudeCliente | null, u: Usuario, args: { tamanho: number; template: string; usarIa: boolean }, ip?: string) {
  const [aberto] = await db.select({ id: reativacaoLotes.id }).from(reativacaoLotes).where(eq(reativacaoLotes.status, "rascunho"));
  if (aberto) throw new ErroReabertura();
  const modelos = await templatesProntos(db, "reativacao");
  const modelo = modelos.find((m) => m.nome === args.template);
  if (!modelo) throw new ErroReativacao(400, "Escolha um modelo de reativação aprovado pela Meta e pelo Dr. João.");
  const limite = await lerRegra(db, "reativacao.limite_diario");
  const livre = Math.max(0, limite - (await enviadosHoje(db)));
  const tamanho = Math.min(args.tamanho, livre);
  if (tamanho <= 0) throw new ErroReativacao(409, `Limite de hoje atingido (${limite} contatos novos).`);

  const escolhidos = await db
    .select()
    .from(reativacaoContatos)
    .where(eq(reativacaoContatos.situacao, "elegivel"))
    .orderBy(asc(reativacaoContatos.prioridade))
    .limit(tamanho);
  if (!escolhidos.length) throw new ErroReativacao(409, "Não há contatos elegíveis. Atualize a base.");

  const nParams = quantosParametros(modelo.corpo);
  let linhas = new Map<string, string>();
  let porIa = false;
  if (args.usarIa && nParams >= 2 && claude) {
    try {
      const base = await montarBaseIa(db);
      for (let i = 0; i < escolhidos.length; i += 50) {
        const parte = escolhidos.slice(i, i + 50);
        const r = await claude.linhasReativacao({
          base,
          contatos: parte.map((c) => ({ ref: c.id, primeiroNome: primeiroNome(c.nome), ultimaConsulta: c.ultimaConsultaEm ? `${mesDe(c.ultimaConsultaEm)} de ${new Date(c.ultimaConsultaEm.getTime() - 3 * 3600_000).getUTCFullYear()}` : null, segmento: c.segmento as "A" | "B" | "C" })),
        });
        for (const [k, v] of r.linhas) linhas.set(k, v.slice(0, 160));
        await db.insert(iaChamadas).values({
          finalidade: "lote_reativacao",
          modelo: r.uso.modelo,
          tokensEntrada: r.uso.tokensEntrada,
          tokensSaida: r.uso.tokensSaida,
          tokensCacheLidos: r.uso.tokensCacheLidos,
          tokensCacheGravados: r.uso.tokensCacheGravados,
          custoUsd: String(r.uso.custoUsd),
          duracaoMs: r.uso.duracaoMs,
          stopReason: r.uso.stopReason,
          camposFicha: ["primeiro_nome", "mes_ultima_consulta", "segmento"],
        });
      }
      porIa = true;
    } catch (e) {
      console.warn("[reativacao] IA indisponível; usando frases padrão", e);
      linhas = new Map();
    }
  }

  const [lote] = await db
    .insert(reativacaoLotes)
    .values({ template: modelo.nome, quantidade: escolhidos.length, personalizadoPorIa: porIa, criadoPor: u.id })
    .returning();
  for (const c of escolhidos) {
    const parametros = [primeiroNome(c.nome) || "tudo bem", linhas.get(c.id) ?? frasePadrao(c.segmento, c.ultimaConsultaEm)].slice(0, Math.max(1, nParams));
    await db.update(reativacaoContatos).set({ situacao: "no_lote", loteId: lote!.id, parametros, atualizadoEm: new Date() }).where(eq(reativacaoContatos.id, c.id));
  }
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "reativacao.lote_montado", { entidade: "lote", entidadeId: lote!.numero, dados: { quantidade: escolhidos.length, porIa } });
  return lote!;
}
class ErroReabertura extends ErroReativacao {
  constructor() {
    super(409, "Já existe um lote aguardando aprovação. Aprove ou descarte antes de montar outro.");
  }
}

export async function editarItem(db: Db, itemId: string, parametros: string[]) {
  const [c] = await db.select().from(reativacaoContatos).where(eq(reativacaoContatos.id, itemId));
  if (!c || c.situacao !== "no_lote") throw new ErroReativacao(404, "Item não está num lote aberto.");
  await db.update(reativacaoContatos).set({ parametros: parametros.map((p) => p.trim().slice(0, 300)), atualizadoEm: new Date() }).where(eq(reativacaoContatos.id, itemId));
}

export async function tirarDoLote(db: Db, itemId: string) {
  const [c] = await db.select().from(reativacaoContatos).where(eq(reativacaoContatos.id, itemId));
  if (!c || c.situacao !== "no_lote" || !c.loteId) throw new ErroReativacao(404, "Item não está num lote aberto.");
  await db.update(reativacaoContatos).set({ situacao: "elegivel", loteId: null, parametros: null, atualizadoEm: new Date() }).where(eq(reativacaoContatos.id, itemId));
  await db.update(reativacaoLotes).set({ quantidade: sql`${reativacaoLotes.quantidade} - 1` }).where(eq(reativacaoLotes.id, c.loteId));
}

export async function descartarLote(db: Db, u: Usuario, loteId: string, ip?: string) {
  const [l] = await db.select().from(reativacaoLotes).where(eq(reativacaoLotes.id, loteId));
  if (!l || l.status !== "rascunho") throw new ErroReativacao(404, "Lote não encontrado ou já enviado.");
  await db
    .update(reativacaoContatos)
    .set({ situacao: "elegivel", loteId: null, parametros: null, atualizadoEm: new Date() })
    .where(and(eq(reativacaoContatos.loteId, loteId), eq(reativacaoContatos.situacao, "no_lote")));
  await db.update(reativacaoLotes).set({ status: "descartado" }).where(eq(reativacaoLotes.id, loteId));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "reativacao.lote_descartado", { entidade: "lote", entidadeId: l.numero });
}

/** Garante a conversa do contato (a resposta cai na fila do comercial). */
async function conversaDoContato(db: Db, c: typeof reativacaoContatos.$inferSelect) {
  const vars = variacoesTelefone(c.telefone!);
  const [ja] = await db.select().from(conversas).where(inArray(conversas.telefone, vars)).limit(1);
  if (ja) return ja;
  const [nova] = await db
    .insert(conversas)
    .values({ telefone: c.telefone!, nomeWhatsapp: c.nome, pacienteId: c.pacienteId, fila: "comercial", status: "aguardando_paciente" })
    .onConflictDoNothing()
    .returning();
  return nova ?? (await db.select().from(conversas).where(eq(conversas.telefone, c.telefone!)))[0]!;
}

/** Aprova o lote: cada contato recebe o modelo; registra a base legal; respeita travas e opt-out. */
export async function aprovarLote(db: Db, fila: Fila, env: Env, u: Usuario, loteId: string, ip?: string) {
  const [l] = await db.select().from(reativacaoLotes).where(eq(reativacaoLotes.id, loteId));
  if (!l || l.status !== "rascunho") throw new ErroReativacao(404, "Lote não encontrado ou já enviado.");
  const baseLegal = await lerRegra(db, "reativacao.base_legal");
  const limite = await lerRegra(db, "reativacao.limite_diario");
  let livre = Math.max(0, limite - (await enviadosHoje(db)));
  const itens = await db
    .select()
    .from(reativacaoContatos)
    .where(and(eq(reativacaoContatos.loteId, loteId), eq(reativacaoContatos.situacao, "no_lote")))
    .orderBy(asc(reativacaoContatos.prioridade));

  let enviados = 0;
  let travados = 0;
  let saiu = 0;
  for (const c of itens) {
    if (livre <= 0 || !c.telefone) {
      await db.update(reativacaoContatos).set({ situacao: "elegivel", loteId: null, atualizadoEm: new Date() }).where(eq(reativacaoContatos.id, c.id));
      travados++;
      continue;
    }
    try {
      const conv = await conversaDoContato(db, c);
      const msg = await enviarTemplate(db, fila, env, { conversaId: conv.id, template: l.template, parametros: c.parametros ?? [], finalidade: "reativacao", usuarioId: u.id, ip });
      await db.insert(consentimentos).values({ telefone: conv.telefone, pacienteId: c.pacienteId, finalidade: "reativacao", situacao: "permitido", baseLegal, origem: `lote de reativação #${l.numero}`, registradoPor: u.id });
      await db
        .update(reativacaoContatos)
        .set({ situacao: "enviado", conversaId: conv.id, mensagemId: msg.id, enviadoEm: new Date(), atualizadoEm: new Date() })
        .where(eq(reativacaoContatos.id, c.id));
      enviados++;
      livre--;
    } catch (e) {
      if (e instanceof EnvioBloqueado && e.codigo === "opt_out") {
        await db.update(reativacaoContatos).set({ situacao: "opt_out", loteId: null, atualizadoEm: new Date() }).where(eq(reativacaoContatos.id, c.id));
        saiu++;
      } else if (e instanceof EnvioBloqueado) {
        // Trava do ambiente (teste/desligado) ou modelo: volta para a base sem perder o lugar.
        await db.update(reativacaoContatos).set({ situacao: "elegivel", loteId: null, atualizadoEm: new Date() }).where(eq(reativacaoContatos.id, c.id));
        travados++;
      } else throw e;
    }
  }
  await db
    .update(reativacaoLotes)
    .set({ status: "enviado", enviados, naoEnviados: travados + saiu, aprovadoPor: u.id, aprovadoEm: new Date() })
    .where(eq(reativacaoLotes.id, loteId));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "reativacao.lote_aprovado", { entidade: "lote", entidadeId: l.numero, dados: { enviados, travados, optOut: saiu } });
  return { enviados, naoEnviados: travados, optOut: saiu };
}

// ───────────── R3 · respostas e R4 · medição ─────────────

/** Rotina: quem recebeu e marcou consulta (ou pagou o sinal) conta como "agendou". */
export async function rotinaReativacao(db: Db) {
  const r = await db.execute<{ id: string }>(sql`
    update ${reativacaoContatos} rc set situacao = 'agendou', agendou_em = now(), atualizado_em = now()
    where rc.situacao in ('enviado','respondeu')
      and (
        exists (select 1 from agendamentos a where a.paciente_medx_id = rc.paciente_medx_id and a.status <> 0
                and coalesce(a.atualizado_em_medx, a.sincronizado_em) > rc.enviado_em)
        or exists (select 1 from cobrancas p where p.conversa_id = rc.conversa_id and p.status = 'paga' and p.paga_em > rc.enviado_em)
      )
    returning rc.id`);
  return { agendaram: r.length };
}

export async function painelReativacao(db: Db, env: Env, agora = new Date()) {
  const [funil, porMotivo, porSegmento, respostas, loteAberto, historico, base, limite, ticket, baseLegal, modelos] = await Promise.all([
    db
      .select({
        base: sql<number>`count(*)::int`,
        elegiveis: sql<number>`(count(*) filter (where ${reativacaoContatos.situacao} <> 'excluido'))::int`,
        enviados: sql<number>`(count(*) filter (where ${reativacaoContatos.enviadoEm} is not null))::int`,
        responderam: sql<number>`(count(*) filter (where ${reativacaoContatos.respondeuEm} is not null))::int`,
        agendaram: sql<number>`(count(*) filter (where ${reativacaoContatos.agendouEm} is not null))::int`,
        aguardando: sql<number>`(count(*) filter (where ${reativacaoContatos.situacao} = 'elegivel'))::int`,
      })
      .from(reativacaoContatos),
    db
      .select({ motivo: reativacaoContatos.motivoExclusao, n: sql<number>`count(*)::int` })
      .from(reativacaoContatos)
      .where(eq(reativacaoContatos.situacao, "excluido"))
      .groupBy(reativacaoContatos.motivoExclusao),
    db
      .select({ segmento: reativacaoContatos.segmento, n: sql<number>`count(*)::int` })
      .from(reativacaoContatos)
      .where(eq(reativacaoContatos.situacao, "elegivel"))
      .groupBy(reativacaoContatos.segmento),
    db
      .select({ categoria: reativacaoContatos.respostaCategoria, n: sql<number>`count(*)::int` })
      .from(reativacaoContatos)
      .where(sql`${reativacaoContatos.respondeuEm} is not null`)
      .groupBy(reativacaoContatos.respostaCategoria),
    db.select().from(reativacaoLotes).where(eq(reativacaoLotes.status, "rascunho")).limit(1),
    db
      .select({
        id: reativacaoLotes.id,
        numero: reativacaoLotes.numero,
        aprovadoEm: reativacaoLotes.aprovadoEm,
        enviados: reativacaoLotes.enviados,
        naoEnviados: reativacaoLotes.naoEnviados,
        responderam: sql<number>`(select count(*)::int from ${reativacaoContatos} r where r.lote_id = reativacao_lotes.id and r.respondeu_em is not null)`,
        agendaram: sql<number>`(select count(*)::int from ${reativacaoContatos} r where r.lote_id = reativacao_lotes.id and r.agendou_em is not null)`,
      })
      .from(reativacaoLotes)
      .where(eq(reativacaoLotes.status, "enviado"))
      .orderBy(desc(reativacaoLotes.numero))
      .limit(20),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "reativacao.base")),
    lerRegra(db, "reativacao.limite_diario"),
    lerRegra(db, "consulta.valor"),
    lerRegra(db, "reativacao.base_legal"),
    templatesProntos(db, "reativacao"),
  ]);

  let lote = null;
  const aberto = loteAberto[0];
  if (aberto) {
    const modelo = modelos.find((m) => m.nome === aberto.template);
    const itens = await db
      .select()
      .from(reativacaoContatos)
      .where(and(eq(reativacaoContatos.loteId, aberto.id), eq(reativacaoContatos.situacao, "no_lote")))
      .orderBy(asc(reativacaoContatos.prioridade));
    lote = {
      ...aberto,
      corpo: modelo?.corpo ?? null,
      itens: itens.map((c) => ({
        id: c.id,
        nome: c.nome,
        segmento: c.segmento,
        ultimaConsultaEm: c.ultimaConsultaEm,
        parametros: c.parametros ?? [],
        texto: modelo ? renderizarTemplate(modelo.corpo, c.parametros ?? []) : null,
      })),
    };
  }
  const f = funil[0]!;
  return {
    funil: f,
    porMotivo,
    porSegmento,
    respostas,
    lote,
    historico,
    base: base[0] ? { em: base[0].executadaEm, ok: base[0].ok, resumo: base[0].resumo } : null,
    limite: { diario: limite, usadoHoje: await enviadosHoje(db, agora) },
    medicao: { consultasRetomadas: f.agendaram, ticketMedio: ticket, receitaEstimada: ticket != null ? f.agendaram * ticket : null },
    baseLegal,
    modelos: modelos.map((m) => ({ nome: m.nome, corpo: m.corpo, parametros: quantosParametros(m.corpo) })),
    iaDisponivel: !!env.ANTHROPIC_API_KEY,
    medxDisponivel: !!env.MEDX_INTEGRATION_TOKEN,
  };
}

export async function listarElegiveis(db: Db, limite = 100) {
  return db
    .select({
      id: reativacaoContatos.id,
      nome: reativacaoContatos.nome,
      segmento: reativacaoContatos.segmento,
      ultimaConsultaEm: reativacaoContatos.ultimaConsultaEm,
      ultimoAgendamentoEm: reativacaoContatos.ultimoAgendamentoEm,
      vezesCompareceu: reativacaoContatos.vezesCompareceu,
      situacao: reativacaoContatos.situacao,
      motivoExclusao: reativacaoContatos.motivoExclusao,
      respostaCategoria: reativacaoContatos.respostaCategoria,
      conversaId: reativacaoContatos.conversaId,
    })
    .from(reativacaoContatos)
    .where(isNull(reativacaoContatos.loteId))
    .orderBy(sql`case ${reativacaoContatos.situacao} when 'elegivel' then 0 when 'excluido' then 2 else 1 end`, asc(reativacaoContatos.prioridade))
    .limit(limite);
}

