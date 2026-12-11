import { DEMO_ID0 } from "../lib/demo.js";
import { and, desc, eq, gte, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { cobrancas, conversas, pacientes, rascunhos, sincronizacoes, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import { EscritaBloqueada, type EscritaMedx } from "../connectors/medx/escrita.js";
import { pixDaOrder, type MercadoPagoCliente } from "../connectors/mercadopago/cliente.js";
import { variacoesTelefone } from "../lib/telefone.js";
import { EnvioBloqueado, enviarTexto } from "./atendimento.js";
import { atualizarPorOrder } from "./pagamentos.js";
import { lerRegra } from "./regras.js";
import { isoBrasilia } from "./sincronizacao.js";

/**
 * A2 · Agenda e sinal (T2): horário livre do MedX → pré-reserva no MedX → Pix do sinal
 * com prazo → pago: consulta confirmada no MedX e confirmação pronta para a atendente
 * enviar → sem pagamento no prazo: pré-reserva cancelada, vaga devolvida e o contato
 * segue para a reabordagem (rotina da S6).
 */

export class ErroAgenda extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

const DIA = 86400_000;
const fuso = { timeZone: "America/Sao_Paulo" } as const;
export const dataHoraBr = (d: Date) =>
  `${d.toLocaleDateString("pt-BR", { ...fuso, weekday: "long", day: "2-digit", month: "2-digit" })} às ${d.toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit" })}`;
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Valor do sinal pela regra (puro). */
export function valorDoSinal(valorConsulta: number | null, percentual: number): number | null {
  if (valorConsulta == null || valorConsulta <= 0) return null;
  return Math.round(valorConsulta * percentual) / 100;
}

/** Mensagem do Pix (texto livre, dentro da janela de 24 h). Pura. */
export function mensagemDoSinal(a: { nome: string; inicio: Date; profissional: string | null; valor: number; percentual: number; expiraEm: Date }) {
  const primeiro = a.nome.trim().split(/\s+/)[0] ?? "";
  return (
    `Oi, ${primeiro}! Deixei pré-reservado o seu horário: ${dataHoraBr(a.inicio)}${a.profissional ? ` com ${a.profissional}` : ""}.\n\n` +
    `Para confirmar, o sinal é de ${reais(a.valor)} (${a.percentual}% da consulta), pelo Pix copia e cola que mando a seguir. ` +
    `Ele vale até ${dataHoraBr(a.expiraEm)}; sem o pagamento nesse prazo o horário volta para a agenda.`
  );
}

export const mensagemDeConfirmacao = (nome: string, inicio: Date, profissional: string | null) =>
  `Recebemos o seu sinal, ${nome.trim().split(/\s+/)[0]}! Sua consulta está confirmada para ${dataHoraBr(inicio)}${profissional ? ` com ${profissional}` : ""}. Os exames pedidos antes da consulta chegam por aqui. Até lá!`;

// ───────────── leitura do MedX ─────────────

let cacheProfissionais: { em: number; lista: { id: number; nome: string }[] } | null = null;
export async function profissionais(medx: MedxCliente) {
  if (cacheProfissionais && Date.now() - cacheProfissionais.em < 10 * 60_000) return cacheProfissionais.lista;
  const c = await medx.catalogosAgenda();
  const lista = (c.profissionais ?? []).map((p) => ({ id: p.id, nome: p.nome ?? `Profissional ${p.id}` }));
  cacheProfissionais = { em: Date.now(), lista };
  return lista;
}

/** Horários livres: janela de até 14 dias a partir da regra (≈10 dias à frente). */
/** Horários de seg. a sex., 9h às 17h, para o profissional "(demo)". */
function horariosDemo(inicio: Date, fim: Date, duracao: number) {
  const horarios: { inicio: string; fim: string }[] = [];
  for (let d = new Date(inicio); d < fim; d = new Date(d.getTime() + DIA)) {
    const dia = isoBrasilia(d).slice(0, 10);
    const semana = new Date(`${dia}T12:00:00-03:00`).getUTCDay();
    if (semana === 0 || semana === 6) continue;
    for (const h of [9, 10, 11, 14, 15, 16]) {
      const ini = new Date(`${dia}T${String(h).padStart(2, "0")}:00:00-03:00`);
      if (ini.getTime() < Date.now() + 60 * 60_000) continue;
      horarios.push({ inicio: isoBrasilia(ini), fim: isoBrasilia(new Date(ini.getTime() + duracao * 60_000)) });
    }
  }
  return { horarios, avisos: ["Horários de demonstração: este profissional é dos dados de apresentação e não existe no MedX."] };
}

export async function horariosLivres(db: Db, medx: MedxCliente, q: { profissionalId: number; aPartirDe?: string; dias?: number }) {
  const [aPartir, duracao] = await Promise.all([lerRegra(db, "agenda.sugerir_a_partir_dias"), lerRegra(db, "consulta.duracao_minutos")]);
  const inicio = q.aPartirDe ? new Date(`${q.aPartirDe}T00:00:00-03:00`) : new Date(Date.now() + aPartir * DIA);
  const fim = new Date(inicio.getTime() + Math.min(14, q.dias ?? 7) * DIA);
  // Profissional dos dados de demonstração: não existe no MedX; horários simulados para a apresentação.
  if (q.profissionalId >= DEMO_ID0) return { duracaoMinutos: duracao, inicio: inicio.toISOString(), fim: fim.toISOString(), ...horariosDemo(inicio, fim, duracao) };
  const r = await medx.disponibilidade({ profissionalId: q.profissionalId, inicio: isoBrasilia(inicio), fim: isoBrasilia(fim), duracaoMinutos: duracao });
  return { duracaoMinutos: duracao, inicio: inicio.toISOString(), fim: fim.toISOString(), horarios: r.horarios, avisos: r.avisos };
}

// ───────────── pré-reserva + sinal ─────────────

export interface PedidoPreReserva {
  conversaId?: string | null;
  nome: string;
  email?: string | null;
  profissionalId: number;
  profissionalNome?: string | null;
  inicio: string; // ISO com offset, vindo da disponibilidade
  enviarWhatsapp: boolean;
}

export function conferirModoCobranca(env: Env, telefone: string | null, pacienteMedxId: number | null) {
  if (env.MP_COBRANCA === "liberado") return;
  if (env.MP_COBRANCA === "desligado") throw new ErroAgenda(409, "Cobrança Pix desligada neste ambiente (MP_COBRANCA=desligado).");
  const teste =
    (telefone && variacoesTelefone(telefone).some((t) => env.WA_NUMEROS_TESTE.includes(t))) ||
    (pacienteMedxId != null && env.MEDX_PACIENTES_TESTE.includes(String(pacienteMedxId)));
  if (!teste) throw new ErroAgenda(409, "Só pacientes ou números de teste podem receber cobrança agora (MP_COBRANCA=somente_teste).");
}

export async function criarPreReserva(
  db: Db,
  ctx: { env: Env; medx: MedxCliente | null; escrita: EscritaMedx | null; mp: MercadoPagoCliente | null; fila: import("../queue/fila.js").Fila },
  u: Usuario,
  p: PedidoPreReserva,
  ip?: string,
) {
  const { env, medx, escrita, mp } = ctx;
  if (!medx || !escrita) throw new ErroAgenda(503, "Configure o MedX para fazer a pré-reserva.");
  if (!mp) throw new ErroAgenda(503, "Configure o Mercado Pago para cobrar o sinal.");
  const ator: Ator = { tipo: "usuario", usuarioId: u.id, ip };
  const [conv] = p.conversaId ? await db.select().from(conversas).where(eq(conversas.id, p.conversaId)) : [];
  if (p.conversaId && !conv) throw new ErroAgenda(404, "Conversa não encontrada.");
  let [pac] = conv?.pacienteId ? await db.select().from(pacientes).where(eq(pacientes.id, conv.pacienteId)) : [];

  const [valorConsulta, percentual, validade, duracao] = await Promise.all([
    lerRegra(db, "consulta.valor"),
    lerRegra(db, "sinal.percentual"),
    lerRegra(db, "sinal.validade_horas"),
    lerRegra(db, "consulta.duracao_minutos"),
  ]);
  const valor = valorDoSinal(valorConsulta, percentual);
  if (valor == null) throw new ErroAgenda(400, "Defina o valor da consulta nas Regras (consulta.valor) antes de cobrar o sinal.");
  const email = p.email?.trim() || env.MP_EMAIL_PAGADOR_PADRAO;
  if (!email) throw new ErroAgenda(400, "Informe o e-mail do paciente (o Mercado Pago exige um pagador).");
  conferirModoCobranca(env, conv?.telefone ?? null, pac?.medxId ?? null);

  // 1) Paciente no MedX (contato novo: "vincular" acha pelo nome/telefone ou cria).
  let pacienteMedxId = pac?.medxId ?? null;
  if (pacienteMedxId == null) {
    const tel = conv?.telefone?.startsWith("55") ? conv.telefone.slice(2) : conv?.telefone;
    const { operacao } = await escrita.preparar({
      area: "contatos/operacoes",
      pedido: { acao: "vincular", vinculo: { nome: p.nome.trim(), telefone: tel ?? undefined, email } },
      ator,
      motivo: "pré-reserva da 1ª consulta",
    });
    const r = await escrita.executar(operacao.id, ator);
    pacienteMedxId = (r.resultado as { dados?: { pacienteId?: number } } | null)?.dados?.pacienteId ?? null;
    if (pacienteMedxId == null) throw new ErroAgenda(502, "O MedX não devolveu o paciente.");
    [pac] = await db
      .insert(pacientes)
      .values({ medxId: pacienteMedxId, nome: p.nome.trim(), telefones: conv ? [conv.telefone] : [], email, origem: "whatsapp", sincronizadoEm: new Date() })
      .onConflictDoUpdate({ target: pacientes.medxId, set: { email, sincronizadoEm: new Date() } })
      .returning();
    if (conv && pac) await db.update(conversas).set({ pacienteId: pac.id }).where(eq(conversas.id, conv.id));
  }

  // 2) Pré-reserva na agenda do MedX.
  const { operacao } = await escrita.preparar({
    area: "agenda/operacoes",
    pedido: { acao: "criar", pacienteId: pacienteMedxId, profissionalId: p.profissionalId, inicio: p.inicio, duracaoMinutos: duracao },
    pacienteId: pacienteMedxId,
    ator,
    motivo: "pré-reserva com sinal",
  });
  const exec = await escrita.executar(operacao.id, ator);
  const agendamentoId = (exec.resultado as { agendamento?: { id?: number } } | null)?.agendamento?.id;
  if (!agendamentoId) throw new ErroAgenda(502, "O MedX não devolveu o agendamento criado.");

  // 3) Pix do sinal. Se falhar, desfaz a pré-reserva para não prender a vaga.
  const expiraEm = new Date(Date.now() + validade * 3600_000);
  const [cob] = await db
    .insert(cobrancas)
    .values({
      finalidade: "sinal_consulta",
      pacienteId: pac?.id ?? null,
      conversaId: conv?.id ?? null,
      agendamentoMedxId: agendamentoId,
      valor: valor.toFixed(2),
      status: "criada",
      expiraEm,
      criadaPor: u.id,
      pacienteMedxId,
      pacienteNome: p.nome.trim(),
      agendaInicio: new Date(p.inicio),
      profissionalId: p.profissionalId,
      profissionalNome: p.profissionalNome ?? null,
      medxSituacao: "pre_reserva",
    })
    .returning();
  try {
    const order = await mp.criarPix({ chave: cob!.id, valor, emailPagador: email, descricao: "Sinal da consulta · Clínica HE", expiraEmHoras: validade });
    const pix = pixDaOrder(order);
    await db
      .update(cobrancas)
      .set({ mpOrderId: order.id, status: "aguardando", pixCopiaECola: pix?.qr_code ?? null, payload: { qrBase64: pix?.qr_code_base64 ?? null, ticketUrl: pix?.ticket_url ?? null } })
      .where(eq(cobrancas.id, cob!.id));
  } catch (e) {
    await cancelarNoMedx(db, escrita, ator, cob!.id, agendamentoId);
    await db.update(cobrancas).set({ status: "falhou", medxSituacao: "cancelada", canceladaEm: new Date() }).where(eq(cobrancas.id, cob!.id));
    throw new ErroAgenda(502, `O Mercado Pago não gerou o Pix (${e instanceof Error ? e.message : e}). A pré-reserva foi desfeita.`);
  }
  await auditar(db, ator, "agenda.pre_reserva", { entidade: "cobranca", entidadeId: cob!.id, dados: { agendamentoId, valor } });

  // 4) Mensagem com o Pix (a atendente clicou em "pré-reservar e enviar": é a aprovação).
  let envio: string = "não enviado";
  if (p.enviarWhatsapp && conv) envio = await enviarPix(db, ctx.fila, env, u, cob!.id, ip);
  const [final] = await db.select().from(cobrancas).where(eq(cobrancas.id, cob!.id));
  return { cobranca: final!, envio };
}

/** Envia (ou reenvia) a mensagem do sinal e o Pix copia e cola na conversa. */
export async function enviarPix(db: Db, fila: import("../queue/fila.js").Fila, env: Env, u: Usuario, cobrancaId: string, ip?: string) {
  const [c] = await db.select().from(cobrancas).where(eq(cobrancas.id, cobrancaId));
  if (!c?.conversaId || !c.pixCopiaECola || !c.agendaInicio || !c.expiraEm) throw new ErroAgenda(409, "Cobrança sem conversa ou sem Pix.");
  const percentual = await lerRegra(db, "sinal.percentual");
  try {
    await enviarTexto(db, fila, env, {
      conversaId: c.conversaId,
      texto: mensagemDoSinal({ nome: c.pacienteNome ?? "", inicio: c.agendaInicio, profissional: c.profissionalNome, valor: Number(c.valor), percentual, expiraEm: c.expiraEm }),
      usuarioId: u.id,
      ip,
    });
    await enviarTexto(db, fila, env, { conversaId: c.conversaId, texto: c.pixCopiaECola, usuarioId: u.id, ip });
    return "enviado";
  } catch (e) {
    if (e instanceof EnvioBloqueado) return `não enviado: ${e.message}`;
    throw e;
  }
}

async function cancelarNoMedx(db: Db, escrita: EscritaMedx, ator: Ator, cobrancaId: string, agendamentoId: number) {
  try {
    const { operacao } = await escrita.preparar({ area: "agenda/operacoes", pedido: { acao: "cancelar", agendamentoId }, ator, motivo: "sinal não pago" });
    await escrita.executar(operacao.id, ator);
    await db.update(cobrancas).set({ medxSituacao: "cancelada", canceladaEm: new Date(), medxErro: null }).where(eq(cobrancas.id, cobrancaId));
    return true;
  } catch (e) {
    await db
      .update(cobrancas)
      .set({ medxSituacao: e instanceof EscritaBloqueada ? "bloqueada" : "falhou", medxErro: e instanceof Error ? e.message.slice(0, 300) : String(e) })
      .where(eq(cobrancas.id, cobrancaId));
    return false;
  }
}

/**
 * Grava a confirmação no campo "confirmacao" do agendamento no MedX (atualizar_agendamento
 * com o `versao` lido agora). Devolve "desmarcado" se o agendamento já estiver cancelado.
 */
export async function gravarConfirmacao(
  medx: MedxCliente,
  escrita: EscritaMedx,
  a: { agendamentoId: number; pacienteMedxId: number | null; texto: string; motivo: string },
): Promise<"confirmada" | "desmarcado"> {
  const ag = await medx.agendamento(a.agendamentoId);
  if (ag.status?.id === 0) return "desmarcado";
  const ator: Ator = { tipo: "sistema" };
  const { operacao } = await escrita.preparar({
    area: "agenda/cadastros",
    pacienteId: a.pacienteMedxId ?? undefined,
    ator,
    motivo: a.motivo,
    pedido: {
      acao: "atualizar_agendamento",
      agendamento: {
        id: ag.id,
        versao: ag.versao,
        profissionalId: ag.profissional?.id,
        pacienteId: ag.paciente?.id,
        tipoId: ag.tipo?.id,
        procedimentoId: ag.procedimentoId ?? undefined,
        inicio: ag.inicio,
        fim: ag.fim,
        status: ag.status?.id ?? 1,
        descricao: ag.descricao ?? undefined,
        sms: ag.sms ?? undefined,
        chegada: ag.chegada ?? undefined,
        atendidoEm: ag.atendidoEm ?? undefined,
        saiuEm: ag.saiuEm ?? undefined,
        confirmacao: a.texto,
      },
    },
  });
  await escrita.executar(operacao.id, ator);
  return "confirmada";
}

/** Confirma no MedX (campo confirmacao do agendamento) e prepara a mensagem para a atendente. */
export async function confirmarNoMedx(db: Db, medx: MedxCliente, escrita: EscritaMedx, cobrancaId: string) {
  const [c] = await db.select().from(cobrancas).where(eq(cobrancas.id, cobrancaId));
  if (!c || c.status !== "paga" || c.medxSituacao === "confirmada" || !c.agendamentoMedxId) return null;
  const ator: Ator = { tipo: "sistema" };
  try {
    const quando = (c.pagaEm ?? new Date()).toLocaleString("pt-BR", { ...fuso, dateStyle: "short", timeStyle: "short" });
    const r = await gravarConfirmacao(medx, escrita, {
      agendamentoId: c.agendamentoMedxId,
      pacienteMedxId: c.pacienteMedxId,
      motivo: "sinal pago",
      texto: `Sinal de R$ ${Number(c.valor).toFixed(2).replace(".", ",")} pago via Pix em ${quando} (painel)`,
    });
    if (r === "desmarcado") {
      // O agendamento já tinha sido desmarcado: quem pagou precisa de um horário novo.
      await db.update(cobrancas).set({ medxSituacao: "cancelada", medxErro: "Pago depois de o agendamento ser desmarcado: remarque com o paciente." }).where(eq(cobrancas.id, c.id));
      return "pago_sem_horario";
    }
    await db.update(cobrancas).set({ medxSituacao: "confirmada", confirmadaEm: new Date(), medxErro: null }).where(eq(cobrancas.id, c.id));
    await auditar(db, ator, "agenda.confirmada_medx", { entidade: "cobranca", entidadeId: c.id, dados: { agendamentoId: c.agendamentoMedxId } });
    // Confirmação para o paciente: pronta na conversa, sai com o clique da atendente.
    if (c.conversaId && c.agendaInicio) {
      await db.update(rascunhos).set({ status: "substituido" }).where(and(eq(rascunhos.conversaId, c.conversaId), eq(rascunhos.status, "pendente")));
      await db.insert(rascunhos).values({
        conversaId: c.conversaId,
        modelo: "painel",
        textoIa: mensagemDeConfirmacao(c.pacienteNome ?? "", c.agendaInicio, c.profissionalNome),
        baseUsada: { trechos: ["regra:sinal"], encaminharDrJoao: false },
      });
    }
    return "confirmada";
  } catch (e) {
    const bloqueada = e instanceof EscritaBloqueada;
    await db
      .update(cobrancas)
      .set({ medxSituacao: bloqueada ? "bloqueada" : "falhou", medxErro: e instanceof Error ? e.message.slice(0, 300) : String(e) })
      .where(eq(cobrancas.id, c.id));
    if (!bloqueada) throw e;
    return "bloqueada";
  }
}

export async function cancelarPreReserva(db: Db, ctx: { escrita: EscritaMedx | null; mp: MercadoPagoCliente | null }, u: Usuario, cobrancaId: string, ip?: string) {
  const [c] = await db.select().from(cobrancas).where(eq(cobrancas.id, cobrancaId));
  if (!c) throw new ErroAgenda(404, "Cobrança não encontrada.");
  if (c.status === "paga") throw new ErroAgenda(409, "Sinal já pago: remarque ou devolva pelo Mercado Pago.");
  const ator: Ator = { tipo: "usuario", usuarioId: u.id, ip };
  if (c.mpOrderId && ctx.mp) await ctx.mp.cancelar(c.mpOrderId).catch(() => null);
  if (c.agendamentoMedxId && ctx.escrita && c.medxSituacao === "pre_reserva") await cancelarNoMedx(db, ctx.escrita, ator, c.id, c.agendamentoMedxId);
  await db.update(cobrancas).set({ status: "cancelada", canceladaEm: new Date() }).where(eq(cobrancas.id, c.id));
  await auditar(db, ator, "agenda.pre_reserva_cancelada", { entidade: "cobranca", entidadeId: c.id });
}

/**
 * Rotina (a cada 5 min): confere as orders pendentes (caso o webhook se perca), confirma
 * no MedX o que foi pago e cancela no MedX a pré-reserva cujo Pix venceu.
 */
export async function rotinaSinal(db: Db, ctx: { medx: MedxCliente | null; escrita: EscritaMedx | null; mp: MercadoPagoCliente | null }) {
  let conferidas = 0;
  let confirmadas = 0;
  let expiradas = 0;
  if (ctx.mp) {
    const pend = await db
      .select({ id: cobrancas.id, order: cobrancas.mpOrderId })
      .from(cobrancas)
      .where(and(eq(cobrancas.status, "aguardando"), isNotNull(cobrancas.mpOrderId)))
      .limit(100);
    for (const p of pend) {
      try {
        await atualizarPorOrder(db, await ctx.mp.order(p.order!));
        conferidas++;
      } catch {
        /* tenta na próxima */
      }
    }
  }
  if (ctx.medx && ctx.escrita) {
    const pagas = await db
      .select({ id: cobrancas.id })
      .from(cobrancas)
      .where(and(eq(cobrancas.status, "paga"), inArray(cobrancas.medxSituacao, ["pre_reserva", "agendado", "falhou"]), isNotNull(cobrancas.agendamentoMedxId)));
    for (const p of pagas) if ((await confirmarNoMedx(db, ctx.medx, ctx.escrita, p.id)) === "confirmada") confirmadas++;
  }
  // Pix vencido: devolve a vaga. A reabordagem pega a cobrança expirada (S6).
  const vencidas = await db
    .select()
    .from(cobrancas)
    .where(and(inArray(cobrancas.status, ["aguardando", "criada"]), lt(cobrancas.expiraEm, new Date())));
  for (const c of vencidas) {
    if (c.mpOrderId && ctx.mp) await ctx.mp.cancelar(c.mpOrderId).catch(() => null);
    if (c.agendamentoMedxId && ctx.escrita && c.medxSituacao === "pre_reserva") await cancelarNoMedx(db, ctx.escrita, { tipo: "sistema" }, c.id, c.agendamentoMedxId);
    await db.update(cobrancas).set({ status: "expirada" }).where(eq(cobrancas.id, c.id));
    await auditar(db, { tipo: "sistema" }, "agenda.sinal_expirado", { entidade: "cobranca", entidadeId: c.id });
    expiradas++;
  }
  const resumo = `${conferidas} conferidas · ${confirmadas} confirmadas no MedX · ${expiradas} expiradas`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "agenda.sinal", executadaEm: new Date(), ok: true, resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo } });
  return { conferidas, confirmadas, expiradas };
}

// ───────────── quadro (S3) ─────────────

export async function quadroSinal(db: Db) {
  const desde = new Date(Date.now() - 7 * DIA);
  const nome = sql<string>`coalesce(${cobrancas.pacienteNome}, ${pacientes.nome}, ${conversas.nomeWhatsapp}, 'Paciente')`;
  const [linhas, sinc, valor, percentual, validade, aPartir] = await Promise.all([
    db
      .select({
        id: cobrancas.id,
        nome,
        conversaId: cobrancas.conversaId,
        valor: cobrancas.valor,
        status: cobrancas.status,
        expiraEm: cobrancas.expiraEm,
        pagaEm: cobrancas.pagaEm,
        agendaInicio: cobrancas.agendaInicio,
        profissionalNome: cobrancas.profissionalNome,
        medxSituacao: cobrancas.medxSituacao,
        medxErro: cobrancas.medxErro,
        confirmadaEm: cobrancas.confirmadaEm,
        pixCopiaECola: cobrancas.pixCopiaECola,
        criadaEm: cobrancas.criadaEm,
      })
      .from(cobrancas)
      .leftJoin(pacientes, eq(pacientes.id, cobrancas.pacienteId))
      .leftJoin(conversas, eq(conversas.id, cobrancas.conversaId))
      .where(
        and(
          inArray(cobrancas.finalidade, ["sinal_consulta", "sinal_retorno"]),
          or(inArray(cobrancas.status, ["criada", "aguardando"]), gte(cobrancas.criadaEm, desde), gte(cobrancas.pagaEm, desde)),
        ),
      )
      .orderBy(desc(cobrancas.criadaEm))
      .limit(200),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "agenda.sinal")),
    lerRegra(db, "consulta.valor"),
    lerRegra(db, "sinal.percentual"),
    lerRegra(db, "sinal.validade_horas"),
    lerRegra(db, "agenda.sugerir_a_partir_dias"),
  ]);
  const coluna = (l: (typeof linhas)[number]) =>
    l.status === "paga" && l.medxSituacao === "confirmada"
      ? "confirmada"
      : l.status === "paga"
        ? "paga"
        : l.status === "aguardando" || l.status === "criada"
          ? "aguardando"
          : "expirada";
  return {
    regra: { valorConsulta: valor, percentual, validadeHoras: validade, valorSinal: valorDoSinal(valor, percentual), aPartirDias: aPartir },
    conferencia: sinc[0] ? { em: sinc[0].executadaEm, resumo: sinc[0].resumo } : null,
    cartoes: linhas.map((l) => ({ ...l, valor: Number(l.valor), coluna: coluna(l) })),
  };
}
