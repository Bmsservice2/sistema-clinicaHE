import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { agendamentos, cobrancas, conversas, lembretes, listaEspera, pacientes, rascunhos, vagas, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import type { EscritaMedx } from "../connectors/medx/escrita.js";
import type { Fila } from "../queue/fila.js";
import { EnvioBloqueado, enviarTemplate, enviarTexto } from "./atendimento.js";
import { dataHoraBr, ErroAgenda } from "./agenda.js";
import { conversaDoTelefone, melhorTelefone } from "./pacientes.js";
import { primeiroNome } from "./reabordagem.js";
import { lerRegra } from "./regras.js";
import { quantosParametros, templatesProntos } from "./templates.js";

/**
 * A4 · Remarcação, vaga liberada e lista de espera (T5).
 * - Remarcar: a atendente escolhe um horário livre do MedX e o painel remarca o mesmo
 *   agendamento (operação "remarcar"); o horário antigo vira vaga.
 * - Vaga: horário desmarcado no MedX (lido pela sincronização) ou liberado por remarcação.
 * - Lista de espera: quem quer um horário (ou antecipar o seu). A vaga é oferecida pela
 *   atendente; "quero" do paciente → a atendente marca no MedX com um clique.
 */

const fuso = { timeZone: "America/Sao_Paulo" } as const;

/** Resposta à oferta de vaga (pura). */
export function respostaOferta(texto: string | null): "aceitou" | "recusou" | null {
  if (!texto) return null;
  const t = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
  if (/^(nao|n)\b|nao (quero|posso|consigo|da|vai dar)|prefiro (manter|o meu)|deixa (como|assim)/.test(t)) return "recusou";
  if (/^(sim|s|quero|pode|pode ser|aceito|fechado|combinado|ok|otimo|perfeito|claro|com certeza|bora|vamos)\b|quero (sim|essa|esse)|pode (marcar|agendar)/.test(t)) return "aceitou";
  return null;
}

/** Candidatos da lista de espera para a vaga (puro): mesmo profissional (ou qualquer) e que não tenham consulta antes da vaga. */
export function candidatosDaVaga<T extends { profissionalId: number | null; criadoEm: Date; agendamentoAtualInicio: Date | null }>(
  vaga: { profissionalId: number | null; inicio: Date },
  espera: T[],
): T[] {
  return espera
    .filter((e) => e.profissionalId == null || vaga.profissionalId == null || e.profissionalId === vaga.profissionalId)
    .filter((e) => !e.agendamentoAtualInicio || e.agendamentoAtualInicio > vaga.inicio)
    .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime());
}

// ───────────── detecção de vagas ─────────────

/** Rotina: horário desmarcado no MedX vira vaga; vaga ocupada por outro agendamento ou vencida sai. */
export async function rotinaVagas(db: Db) {
  const novas = await db.execute<{ id: string }>(sql`
    insert into vagas (agendamento_medx_id, inicio, fim, profissional_id, profissional, origem)
    select a.medx_id, a.inicio, a.fim, a.profissional_id, a.profissional, 'desmarcado'
    from agendamentos a
    where a.status = 0 and a.inicio > now() + interval '2 hours' and a.inicio < now() + interval '30 days'
      and coalesce(a.atualizado_em_medx, a.sincronizado_em) > now() - interval '3 days'
    on conflict do nothing
    returning id`);
  // Outro agendamento ocupou o horário (a recepção marcou direto no MedX).
  await db.execute(sql`
    update vagas v set situacao = 'preenchida', preenchida_em = now(), atualizada_em = now()
    where v.situacao in ('aberta','oferecida') and exists (
      select 1 from agendamentos a where a.status <> 0 and a.medx_id <> v.agendamento_medx_id
        and coalesce(a.profissional_id, -1) = coalesce(v.profissional_id, -1)
        and a.inicio < v.fim and a.fim > v.inicio)`);
  // Horário passou (ou falta menos de 1 h): expira; oferta pendente volta para a espera.
  const vencidas = await db.execute<{ espera_id: string | null }>(sql`
    update vagas set situacao = 'expirada', atualizada_em = now()
    where situacao in ('aberta','oferecida') and inicio < now() + interval '1 hour'
    returning espera_id`);
  const ids = vencidas.map((v) => v.espera_id).filter((x): x is string => !!x);
  if (ids.length)
    await db
      .update(listaEspera)
      .set({ situacao: "aguardando", vagaId: null, motivo: "a vaga oferecida passou", atualizadoEm: new Date() })
      .where(and(inArray(listaEspera.id, ids), inArray(listaEspera.situacao, ["oferecida", "aceitou"])));
  return { novas: novas.length, expiradas: vencidas.length };
}

// ───────────── remarcação ─────────────

/** Remarca no MedX o mesmo agendamento para outro horário livre; o horário antigo vira vaga. */
export async function remarcar(
  db: Db,
  ctx: { escrita: EscritaMedx | null },
  u: Usuario,
  a: { agendamentoMedxId: number; inicio: string; profissionalId?: number | null; conversaId?: string | null },
  ip?: string,
) {
  if (!ctx.escrita) throw new ErroAgenda(503, "Configure o MedX para remarcar.");
  const [ag] = await db.select().from(agendamentos).where(eq(agendamentos.medxId, a.agendamentoMedxId));
  if (!ag) throw new ErroAgenda(404, "Agendamento não encontrado no espelho do MedX.");
  if (ag.status === 0) throw new ErroAgenda(409, "Esse agendamento já está desmarcado.");
  const ator: Ator = { tipo: "usuario", usuarioId: u.id, ip };
  const duracao = Math.max(5, Math.round((ag.fim.getTime() - ag.inicio.getTime()) / 60_000));
  const { operacao } = await ctx.escrita.preparar({
    area: "agenda/operacoes",
    pedido: { acao: "remarcar", agendamentoId: ag.medxId, inicio: a.inicio, duracaoMinutos: duracao, ...(a.profissionalId ? { profissionalId: a.profissionalId } : {}) },
    pacienteId: ag.pacienteMedxId ?? undefined,
    ator,
    motivo: "remarcação pedida pelo paciente",
  });
  await ctx.escrita.executar(operacao.id, ator);
  const novoInicio = new Date(a.inicio);
  const novoFim = new Date(novoInicio.getTime() + duracao * 60_000);

  // Horário antigo volta para a agenda como vaga.
  await db
    .insert(vagas)
    .values({ agendamentoMedxId: ag.medxId, inicio: ag.inicio, fim: ag.fim, profissionalId: ag.profissionalId, profissional: ag.profissional, origem: "remarcado" })
    .onConflictDoNothing();
  // Espelho já com o horário novo (a sincronização confirma em até 10 min).
  await db
    .update(agendamentos)
    .set({ inicio: novoInicio, fim: novoFim, confirmacao: null, ...(a.profissionalId ? { profissionalId: a.profissionalId } : {}), sincronizadoEm: new Date() })
    .where(eq(agendamentos.medxId, ag.medxId));
  // O sinal (pago ou em aberto) acompanha a consulta.
  await db.update(cobrancas).set({ agendaInicio: novoInicio }).where(eq(cobrancas.agendamentoMedxId, ag.medxId));
  // O lembrete do horário antigo fecha; o novo horário entra no lote do dia certo.
  await db.delete(lembretes).where(and(eq(lembretes.agendamentoMedxId, ag.medxId), eq(lembretes.situacao, "no_lote")));
  await db
    .update(lembretes)
    .set({ situacao: "remarcado", motivo: `remarcado para ${dataHoraBr(novoInicio)}`, atualizadoEm: new Date() })
    .where(eq(lembretes.agendamentoMedxId, ag.medxId));
  await auditar(db, ator, "agenda.remarcada", { entidade: "agendamento", entidadeId: ag.medxId, dados: { de: ag.inicio, para: novoInicio } });

  const conversaId = a.conversaId ?? (await conversaDoPaciente(db, ag.pacienteMedxId));
  if (conversaId) await prepararMensagem(db, conversaId, `Prontinho, ${primeiroNome(ag.pacienteNome ?? "")}! Sua consulta foi remarcada para ${dataHoraBr(novoInicio)}. Qualquer coisa, é só chamar por aqui.`);
  return { inicio: novoInicio, conversaId };
}

async function conversaDoPaciente(db: Db, pacienteMedxId: number | null) {
  if (pacienteMedxId == null) return null;
  const [c] = await db
    .select({ id: conversas.id })
    .from(conversas)
    .innerJoin(pacientes, eq(pacientes.id, conversas.pacienteId))
    .where(eq(pacientes.medxId, pacienteMedxId))
    .orderBy(desc(conversas.ultimaMensagemEm))
    .limit(1);
  return c?.id ?? null;
}

/** Mensagem pronta na conversa: sai com o clique da atendente. */
async function prepararMensagem(db: Db, conversaId: string, texto: string) {
  await db.update(rascunhos).set({ status: "substituido" }).where(and(eq(rascunhos.conversaId, conversaId), eq(rascunhos.status, "pendente")));
  await db.insert(rascunhos).values({ conversaId, modelo: "painel", textoIa: texto, baseUsada: { trechos: ["regra:agenda"], encaminharDrJoao: false } });
}

// ───────────── lista de espera ─────────────

export async function entrarNaEspera(
  db: Db,
  u: Usuario,
  d: { conversaId?: string | null; agendamentoMedxId?: number | null; nome?: string | null; profissionalId?: number | null; profissionalNome?: string | null; preferencia?: string | null },
  ip?: string,
) {
  let pacienteMedxId: number | null = null;
  let pacienteId: string | null = null;
  let nome = d.nome?.trim() || null;
  let telefone: string | null = null;
  let conversaId = d.conversaId ?? null;
  let agAtual: number | null = null;
  let profissionalId = d.profissionalId ?? null;
  let profissionalNome = d.profissionalNome ?? null;

  if (d.agendamentoMedxId) {
    const [ag] = await db.select().from(agendamentos).where(eq(agendamentos.medxId, d.agendamentoMedxId));
    if (!ag) throw new ErroAgenda(404, "Agendamento não encontrado.");
    agAtual = ag.status !== 0 && ag.inicio > new Date() ? ag.medxId : null;
    pacienteMedxId = ag.pacienteMedxId;
    nome ??= ag.pacienteNome;
    profissionalId ??= ag.profissionalId;
    profissionalNome ??= ag.profissional;
  }
  if (conversaId) {
    const [c] = await db.select().from(conversas).where(eq(conversas.id, conversaId));
    if (!c) throw new ErroAgenda(404, "Conversa não encontrada.");
    telefone = c.telefone;
    pacienteId = c.pacienteId;
    nome ??= c.nomeWhatsapp;
  }
  if (pacienteMedxId != null || pacienteId) {
    const [p] = await db.select().from(pacientes).where(pacienteId ? eq(pacientes.id, pacienteId) : eq(pacientes.medxId, pacienteMedxId!));
    if (p) {
      pacienteId = p.id;
      pacienteMedxId ??= p.medxId;
      telefone ??= melhorTelefone(p.telefones);
      nome ??= p.nomeSocial ?? p.nome;
    }
  }
  if (!nome) throw new ErroAgenda(400, "Informe o nome.");
  const [ja] = await db
    .select({ id: listaEspera.id })
    .from(listaEspera)
    .where(
      and(
        inArray(listaEspera.situacao, ["aguardando", "oferecida", "aceitou"]),
        pacienteMedxId != null ? eq(listaEspera.pacienteMedxId, pacienteMedxId) : conversaId ? eq(listaEspera.conversaId, conversaId) : sql`false`,
      ),
    )
    .limit(1);
  if (ja) throw new ErroAgenda(409, "Já está na lista de espera.");
  if (!conversaId && telefone) conversaId = (await conversaDoTelefone(db, { telefone, nome, pacienteId, fila: "recepcao" })).id;
  const [e] = await db
    .insert(listaEspera)
    .values({ pacienteMedxId, pacienteId, conversaId, nome, telefone, profissionalId, profissionalNome, preferencia: d.preferencia?.slice(0, 300) ?? null, agendamentoAtualMedxId: agAtual, criadoPor: u.id })
    .returning();
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "espera.entrou", { entidade: "lista_espera", entidadeId: e!.id });
  return e!;
}

export async function sairDaEspera(db: Db, u: Usuario, id: string, motivo: string) {
  const [e] = await db.select().from(listaEspera).where(eq(listaEspera.id, id));
  if (!e) throw new ErroAgenda(404, "Não está na lista.");
  await db.update(listaEspera).set({ situacao: "encerrada", motivo: motivo.slice(0, 200), atualizadoEm: new Date() }).where(eq(listaEspera.id, id));
  if (e.vagaId) await db.update(vagas).set({ situacao: "aberta", esperaId: null, atualizadaEm: new Date() }).where(and(eq(vagas.id, e.vagaId), eq(vagas.situacao, "oferecida")));
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "espera.saiu", { entidade: "lista_espera", entidadeId: id, dados: { motivo } });
}

/** Oferece a vaga a quem está na espera: texto livre na janela de 24 h, senão o modelo de uso "vaga". */
export async function oferecerVaga(db: Db, ctx: { env: Env; fila: Fila }, u: Usuario, vagaId: string, esperaId: string, ip?: string) {
  const [v] = await db.select().from(vagas).where(eq(vagas.id, vagaId));
  if (!v || !["aberta", "oferecida"].includes(v.situacao)) throw new ErroAgenda(409, "Essa vaga não está mais aberta.");
  const [e] = await db.select().from(listaEspera).where(eq(listaEspera.id, esperaId));
  if (!e || e.situacao !== "aguardando") throw new ErroAgenda(409, "Essa pessoa não está aguardando.");
  if (!e.conversaId) throw new ErroAgenda(409, "Sem celular para oferecer a vaga.");
  const [conv] = await db.select().from(conversas).where(eq(conversas.id, e.conversaId));
  const quando = dataHoraBr(v.inicio) + (v.profissional ? ` com ${v.profissional}` : "");
  const janela = !!conv?.janelaAte && conv.janelaAte.getTime() > Date.now();
  try {
    if (janela) {
      await enviarTexto(db, ctx.fila, ctx.env, {
        conversaId: e.conversaId,
        texto: `Oi, ${primeiroNome(e.nome)}! Abriu um horário ${quando}. Quer que eu marque para você? É só responder SIM.`,
        usuarioId: u.id,
        ip,
      });
    } else {
      const [m] = await templatesProntos(db, "vaga");
      if (!m) throw new ErroAgenda(409, "Fora da janela de 24 h: cadastre e aprove um modelo de uso \"vaga\" (Reabordagem → Modelos).");
      const parametros = [primeiroNome(e.nome) || "tudo bem", quando].slice(0, Math.max(1, quantosParametros(m.corpo)));
      await enviarTemplate(db, ctx.fila, ctx.env, { conversaId: e.conversaId, template: m.nome, parametros, finalidade: "lembretes", usuarioId: u.id, ip });
    }
  } catch (x) {
    if (x instanceof EnvioBloqueado) throw new ErroAgenda(409, x.message);
    throw x;
  }
  // Oferta anterior da mesma vaga (outra pessoa) volta para a espera.
  if (v.esperaId && v.esperaId !== e.id)
    await db.update(listaEspera).set({ situacao: "aguardando", vagaId: null, atualizadoEm: new Date() }).where(and(eq(listaEspera.id, v.esperaId), eq(listaEspera.situacao, "oferecida")));
  await db.update(vagas).set({ situacao: "oferecida", esperaId: e.id, atualizadaEm: new Date() }).where(eq(vagas.id, v.id));
  await db.update(listaEspera).set({ situacao: "oferecida", vagaId: v.id, atualizadoEm: new Date() }).where(eq(listaEspera.id, e.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "vaga.oferecida", { entidade: "vaga", entidadeId: v.id, dados: { esperaId: e.id } });
}

/** Resposta do paciente a uma oferta (webhook). */
export async function respostaAVaga(db: Db, conversaId: string, texto: string | null) {
  const [e] = await db
    .select()
    .from(listaEspera)
    .where(and(eq(listaEspera.conversaId, conversaId), eq(listaEspera.situacao, "oferecida")))
    .limit(1);
  if (!e) return null;
  const r = respostaOferta(texto);
  if (r === "aceitou") await db.update(listaEspera).set({ situacao: "aceitou", atualizadoEm: new Date() }).where(eq(listaEspera.id, e.id));
  if (r === "recusou") {
    await db.update(listaEspera).set({ situacao: "aguardando", vagaId: null, motivo: "recusou a última vaga", atualizadoEm: new Date() }).where(eq(listaEspera.id, e.id));
    if (e.vagaId) await db.update(vagas).set({ situacao: "aberta", esperaId: null, atualizadaEm: new Date() }).where(and(eq(vagas.id, e.vagaId), eq(vagas.situacao, "oferecida")));
  }
  return r;
}

/** Marca no MedX a vaga para quem está na espera: remarca a consulta que já tinha ou cria uma nova. */
export async function preencherVaga(db: Db, ctx: { escrita: EscritaMedx | null }, u: Usuario, vagaId: string, esperaId: string, ip?: string) {
  if (!ctx.escrita) throw new ErroAgenda(503, "Configure o MedX para marcar.");
  const [v] = await db.select().from(vagas).where(eq(vagas.id, vagaId));
  if (!v || !["aberta", "oferecida"].includes(v.situacao)) throw new ErroAgenda(409, "Essa vaga não está mais aberta.");
  const [e] = await db.select().from(listaEspera).where(eq(listaEspera.id, esperaId));
  if (!e || !["aguardando", "oferecida", "aceitou"].includes(e.situacao)) throw new ErroAgenda(409, "Essa pessoa não está na espera.");
  if (e.pacienteMedxId == null) throw new ErroAgenda(409, "Contato ainda não está no MedX: faça a pré-reserva com sinal pela tela Agenda e sinal.");
  const ator: Ator = { tipo: "usuario", usuarioId: u.id, ip };
  const inicio = v.inicio.toISOString();
  const duracao = Math.max(5, Math.round((v.fim.getTime() - v.inicio.getTime()) / 60_000));
  let novoId: number | null = null;
  if (e.agendamentoAtualMedxId) {
    await remarcar(db, ctx, u, { agendamentoMedxId: e.agendamentoAtualMedxId, inicio, profissionalId: v.profissionalId, conversaId: e.conversaId }, ip);
    novoId = e.agendamentoAtualMedxId;
  } else {
    if (v.profissionalId == null) throw new ErroAgenda(409, "Vaga sem profissional: marque direto no MedX.");
    const { operacao } = await ctx.escrita.preparar({
      area: "agenda/operacoes",
      pedido: { acao: "criar", pacienteId: e.pacienteMedxId, profissionalId: v.profissionalId, inicio, duracaoMinutos: duracao },
      pacienteId: e.pacienteMedxId,
      ator,
      motivo: "vaga da lista de espera",
    });
    const exec = await ctx.escrita.executar(operacao.id, ator);
    novoId = (exec.resultado as { agendamento?: { id?: number } } | null)?.agendamento?.id ?? null;
    if (e.conversaId) await prepararMensagem(db, e.conversaId, `Prontinho, ${primeiroNome(e.nome)}! Sua consulta ficou marcada para ${dataHoraBr(v.inicio)}${v.profissional ? ` com ${v.profissional}` : ""}. Até lá!`);
  }
  await db.update(vagas).set({ situacao: "preenchida", esperaId: e.id, novoAgendamentoMedxId: novoId, preenchidaEm: new Date(), atualizadaEm: new Date() }).where(eq(vagas.id, v.id));
  await db.update(listaEspera).set({ situacao: "marcada", vagaId: v.id, atualizadoEm: new Date() }).where(eq(listaEspera.id, e.id));
  await auditar(db, ator, "vaga.preenchida", { entidade: "vaga", entidadeId: v.id, dados: { esperaId: e.id, novoAgendamentoMedxId: novoId } });
}

export async function descartarVaga(db: Db, u: Usuario, vagaId: string) {
  const [v] = await db.select().from(vagas).where(eq(vagas.id, vagaId));
  if (!v) throw new ErroAgenda(404, "Vaga não encontrada.");
  await db.update(vagas).set({ situacao: "descartada", atualizadaEm: new Date() }).where(eq(vagas.id, vagaId));
  if (v.esperaId) await db.update(listaEspera).set({ situacao: "aguardando", vagaId: null, atualizadoEm: new Date() }).where(and(eq(listaEspera.id, v.esperaId), eq(listaEspera.situacao, "oferecida")));
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "vaga.descartada", { entidade: "vaga", entidadeId: vagaId });
}

// ───────────── tela ─────────────

export async function telaVagas(db: Db) {
  const [vs, es, regraEspera] = await Promise.all([
    db
      .select()
      .from(vagas)
      .where(and(inArray(vagas.situacao, ["aberta", "oferecida"]), gte(vagas.inicio, new Date())))
      .orderBy(asc(vagas.inicio))
      .limit(100),
    db
      .select({
        id: listaEspera.id,
        nome: listaEspera.nome,
        telefone: listaEspera.telefone,
        conversaId: listaEspera.conversaId,
        pacienteMedxId: listaEspera.pacienteMedxId,
        profissionalId: listaEspera.profissionalId,
        profissionalNome: listaEspera.profissionalNome,
        preferencia: listaEspera.preferencia,
        situacao: listaEspera.situacao,
        vagaId: listaEspera.vagaId,
        motivo: listaEspera.motivo,
        criadoEm: listaEspera.criadoEm,
        agendamentoAtualMedxId: listaEspera.agendamentoAtualMedxId,
        agendamentoAtualInicio: agendamentos.inicio,
      })
      .from(listaEspera)
      .leftJoin(agendamentos, eq(agendamentos.medxId, listaEspera.agendamentoAtualMedxId))
      .where(inArray(listaEspera.situacao, ["aguardando", "oferecida", "aceitou"]))
      .orderBy(asc(listaEspera.criadoEm)),
    lerRegra(db, "vaga.lista_espera"),
  ]);
  return {
    regra: { listaEspera: regraEspera },
    vagas: vs.map((v) => ({
      ...v,
      quando: v.inicio.toLocaleString("pt-BR", { ...fuso, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
      candidatos: regraEspera ? candidatosDaVaga(v, es.filter((e) => e.situacao === "aguardando" || e.vagaId === v.id)).slice(0, 5).map((c) => c.id) : [],
    })),
    espera: es.map((e) => ({ ...e, telefoneFinal: e.telefone?.slice(-4) ?? null, telefone: undefined })),
  };
}
