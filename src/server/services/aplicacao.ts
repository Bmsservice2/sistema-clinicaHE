import { and, asc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { agendamentos, protocolos, rascunhos, sincronizacoes, tratamentos, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import { MedxErro, type MedxCliente } from "../connectors/medx/cliente.js";
import type { EscritaMedx } from "../connectors/medx/escrita.js";
import type { FaturaResumo } from "../connectors/medx/tipos.js";
import { diaNaClinica, inicioDoDia } from "../lib/datas.js";
import { proximoDiaUtil } from "../lib/feriados.js";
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
  agenda: { inicio: Date; status: number; medxId?: number; profissionalId?: number | null }[],
  agora: Date,
) {
  const feitas = agenda.filter((a) => COMPARECEU.includes(a.status)).sort((a, b) => b.inicio.getTime() - a.inicio.getTime());
  const futuras = agenda.filter((a) => a.status !== 0 && !COMPARECEU.includes(a.status) && a.status !== 3 && a.inicio > agora).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const feitasTotal = Math.max(t.sessoesRealizadas, feitas.length);
  const restantes = Math.max(0, t.sessoes - feitasTotal);
  const ultima = feitas[0]?.inicio ?? null;
  const proximaEsperada = restantes > 0 ? new Date((ultima ?? t.data).getTime() + (ultima ? intervaloDias : 0) * DIA) : null;
  const aProgramar = Math.max(0, restantes - futuras.length);
  // Faltou na última sessão marcada e ainda não há outra: precisa remarcar.
  const falta = agenda
    .filter((a) => a.status === 3 && a.inicio <= agora && (!ultima || a.inicio > ultima))
    .sort((a, b) => b.inicio.getTime() - a.inicio.getTime())[0];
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
    faltouEm: falta && futuras.length === 0 && restantes > 0 ? falta.inicio : null,
    sessoesFuturas: futuras.map((f) => ({ medxId: f.medxId ?? null, inicio: f.inicio, profissionalId: f.profissionalId ?? null })),
  };
}

type AgendaItem = { medxId: number; pacienteMedxId: number | null; procedimentoId: number | null; tipoNome: string | null; profissionalId: number | null; inicio: Date; status: number };
type TratamentoBase = { id: string; pacienteMedxId: number | null; procedimentoId: number; data: Date; sessoes: number };

/**
 * Distribui os agendamentos entre os tratamentos do paciente (pura). Agendamento que serve a
 * mais de um tratamento (mesmo tipo de agenda, agenda da enfermagem ou o mesmo procedimento)
 * vai para o tratamento mais antigo que ainda tem sessão a fazer — nunca é contado duas
 * vezes — e os tratamentos envolvidos ficam marcados como "ambíguos" para a equipe conferir.
 */
export function distribuirSessoes(
  ts: TratamentoBase[],
  agenda: AgendaItem[],
  protocolosPorProc: Map<number, { procedimentoId: number; tiposAgenda: string[] }>,
  enfermagemId: number | null,
) {
  const porTratamento = new Map<string, AgendaItem[]>(ts.map((t) => [t.id, []]));
  const ambiguos = new Set<string>();
  const ordenados = [...ts].sort((a, b) => a.data.getTime() - b.data.getTime());
  for (const a of [...agenda].sort((x, y) => x.inicio.getTime() - y.inicio.getTime())) {
    if (a.status === 0) continue;
    const cand = ordenados.filter((t) => {
      const p = protocolosPorProc.get(t.procedimentoId);
      return !!p && a.pacienteMedxId === t.pacienteMedxId && a.inicio.getTime() >= t.data.getTime() - DIA && ehSessaoDoProtocolo(a, p, { enfermagemId, unicoTratamento: true });
    });
    if (!cand.length) continue;
    if (cand.length > 1) for (const t of cand) ambiguos.add(t.id);
    const ocupado = (t: TratamentoBase) => porTratamento.get(t.id)!.filter((x) => x.status !== 3).length;
    const escolhido = cand.find((t) => ocupado(t) < t.sessoes) ?? cand[0]!;
    porTratamento.get(escolhido.id)!.push(a);
  }
  return { porTratamento, ambiguos };
}

/** Datas das sessões em dias úteis (pura): cada uma no intervalo, adiada para o próximo dia útil se cair em folga. */
export function datasUteis(primeira: Date, intervaloDias: number, quantidade: number, o: { sabado: boolean; extras: string[] }) {
  return datasDasSessoes(primeira, intervaloDias, quantidade).map((d) => proximoDiaUtil(d, o));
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

/** O que a leitura dos tratamentos guarda entre uma vez e outra. */
type EstadoLeitura = { ate?: string; protocolos?: string; lidas?: number[] };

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
  const guardado = (sinc?.valor ?? {}) as EstadoLeitura;
  // Lista de protocolos mudou (ex.: cadastro em lote): as vendas antigas desses protocolos também
  // precisam ser achadas, então a janela toda é lida de novo, do zero.
  const chaveProtocolos = prots.map((p) => p.procedimentoId).sort((a, b) => a - b).join(",");
  const mesmosProtocolos = guardado.protocolos === chaveProtocolos;
  const ultima = mesmosProtocolos ? guardado.ate : undefined;
  // Faturas cujos itens já foram lidos (com esta lista de protocolos): a leitura interrompida continua daqui.
  const lidas = new Set(mesmosProtocolos ? (guardado.lidas ?? []) : []);
  // Primeira leitura: a janela toda; depois, só os últimos dias (com folga) + as em andamento.
  const inicio = ultima ? new Date(new Date(ultima).getTime() - 3 * DIA) : new Date(agora.getTime() - janela * DIA);
  const guardar = (valor: EstadoLeitura, resumo?: string) =>
    db
      .insert(sincronizacoes)
      .values({ chave: "aplicacao.tratamentos", valor, ...(resumo ? { executadaEm: new Date(), ok: true, resumo } : {}) })
      .onConflictDoUpdate({ target: sincronizacoes.chave, set: { valor, ...(resumo ? { executadaEm: new Date(), ok: true, resumo } : {}) } });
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

  const andamento_ = new Set(emAndamento.map((x) => x.id));
  let gravados = 0;
  let semFatura = 0;
  let puladas = 0;
  let desdeGuardar = 0;
  for (const faturaId of ids) {
    const f = resumo.get(faturaId);
    // Já lida e sem tratamento em andamento: os itens de uma fatura não mudam.
    if (lidas.has(faturaId) && !andamento_.has(faturaId)) {
      puladas++;
      continue;
    }
    if (++desdeGuardar >= 25) {
      desdeGuardar = 0;
      await guardar({ ...guardado, protocolos: chaveProtocolos, ate: ultima, lidas: [...lidas] });
    }
    // Fatura que o MedX não tem mais (apagada ou de demonstração): pula, sem parar a leitura das outras.
    const itens = await medx.itensFatura(faturaId).catch((e) => {
      if (e instanceof MedxErro && e.status === 404) {
        semFatura++;
        return null;
      }
      throw e;
    });
    if (!itens) continue;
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
    lidas.add(faturaId);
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
      const agenda = await medx.agendaDoPaciente(p.pacienteMedxId, { inicio: isoBrasilia(ini), fim: isoBrasilia(fimJ) }).catch((e) => {
        if (e instanceof MedxErro && e.status === 404) return null; // paciente que o MedX não tem
        throw e;
      });
      if (!agenda) break;
      for (const a of agenda) {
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
  const texto = `${faturas.length} faturas lidas · ${gravados} tratamentos atualizados · ${lidosAgenda} agendamentos dos pacientes em tratamento${concluidos ? ` · ${concluidos} concluídos pela agenda` : ""}${semFatura ? ` · ${semFatura} faturas não encontradas no MedX (puladas)` : ""}${puladas ? ` · ${puladas} já lidas antes` : ""}`;
  // Guarda só as faturas que ainda estão na janela (a lista não cresce sem fim).
  const naJanela = new Set(faturas.map((f) => f.id));
  await guardar({ protocolos: chaveProtocolos, ate: agora.toISOString(), lidas: [...lidas].filter((id) => naJanela.has(id) || andamento_.has(id)) }, texto);
  return { faturas: faturas.length, tratamentos: gravados };
}

// ───────────── P1 · programação das sessões ─────────────

/** Cria as sessões que faltam na agenda da enfermagem do MedX, ligadas ao procedimento. */
export async function programarSessoes(
  db: Db,
  ctx: { escrita: EscritaMedx | null },
  u: Usuario,
  tratamentoId: string,
  d: { primeira: string; profissionalId?: number | null; quantidade?: number | null; intervaloDias?: number | null; datas?: string[] | null },
  ip?: string,
) {
  if (!ctx.escrita) throw new ErroAplicacao(503, "Configure o MedX para programar as sessões.");
  const [t] = await db.select().from(tratamentos).where(eq(tratamentos.id, tratamentoId));
  if (!t || t.pacienteMedxId == null) throw new ErroAplicacao(404, "Tratamento não encontrado.");
  const [p] = await db.select().from(protocolos).where(eq(protocolos.procedimentoId, t.procedimentoId));
  if (!p) throw new ErroAplicacao(409, "Cadastre o intervalo deste protocolo antes de programar.");
  const profissionalId = d.profissionalId ?? (await agendaEnfermagem(db));
  if (!profissionalId) throw new ErroAplicacao(400, "Escolha a agenda da enfermagem (regra aplicacao.profissional_id): nenhuma agenda do MedX com \"enfermagem\" no nome.");
  const agenda = await agendaDoTratamento(db, t);
  const a = andamento(t, p.intervaloDias, agenda, new Date());
  const qtd = Math.min(a.aProgramar, d.quantidade ?? a.aProgramar);
  if (qtd <= 0) throw new ErroAplicacao(409, "Todas as sessões restantes já estão na agenda.");
  const intervalo = d.intervaloDias ?? p.intervaloDias;
  const ator: Ator = { tipo: "usuario", usuarioId: u.id, ip };
  const criadas: { inicio: Date; agendamentoId: number | null }[] = [];
  let numero = a.feitas + a.programadas;
  // Datas conferidas na tela (horário livre) ou, sem elas, no intervalo pulando folgas.
  const datas = d.datas?.length
    ? d.datas.slice(0, qtd).map((x) => new Date(x))
    : datasUteis(new Date(d.primeira), intervalo, qtd, { sabado: await lerRegra(db, "aplicacao.atende_sabado"), extras: await lerRegra(db, "agenda.feriados_extra") }).map((x) => x.data);
  for (const inicio of datas) {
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

/** Agenda do paciente que é sessão do tratamento (distribuída entre os tratamentos dele). */
async function agendaDoTratamento(db: Db, t: { id: string; pacienteMedxId: number | null; procedimentoId: number; data: Date; sessoes: number }) {
  if (t.pacienteMedxId == null) return [];
  const [prots, enfermagemId, ativos, ag] = await Promise.all([
    db.select().from(protocolos),
    agendaEnfermagem(db),
    db.select().from(tratamentos).where(and(eq(tratamentos.pacienteMedxId, t.pacienteMedxId), eq(tratamentos.situacao, "em_andamento"))),
    db.select().from(agendamentos).where(eq(agendamentos.pacienteMedxId, t.pacienteMedxId)),
  ]);
  const lista = ativos.some((x) => x.id === t.id) ? ativos : [...ativos, t];
  const { porTratamento } = distribuirSessoes(lista, ag, new Map(prots.map((p) => [p.procedimentoId, p])), enfermagemId);
  return porTratamento.get(t.id) ?? [];
}

/**
 * Sugestão das sessões antes de gravar: datas no intervalo em dias úteis e, com o MedX, se o
 * horário está livre na agenda da enfermagem — se não estiver, o horário livre mais perto
 * (no mesmo dia ou nos próximos dias úteis).
 */
export async function sugerirSessoes(
  db: Db,
  medx: MedxCliente | null,
  tratamentoId: string,
  d: { primeira: string; quantidade?: number | null; intervaloDias?: number | null; profissionalId?: number | null },
) {
  const [t] = await db.select().from(tratamentos).where(eq(tratamentos.id, tratamentoId));
  if (!t) throw new ErroAplicacao(404, "Tratamento não encontrado.");
  const [p] = await db.select().from(protocolos).where(eq(protocolos.procedimentoId, t.procedimentoId));
  if (!p) throw new ErroAplicacao(409, "Cadastre o intervalo deste protocolo antes de programar.");
  const a = andamento(t, p.intervaloDias, await agendaDoTratamento(db, t), new Date());
  const qtd = Math.min(a.aProgramar, d.quantidade ?? a.aProgramar);
  const folga = { sabado: await lerRegra(db, "aplicacao.atende_sabado"), extras: await lerRegra(db, "agenda.feriados_extra") };
  const profissionalId = d.profissionalId ?? (await agendaEnfermagem(db));
  const datas = datasUteis(new Date(d.primeira), d.intervaloDias ?? p.intervaloDias, qtd, folga);
  const out = [];
  for (const [i, x] of datas.entries()) {
    const item: { numero: number; desejado: string; pulouDias: number; situacao: "livre" | "ocupado" | "sem_conferencia"; sugerido: string | null } = {
      numero: a.feitas + a.programadas + i + 1,
      desejado: x.data.toISOString(),
      pulouDias: x.pulou,
      situacao: "sem_conferencia",
      sugerido: x.data.toISOString(),
    };
    if (medx && profissionalId) {
      try {
        // Procura no dia e, se não houver vaga, nos próximos dias úteis (janela de até 7 dias).
        const ini = inicioDoDia(x.data);
        const r = await medx.disponibilidade({ profissionalId, inicio: isoBrasilia(ini), fim: isoBrasilia(new Date(ini.getTime() + 7 * DIA)), duracaoMinutos: p.duracaoMinutos });
        const livres = r.horarios.map((h) => new Date(h.inicio)).filter((h) => proximoDiaUtil(h, folga).pulou === 0);
        if (livres.some((h) => h.getTime() === x.data.getTime())) item.situacao = "livre";
        else {
          item.situacao = "ocupado";
          const mesmoDia = livres.filter((h) => diaNaClinica(h) === diaNaClinica(x.data));
          const alvo = (mesmoDia.length ? mesmoDia : livres.filter((h) => h > x.data)).sort((m, n) => Math.abs(m.getTime() - x.data.getTime()) - Math.abs(n.getTime() - x.data.getTime()))[0];
          item.sugerido = alvo ? alvo.toISOString() : null;
        }
      } catch {
        item.situacao = "sem_conferencia";
      }
    }
    out.push(item);
  }
  return { profissionalId, sessoes: out };
}

/** Mensagem pronta (rascunho) na conversa de quem faltou à sessão: sai só com o clique da atendente. */
export async function avisoDeFalta(db: Db, medx: MedxCliente | null, u: Usuario, tratamentoId: string) {
  const [t] = await db.select().from(tratamentos).where(eq(tratamentos.id, tratamentoId));
  if (!t || t.pacienteMedxId == null) throw new ErroAplicacao(404, "Tratamento não encontrado.");
  const [p] = await db.select().from(protocolos).where(eq(protocolos.procedimentoId, t.procedimentoId));
  const a = andamento(t, p?.intervaloDias ?? 7, await agendaDoTratamento(db, t), new Date());
  if (!a.faltouEm) throw new ErroAplicacao(409, "Não há falta recente sem sessão remarcada.");
  const pac = await pacienteComTelefone(db, medx, t.pacienteMedxId, t.pacienteNome ?? "Paciente");
  const tel = pac ? melhorTelefone(pac.telefones) : null;
  if (!tel) throw new ErroAplicacao(409, "Paciente sem celular no MedX.");
  const conv = await conversaDoTelefone(db, { telefone: tel, nome: pac!.nomeSocial ?? pac!.nome, pacienteId: pac!.id, fila: "recepcao" });
  const dia = a.faltouEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
  await db.update(rascunhos).set({ status: "substituido" }).where(and(eq(rascunhos.conversaId, conv.id), eq(rascunhos.status, "pendente")));
  await db.insert(rascunhos).values({
    conversaId: conv.id,
    modelo: "painel",
    textoIa: `Oi, ${primeiroNome(t.pacienteNome ?? "")}! Sentimos sua falta na sessão de ${t.procedimento ?? "aplicação"} do dia ${dia}. Para não atrasar o seu tratamento, quer que a gente remarque? Me diga o melhor dia e horário.`,
    baseUsada: { trechos: ["regra:aplicacao"], encaminharDrJoao: false },
  });
  await db.update(tratamentos).set({ conversaId: conv.id }).where(eq(tratamentos.id, t.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "aplicacao.aviso_falta", { entidade: "tratamento", entidadeId: t.id });
  return { conversaId: conv.id };
}

/**
 * Agenda da enfermagem: a regra aplicacao.profissional_id, ou — vazia — a agenda do MedX cujo
 * nome tem "enfermagem" com mais agendamentos (na clínica: "*ENFERMAGEM HE").
 */
export async function agendaEnfermagem(db: Db): Promise<number | null> {
  const regra = await lerRegra(db, "aplicacao.profissional_id");
  if (regra != null) return regra;
  const [r] = await db
    .select({ id: agendamentos.profissionalId, n: sql<number>`count(*)::int` })
    .from(agendamentos)
    .where(sql`${agendamentos.profissional} ilike '%enfermagem%' and ${agendamentos.profissionalId} is not null`)
    .groupBy(agendamentos.profissionalId)
    .orderBy(sql`count(*) desc`)
    .limit(1);
  return r?.id ?? null;
}

/**
 * Sugestão de protocolo pelo nome do procedimento (pura). Intervalos do levantamento com a clínica
 * (sessão de 20/10): vitamina D 30 dias, B12 e testosterona 15, tirzepatida semanal, soro ~1 h. Nº de
 * sessões é padrão até o Dr. João definir; a equipe ajusta antes de salvar.
 * Pacotes vendidos com o número no nome: "(8 SEMANAS)" semanal = 8 sessões a cada 7 dias, quinzenal =
 * 4 a cada 14; "5 APLICAÇÕES" = 5 sessões. `tipoAgenda` é o tipo de agendamento do MedX que costuma ser
 * a sessão (sem ele o painel não conta as sessões marcadas).
 */
export function sugestaoDeProtocolo(nome: string): { sessoes: number; intervaloDias: number; duracaoMinutos: number; tipoAgenda: string | null } | null {
  const n = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // Pacotes com o número de semanas ou de aplicações no nome.
  const semanas = /(\d{1,2})\s*semanas?\b/.exec(n);
  if (semanas && /quinzena/.test(n)) return { sessoes: Math.max(1, Math.round(Number(semanas[1]) / 2)), intervaloDias: 14, duracaoMinutos: 15, tipoAgenda: "Injetável" };
  if (semanas && /semana/.test(n.replace(semanas[0], ""))) return { sessoes: Number(semanas[1]), intervaloDias: 7, duracaoMinutos: 15, tipoAgenda: "Injetável" };
  const aplicacoes = /(\d{1,2})\s*aplicac/.exec(n);
  if (aplicacoes) return { sessoes: Number(aplicacoes[1]), intervaloDias: 7, duracaoMinutos: 15, tipoAgenda: "Injetável" };
  // Implante primeiro: "IMPLANTE TESTO 75 MG" é implante, não injetável de testosterona.
  if (/implante/.test(n)) return { sessoes: 1, intervaloDias: 180, duracaoMinutos: 30, tipoAgenda: "Implante Hormonal" };
  if (/vitamina\s*d\b|\bvit\.?\s*d\b/.test(n)) return { sessoes: 6, intervaloDias: 30, duracaoMinutos: 15, tipoAgenda: "Injetável" };
  if (/metilcobalamina|\bb12\b/.test(n)) return { sessoes: 6, intervaloDias: 15, duracaoMinutos: 15, tipoAgenda: "Injetável" };
  if (/testo|cipionato|ciprionato|enantato|nandrolona/.test(n)) return { sessoes: 6, intervaloDias: 15, duracaoMinutos: 15, tipoAgenda: "Injetável" };
  if (/tirzepatida|tirzerpatida|semaglutida|semaglutina/.test(n)) return { sessoes: 4, intervaloDias: 7, duracaoMinutos: 15, tipoAgenda: "Injetável" };
  if (/soro|chronic|endovenos/.test(n)) return { sessoes: 10, intervaloDias: 7, duracaoMinutos: 60, tipoAgenda: "Soroterapia" };
  return null;
}

// ───────────── P2 · fila da enfermagem ─────────────

export async function filaEnfermagem(db: Db, agora = new Date()) {
  const [prots, enfermagemId, avisoFim, sinc] = await Promise.all([
    db.select().from(protocolos),
    agendaEnfermagem(db),
    lerRegra(db, "aplicacao.aviso_fim_restantes"),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "aplicacao.tratamentos")),
  ]);
  const porProc = new Map(prots.map((p) => [p.procedimentoId, p]));
  const procs = prots.map((p) => p.procedimentoId);
  const tiposTodos = [...new Set(prots.filter((p) => p.ativo).flatMap((p) => p.tiposAgenda.map((t) => t.toLowerCase())))];
  const ts = await db.select().from(tratamentos).where(eq(tratamentos.situacao, "em_andamento")).orderBy(asc(tratamentos.data));
  // Agenda de todos os tratamentos de uma vez.
  const pacs = [...new Set(ts.map((t) => t.pacienteMedxId).filter((x): x is number => x != null))];
  const ag = pacs.length ? await db.select().from(agendamentos).where(inArray(agendamentos.pacienteMedxId, pacs)) : [];
  const { porTratamento, ambiguos } = distribuirSessoes(ts, ag, porProc, enfermagemId);
  const tratamentoDoAgendamento = new Map<number, string>();
  for (const [id, lista] of porTratamento) for (const a of lista) tratamentoDoAgendamento.set(a.medxId, id);
  const linhas = ts.map((t) => {
    const p = porProc.get(t.procedimentoId);
    const agenda = porTratamento.get(t.id) ?? [];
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
      ambiguo: ambiguos.has(t.id),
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
    const tid = tratamentoDoAgendamento.get(h.medxId);
    const t = tid ? linhas.find((l) => l.id === tid) : undefined;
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
    // Sem executadaEm = a primeira leitura ainda está em andamento (só o progresso foi guardado).
    leitura: sinc[0]?.executadaEm ? { em: sinc[0].executadaEm, resumo: sinc[0].resumo } : null,
    protocolos: prots,
    hoje: sessoesHoje,
    resumo: {
      hoje: sessoesHoje.length,
      atrasados: linhas.filter((l) => l.atrasado).length,
      faltas: linhas.filter((l) => l.faltouEm).length,
      ambiguos: linhas.filter((l) => l.ambiguo).length,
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

