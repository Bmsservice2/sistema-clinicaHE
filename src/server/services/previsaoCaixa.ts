import { and, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { agendamentos, cobrancas, contasFixas, contasPagar, protocolos } from "../db/schema.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import type { ResumoFinanceiroGrupo } from "../connectors/medx/tipos.js";
import { diaNaClinica } from "../lib/datas.js";
import { agendaEnfermagem } from "./aplicacao.js";
import { mesSeguinte, vencimentoNoMes } from "./contasFixas.js";
import { perfilDoAgendamento } from "./lembretes.js";
import { lerRegra } from "./regras.js";
import { lerFotoMedx, type ParcelaItem } from "./visaoFinanceira.js";

/**
 * Previsão de caixa da clínica (centro "clínica") para os próximos 60 dias, dia a dia.
 * Entradas: o que o MedX tem a receber em aberto (parcelas de protocolos, faturas) e as consultas
 * já agendadas (valor da consulta menos o sinal já pago). Saídas: contas a pagar abertas
 * (as vencidas contam hoje) e as contas fixas dos meses que ainda não viraram conta.
 * Ponto de partida: o saldo em conta informado pela equipe (regra financeiro.saldo_atual).
 */

const DIA = 86400_000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const somaDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10);

/** A chave do grupo "dia" do resumo do MedX vira AAAA-MM-DD (aceita ISO ou dd/mm/aaaa). */
export function diaDaChave(chave: string | null | undefined): string | null {
  if (!chave) return null;
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(chave);
  if (iso) return iso[1]!;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(chave);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

export interface Lancamento {
  dia: string;
  tipo: "medx" | "consultas" | "contas" | "fixas";
  valor: number;
  /** Para o menu do dia/semana: o que é o lançamento (paciente, fornecedor…), a conta do painel e quantos itens o MedX somou. */
  id?: string;
  nome?: string;
  descricao?: string;
  contaId?: string;
  quantidade?: number;
}

/** Monta a série diária e os totais (pura). Vencidos (antes de hoje) entram hoje. */
export function montarSerie(hoje: string, dias: number, saldoInicial: number, itens: Lancamento[]) {
  const fim = somaDias(hoje, dias - 1);
  const porDia = new Map<string, { entradas: number; saidas: number; medx: number; consultas: number; contas: number; fixas: number }>();
  for (let i = 0; i < dias; i++) porDia.set(somaDias(hoje, i), { entradas: 0, saidas: 0, medx: 0, consultas: 0, contas: 0, fixas: 0 });
  for (const it of itens) {
    const dia = it.dia < hoje ? hoje : it.dia;
    if (dia > fim) continue;
    const x = porDia.get(dia)!;
    x[it.tipo] += it.valor;
    if (it.tipo === "medx" || it.tipo === "consultas") x.entradas += it.valor;
    else x.saidas += it.valor;
  }
  let saldo = saldoInicial;
  let menor = { dia: hoje, saldo: saldoInicial };
  const serie = [...porDia.entries()].map(([dia, x]) => {
    saldo += x.entradas - x.saidas;
    if (saldo < menor.saldo) menor = { dia, saldo };
    return { dia, entradas: r2(x.entradas), saidas: r2(x.saidas), medx: r2(x.medx), consultas: r2(x.consultas), contas: r2(x.contas), fixas: r2(x.fixas), saldo: r2(saldo) };
  });
  const ate = (n: number) => {
    const s = serie.slice(0, n);
    const entradas = s.reduce((a, d) => a + d.entradas, 0);
    const saidas = s.reduce((a, d) => a + d.saidas, 0);
    return { entradas: r2(entradas), saidas: r2(saidas), saldoFinal: s.length ? s[s.length - 1]!.saldo : r2(saldoInicial) };
  };
  return { serie, em30: ate(30), em60: ate(60), menorSaldo: { dia: menor.dia, saldo: r2(menor.saldo) } };
}

/**
 * Guarda por 2 minutos o que o MedX respondeu: a curva, a tabela e cada menu do dia/semana usam a mesma leitura
 * (os totais batem) e abrir um menu não espera a fila de consultas ao MedX.
 */
const memoMedx = new Map<string, { em: number; r: Promise<Awaited<ReturnType<typeof lerAReceberNoMedx>>> }>();
function aReceberNoMedx(medx: MedxCliente, hoje: string, fim: string) {
  const chave = `${hoje}|${fim}`;
  const m = memoMedx.get(chave);
  if (m && Date.now() - m.em < 120_000) return m.r;
  const r = lerAReceberNoMedx(medx, hoje, fim);
  for (const [k, v] of memoMedx) if (Date.now() - v.em >= 120_000) memoMedx.delete(k);
  memoMedx.set(chave, { em: Date.now(), r });
  r.catch(() => memoMedx.delete(chave));
  return r;
}

/** O que o MedX tem a receber em aberto, por dia (o resumo aceita no máximo 90 dias por consulta). */
async function lerAReceberNoMedx(medx: MedxCliente, hoje: string, fim: string) {
  const r = await medx.resumoFinanceiro({ vencimentoInicio: hoje, vencimentoFim: fim, natureza: "receber", situacao: "aberto", agruparPor: "dia" });
  const vencido = await medx
    .resumoFinanceiro({ vencimentoInicio: somaDias(hoje, -89), vencimentoFim: somaDias(hoje, -1), natureza: "receber", situacao: "aberto" })
    .then((x) => x.aReceber)
    .catch(() => null);
  const aPagarMedx = await medx
    .resumoFinanceiro({ vencimentoInicio: hoje, vencimentoFim: fim, natureza: "pagar", situacao: "aberto" })
    .then((x) => x.aPagar)
    .catch(() => null);
  const itens: Lancamento[] = ((r.grupos ?? []) as ResumoFinanceiroGrupo[])
    .map((g) => ({ dia: diaDaChave(g.chave ?? g.nome), valor: Math.abs(g.aReceber ?? 0), quantidade: g.quantidade as number | undefined }))
    .filter((g): g is { dia: string; valor: number; quantidade: number | undefined } => !!g.dia && g.valor > 0)
    .map((g) => ({ ...g, tipo: "medx" as const, id: `medx-${g.dia}` }));
  return { itens, vencido: vencido != null ? Math.abs(vencido) : null, aPagarMedx: aPagarMedx != null ? Math.abs(aPagarMedx) : null };
}

/** Consultas já agendadas (não aplicações): valor da consulta (ou do retorno) menos o sinal já pago. */
async function consultasAgendadas(db: Db, agora: Date, fim: string) {
  const [valorConsulta, valorRetorno, enfermagemId, prots] = await Promise.all([
    lerRegra(db, "consulta.valor"),
    lerRegra(db, "retorno.valor"),
    agendaEnfermagem(db),
    db.select({ id: protocolos.procedimentoId, tipos: protocolos.tiposAgenda }).from(protocolos).where(eq(protocolos.ativo, true)),
  ]);
  if (valorConsulta == null) return { itens: [] as Lancamento[], quantidade: 0, ate: null as string | null };
  const procs = new Set(prots.map((p) => p.id));
  const tipos = new Set(prots.flatMap((p) => p.tipos.map((t) => t.toLowerCase().trim())));
  const ags = await db
    .select({
      medxId: agendamentos.medxId,
      inicio: agendamentos.inicio,
      status: agendamentos.status,
      statusNome: agendamentos.statusNome,
      tipoNome: agendamentos.tipoNome,
      profissionalId: agendamentos.profissionalId,
      profissional: agendamentos.profissional,
      procedimentoId: agendamentos.procedimentoId,
      paciente: agendamentos.pacienteMedxId,
      pacienteNome: agendamentos.pacienteNome,
    })
    .from(agendamentos)
    .where(and(gte(agendamentos.inicio, agora), lt(agendamentos.inicio, new Date(`${somaDias(fim, 1)}T00:00:00-03:00`))));
  const validos = ags.filter(
    (a) =>
      a.paciente != null &&
      !/cancel|desmarc|falt|bloque/i.test(a.statusNome ?? "") &&
      !(enfermagemId != null && a.profissionalId === enfermagemId) &&
      !(a.procedimentoId != null && procs.has(a.procedimentoId)) &&
      !(a.tipoNome && tipos.has(a.tipoNome.toLowerCase().trim())),
  );
  const ids = validos.map((a) => a.medxId);
  const sinais = ids.length
    ? await db
        .select({ ag: cobrancas.agendamentoMedxId, valor: sql<string>`sum(${cobrancas.valor})` })
        .from(cobrancas)
        .where(and(inArray(cobrancas.agendamentoMedxId, ids), eq(cobrancas.status, "paga")))
        .groupBy(cobrancas.agendamentoMedxId)
    : [];
  const pago = new Map(sinais.map((s) => [s.ag, Number(s.valor)]));
  const itens: Lancamento[] = validos
    .map((a) => {
      const base = perfilDoAgendamento({ status: a.status, tipoNome: a.tipoNome }) === "casa" ? (valorRetorno ?? valorConsulta) : valorConsulta;
      const sinal = pago.get(a.medxId) ?? 0;
      return {
        dia: diaNaClinica(a.inicio),
        tipo: "consultas" as const,
        valor: Math.max(0, base - sinal),
        id: `ag${a.medxId}`,
        nome: a.pacienteNome?.trim() || `Paciente ${a.paciente}`,
        descricao: [a.tipoNome, a.profissional, sinal ? `sinal pago ${sinal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` : null].filter(Boolean).join(" · ") || undefined,
      };
    })
    .filter((i) => i.valor > 0);
  const ultimo = ags.reduce<Date | null>((m, a) => (!m || a.inicio > m ? a.inicio : m), null);
  return { itens, quantidade: itens.length, ate: ultimo ? diaNaClinica(ultimo) : null };
}

/** Junta tudo o que entra e sai nos próximos dias, com o que é cada lançamento (a curva, a tabela e os menus usam a mesma lista). */
async function lancamentosDoCaixa(db: Db, medx: MedxCliente | null, agora: Date, dias: number) {
  const hoje = diaNaClinica(agora);
  const fim = somaDias(hoje, dias - 1);
  const avisos: string[] = [];

  // Saídas: contas a pagar abertas da clínica (vencidas contam hoje; sem vencimento ficam de fora).
  const abertas = await db
    .select({ id: contasPagar.id, dia: contasPagar.vencimento, valor: contasPagar.valor, fornecedor: contasPagar.fornecedor, descricao: contasPagar.descricao, numeroDocumento: contasPagar.numeroDocumento })
    .from(contasPagar)
    .where(and(inArray(contasPagar.status, ["a_pagar", "aprovada"]), eq(contasPagar.centro, "clinica"), lte(contasPagar.vencimento, fim)));
  const semValor = abertas.filter((c) => c.valor == null).length;
  if (semValor) avisos.push(`${semValor} conta(s) a pagar sem valor ficaram de fora.`);
  const itens: Lancamento[] = abertas
    .filter((c) => c.valor != null && c.dia)
    .map((c) => ({
      dia: String(c.dia),
      tipo: "contas",
      valor: Number(c.valor),
      id: `c${c.id}`,
      nome: c.fornecedor,
      descricao: [c.numeroDocumento && `NF ${c.numeroDocumento}`, c.descricao].filter(Boolean).join(" · ") || undefined,
      contaId: c.id,
    }));

  // Contas fixas dos meses que ainda não viraram conta (mês atual, seguinte e o outro, dentro do horizonte).
  const fixas = await db.select().from(contasFixas).where(and(eq(contasFixas.ativa, true), eq(contasFixas.centro, "clinica")));
  const geradas = new Set(
    (await db.select({ f: contasPagar.fixaId, m: contasPagar.competencia }).from(contasPagar).where(sql`${contasPagar.fixaId} is not null`)).map((g) => `${g.f}|${g.m}`),
  );
  const meses = [hoje.slice(0, 7)];
  while (meses.length < 4) meses.push(mesSeguinte(meses[meses.length - 1]!));
  for (const f of fixas) {
    if (f.valor == null) continue;
    for (const m of meses) {
      const dia = vencimentoNoMes(m, f.diaVencimento);
      if (dia < hoje || dia > fim || geradas.has(`${f.id}|${m}`)) continue;
      itens.push({ dia, tipo: "fixas", valor: Number(f.valor), id: `f${f.id}-${m}`, nome: f.fornecedor, descricao: [f.descricao, f.valorVariavel ? "valor estimado" : null].filter(Boolean).join(" · ") || undefined });
    }
  }

  // Entradas: MedX a receber em aberto e consultas agendadas.
  let medxInfo: { vencido: number | null; aPagarMedx: number | null } = { vencido: null, aPagarMedx: null };
  if (medx) {
    try {
      const r = await aReceberNoMedx(medx, hoje, fim);
      itens.push(...r.itens);
      medxInfo = { vencido: r.vencido, aPagarMedx: r.aPagarMedx };
    } catch (e) {
      avisos.push(`Não deu para ler o a receber do MedX agora (${e instanceof Error ? e.message.slice(0, 120) : "erro"}).`);
    }
  } else avisos.push("MedX não configurado: as parcelas a receber ficaram de fora.");
  const consultas = await consultasAgendadas(db, agora, fim);
  itens.push(...consultas.itens);
  if (consultas.ate && consultas.ate < fim) avisos.push(`A agenda conhecida vai até ${consultas.ate.split("-").reverse().join("/")}: consultas marcadas depois ainda não entram.`);

  const saldoAtual = await lerRegra(db, "financeiro.saldo_atual");
  if (!saldoAtual) avisos.push("Informe o saldo em conta para ver o saldo previsto; sem ele a previsão parte de zero.");
  return { hoje, fim, itens, avisos, saldoAtual, consultas, medxInfo };
}

export async function previsaoCaixa(db: Db, medx: MedxCliente | null, agora = new Date(), dias = 60) {
  const { hoje, itens, avisos, saldoAtual, consultas, medxInfo } = await lancamentosDoCaixa(db, medx, agora, dias);
  const r = montarSerie(hoje, dias, saldoAtual?.valor ?? 0, itens);
  return {
    hoje,
    dias,
    saldoAtual,
    ...r,
    consultasAgendadas: consultas.quantidade,
    medx: { conectado: !!medx, aReceberVencido: medxInfo.vencido, aPagarEmAberto: medxInfo.aPagarMedx },
    avisos,
  };
}

// ───────────── menu do dia / da semana: o que entra e o que sai ─────────────

export interface LinhaCaixa {
  id: string;
  /** O dia em que conta na previsão (as vencidas contam hoje) e, se for outro, o vencimento original. */
  data: string;
  vencimento?: string;
  nome: string;
  descricao?: string;
  contaId?: string;
  valor: number;
}
export const GRUPOS_CAIXA = ["medx", "consultas", "contas", "fixas"] as const;

/**
 * O que forma um dia ou uma semana da previsão (pura, testada): os mesmos lançamentos da curva e da tabela, então
 * cada subtotal bate com a coluna da tabela e o saldo no fim bate com a linha. No MedX, a previsão usa o total do
 * dia lido agora; quando as parcelas da foto daquele dia somam o mesmo valor, o menu mostra cada parcela.
 */
export function montarDetalheCaixa(e: { hoje: string; dias: number; saldoInicial: number; itens: Lancamento[]; parcelas: ParcelaItem[] | undefined; de: string; ate: string }) {
  const { hoje } = e;
  const fim = somaDias(hoje, e.dias - 1);
  const de = e.de < hoje ? hoje : e.de;
  const ate = e.ate > fim ? fim : e.ate;
  const serie = montarSerie(hoje, e.dias, e.saldoInicial, e.itens).serie;
  const grupos: Record<(typeof GRUPOS_CAIXA)[number], LinhaCaixa[]> = { medx: [], consultas: [], contas: [], fixas: [] };
  let semLista = false;
  for (const it of e.itens) {
    const dia = it.dia < hoje ? hoje : it.dia;
    if (dia < de || dia > ate) continue;
    const base = { data: dia, vencimento: it.dia !== dia ? it.dia : undefined };
    if (it.tipo === "medx") {
      if (!e.parcelas) semLista = true;
      const doDia = (e.parcelas ?? []).filter((p) => p.vencimento === it.dia);
      const soma = r2(doDia.reduce((s, p) => s + p.valor, 0));
      if (doDia.length && Math.abs(soma - r2(it.valor)) < 0.005)
        grupos.medx.push(...doDia.map((p) => ({ ...base, id: `m${p.id}`, nome: p.paciente, descricao: p.descricao || undefined, valor: p.valor })));
      else
        grupos.medx.push({
          ...base,
          id: it.id ?? `medx-${it.dia}`,
          nome: "Parcelas a receber no MedX",
          descricao: it.quantidade ? `${it.quantidade} parcela(s) em aberto neste dia, somadas pelo MedX` : "total do dia, somado pelo MedX",
          valor: r2(it.valor),
        });
      continue;
    }
    grupos[it.tipo].push({ ...base, id: it.id ?? `${it.tipo}-${it.dia}-${grupos[it.tipo].length}`, nome: it.nome ?? "—", descricao: it.descricao, contaId: it.contaId, valor: r2(it.valor) });
  }
  for (const g of GRUPOS_CAIXA) grupos[g].sort((a, b) => a.data.localeCompare(b.data) || b.valor - a.valor);
  const total = (g: (typeof GRUPOS_CAIXA)[number]) => r2(grupos[g].reduce((s, l) => s + l.valor, 0));
  const totais = { medx: total("medx"), consultas: total("consultas"), contas: total("contas"), fixas: total("fixas") };
  const iDe = serie.findIndex((d) => d.dia === de);
  const iAte = serie.findIndex((d) => d.dia === ate);
  return {
    de,
    ate,
    semLista,
    grupos,
    totais,
    entradas: r2(totais.medx + totais.consultas),
    saidas: r2(totais.contas + totais.fixas),
    saldoAntes: iDe > 0 ? serie[iDe - 1]!.saldo : r2(e.saldoInicial),
    saldoFim: iAte >= 0 ? serie[iAte]!.saldo : r2(e.saldoInicial),
  };
}

/** Rota GET /api/financeiro/previsao/detalhe: o que entra e sai num dia ou numa semana da previsão. */
export async function detalheCaixa(db: Db, medx: MedxCliente | null, q: { de: string; ate: string }, agora = new Date(), dias = 60) {
  const [l, foto] = await Promise.all([lancamentosDoCaixa(db, medx, agora, dias), lerFotoMedx(db)]);
  return {
    hoje: l.hoje,
    saldoInformado: !!l.saldoAtual,
    ...montarDetalheCaixa({ hoje: l.hoje, dias, saldoInicial: l.saldoAtual?.valor ?? 0, itens: l.itens, parcelas: foto ? foto.parcelasAbertas : [], de: q.de, ate: q.ate }),
  };
}
