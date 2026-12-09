import { and, asc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { agendamentos, protocolos, sincronizacoes, tratamentos, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import type { EscritaMedx } from "../connectors/medx/escrita.js";
import type { FaturaResumo } from "../connectors/medx/tipos.js";
import { diaNaClinica, inicioDoDia } from "../lib/datas.js";
import type { Fila } from "../queue/fila.js";
import { EnvioBloqueado, enviarTemplate } from "./atendimento.js";
import { conversaDoTelefone, melhorTelefone, pacienteComTelefone } from "./pacientes.js";
import { primeiroNome } from "./reabordagem.js";
import { lerRegra } from "./regras.js";
import { gravarAgendamento, isoBrasilia } from "./sincronizacao.js";
import { quantosParametros, templatesProntos } from "./templates.js";

/**
 * Aplicação na agenda da enfermagem (T6).
 * P1 · Programação: o tratamento é o item de fatura de um protocolo (sessões vendidas); o
 *      painel cria as sessões na agenda da enfermagem do MedX, ligadas ao procedimento, no
 *      intervalo do protocolo. A baixa de cada sessão continua no Controle de Sessões do MedX
 *      (lote, validade, local, biometria): a API não grava a baixa, só lê `sessoesRealizadas`.
 * P2 · Fila da enfermagem: sessões de hoje (k de N), atrasos, restantes e baixa esquecida.
 * P3 · Lembretes: a aplicação entra no lote de lembretes (sem sinal) e o fim de tratamento
 *      vira um aviso para o paciente, com aprovação.
 */

const DIA = 86400_000;
const COMPARECEU = [2, 10, 11];

export class ErroAplicacao extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

/** Sessões vendidas (pura): o MedX hoje cadastra 1 sessão por protocolo; vale o padrão do protocolo quando for maior. */
export function sessoesDoItem(item: { sessoes?: number | null; quantidade: number }, padrao: number | null) {
  const medx = item.sessoes ?? 0;
  if (medx > 1) return medx;
  return Math.max(1, padrao ?? 0, medx, item.quantidade > 1 ? item.quantidade : 0);
}

const normal = (t: string | null | undefined) =>
  (t ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

/**
 * O agendamento é sessão deste protocolo? (pura) Pelo procedimento ligado (sessões criadas pelo
 * painel); sem procedimento — como o MedX registra hoje —, pelo tipo da agenda cadastrado no
 * protocolo ou, quando o paciente só tem esse tratamento, pela agenda da enfermagem.
 */
export function ehSessaoDoProtocolo(
  a: { procedimentoId: number | null; tipoNome: string | null; profissionalId: number | null },
  p: { procedimentoId: number; tiposAgenda: string[] },
  opts: { enfermagemId: number | null; unicoTratamento: boolean },
) {
  if (a.procedimentoId != null) return a.procedimentoId === p.procedimentoId;
  if (a.tipoNome && p.tiposAgenda.some((t) => normal(t) === normal(a.tipoNome))) return true;
  return opts.unicoTratamento && opts.enfermagemId != null && a.profissionalId === opts.enfermagemId;
}

/**
 * Andamento do tratamento (puro). Sessão feita = a maior contagem entre a baixa do MedX
 * (`sessoesRealizadas`) e o comparecimento na agenda; a diferença é a baixa que faltou.
 */
export function andamento(
  t: { sessoes: number; sessoesRealizadas: number; data: Date },
  intervaloDias: number,
  agenda: { inicio: Date; status: number }[],
  agora: Date,
) {
  const feitas = agenda.filter((a) => COMPARECEU.includes(a.status)).sort((a, b) => b.inicio.getTime() - a.inicio.getTime());
  const futuras = agenda.filter((a) => a.status !== 0 && !COMPARECEU.includes(a.status) && a.inicio > agora).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const feitasTotal = Math.max(t.sessoesRealizadas, feitas.length);
  const restantes = Math.max(0, t.sessoes - feitasTotal);
  const ultima = feitas[0]?.inicio ?? null;
  const proximaEsperada = restantes > 0 ? new Date((ultima ?? t.data).getTime() + (ultima ? intervaloDias : 0) * DIA) : null;
  const aProgramar = Math.max(0, restantes - futuras.length);
  return {
    feitas: feitasTotal,
    restantes,
    programadas: futuras.length,
    aProgramar,
    ultimaAplicacao: ultima,
    proximaAgendada: futuras[0]?.inicio ?? null,
    proximaEsperada,
    atrasado: restantes > 0 && futuras.length === 0 && !!proximaEsperada && proximaEsperada.getTime() < inicioDoDia(agora).getTime(),
    /** Compareceu à aplicação na agenda, mas a sessão não foi baixada no Controle de Sessões. */
    semBaixa: Math.max(0, feitas.length - t.sessoesRealizadas),
  };
}

/** Datas das sessões a programar (pura): a primeira e as seguintes a cada intervalo. */
export function datasDasSessoes(primeira: Date, intervaloDias: number, quantidade: number) {
  return Array.from({ length: Math.max(0, quantidade) }, (_, i) => new Date(primeira.getTime() + i * intervaloDias * DIA));
}

// ───────────── protocolos ─────────────

export const listarProtocolos = (db: Db) => db.select().from(protocolos).orderBy(asc(protocolos.nome));

export async function salvarProtocolo(
  db: Db,
  u: Usuario,
  d: { procedimentoId: number; nome: string; sessoesPadrao?: number | null; intervaloDias: number; duracaoMinutos?: number; ativo?: boolean; tiposAgenda?: string[] },
) {
  const valores = {
    ...(d.tiposAgenda ? { tiposAgenda: [...new Set(d.tiposAgenda.map((t) => t.trim()).filter(Boolean))].slice(0, 10) } : {}),
    nome: d.nome.trim(),
    sessoesPadrao: d.sessoesPadrao ?? null,
    intervaloDias: d.intervaloDias,
    duracaoMinutos: d.duracaoMinutos ?? 30,
    ativo: d.ativo ?? true,
    atualizadoPor: u.id,
    atualizadoEm: new Date(),
  };
  await db.insert(protocolos).values({ procedimentoId: d.procedimentoId, ...valores }).onConflictDoUpdate({ target: protocolos.procedimentoId, set: valores });
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "aplicacao.protocolo", { entidade: "protocolo", entidadeId: d.procedimentoId, dados: { intervaloDias: d.intervaloDias, sessoesPadrao: d.sessoesPadrao ?? null } });
}

// ───────────── P1 · tratamentos lidos do MedX ─────────────

/**
 * Lê as faturas do MedX (janelas de 89 dias) e grava os itens de protocolo como tratamentos.
 * Itens de fatura só são pedidos para faturas novas e para tratamentos em andamento.
 */
export async function sincronizarTratamentos(db: Db, medx: MedxCliente, agora = new Date()) {
  const prots = await db.select().from(protocolos).where(eq(protocolos.ativo, true));
  if (!prots.length) return { faturas: 0, tratamentos: 0, motivo: "nenhum protocolo cadastrado" };
  const porProc = new Map(prots.map((p) => [p.procedimentoId, p]));
  const janela = await lerRegra(db, "aplicacao.janela_dias");
  const [sinc] = await db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "aplicacao.tratamentos"));
  const ultima = (sinc?.valor as { ate?: string } | null)?.ate;
  // Primeira leitura: a janela toda; depois, só os últimos dias (com folga) + as em andamento.
  const inicio = ultima ? new Date(new Date(ultima).getTime() - 3 * DIA) : new Date(agora.getTime() - janela * DIA);
  const fim = new Date(agora.getTime() + DIA);
  const faturas: FaturaResumo[] = [];
  for (let ini = inicio; ini < fim; ini = new Date(ini.getTime() + 89 * DIA)) {
    const ate = new Date(Math.min(ini.getTime() + 89 * DIA, fim.getTime()));
    // Janelas encostadas: a fatura do dia da borda pode vir nas duas.
    for await (const f of medx.faturas({ dataInicio: isoBrasilia(ini), dataFim: isoBrasilia(ate), tipo: "fatura" }))
      if (!/cancel/i.test(f.status ?? "") && !faturas.some((x) => x.id === f.id)) faturas.push(f);
  }
  const emAndamento = await db.selectDistinct({ id: tratamentos.faturaMedxId }).from(tratamentos).where(eq(tratamentos.situacao, "em_andamento"));
  const resumo = new Map(faturas.map((f) => [f.id, f]));
  const ids = new Set([...faturas.map((f) => f.id), ...emAndamento.map((x) => x.id)]);

  let gravados = 0;
  for (const faturaId of ids) {
    const f = resumo.get(faturaId);
    const itens = await medx.itensFatura(faturaId);
    for (const it of itens) {
      const p = porProc.get(it.procedimentoId);
      if (!p) continue;
      const sessoes = sessoesDoItem(it, p.sessoesPadrao);
      const realizadas = it.sessoesRealizadas ?? 0;
      const valores = {
        sessoes,
        sessoesRealizadas: realizadas,
        situacao: realizadas >= sessoes ? "concluido" : "em_andamento",
        procedimento: it.procedimento ?? p.nome,
        valor: it.valorTotal.toFixed(2),
        lidoEm: new Date(),
        atualizadoEm: new Date(),
      };
      if (f)
        await db
          .insert(tratamentos)
          .values({ faturaMedxId: faturaId, faturaItemId: it.id, pacienteMedxId: f.paciente?.id ?? null, pacienteNome: f.paciente?.nome ?? null, procedimentoId: it.procedimentoId, data: new Date(f.data), ...valores })
          .onConflictDoUpdate({ target: [tratamentos.faturaMedxId, tratamentos.faturaItemId], set: valores });
      else await db.update(tratamentos).set(valores).where(and(eq(tratamentos.faturaMedxId, faturaId), eq(tratamentos.faturaItemId, it.id)));
      gravados++;
    }
  }
  // A agenda espelhada só cobre de ontem em diante: lê no MedX a agenda de cada paciente em
  // tratamento desde a venda, para contar as sessões feitas, faltas e a baixa esquecida.
  const ativos = await db
    .select({ pacienteMedxId: tratamentos.pacienteMedxId, data: sql<Date>`min(${tratamentos.data})` })
    .from(tratamentos)
    .where(eq(tratamentos.situacao, "em_andamento"))
    .groupBy(tratamentos.pacienteMedxId);
  let lidosAgenda = 0;
  for (const p of ativos) {
    if (p.pacienteMedxId == null) continue;
    const ate = new Date(agora.getTime() + 60 * DIA);
    for (let ini = new Date(new Date(p.data).getTime() - DIA); ini < ate; ini = new Date(ini.getTime() + 30 * DIA)) {
      const fimJ = new Date(Math.min(ini.getTime() + 30 * DIA, ate.getTime()));
      for (const a of await medx.agendaDoPaciente(p.pacienteMedxId, { inicio: isoBrasilia(ini), fim: isoBrasilia(fimJ) })) {
        await gravarAgendamento(db, a);
        lidosAgenda++;
      }
    }
  }
  // Concluído pela agenda: todas as sessões compareceram (mesmo sem a baixa no MedX).
  let concluidos = 0;
  for (const t of await db.select().from(tratamentos).where(eq(tratamentos.situacao, "em_andamento"))) {
    const p = porProc.get(t.procedimentoId);
    if (!p) continue;
    const a = andamento(t, p.intervaloDias, await agendaDoTratamento(db, t), agora);
    if (a.restantes === 0 && a.programadas === 0) {
      await db.update(tratamentos).set({ situacao: "concluido", atualizadoEm: new Date() }).where(eq(tratamentos.id, t.id));
      concluidos++;
    }
  }
  const texto = `${faturas.length} faturas lidas · ${gravados} tratamentos atualizados · ${lidosAgenda} agendamentos dos pacientes em tratamento${concluidos ? ` · ${concluidos} concluídos pela agenda` : ""}`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "aplicacao.tratamentos", executadaEm: new Date(), ok: true, resumo: texto, valor: { ate: agora.toISOString() } })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo: texto, valor: { ate: agora.toISOString() } } });
  return { faturas: faturas.length, tratamentos: gravados };
}

// ───────────── P1 · programação das sessões ─────────────

/** Cria as sessões que faltam na agenda da enfermagem do MedX, ligadas ao procedimento. */
export async function programarSessoes(
  db: Db,
  ctx: { escrita: EscritaMedx | null },
  u: Usuario,
  tratamentoId: string,
  d: { primeira: string; profissionalId?: number | null; quantidade?: number | null; intervaloDias?: number | null },
  ip?: string,
) {
  if (!ctx.escrita) throw new ErroAplicacao(503, "Configure o MedX para programar as sessões.");
  const [t] = await db.select().from(tratamentos).where(eq(tratamentos.id, tratamentoId));
  if (!t || t.pacienteMedxId == null) throw new ErroAplicacao(404, "Tratamento não encontrado.");
  const [p] = await db.select().from(protocolos).where(eq(protocolos.procedimentoId, t.procedimentoId));
  if (!p) throw new ErroAplicacao(409, "Cadastre o intervalo deste protocolo antes de programar.");
  const profissionalId = d.profissionalId ?? (await lerRegra(db, "aplicacao.profissional_id"));
  if (!profissionalId) throw new ErroAplicacao(400, "Escolha a agenda da enfermagem (regra aplicacao.profissional_id).");
  const agenda = await agendaDoTratamento(db, t);
  const a = andamento(t, p.intervaloDias, agenda, new Date());
  const qtd = Math.min(a.aProgramar, d.quantidade ?? a.aProgramar);
  if (qtd <= 0) throw new ErroAplicacao(409, "Todas as sessões restantes já estão na agenda.");
  const intervalo = d.intervaloDias ?? p.intervaloDias;
  const ator: Ator = { tipo: "usuario", usuarioId: u.id, ip };
  const criadas: { inicio: Date; agendamentoId: number | null }[] = [];
  let numero = a.feitas + a.programadas;
  for (const inicio of datasDasSessoes(new Date(d.primeira), intervalo, qtd)) {
    numero++;
    const fim = new Date(inicio.getTime() + p.duracaoMinutos * 60_000);
    const { operacao } = await ctx.escrita.preparar({
      area: "agenda/cadastros",
      pacienteId: t.pacienteMedxId,
      ator,
      motivo: `sessão ${numero}/${t.sessoes} do protocolo`,
      pedido: {
        acao: "criar_agendamento",
        agendamento: {
          profissionalId,
          pacienteId: t.pacienteMedxId,
          procedimentoId: t.procedimentoId,
          inicio: isoBrasilia(inicio),
          fim: isoBrasilia(fim),
          status: 1,
          descricao: `Sessão ${numero}/${t.sessoes} · ${t.procedimento ?? p.nome} (painel)`,
        },
      },
    });
    const exec = await ctx.escrita.executar(operacao.id, ator);
    const r = exec.resultado as { agendamento?: { id?: number }; dados?: { id?: number; agendamentoId?: number } } | null;
    const id = r?.agendamento?.id ?? r?.dados?.agendamentoId ?? r?.dados?.id ?? null;
    if (id != null)
      await db
        .insert(agendamentos)
        .values({ medxId: id, pacienteMedxId: t.pacienteMedxId, pacienteNome: t.pacienteNome, profissionalId, procedimentoId: t.procedimentoId, inicio, fim, status: 1, statusNome: "Agendado", descricao: `Sessão ${numero}/${t.sessoes}` })
        .onConflictDoNothing();
    criadas.push({ inicio, agendamentoId: id });
  }
  await auditar(db, ator, "aplicacao.programadas", { entidade: "tratamento", entidadeId: t.id, dados: { sessoes: criadas.length } });
  return { criadas };
}

/** Agenda do paciente que é sessão do tratamento, desde a venda. */
async function agendaDoTratamento(db: Db, t: { id: string; pacienteMedxId: number | null; procedimentoId: number; data: Date }) {
  if (t.pacienteMedxId == null) return [];
  const [p] = await db.select().from(protocolos).where(eq(protocolos.procedimentoId, t.procedimentoId));
  if (!p) return [];
  const [enfermagemId, ativos, ag] = await Promise.all([
    lerRegra(db, "aplicacao.profissional_id"),
    db.select({ id: tratamentos.id }).from(tratamentos).where(and(eq(tratamentos.pacienteMedxId, t.pacienteMedxId), eq(tratamentos.situacao, "em_andamento"))),
    db
      .select({ inicio: agendamentos.inicio, status: agendamentos.status, procedimentoId: agendamentos.procedimentoId, tipoNome: agendamentos.tipoNome, profissionalId: agendamentos.profissionalId })
      .from(agendamentos)
      .where(and(eq(agendamentos.pacienteMedxId, t.pacienteMedxId), gte(agendamentos.inicio, new Date(t.data.getTime() - DIA)))),
  ]);
  return ag.filter((a) => ehSessaoDoProtocolo(a, p, { enfermagemId, unicoTratamento: ativos.length <= 1 }));
}

// ───────────── P2 · fila da enfermagem ─────────────

export async function filaEnfermagem(db: Db, agora = new Date()) {
  const [prots, enfermagemId, avisoFim, sinc] = await Promise.all([
    db.select().from(protocolos),
    lerRegra(db, "aplicacao.profissional_id"),
    lerRegra(db, "aplicacao.aviso_fim_restantes"),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "aplicacao.tratamentos")),
  ]);
  const porProc = new Map(prots.map((p) => [p.procedimentoId, p]));
  const procs = prots.map((p) => p.procedimentoId);
  const tiposTodos = [...new Set(prots.filter((p) => p.ativo).flatMap((p) => p.tiposAgenda.map((t) => t.toLowerCase())))];
  const ts = await db.select().from(tratamentos).where(eq(tratamentos.situacao, "em_andamento")).orderBy(asc(tratamentos.data));
  // Agenda de todos os tratamentos de uma vez.
  const pacs = [...new Set(ts.map((t) => t.pacienteMedxId).filter((x): x is number => x != null))];
  const ag = pacs.length
    ? await db
        .select({ pacienteMedxId: agendamentos.pacienteMedxId, procedimentoId: agendamentos.procedimentoId, tipoNome: agendamentos.tipoNome, profissionalId: agendamentos.profissionalId, inicio: agendamentos.inicio, status: agendamentos.status })
        .from(agendamentos)
        .where(inArray(agendamentos.pacienteMedxId, pacs))
    : [];
  const porPaciente = new Map<number, number>();
  for (const t of ts) if (t.pacienteMedxId != null) porPaciente.set(t.pacienteMedxId, (porPaciente.get(t.pacienteMedxId) ?? 0) + 1);
  const daSessao = (a: (typeof ag)[number], t: (typeof ts)[number]) => {
    const p = porProc.get(t.procedimentoId);
    return !!p && a.pacienteMedxId === t.pacienteMedxId && a.inicio.getTime() >= t.data.getTime() - DIA && ehSessaoDoProtocolo(a, p, { enfermagemId, unicoTratamento: (porPaciente.get(t.pacienteMedxId ?? -1) ?? 0) <= 1 });
  };
  const linhas = ts.map((t) => {
    const p = porProc.get(t.procedimentoId);
    const agenda = ag.filter((a) => daSessao(a, t));
    const a = andamento(t, p?.intervaloDias ?? 7, agenda, agora);
    return {
      id: t.id,
      pacienteMedxId: t.pacienteMedxId,
      pacienteNome: t.pacienteNome,
      procedimento: t.procedimento ?? p?.nome ?? `#${t.procedimentoId}`,
      procedimentoId: t.procedimentoId,
      data: t.data,
      sessoes: t.sessoes,
      sessoesRealizadas: t.sessoesRealizadas,
      intervaloDias: p?.intervaloDias ?? null,
      fimAvisadoEm: t.fimAvisadoEm,
      conversaId: t.conversaId,
      ...a,
      fim: a.restantes <= avisoFim,
    };
  });

  // Sessões de hoje: agenda da enfermagem ou procedimento de protocolo.
  const hojeIni = inicioDoDia(agora);
  const hojeFim = inicioDoDia(agora, 1);
  const hoje = await db
    .select()
    .from(agendamentos)
    .where(
      and(
        gte(agendamentos.inicio, hojeIni),
        lt(agendamentos.inicio, hojeFim),
        sql`${agendamentos.status} <> 0`,
        sql`(${enfermagemId != null ? sql`${agendamentos.profissionalId} = ${enfermagemId}` : sql`false`} or ${procs.length ? inArray(agendamentos.procedimentoId, procs) : sql`false`} or ${tiposTodos.length ? sql`lower(${agendamentos.tipoNome}) in ${tiposTodos}` : sql`false`})`,
      ),
    )
    .orderBy(asc(agendamentos.inicio));
  const sessoesHoje = hoje.map((h) => {
    const t0 = ts.find((x) => daSessao(h, x));
    const t = t0 ? linhas.find((l) => l.id === t0.id) : undefined;
    const p = t ? porProc.get(t.procedimentoId) : h.procedimentoId != null ? porProc.get(h.procedimentoId) : undefined;
    return {
      agendamentoMedxId: h.medxId,
      inicio: h.inicio,
      pacienteNome: h.pacienteNome,
      procedimento: p?.nome ?? h.tipoNome ?? "Aplicação",
      status: h.status,
      statusNome: h.statusNome,
      sessao: t ? Math.max(1, Math.min(t.sessoes, t.feitas + (COMPARECEU.includes(h.status) ? 0 : 1))) : null,
      sessoes: t?.sessoes ?? null,
      tratamentoId: t?.id ?? null,
      semBaixa: t?.semBaixa ?? 0,
    };
  });
  return {
    regra: { profissionalId: enfermagemId, avisoFim },
    leitura: sinc[0] ? { em: sinc[0].executadaEm, resumo: sinc[0].resumo } : null,
    protocolos: prots,
    hoje: sessoesHoje,
    resumo: {
      hoje: sessoesHoje.length,
      atrasados: linhas.filter((l) => l.atrasado).length,
      aProgramar: linhas.filter((l) => l.aProgramar > 0).length,
      semBaixa: linhas.reduce((s, l) => s + l.semBaixa, 0),
      fim: linhas.filter((l) => l.fim && !l.fimAvisadoEm).length,
      emAndamento: linhas.length,
    },
    tratamentos: linhas,
    dia: diaNaClinica(agora),
  };
}

// ───────────── P3 · fim de tratamento ─────────────

/** Aviso de fim de tratamento (modelo de uso "fim_tratamento"), com aprovação por clique. */
export async function avisarFim(db: Db, ctx: { env: Env; fila: Fila; medx: MedxCliente | null }, u: Usuario, tratamentoId: string, ip?: string) {
  const [t] = await db.select().from(tratamentos).where(and(eq(tratamentos.id, tratamentoId), isNull(tratamentos.fimAvisadoEm)));
  if (!t || t.pacienteMedxId == null) throw new ErroAplicacao(404, "Tratamento não encontrado ou já avisado.");
  const [m] = await templatesProntos(db, "fim_tratamento");
  if (!m) throw new ErroAplicacao(409, "Cadastre e aprove um modelo de uso \"fim de tratamento\" (Reabordagem → Modelos).");
  const pac = await pacienteComTelefone(db, ctx.medx, t.pacienteMedxId, t.pacienteNome ?? "Paciente");
  const tel = pac ? melhorTelefone(pac.telefones) : null;
  if (!tel) throw new ErroAplicacao(409, "Paciente sem celular no MedX.");
  const conv = await conversaDoTelefone(db, { telefone: tel, nome: pac!.nomeSocial ?? pac!.nome, pacienteId: pac!.id, fila: "comercial" });
  const parametros = [primeiroNome(t.pacienteNome ?? "") || "tudo bem", t.procedimento ?? "o seu protocolo"].slice(0, Math.max(1, quantosParametros(m.corpo)));
  try {
    await enviarTemplate(db, ctx.fila, ctx.env, { conversaId: conv.id, template: m.nome, parametros, finalidade: "lembretes", usuarioId: u.id, ip });
  } catch (e) {
    if (e instanceof EnvioBloqueado) throw new ErroAplicacao(409, e.message);
    throw e;
  }
  await db.update(tratamentos).set({ fimAvisadoEm: new Date(), conversaId: conv.id, atualizadoEm: new Date() }).where(eq(tratamentos.id, t.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "aplicacao.aviso_fim", { entidade: "tratamento", entidadeId: t.id });
}

/** Procedimentos do MedX (para cadastrar os protocolos). */
export async function procedimentosDoMedx(medx: MedxCliente) {
  return (await medx.procedimentos()).filter((p) => !p.oculto).map((p) => ({ id: p.id, nome: p.nome ?? `#${p.id}`, sessoes: p.sessoes ?? null, precoBase: p.precoBase ?? null }));
}

