import { and, asc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { agendamentos, cobrancas, consentimentos, lembretes, protocolos, sincronizacoes, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import { EscritaBloqueada, type EscritaMedx } from "../connectors/medx/escrita.js";
import { pixDaOrder, type MercadoPagoCliente } from "../connectors/mercadopago/cliente.js";
import { diaNaClinica, inicioDoDia } from "../lib/datas.js";
import type { Fila } from "../queue/fila.js";
import { EnvioBloqueado, enviarTemplate, optOutPara } from "./atendimento.js";
import { conferirModoCobranca, dataHoraBr, ErroAgenda, gravarConfirmacao, valorDoSinal } from "./agenda.js";
import { STATUS_A_CONFIRMAR } from "./inicio.js";
import { conversaDoTelefone, melhorTelefone, pacienteComTelefone } from "./pacientes.js";
import { primeiroNome } from "./reabordagem.js";
import { agendaEnfermagem } from "./aplicacao.js";
import { lerRegra } from "./regras.js";
import { quantosParametros, renderizarTemplate, templatesProntos } from "./templates.js";

/**
 * A3 · Lote diário de lembretes e Pix do sinal do paciente da casa (T5).
 * O MedX não confirma sozinho e a recepção deixa de usar o botão "Confirmação" do MedX:
 * o painel monta, todo dia, o lote das consultas de D+N (regra lembrete.antecedencia_dias)
 * ainda sem confirmação; a atendente revisa e aprova; cada paciente recebe o modelo de
 * lembrete e, se ainda não pagou o sinal, o Pix. "Sim" confirma; Pix pago confirma;
 * "remarcar" vai para a atendente. A confirmação é gravada no MedX.
 */

const DIA = 86400_000;
const fuso = { timeZone: "America/Sao_Paulo" } as const;
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Perfil do agendamento (puro): 1ª consulta pelo tipo/status do MedX; o resto é paciente da casa. */
export function perfilDoAgendamento(a: { status: number; tipoNome: string | null }): "primeira" | "casa" {
  return a.status === 6 || /primeira|1[ªa]\s*consulta|1[ªa]\s*vez/i.test(a.tipoNome ?? "") ? "primeira" : "casa";
}

/** Resposta ao lembrete (pura): confirmou, quer remarcar ou outra coisa. */
export function lerResposta(texto: string | null): "confirmou" | "remarcar" | null {
  if (!texto) return null;
  const t = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
  if (/(remarc|desmarc|cancel|reagend|adiar|mudar|trocar|outro (dia|horario)|nao (vou|posso|consigo|poderei)|imprevisto)/.test(t)) return "remarcar";
  if (/^(sim|s|ss|confirm\w*|ok|okay|certo|combinado|pode confirmar|estarei|vou sim|vou estar|estarei ai|com certeza|claro|perfeito|tudo certo|👍|✅)\b/.test(t) || /^(👍|✅|🙏)/.test(texto.trim())) return "confirmou";
  return null;
}

/** Última frase do lembrete ({{3}}): Pix do sinal ou pedido de confirmação. Pura; uma linha só (regra da Meta). */
export function fraseDoLembrete(a: { valor: number | null; pix: string | null; expiraEm: Date | null }) {
  if (a.valor != null && a.pix && a.expiraEm) {
    const ate = a.expiraEm.toLocaleString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    return `Para confirmar, o sinal é de ${reais(a.valor)} pelo Pix copia e cola (vale até ${ate}): ${a.pix}`;
  }
  return "Responda SIM para confirmar ou REMARCAR se precisar mudar o horário.";
}

// ───────────── montagem do lote ─────────────

/** Dia da consulta que o lote de hoje lembra (D + antecedência). */
export async function diaDoLote(db: Db, agora = new Date()) {
  const antecedencia = await lerRegra(db, "lembrete.antecedencia_dias");
  return diaNaClinica(inicioDoDia(agora, antecedencia));
}

/**
 * Monta (ou completa) o lote do dia `dia` (consultas desse dia) a partir do espelho da
 * agenda. Não mexe em quem já está no lote; tira do lote quem foi desmarcado ou confirmado.
 */
export async function montarLote(db: Db, medx: MedxCliente | null, dia?: string) {
  const d = dia ?? (await diaDoLote(db));
  const ini = new Date(`${d}T00:00:00-03:00`);
  const fim = new Date(ini.getTime() + DIA);
  const [cobrarSinal, valorConsulta, valorRetorno, percentual] = await Promise.all([
    lerRegra(db, "lembrete.cobrar_sinal"),
    lerRegra(db, "consulta.valor"),
    lerRegra(db, "retorno.valor"),
    lerRegra(db, "sinal.percentual"),
  ]);
  const [enfermagemId, prots] = await Promise.all([
    agendaEnfermagem(db),
    db.select({ id: protocolos.procedimentoId, tipos: protocolos.tiposAgenda }).from(protocolos).where(eq(protocolos.ativo, true)),
  ]);
  const procsProtocolo = new Set(prots.map((p) => p.id));
  const tiposAplicacao = new Set(prots.flatMap((p) => p.tipos.map((t) => t.toLowerCase().trim())));
  const ags = await db
    .select()
    .from(agendamentos)
    .where(and(gte(agendamentos.inicio, ini), lt(agendamentos.inicio, fim), inArray(agendamentos.status, STATUS_A_CONFIRMAR)))
    .orderBy(asc(agendamentos.inicio));

  let novos = 0;
  for (const a of ags) {
    if (a.pacienteMedxId == null) continue;
    const confirmadoNoMedx = !!a.confirmacao?.trim();
    const [ja] = await db.select().from(lembretes).where(eq(lembretes.agendamentoMedxId, a.medxId));
    if (ja) {
      // Horário mudou no MedX antes do envio: acompanha.
      if (ja.situacao === "no_lote" && ja.inicio.getTime() !== a.inicio.getTime()) {
        await db.update(lembretes).set({ inicio: a.inicio, dia: d, atualizadoEm: new Date() }).where(eq(lembretes.id, ja.id));
      }
      // Remarcada (A4) para este dia: o novo horário ganha um lembrete novo.
      if (ja.situacao === "remarcado" && ja.inicio.getTime() !== a.inicio.getTime() && !confirmadoNoMedx) {
        await db
          .update(lembretes)
          .set({ inicio: a.inicio, dia: d, situacao: ja.telefone ? "no_lote" : "sem_telefone", motivo: "remarcada", conversaId: null, mensagemId: null, enviadoEm: null, resposta: null, respondeuEm: null, medxSituacao: null, medxErro: null, atualizadoEm: new Date() })
          .where(eq(lembretes.id, ja.id));
      }
      continue;
    }
    if (confirmadoNoMedx) continue;

    const nome = a.pacienteNome ?? "Paciente";
    // P3: sessão de aplicação (agenda da enfermagem ou procedimento de protocolo) não cobra sinal.
    const aplicacao =
      (enfermagemId != null && a.profissionalId === enfermagemId) ||
      (a.procedimentoId != null && procsProtocolo.has(a.procedimentoId)) ||
      (!!a.tipoNome && tiposAplicacao.has(a.tipoNome.toLowerCase().trim()));
    const perfil = aplicacao ? "aplicacao" : perfilDoAgendamento(a);
    const [pago] = await db
      .select({ id: cobrancas.id })
      .from(cobrancas)
      .where(and(eq(cobrancas.agendamentoMedxId, a.medxId), eq(cobrancas.status, "paga")))
      .limit(1);
    const valor = valorDoSinal(perfil === "casa" ? (valorRetorno ?? valorConsulta) : valorConsulta, percentual);
    const comSinal = cobrarSinal && !pago && valor != null && perfil !== "aplicacao";

    let situacao = "no_lote";
    let motivo: string | null = pago ? "sinal já pago" : null;
    let pac: Awaited<ReturnType<typeof pacienteComTelefone>> = null;
    try {
      pac = await pacienteComTelefone(db, medx, a.pacienteMedxId, nome);
    } catch {
      motivo = "ficha do MedX indisponível";
    }
    const telefone = pac ? melhorTelefone(pac.telefones) : null;
    if (!telefone) {
      situacao = "sem_telefone";
      motivo ??= "sem celular no MedX";
    } else if (await optOutPara(db, telefone, "lembretes")) {
      situacao = "opt_out";
      motivo = "pediu para não receber lembretes";
    }
    const r = await db
      .insert(lembretes)
      .values({
        agendamentoMedxId: a.medxId,
        dia: d,
        pacienteMedxId: a.pacienteMedxId,
        pacienteId: pac?.id ?? null,
        nome: pac?.nomeSocial ?? pac?.nome ?? nome,
        telefone,
        inicio: a.inicio,
        profissional: a.profissional,
        tipoNome: a.tipoNome,
        perfil,
        comSinal,
        valorSinal: comSinal ? valor!.toFixed(2) : null,
        situacao,
        motivo,
      })
      .onConflictDoNothing()
      .returning({ id: lembretes.id });
    if (r.length) novos++;
  }

  // Desmarcado ou confirmado no MedX antes do envio: sai do lote.
  const r = await db.execute<{ id: string }>(sql`
    update lembretes l set situacao = 'retirado', motivo = case when a.status = 0 then 'desmarcado no MedX' else 'confirmado no MedX' end, atualizado_em = now()
    from agendamentos a
    where a.medx_id = l.agendamento_medx_id and l.dia = ${d} and l.situacao = 'no_lote'
      and (a.status = 0 or coalesce(trim(a.confirmacao), '') <> '')
    returning l.id`);
  const resumo = `${d}: ${novos} novos no lote, ${r.length} retirados`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "lembretes.lote", executadaEm: new Date(), ok: true, resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo } });
  return { dia: d, novos, retirados: r.length };
}

// ───────────── edição e aprovação ─────────────

export async function alterarItem(db: Db, u: Usuario, id: string, mudanca: { incluir?: boolean; comSinal?: boolean }) {
  const [l] = await db.select().from(lembretes).where(eq(lembretes.id, id));
  if (!l) throw new ErroAgenda(404, "Lembrete não encontrado.");
  if (!["no_lote", "retirado", "bloqueado"].includes(l.situacao)) throw new ErroAgenda(409, "Esse lembrete já foi enviado.");
  const set: Partial<typeof lembretes.$inferInsert> = { atualizadoEm: new Date() };
  if (mudanca.incluir === false) Object.assign(set, { situacao: "retirado", motivo: `retirado por ${u.nome}` });
  if (mudanca.incluir === true) {
    if (!l.telefone) throw new ErroAgenda(409, "Sem celular: não dá para enviar.");
    Object.assign(set, { situacao: "no_lote", motivo: null });
  }
  if (mudanca.comSinal !== undefined) {
    if (mudanca.comSinal) {
      const [vc, vr, pc] = await Promise.all([lerRegra(db, "consulta.valor"), lerRegra(db, "retorno.valor"), lerRegra(db, "sinal.percentual")]);
      const v = valorDoSinal(l.perfil === "casa" ? (vr ?? vc) : vc, pc);
      if (v == null) throw new ErroAgenda(400, "Defina o valor da consulta nas Regras para cobrar o sinal.");
      Object.assign(set, { comSinal: true, valorSinal: v.toFixed(2) });
    } else Object.assign(set, { comSinal: false, valorSinal: null });
  }
  await db.update(lembretes).set(set).where(eq(lembretes.id, id));
}

/** Pix do sinal ligado ao agendamento que já existe no MedX (não é pré-reserva: vencer não desmarca). */
async function pixDoLembrete(db: Db, env: Env, mp: MercadoPagoCliente, u: Usuario, l: typeof lembretes.$inferSelect, conversaId: string) {
  conferirModoCobranca(env, l.telefone, l.pacienteMedxId);
  const email = env.MP_EMAIL_PAGADOR_PADRAO;
  if (!email) throw new ErroAgenda(400, "Defina MP_EMAIL_PAGADOR_PADRAO (o Mercado Pago exige um e-mail de pagador).");
  const validade = await lerRegra(db, "sinal.validade_horas");
  // Vence antes da consulta: no máximo até 3 h antes do horário.
  const expiraEm = new Date(Math.min(Date.now() + validade * 3600_000, l.inicio.getTime() - 3 * 3600_000));
  if (expiraEm.getTime() < Date.now() + 3600_000) throw new ErroAgenda(409, "Consulta perto demais para cobrar o sinal pelo Pix.");
  const horas = Math.max(1, Math.floor((expiraEm.getTime() - Date.now()) / 3600_000));
  const valor = Number(l.valorSinal);
  const [cob] = await db
    .insert(cobrancas)
    .values({
      finalidade: "sinal_retorno",
      pacienteId: l.pacienteId,
      conversaId,
      agendamentoMedxId: l.agendamentoMedxId,
      valor: valor.toFixed(2),
      status: "criada",
      expiraEm,
      criadaPor: u.id,
      pacienteMedxId: l.pacienteMedxId,
      pacienteNome: l.nome,
      agendaInicio: l.inicio,
      profissionalNome: l.profissional,
      medxSituacao: "agendado",
    })
    .returning();
  try {
    const order = await mp.criarPix({ chave: cob!.id, valor, emailPagador: email, descricao: "Sinal da consulta · Clínica HE", expiraEmHoras: horas });
    const pix = pixDaOrder(order);
    await db
      .update(cobrancas)
      .set({ mpOrderId: order.id, status: "aguardando", pixCopiaECola: pix?.qr_code ?? null, payload: { qrBase64: pix?.qr_code_base64 ?? null, ticketUrl: pix?.ticket_url ?? null } })
      .where(eq(cobrancas.id, cob!.id));
    return { cobrancaId: cob!.id, pix: pix?.qr_code ?? null, expiraEm, valor };
  } catch (e) {
    await db.update(cobrancas).set({ status: "falhou" }).where(eq(cobrancas.id, cob!.id));
    throw new ErroAgenda(502, `O Mercado Pago não gerou o Pix (${e instanceof Error ? e.message : e}).`);
  }
}

/**
 * Aprova o lote do dia: cada item "no_lote" (e os bloqueados, numa nova tentativa) recebe
 * o modelo de lembrete; quem tem sinal a pagar recebe o Pix na mesma mensagem.
 */
export async function aprovarLote(
  db: Db,
  ctx: { env: Env; fila: Fila; mp: MercadoPagoCliente | null },
  u: Usuario,
  dia: string,
  template: string,
  ip?: string,
) {
  const modelos = await templatesProntos(db, "lembrete");
  const modelo = modelos.find((m) => m.nome === template);
  if (!modelo) throw new ErroAgenda(409, "Escolha um modelo de lembrete aprovado pela Meta e pelo Dr. João (Reabordagem → Modelos, uso \"lembrete\").");
  const [modeloAplicacao] = await templatesProntos(db, "aplicacao");
  const itens = await db
    .select()
    .from(lembretes)
    .where(and(eq(lembretes.dia, dia), inArray(lembretes.situacao, ["no_lote", "bloqueado"])))
    .orderBy(asc(lembretes.inicio));

  let enviados = 0;
  let bloqueados = 0;
  let saiu = 0;
  for (const l of itens) {
    try {
      if (!l.telefone) throw new EnvioBloqueado("Sem celular.", "modo");
      const conv = await conversaDoTelefone(db, { telefone: l.telefone, nome: l.nome, pacienteId: l.pacienteId, fila: "recepcao" });
      let sinal: { cobrancaId: string; pix: string | null; expiraEm: Date; valor: number } | null = null;
      if (l.comSinal) {
        // Reaproveita o Pix ainda válido de uma tentativa anterior.
        const [aberto] = l.cobrancaId
          ? await db.select().from(cobrancas).where(and(eq(cobrancas.id, l.cobrancaId), eq(cobrancas.status, "aguardando")))
          : [];
        if (!ctx.mp && !aberto) throw new ErroAgenda(503, "Configure o Mercado Pago para mandar o Pix do sinal (ou tire o sinal deste lembrete).");
        sinal = aberto?.pixCopiaECola && aberto.expiraEm
          ? { cobrancaId: aberto.id, pix: aberto.pixCopiaECola, expiraEm: aberto.expiraEm, valor: Number(aberto.valor) }
          : await pixDoLembrete(db, ctx.env, ctx.mp!, u, l, conv.id);
      }
      // Sessão de aplicação usa o modelo próprio (uso "aplicacao"), se houver.
      const m = l.perfil === "aplicacao" && modeloAplicacao ? modeloAplicacao : modelo;
      const parametros = [primeiroNome(l.nome) || "tudo bem", dataHoraBr(l.inicio) + (l.profissional ? ` com ${l.profissional}` : ""), fraseDoLembrete({ valor: sinal?.valor ?? null, pix: sinal?.pix ?? null, expiraEm: sinal?.expiraEm ?? null })].slice(0, Math.max(1, quantosParametros(m.corpo)));
      const msg = await enviarTemplate(db, ctx.fila, ctx.env, { conversaId: conv.id, template: m.nome, parametros, finalidade: "lembretes", usuarioId: u.id, ip });
      await db.insert(consentimentos).values({ telefone: conv.telefone, pacienteId: l.pacienteId, finalidade: "lembretes", situacao: "permitido", baseLegal: "execucao_contrato", origem: "lembrete de consulta marcada", registradoPor: u.id });
      await db
        .update(lembretes)
        .set({ situacao: "enviado", motivo: null, template: m.nome, parametros, cobrancaId: sinal?.cobrancaId ?? null, conversaId: conv.id, mensagemId: msg.id, enviadoEm: new Date(), aprovadoPor: u.id, atualizadoEm: new Date() })
        .where(eq(lembretes.id, l.id));
      enviados++;
    } catch (e) {
      if (e instanceof EnvioBloqueado && e.codigo === "opt_out") {
        await db.update(lembretes).set({ situacao: "opt_out", motivo: e.message, atualizadoEm: new Date() }).where(eq(lembretes.id, l.id));
        saiu++;
      } else if (e instanceof EnvioBloqueado || e instanceof ErroAgenda) {
        await db.update(lembretes).set({ situacao: "bloqueado", motivo: e.message.slice(0, 300), atualizadoEm: new Date() }).where(eq(lembretes.id, l.id));
        bloqueados++;
      } else throw e;
    }
  }
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "lembretes.lote_aprovado", { entidade: "lembretes", entidadeId: dia, dados: { template, enviados, bloqueados, optOut: saiu } });
  return { enviados, bloqueados, optOut: saiu, texto: renderizarTemplate(modelo.corpo, ["Maria", "sexta-feira, 11/12 às 09:00", "…"]) };
}

// ───────────── respostas e confirmação ─────────────

/** Mensagem do paciente numa conversa com lembrete enviado: "sim" confirma, "remarcar" vai para a atendente. */
export async function respostaAoLembrete(db: Db, conversaId: string, texto: string | null) {
  const [l] = await db
    .select()
    .from(lembretes)
    .where(and(eq(lembretes.conversaId, conversaId), inArray(lembretes.situacao, ["enviado", "remarcar"]), gte(lembretes.inicio, new Date())))
    .orderBy(asc(lembretes.inicio))
    .limit(1);
  if (!l) return null;
  const r = lerResposta(texto);
  const situacao = r ?? l.situacao;
  await db
    .update(lembretes)
    .set({ situacao, respondeuEm: new Date(), resposta: (texto ?? "").slice(0, 300), atualizadoEm: new Date() })
    .where(eq(lembretes.id, l.id));
  return situacao;
}

/**
 * Rotina (com a do sinal, a cada 5 min): Pix do lembrete pago → "pagou" (a confirmação no
 * MedX sai pela rotina do sinal); "sim" do paciente → grava "confirmado" no MedX.
 */
export async function rotinaLembretes(db: Db, ctx: { medx: MedxCliente | null; escrita: EscritaMedx | null }) {
  await db.execute(sql`
    update lembretes l set situacao = 'pagou', atualizado_em = now()
    from cobrancas c where c.id = l.cobranca_id and c.status = 'paga' and l.situacao in ('enviado','confirmou','sem_resposta')`);
  if (!ctx.medx || !ctx.escrita) return { gravadas: 0 };
  const paraGravar = await db
    .select()
    .from(lembretes)
    .where(and(eq(lembretes.situacao, "confirmou"), isNull(lembretes.medxSituacao), gte(lembretes.inicio, new Date())))
    .limit(50);
  let gravadas = 0;
  for (const l of paraGravar) {
    try {
      const quando = (l.respondeuEm ?? new Date()).toLocaleString("pt-BR", { ...fuso, dateStyle: "short", timeStyle: "short" });
      const r = await gravarConfirmacao(ctx.medx, ctx.escrita, {
        agendamentoId: l.agendamentoMedxId,
        pacienteMedxId: l.pacienteMedxId,
        motivo: "paciente confirmou pelo WhatsApp",
        texto: `Confirmado pelo paciente no WhatsApp em ${quando} (painel)`,
      });
      await db
        .update(lembretes)
        .set(r === "desmarcado" ? { situacao: "retirado", motivo: "desmarcado no MedX", atualizadoEm: new Date() } : { medxSituacao: "confirmada", medxErro: null, atualizadoEm: new Date() })
        .where(eq(lembretes.id, l.id));
      if (r === "confirmada") gravadas++;
    } catch (e) {
      await db
        .update(lembretes)
        .set({ medxSituacao: e instanceof EscritaBloqueada ? "bloqueada" : "falhou", medxErro: e instanceof Error ? e.message.slice(0, 300) : String(e), atualizadoEm: new Date() })
        .where(eq(lembretes.id, l.id));
    }
  }
  // Consulta chegou sem resposta: fecha o lembrete.
  await db.execute(sql`update lembretes set situacao = 'sem_resposta', atualizado_em = now() where situacao = 'enviado' and inicio < now()`);
  return { gravadas };
}

// ───────────── tela S4 ─────────────

export async function telaConfirmacoes(db: Db, dia?: string, agora = new Date()) {
  const d = dia ?? (await diaDoLote(db, agora));
  const amanha = inicioDoDia(agora, 1);
  const depois = inicioDoDia(agora, 2);
  const [itens, modelos, sinc, antecedencia, cobrar, semConfirmacao] = await Promise.all([
    db
      .select({
        id: lembretes.id,
        agendamentoMedxId: lembretes.agendamentoMedxId,
        nome: lembretes.nome,
        telefone: lembretes.telefone,
        inicio: lembretes.inicio,
        profissional: lembretes.profissional,
        tipoNome: lembretes.tipoNome,
        perfil: lembretes.perfil,
        comSinal: lembretes.comSinal,
        valorSinal: lembretes.valorSinal,
        situacao: lembretes.situacao,
        motivo: lembretes.motivo,
        conversaId: lembretes.conversaId,
        enviadoEm: lembretes.enviadoEm,
        resposta: lembretes.resposta,
        respondeuEm: lembretes.respondeuEm,
        medxSituacao: lembretes.medxSituacao,
        medxErro: lembretes.medxErro,
        cobrancaStatus: cobrancas.status,
        profissionalId: agendamentos.profissionalId,
      })
      .from(lembretes)
      .leftJoin(cobrancas, eq(cobrancas.id, lembretes.cobrancaId))
      .leftJoin(agendamentos, eq(agendamentos.medxId, lembretes.agendamentoMedxId))
      .where(eq(lembretes.dia, d))
      .orderBy(asc(lembretes.inicio)),
    templatesProntos(db, "lembrete"),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "lembretes.lote")),
    lerRegra(db, "lembrete.antecedencia_dias"),
    lerRegra(db, "lembrete.cobrar_sinal"),
    // Amanhã ainda sem confirmação (inclui quem não está em lote nenhum).
    db
      .select({
        agendamentoMedxId: agendamentos.medxId,
        nome: agendamentos.pacienteNome,
        inicio: agendamentos.inicio,
        profissional: agendamentos.profissional,
        lembrete: lembretes.situacao,
        conversaId: lembretes.conversaId,
        profissionalId: agendamentos.profissionalId,
      })
      .from(agendamentos)
      .leftJoin(lembretes, eq(lembretes.agendamentoMedxId, agendamentos.medxId))
      .where(
        and(
          gte(agendamentos.inicio, amanha),
          lt(agendamentos.inicio, depois),
          inArray(agendamentos.status, STATUS_A_CONFIRMAR),
          sql`coalesce(trim(${agendamentos.confirmacao}), '') = ''`,
          sql`coalesce(${lembretes.situacao}, '') not in ('confirmou','pagou')`,
        ),
      )
      .orderBy(asc(agendamentos.inicio)),
  ]);
  const conta = (s: string[]) => itens.filter((i) => s.includes(i.situacao)).length;
  const enviados = conta(["enviado", "confirmou", "remarcar", "pagou", "sem_resposta"]);
  return {
    dia: d,
    regra: { antecedencia, cobrarSinal: cobrar },
    conferencia: sinc[0] ? { em: sinc[0].executadaEm, resumo: sinc[0].resumo } : null,
    modelos: modelos.map((m) => ({ nome: m.nome, corpo: m.corpo, parametros: quantosParametros(m.corpo) })),
    resumo: {
      noLote: conta(["no_lote"]),
      bloqueados: conta(["bloqueado"]),
      fora: conta(["retirado", "sem_telefone", "opt_out"]),
      enviados,
      confirmaram: conta(["confirmou", "pagou"]),
      remarcar: conta(["remarcar"]),
      taxaConfirmacao: enviados ? Math.round((conta(["confirmou", "pagou"]) / enviados) * 100) : null,
    },
    itens: itens.map((i) => ({ ...i, valorSinal: i.valorSinal == null ? null : Number(i.valorSinal), telefoneFinal: i.telefone?.slice(-4) ?? null, telefone: undefined })),
    amanhaSemConfirmacao: semConfirmacao,
  };
}
