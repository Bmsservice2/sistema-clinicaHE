import { and, eq, inArray, isNotNull, ne, or, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { contasFixas, contasPagar, sincronizacoes } from "../db/schema.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import type { FaturaResumo, ItemFatura, Lancamento } from "../connectors/medx/tipos.js";
import { diaNaClinica } from "../lib/datas.js";
import { CATEGORIAS, categoriaDoSubgrupo, ehCategoria, type Categoria } from "./categorias.js";
import { lerRegra } from "./regras.js";

/**
 * Visão geral do Financeiro (para o dono da clínica): quanto entrou, quanto saiu, o resultado mês a mês,
 * para onde foi e de onde veio o dinheiro, quem deve e quem mais paga.
 *
 * Duas fontes, sem contar nada duas vezes:
 *  - MedX (lido por uma rotina e guardado pronto em sincronizacoes "financeiro.visao"): recebimentos pela
 *    data do pagamento, despesas pagas, contas a receber em aberto, faturas (profissional) e itens (procedimento).
 *  - Painel: contas pagas aqui que ainda não foram lançadas no MedX (as lançadas já estão nas despesas do MedX)
 *    e todas as contas da sócia (que nunca vão para o MedX da clínica).
 */

const DIA = 86400_000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const somaDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10);
const mesDe = (dia: string) => dia.slice(0, 7);
export function mesAnterior(mes: string, n = 1) {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(a, m - 1 - n, 1));
  return d.toISOString().slice(0, 7);
}
const diasNoMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
};
const somar = (o: Record<string, number>, k: string, v: number) => (o[k] = r2((o[k] ?? 0) + v));

/** Janelas de no máximo 89 dias entre ini e fim (inclusive): a API do MedX recusa períodos maiores. */
export function janelas(ini: string, fim: string, tam = 89) {
  const out: [string, string][] = [];
  let a = ini;
  while (a <= fim) {
    const b = somaDias(a, tam - 1) < fim ? somaDias(a, tam - 1) : fim;
    out.push([a, b]);
    a = somaDias(b, 1);
  }
  return out;
}

export interface FotoMedx {
  geradoEm: string;
  hoje: string;
  /** Recebimentos (valor pago) por dia do pagamento. */
  receitasDia: Record<string, number>;
  /** Por mês: por conta corrente (por onde entrou) e por tipo de receita (subgrupo do plano de contas). */
  receitasMesConta: Record<string, Record<string, number>>;
  receitasMesTipo: Record<string, Record<string, number>>;
  /** Pacientes diferentes que pagaram, e quantos pagamentos, em cada mês. */
  pacientesMes: Record<string, number>;
  pagamentosMes: Record<string, number>;
  /** Quem mais pagou nos últimos 12 meses. */
  ranking: { id: number; nome: string; total: number; pagamentos: number; ultimo: string }[];
  /** Despesas pagas no MedX: por dia e por mês × categoria do painel. */
  despesasDia: Record<string, number>;
  despesasMesCat: Record<string, Record<string, number>>;
  aReceber: {
    totalVencido: number;
    aVencer30: number;
    faixas: { faixa: string; valor: number; pacientes: number }[];
    devedores: { id: number | null; chave?: string; nome: string; valor: number; parcelas: number; maisAntigo: string; dias: number }[];
    /** Quantos pacientes têm parcela vencida (fotos antigas não têm: lá a lista vinha cortada em 50). */
    totalDevedores?: number;
  } | null;
  profissionais: { nome: string; total: number; faturas: number }[] | null;
  procedimentos: { nome: string; total: number; quantidade: number }[] | null;
  /** De onde vêm as entradas: recebimentos baixados no MedX ou, sem eles, o faturado. */
  fonteEntradas?: "recebimentos" | "faturas";
  /** Quantos registros cada leitura trouxe (para conferir a leitura). */
  contagens?: { recebimentos: number; despesas: number; aReceberAbertos: number; faturas: number };
  /**
   * Listas compactas por trás dos números (13 meses), para a tela abrir "o que compõe" cada número.
   * Fotos antigas não têm: a tela avisa que a lista aparece depois da próxima leitura do MedX.
   */
  entradasLista?: EntradaItem[];
  despesasLista?: DespesaItem[];
  parcelasAbertas?: ParcelaItem[];
  /**
   * Listas por trás de "De onde veio o dinheiro" › Profissional (faturas dos 90 dias) e › Procedimento (itens das
   * faturas dos 30 dias). Fotos antigas não têm: a tela avisa que a lista aparece depois da próxima leitura.
   */
  faturasLista?: FaturaItem[];
  itensLista?: ItemVendido[];
  /**
   * Para a conferência com o MedX (30/12): entradas (recebimentos) e despesas pagas com vencimento do dia 1º
   * do mês até hoje, somadas lançamento por lançamento. Fotos antigas não têm.
   */
  conferenciaMes?: { inicio: string; fim: string; entradas: { valor: number; qtd: number }; despesas: { valor: number; qtd: number } };
  /** Janelas usadas na leitura (para o "como foi calculado"). */
  periodos: { receitas: string; aReceber: string; profissionais: string; procedimentos: string };
  avisos: string[];
}

/** Uma entrada: fatura (fonte "faturas") ou recebimento (fonte "recebimentos"). */
export interface EntradaItem {
  id: number;
  dia: string;
  pacienteId: number | null;
  paciente: string;
  valor: number;
  /** Faturas: profissional e situação da fatura. */
  profissional?: string;
  situacao?: string;
  /** Recebimentos: tipo de receita e conta por onde entrou. */
  tipo?: string;
  conta?: string;
}
/** Uma despesa paga no MedX. */
export interface DespesaItem {
  id: number;
  dia: string;
  descricao: string;
  categoria: Categoria;
  conta: string;
  valor: number;
}
/** Uma fatura (não cancelada) dos últimos 90 dias, para a lista por profissional. */
export interface FaturaItem {
  id: number;
  dia: string;
  paciente: string;
  profissional: string;
  valor: number;
  situacao: string;
}
/** Um item vendido (procedimento) de uma fatura dos últimos 30 dias, para a lista por procedimento. */
export interface ItemVendido {
  id: number;
  faturaId: number;
  dia: string;
  paciente: string;
  procedimento: string;
  quantidade: number;
  valor: number;
}
/** Uma parcela a receber em aberto (vencida ou vencendo nos próximos 60 dias: o cartão usa só os 30 primeiros). */
export interface ParcelaItem {
  id: number;
  /** A mesma chave do devedor (p<id do paciente> ou l<id do lançamento>). */
  chave: string;
  paciente: string;
  vencimento: string;
  valor: number;
  descricao: string;
}

const nomeRef = (r: { nome?: string | null } | null | undefined, padrao: string) => (r?.nome?.trim() ? r.nome.trim() : padrao);

/** Agrega os recebimentos do MedX (pura). */
export function agregarReceitas(lancs: Lancamento[]) {
  const receitasDia: Record<string, number> = {};
  const receitasMesConta: Record<string, Record<string, number>> = {};
  const receitasMesTipo: Record<string, Record<string, number>> = {};
  const pacientes: Record<string, Set<number>> = {};
  const pagamentosMes: Record<string, number> = {};
  const porPaciente = new Map<number, { id: number; nome: string; total: number; pagamentos: number; ultimo: string }>();
  const entradasLista: EntradaItem[] = [];
  const vistos = new Set<number>();
  for (const l of lancs) {
    if (vistos.has(l.id)) continue; // janelas vizinhas não repetem o mesmo lançamento
    vistos.add(l.id);
    const dia = l.pagamento ? l.pagamento.slice(0, 10) : null;
    // Pago (tem data de pagamento): o valor pago; se o MedX não trouxer, o valor do lançamento.
    const valor = Math.abs(l.valorPago || l.valorOriginal || 0);
    if (!dia || !valor) continue;
    const mes = mesDe(dia);
    somar(receitasDia, dia, valor);
    somar((receitasMesConta[mes] ??= {}), nomeRef(l.conta, "Sem conta"), valor);
    somar((receitasMesTipo[mes] ??= {}), nomeRef(l.subgrupo, "Sem tipo"), valor);
    pagamentosMes[mes] = (pagamentosMes[mes] ?? 0) + 1;
    entradasLista.push({
      id: l.id,
      dia,
      pacienteId: l.paciente?.id ?? null,
      paciente: nomeRef(l.paciente, l.paciente?.id != null ? `Paciente ${l.paciente.id}` : l.descricao?.trim() || "Sem paciente"),
      valor: r2(valor),
      tipo: nomeRef(l.subgrupo, "Sem tipo"),
      conta: nomeRef(l.conta, "Sem conta"),
    });
    if (l.paciente?.id != null) {
      (pacientes[mes] ??= new Set()).add(l.paciente.id);
      const p = porPaciente.get(l.paciente.id) ?? { id: l.paciente.id, nome: nomeRef(l.paciente, `Paciente ${l.paciente.id}`), total: 0, pagamentos: 0, ultimo: dia };
      p.total = r2(p.total + valor);
      p.pagamentos++;
      if (dia > p.ultimo) p.ultimo = dia;
      porPaciente.set(l.paciente.id, p);
    }
  }
  return {
    receitasDia,
    receitasMesConta,
    receitasMesTipo,
    pacientesMes: Object.fromEntries(Object.entries(pacientes).map(([m, s]) => [m, s.size])),
    pagamentosMes,
    ranking: [...porPaciente.values()].sort((a, b) => b.total - a.total).slice(0, 30),
    entradasLista,
  };
}

/** Agrega as despesas pagas do MedX por dia e por categoria do painel (pura). */
export function agregarDespesas(lancs: Lancamento[], dePara: Record<string, number>) {
  const subParaCat = new Map<number, Categoria>();
  for (const [cat, sub] of Object.entries(dePara)) if (ehCategoria(cat) && typeof sub === "number") subParaCat.set(sub, cat);
  const despesasDia: Record<string, number> = {};
  const despesasMesCat: Record<string, Record<string, number>> = {};
  const despesasLista: DespesaItem[] = [];
  const vistos = new Set<number>();
  for (const l of lancs) {
    if (vistos.has(l.id)) continue;
    vistos.add(l.id);
    const dia = (l.pagamento ?? l.vencimento)?.slice(0, 10);
    const valor = Math.abs(l.valorPago ?? 0);
    if (!dia || !valor) continue;
    const cat: Categoria = (l.subgrupo?.id != null ? subParaCat.get(l.subgrupo.id) : undefined) ?? (l.subgrupo?.nome ? categoriaDoSubgrupo(l.subgrupo.nome) : null) ?? "outros";
    somar(despesasDia, dia, valor);
    somar((despesasMesCat[mesDe(dia)] ??= {}), cat, valor);
    despesasLista.push({ id: l.id, dia, descricao: l.descricao?.trim() || nomeRef(l.subgrupo, "Despesa sem descrição"), categoria: cat, conta: nomeRef(l.conta, "Sem conta"), valor: r2(valor) });
  }
  return { despesasDia, despesasMesCat, despesasLista };
}

/** Teto de segurança da lista de quem deve (os filtros da tela trabalham sobre ela inteira). */
export const MAX_DEVEDORES = 1000;

/** Contas a receber em aberto: vencidas por faixa de atraso e por paciente (pura). */
export function agregarAReceber(lancs: Lancamento[], hoje: string) {
  const faixas = [
    { faixa: "1 a 30 dias", ate: 30, valor: 0, pac: new Set<string>() },
    { faixa: "31 a 60 dias", ate: 60, valor: 0, pac: new Set<string>() },
    { faixa: "61 a 90 dias", ate: 90, valor: 0, pac: new Set<string>() },
    { faixa: "mais de 90 dias", ate: Infinity, valor: 0, pac: new Set<string>() },
  ];
  const devedores = new Map<string, { id: number | null; chave: string; nome: string; valor: number; parcelas: number; maisAntigo: string; dias: number }>();
  const parcelas: ParcelaItem[] = [];
  let aVencer30 = 0;
  const limite30 = somaDias(hoje, 30);
  // A lista vai até 60 dias (a previsão de caixa mostra as parcelas de cada dia); o cartão soma só até 30.
  const limiteLista = somaDias(hoje, 60);
  const vistos = new Set<number>();
  for (const l of lancs) {
    if (vistos.has(l.id)) continue;
    vistos.add(l.id);
    const saldo = Math.abs(l.saldo ?? 0);
    const venc = l.vencimento?.slice(0, 10);
    if (!saldo || !venc || l.pagamento) continue;
    const chave = l.paciente?.id != null ? `p${l.paciente.id}` : `l${l.id}`;
    const nome = nomeRef(l.paciente, l.descricao?.trim() || "Sem paciente");
    if (venc >= hoje) {
      if (venc <= limite30) aVencer30 += saldo;
      if (venc <= limiteLista) parcelas.push({ id: l.id, chave, paciente: nome, vencimento: venc, valor: r2(saldo), descricao: l.descricao?.trim() || "" });
      continue;
    }
    parcelas.push({ id: l.id, chave, paciente: nome, vencimento: venc, valor: r2(saldo), descricao: l.descricao?.trim() || "" });
    const dias = Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${venc}T12:00:00Z`)) / DIA);
    const f = faixas.find((x) => dias <= x.ate)!;
    f.valor += saldo;
    f.pac.add(chave);
    const d = devedores.get(chave) ?? { id: l.paciente?.id ?? null, chave, nome, valor: 0, parcelas: 0, maisAntigo: venc, dias };
    d.valor = r2(d.valor + saldo);
    d.parcelas++;
    if (venc < d.maisAntigo) {
      d.maisAntigo = venc;
      d.dias = dias;
    }
    devedores.set(chave, d);
  }
  return {
    totalVencido: r2(faixas.reduce((s, f) => s + f.valor, 0)),
    aVencer30: r2(aVencer30),
    faixas: faixas.map((f) => ({ faixa: f.faixa, valor: r2(f.valor), pacientes: f.pac.size })),
    devedores: [...devedores.values()].sort((a, b) => b.valor - a.valor).slice(0, MAX_DEVEDORES),
    totalDevedores: devedores.size,
    parcelas,
  };
}

/** Faturamento por profissional (faturas) e por procedimento (itens das faturas) (pura). */
export function agregarFaturas(faturas: FaturaResumo[]) {
  const por = new Map<string, { nome: string; total: number; faturas: number }>();
  for (const f of faturas) {
    if (/cancel/i.test(f.status ?? "")) continue;
    const nome = nomeRef(f.profissional, "Sem profissional");
    const x = por.get(nome) ?? { nome, total: 0, faturas: 0 };
    x.total = r2(x.total + Math.abs(f.valor ?? 0));
    x.faturas++;
    por.set(nome, x);
  }
  return [...por.values()].sort((a, b) => b.total - a.total);
}
/**
 * Quando o MedX não tem recebimentos baixados (as parcelas ficam "em aberto" mesmo depois de pagas),
 * as entradas usam o valor das faturas (faturado), pela data da fatura (pura).
 */
/** As entradas usam o faturado quando o recebido baixado no MedX é menos de 20% do faturado no mesmo período. */
export function usarFaturado(receitasDia: Record<string, number>, faturas: FaturaResumo[]) {
  const recebido = Object.values(receitasDia).reduce((a, b) => a + b, 0);
  const faturado = Object.values(receitasDasFaturas(faturas).receitasDia).reduce((a, b) => a + b, 0);
  return faturado > 0 && recebido < faturado * 0.2;
}

export function receitasDasFaturas(faturas: FaturaResumo[]) {
  const receitasDia: Record<string, number> = {};
  const receitasMesTipo: Record<string, Record<string, number>> = {};
  const pacientes: Record<string, Set<number>> = {};
  const pagamentosMes: Record<string, number> = {};
  const porPaciente = new Map<number, { id: number; nome: string; total: number; pagamentos: number; ultimo: string }>();
  const entradasLista: EntradaItem[] = [];
  const vistas = new Set<number>();
  for (const f of faturas) {
    if (vistas.has(f.id) || /cancel/i.test(f.status ?? "")) continue;
    vistas.add(f.id);
    const dia = f.data?.slice(0, 10);
    const valor = Math.abs(f.valor ?? 0);
    if (!dia || !valor) continue;
    const mes = mesDe(dia);
    somar(receitasDia, dia, valor);
    somar((receitasMesTipo[mes] ??= {}), nomeRef(f.profissional, "Sem profissional"), valor);
    pagamentosMes[mes] = (pagamentosMes[mes] ?? 0) + 1;
    entradasLista.push({
      id: f.id,
      dia,
      pacienteId: f.paciente?.id ?? null,
      paciente: nomeRef(f.paciente, f.paciente?.id != null ? `Paciente ${f.paciente.id}` : "Sem paciente"),
      valor: r2(valor),
      profissional: nomeRef(f.profissional, "Sem profissional"),
      situacao: f.status?.trim() || "—",
    });
    if (f.paciente?.id != null) {
      (pacientes[mes] ??= new Set()).add(f.paciente.id);
      const p = porPaciente.get(f.paciente.id) ?? { id: f.paciente.id, nome: nomeRef(f.paciente, `Paciente ${f.paciente.id}`), total: 0, pagamentos: 0, ultimo: dia };
      p.total = r2(p.total + valor);
      p.pagamentos++;
      if (dia > p.ultimo) p.ultimo = dia;
      porPaciente.set(f.paciente.id, p);
    }
  }
  return {
    receitasDia,
    receitasMesConta: {} as Record<string, Record<string, number>>,
    receitasMesTipo,
    pacientesMes: Object.fromEntries(Object.entries(pacientes).map(([m, s]) => [m, s.size])),
    pagamentosMes,
    ranking: [...porPaciente.values()].sort((a, b) => b.total - a.total).slice(0, 30),
    entradasLista,
  };
}
export function agregarItens(itens: ItemFatura[]) {
  const por = new Map<string, { nome: string; total: number; quantidade: number }>();
  for (const i of itens) {
    const nome = i.procedimento?.trim() || `Procedimento ${i.procedimentoId}`;
    const x = por.get(nome) ?? { nome, total: 0, quantidade: 0 };
    x.total = r2(x.total + Math.abs(i.valorTotal ?? 0));
    x.quantidade += i.quantidade ?? 1;
    por.set(nome, x);
  }
  return [...por.values()].sort((a, b) => b.total - a.total).slice(0, 15);
}

/** As faturas por trás de "Profissional" (mesma regra de agregarFaturas: canceladas ficam de fora) (pura). */
export function listarFaturas(faturas: FaturaResumo[]): FaturaItem[] {
  return faturas
    .filter((f) => !/cancel/i.test(f.status ?? ""))
    .map((f) => ({
      id: f.id,
      dia: f.data.slice(0, 10),
      paciente: nomeRef(f.paciente, f.paciente?.id != null ? `Paciente ${f.paciente.id}` : "Sem paciente"),
      profissional: nomeRef(f.profissional, "Sem profissional"),
      valor: r2(Math.abs(f.valor ?? 0)),
      situacao: f.status?.trim() || "—",
    }));
}

/** Os itens por trás de "Procedimento" (mesmo nome e valor de agregarItens), com a fatura de cada um (pura). */
export function listarItens(pares: { fatura: FaturaResumo; itens: ItemFatura[] }[]): ItemVendido[] {
  return pares.flatMap(({ fatura: f, itens }) =>
    itens.map((i) => ({
      id: i.id,
      faturaId: f.id,
      dia: f.data.slice(0, 10),
      paciente: nomeRef(f.paciente, f.paciente?.id != null ? `Paciente ${f.paciente.id}` : "Sem paciente"),
      procedimento: i.procedimento?.trim() || `Procedimento ${i.procedimentoId}`,
      quantidade: i.quantidade ?? 1,
      valor: r2(Math.abs(i.valorTotal ?? 0)),
    })),
  );
}

const erroCurto = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160);

/** Rotina: lê o MedX e guarda a foto pronta (a tela abre rápido; a leitura leva 1 a 3 minutos). */
export async function atualizarFotoMedx(db: Db, medx: MedxCliente, agora = new Date()): Promise<FotoMedx> {
  const hoje = diaNaClinica(agora);
  const ini = `${mesAnterior(mesDe(hoje), 12)}-01`; // 12 meses fechados + o mês atual
  const avisos: string[] = [];
  const dePara = ((await lerRegra(db, "financeiro.categorias_medx")) ?? {}) as Record<string, number>;

  const falhas: { rotulo: string; a: string; b: string }[] = [];
  const ler = async (rotulo: string, base: Record<string, string | number | boolean>, campoIni: string, campoFim: string, de: string, ate: string) => {
    const out: Lancamento[] = [];
    for (const [a, b] of janelas(de, ate)) {
      try {
        out.push(...(await medx.todos<Lancamento>("/financas/lancamentos", { ...base, [campoIni]: a, [campoFim]: b, limit: 100 }, 20_000)));
      } catch (e) {
        falhas.push({ rotulo, a, b });
        avisos.push(`${rotulo} de ${a.split("-").reverse().join("/")} a ${b.split("-").reverse().join("/")} não foi lido (${erroCurto(e)}).`);
      }
    }
    return out;
  };

  const recebidos = await ler("Recebimentos", { tipo: "receber", status: "pago" }, "pagamentoInicio", "pagamentoFim", ini, hoje);
  let receitas = agregarReceitas(recebidos);
  const pagos = await ler("Despesas", { tipo: "pagar", status: "pago" }, "pagamentoInicio", "pagamentoFim", ini, hoje);
  const despesas = agregarDespesas(pagos, dePara);

  const inicioAberto = somaDias(hoje, -364);
  let aReceber: FotoMedx["aReceber"] = null;
  const abertos = await ler("Contas a receber", { tipo: "receber", status: "aberto" }, "vencimentoInicio", "vencimentoFim", inicioAberto, somaDias(hoje, 60));
  let parcelasAbertas: ParcelaItem[] | undefined;
  if (abertos.length || !avisos.some((a) => a.startsWith("Contas a receber"))) {
    const { parcelas, ...resto } = agregarAReceber(abertos, hoje);
    aReceber = resto;
    parcelasAbertas = parcelas;
  }

  // Faturas dos 12 meses (janelas de 89 dias: o MedX aceita no máximo 90 com os dois dias incluídos).
  // Servem para o faturamento por profissional (90 dias), por procedimento (30 dias, até 150 faturas:
  // cada uma é uma leitura) e para as entradas quando o MedX não tem recebimentos baixados.
  let profissionais: FotoMedx["profissionais"] = null;
  let procedimentos: FotoMedx["procedimentos"] = null;
  let faturasLista: FaturaItem[] | undefined;
  let itensLista: ItemVendido[] | undefined;
  const faturas: FaturaResumo[] = [];
  let faturasOk = true;
  for (const [a, b] of janelas(ini, hoje, 89)) {
    try {
      for await (const f of medx.faturas({ dataInicio: `${a}T00:00:00-03:00`, dataFim: `${b}T23:59:59-03:00`, tipo: "fatura", limit: 100 }))
        if (!faturas.some((x) => x.id === f.id)) faturas.push(f);
    } catch (e) {
      faturasOk = false;
      avisos.push(`Faturas de ${a.split("-").reverse().join("/")} a ${b.split("-").reverse().join("/")} não foram lidas (${erroCurto(e)}).`);
    }
  }
  if (faturas.length || faturasOk) {
    const ini90 = somaDias(hoje, -89);
    const de90 = faturas.filter((f) => f.data.slice(0, 10) >= ini90);
    profissionais = agregarFaturas(de90);
    faturasLista = listarFaturas(de90);
    const ini30 = somaDias(hoje, -29);
    const recentes = faturas.filter((f) => f.data.slice(0, 10) >= ini30 && !/cancel/i.test(f.status ?? "")).slice(0, 150);
    const pares: { fatura: FaturaResumo; itens: ItemFatura[] }[] = [];
    for (const f of recentes) {
      try {
        pares.push({ fatura: f, itens: await medx.itensFatura(f.id) });
      } catch {
        /* uma fatura sem itens legíveis não derruba as outras */
      }
    }
    procedimentos = agregarItens(pares.flatMap((p) => p.itens));
    itensLista = listarItens(pares);
  }
  // Recebimentos baixados no MedX somam menos de 20% do faturado (ou nenhum): a clínica não dá baixa lá,
  // então as entradas viram o faturado (avisado na tela). Ex. real (14/12): 14 recebimentos × 1.923 faturas.
  let fonteEntradas: FotoMedx["fonteEntradas"] = "recebimentos";
  if (faturas.length && usarFaturado(receitas.receitasDia, faturas)) {
    receitas = receitasDasFaturas(faturas);
    fonteEntradas = "faturas";
    avisos.push(
      `O MedX tem poucos recebimentos baixados no período (${recebidos.length}, contra ${faturas.length} faturas): as parcelas pagas continuam “em aberto” lá. Por isso as entradas mostram o valor das faturas da clínica (faturado), pela data da fatura, e não o dinheiro que caiu na conta.`,
    );
  }
  const contagens = { recebimentos: recebidos.length, despesas: pagos.length, aReceberAbertos: abertos.length, faturas: faturas.length };
  // Mesmo corte do resumo do MedX (vencimento do dia 1º até hoje), só se as janelas do mês foram lidas.
  const inicioMes = `${mesDe(hoje)}-01`;
  // (vale a janela do mês e a do mês anterior: um lançamento do mês pode ter sido pago adiantado; se faltar algo mais
  // antigo, a conferência aponta diferença em vez de dizer que bate)
  const mesLido = (rotulo: string) => !falhas.some((f) => f.rotulo === rotulo && f.b >= somaDias(inicioMes, -31));
  const conferenciaMes: FotoMedx["conferenciaMes"] =
    mesLido("Recebimentos") && mesLido("Despesas")
      ? {
          inicio: inicioMes,
          fim: hoje,
          entradas: somaPorVencimento(recebidos, inicioMes, hoje, (l) => l.valorPago || l.valorOriginal),
          despesas: somaPorVencimento(pagos, inicioMes, hoje, (l) => l.valorPago),
        }
      : undefined;

  const foto: FotoMedx = {
    geradoEm: new Date().toISOString(),
    hoje,
    ...receitas,
    ...despesas,
    fonteEntradas,
    contagens,
    conferenciaMes,
    aReceber,
    parcelasAbertas,
    profissionais,
    procedimentos,
    faturasLista,
    itensLista,
    periodos: {
      receitas: `${fonteEntradas === "faturas" ? "faturas" : "pagamentos"} de ${ini.split("-").reverse().join("/")} a ${hoje.split("-").reverse().join("/")}`,
      aReceber: `parcelas em aberto com vencimento nos últimos 12 meses e nos próximos 60 dias`,
      profissionais: `faturas dos últimos 90 dias`,
      procedimentos: `itens das faturas dos últimos 30 dias`,
    },
    avisos,
  };
  await db
    .insert(sincronizacoes)
    .values({ chave: "financeiro.visao", valor: foto, executadaEm: new Date(), ok: avisos.length === 0, resumo: avisos.length ? avisos.join(" ") : "MedX lido" })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { valor: foto, executadaEm: new Date(), ok: avisos.length === 0, resumo: avisos.length ? avisos.join(" ") : "MedX lido" } });
  // Confere com os totais do próprio MedX (uma falha aqui não derruba a foto; a conferência velha aparece "desatualizada").
  await conferirComMedx(db, medx, foto).catch(() => null);
  return foto;
}

// ───────────── conferência com o próprio MedX ─────────────

/**
 * Conferência com o MedX: os números do painel (somados lançamento por lançamento da lista do MedX)
 * contra os totais que o MedX calcula sozinho (/financas/resumo). Roda a cada leitura da foto.
 * A receber: total vencido, a vencer em 30 dias e as quantidades. Visão geral (30/12): entradas e despesas
 * pagas do mês corrente até hoje. O resumo do MedX só filtra pelo vencimento, então os dois lados usam o
 * mesmo corte: lançamentos pagos com vencimento do dia 1º até hoje.
 */
export type ChaveConferencia = "vencido" | "vencidoQtd" | "aVencer30" | "aVencer30Qtd" | "entradas" | "entradasQtd" | "despesas" | "despesasQtd";
export interface ItemConferencia {
  chave: ChaveConferencia;
  /** Onde a tela mostra o item: Visão geral (entradas e despesas) ou A receber. */
  grupo: "visao" | "aReceber";
  nome: string;
  /** null = o painel não tem esse número nesta foto (a leitura daquela parte falhou). */
  painel: number | null;
  medx: number | null;
  diferenca: number | null;
  ok: boolean | null;
  dinheiro: boolean;
}
export interface ConferenciaMedx {
  em: string;
  /** Hora da foto do MedX conferida. */
  fotoEm?: string;
  /** ok = tudo bate · divergente = algum item não bate · incompleta = o MedX não respondeu algum total. */
  situacao: "ok" | "divergente" | "incompleta";
  itens: ItemConferencia[];
  /** O que não tem como conferir de forma independente (o resumo do MedX não traz). */
  semConferencia: string[];
  /** Período das entradas e despesas conferidas (vencimento do dia 1º até hoje). */
  periodoMes?: { inicio: string; fim: string };
  /** Calculado na leitura: a conferência não é da foto atual (a última falhou ou a foto veio sem os dados). */
  desatualizada?: boolean;
}

const NOMES_CONFERENCIA: Record<ChaveConferencia, { nome: string; grupo: ItemConferencia["grupo"] }> = {
  vencido: { nome: "total vencido", grupo: "aReceber" },
  vencidoQtd: { nome: "parcelas vencidas", grupo: "aReceber" },
  aVencer30: { nome: "a vencer em 30 dias", grupo: "aReceber" },
  aVencer30Qtd: { nome: "parcelas a vencer em 30 dias", grupo: "aReceber" },
  entradas: { nome: "entradas do mês", grupo: "visao" },
  entradasQtd: { nome: "lançamentos de entrada do mês", grupo: "visao" },
  despesas: { nome: "despesas pagas no MedX no mês", grupo: "visao" },
  despesasQtd: { nome: "lançamentos de despesa do mês", grupo: "visao" },
};
type ValoresConferencia = Partial<Record<ChaveConferencia, number | null>>;

/**
 * Compara os números do painel com os do resumo do MedX (pura). Só entram as chaves que vierem em `painel`.
 * Diferença de até R$ 1,00 (arredondamento) conta como igual; quantidade tem de ser igual.
 */
export function compararComMedx(painel: ValoresConferencia, medx: ValoresConferencia, em = new Date().toISOString()): ConferenciaMedx {
  const itens = (Object.keys(NOMES_CONFERENCIA) as ChaveConferencia[])
    .filter((chave) => chave in painel)
    .map((chave): ItemConferencia => {
      const dinheiro = !chave.endsWith("Qtd");
      const vp = painel[chave];
      const vm = medx[chave];
      const p = vp == null ? null : dinheiro ? r2(Math.abs(vp)) : vp;
      const m = vm == null ? null : dinheiro ? r2(Math.abs(vm)) : vm;
      const diferenca = m == null || p == null ? null : r2(p - m);
      return { chave, grupo: NOMES_CONFERENCIA[chave].grupo, nome: NOMES_CONFERENCIA[chave].nome, painel: p, medx: m, diferenca, ok: diferenca == null ? null : dinheiro ? Math.abs(diferenca) <= 1 : diferenca === 0, dinheiro };
    });
  const situacao = itens.some((i) => i.ok === false) ? "divergente" : itens.length === 0 || itens.some((i) => i.ok == null) ? "incompleta" : "ok";
  return { em, situacao, itens, semConferencia: ["número de pacientes devedores (o resumo do MedX não separa por paciente)", "faturado do mês (o resumo do MedX não traz as faturas)"] };
}

/** Soma e conta os lançamentos com vencimento entre `de` e `ate` (sem repetir o mesmo id). Pura. */
export function somaPorVencimento(lancs: Lancamento[], de: string, ate: string, valor: (l: Lancamento) => number) {
  const vistos = new Set<number>();
  let total = 0;
  let qtd = 0;
  for (const l of lancs) {
    if (vistos.has(l.id)) continue;
    vistos.add(l.id);
    const v = l.vencimento?.slice(0, 10);
    if (!v || v < de || v > ate) continue;
    total += Math.abs(valor(l) || 0);
    qtd++;
  }
  return { valor: r2(total), qtd };
}

/**
 * Pede ao MedX os totais prontos nas mesmas janelas da foto e compara com a foto (guarda o resultado).
 * Sempre grava uma conferência da foto atual: o que faltar na foto ou no MedX fica "sem resposta".
 */
export async function conferirComMedx(
  db: Db,
  medx: Pick<MedxCliente, "resumoFinanceiro">,
  foto: Pick<FotoMedx, "hoje" | "aReceber" | "parcelasAbertas" | "geradoEm" | "fonteEntradas" | "conferenciaMes">,
) {
  const hoje = foto.hoje;
  const soma = async (de: string, ate: string, natureza: "receber" | "pagar", situacao: "aberto" | "pago") => {
    let valor = 0;
    let qtd = 0;
    // O resumo aceita no máximo 90 dias por consulta.
    for (const [a, b] of janelas(de, ate, 89)) {
      const r = await medx.resumoFinanceiro({ vencimentoInicio: a, vencimentoFim: b, natureza, situacao });
      valor += Math.abs((natureza === "receber" ? (situacao === "aberto" ? r.aReceber : r.recebidos) : r.pagos) ?? 0);
      qtd += r.quantidade ?? 0;
    }
    return { valor: r2(valor), qtd };
  };
  const nada = Promise.resolve(null);
  const mes = foto.conferenciaMes ?? null;
  const entradasRecebimentos = (foto.fonteEntradas ?? "recebimentos") === "recebimentos";
  const [vencido, aVencer, recebidos, pagos] = await Promise.all([
    foto.aReceber ? soma(somaDias(hoje, -364), somaDias(hoje, -1), "receber", "aberto").catch(() => null) : nada,
    foto.aReceber ? soma(hoje, somaDias(hoje, 30), "receber", "aberto").catch(() => null) : nada,
    mes && entradasRecebimentos ? soma(mes.inicio, mes.fim, "receber", "pago").catch(() => null) : nada,
    mes ? soma(mes.inicio, mes.fim, "pagar", "pago").catch(() => null) : nada,
  ]);
  const parcelas = foto.parcelasAbertas ?? [];
  const limite30 = somaDias(hoje, 30);
  const ar = foto.aReceber;
  const painel: ValoresConferencia = {
    vencido: ar ? ar.totalVencido : null,
    vencidoQtd: ar ? parcelas.filter((p) => p.vencimento < hoje).length : null,
    aVencer30: ar ? ar.aVencer30 : null,
    aVencer30Qtd: ar ? parcelas.filter((p) => p.vencimento >= hoje && p.vencimento <= limite30).length : null,
    ...(entradasRecebimentos ? { entradas: mes?.entradas?.valor ?? null, entradasQtd: mes?.entradas?.qtd ?? null } : {}),
    despesas: mes?.despesas?.valor ?? null,
    despesasQtd: mes?.despesas?.qtd ?? null,
  };
  const c = compararComMedx(painel, {
    vencido: vencido?.valor ?? null,
    vencidoQtd: vencido?.qtd ?? null,
    aVencer30: aVencer?.valor ?? null,
    aVencer30Qtd: aVencer?.qtd ?? null,
    entradas: recebidos?.valor ?? null,
    entradasQtd: recebidos?.qtd ?? null,
    despesas: pagos?.valor ?? null,
    despesasQtd: pagos?.qtd ?? null,
  });
  c.fotoEm = foto.geradoEm;
  if (mes) c.periodoMes = { inicio: mes.inicio, fim: mes.fim };
  if (!entradasRecebimentos) c.semConferencia.push("entradas do mês: vêm do faturado (as faturas), e o resumo do MedX não traz as faturas");
  c.semConferencia.push("entradas e despesas pela data do pagamento, como na Visão geral (o resumo do MedX só filtra pelo vencimento: a conferência usa os mesmos lançamentos pelo vencimento)");
  const resumo = c.situacao === "ok" ? "bate com o MedX" : c.situacao === "incompleta" ? "o MedX não respondeu algum total (ou a foto veio sem os dados)" : `diferença em ${c.itens.filter((i) => i.ok === false).map((i) => i.nome).join(", ")}`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "financeiro.conferencia_medx", valor: c, executadaEm: new Date(), ok: c.situacao === "ok", resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { valor: c, executadaEm: new Date(), ok: c.situacao === "ok", resumo } });
  return c;
}

/** A conferência é da foto atual? Se não for (a última falhou ou não rodou), vem marcada como desatualizada. Pura. */
export function marcarDesatualizada(c: ConferenciaMedx | null, fotoGeradaEm: string | null | undefined): ConferenciaMedx | null {
  if (!c) return null;
  // Conferências antigas não tinham os grupos: tudo era do A receber.
  const itens = c.itens.map((i) => ({ ...i, grupo: i.grupo ?? NOMES_CONFERENCIA[i.chave]?.grupo ?? "aReceber" }));
  return { ...c, itens, desatualizada: !fotoGeradaEm || c.fotoEm !== fotoGeradaEm };
}

export async function lerConferenciaMedx(db: Db): Promise<ConferenciaMedx | null> {
  const xs = await db.select({ chave: sincronizacoes.chave, valor: sincronizacoes.valor }).from(sincronizacoes).where(inArray(sincronizacoes.chave, ["financeiro.conferencia_medx", "financeiro.visao"]));
  const conf = (xs.find((x) => x.chave === "financeiro.conferencia_medx")?.valor as ConferenciaMedx | undefined) ?? null;
  const foto = xs.find((x) => x.chave === "financeiro.visao")?.valor as FotoMedx | undefined;
  return marcarDesatualizada(conf, foto?.geradoEm);
}

export async function lerFotoMedx(db: Db): Promise<FotoMedx | null> {
  const [s] = await db.select({ valor: sincronizacoes.valor }).from(sincronizacoes).where(eq(sincronizacoes.chave, "financeiro.visao"));
  return (s?.valor as FotoMedx | undefined) ?? null;
}

export type Centro = "clinica" | "socia" | "tudo";
const VARIAVEIS: Categoria[] = ["insumos", "impostos", "tarifas"];

/** Contas pagas no painel que entram na conta (as já lançadas no MedX contam pelo MedX). */
async function despesasDoPainel(db: Db, centro: Centro, desde: string) {
  const filtroCentro =
    centro === "tudo"
      ? or(eq(contasPagar.centro, "socia"), and(eq(contasPagar.centro, "clinica"), or(isNull(contasPagar.medxStatus), ne(contasPagar.medxStatus, "lancada"))))
      : centro === "socia"
        ? eq(contasPagar.centro, "socia")
        : and(eq(contasPagar.centro, "clinica"), or(isNull(contasPagar.medxStatus), ne(contasPagar.medxStatus, "lancada")));
  return db
    .select({ id: contasPagar.id, dia: contasPagar.pagaEm, valor: contasPagar.valor, categoria: contasPagar.categoria, fornecedor: contasPagar.fornecedor, descricao: contasPagar.descricao, centro: contasPagar.centro })
    .from(contasPagar)
    .where(and(eq(contasPagar.status, "paga"), isNotNull(contasPagar.pagaEm), isNotNull(contasPagar.valor), sql`${contasPagar.pagaEm} >= ${desde}::date`, filtroCentro));
}

/** Contas em aberto do mês (para a comparação por categoria do mês atual). */
async function abertasDoMes(db: Db, centro: Centro, mes: string) {
  const ini = `${mes}-01`;
  const fim = `${mes}-${String(diasNoMes(mes)).padStart(2, "0")}`;
  return db
    .select({ id: contasPagar.id, vencimento: contasPagar.vencimento, valor: contasPagar.valor, categoria: contasPagar.categoria, fornecedor: contasPagar.fornecedor, descricao: contasPagar.descricao, centro: contasPagar.centro })
    .from(contasPagar)
    .where(
      and(
        inArray(contasPagar.status, ["a_pagar", "aprovada"]),
        isNotNull(contasPagar.valor),
        sql`${contasPagar.vencimento} between ${ini}::date and ${fim}::date`,
        centro === "tudo" ? undefined : eq(contasPagar.centro, centro),
      ),
    );
}

export interface ContaPainelPaga {
  id: string;
  dia: string;
  valor: number;
  categoria: Categoria;
  fornecedor: string;
  descricao: string | null;
  centro: string;
}
export interface ContaPainelAberta {
  id: string;
  vencimento: string;
  valor: number;
  categoria: Categoria;
  fornecedor: string;
  descricao: string | null;
  centro: string;
}
const lerPainel = async (db: Db, centro: Centro, desde: string): Promise<ContaPainelPaga[]> =>
  (await despesasDoPainel(db, centro, desde)).map((p) => ({ ...p, dia: String(p.dia), valor: Number(p.valor), categoria: ehCategoria(p.categoria) ? p.categoria : "outros" }));
const lerAbertas = async (db: Db, centro: Centro, mes: string): Promise<ContaPainelAberta[]> =>
  (await abertasDoMes(db, centro, mes)).map((a) => ({ ...a, vencimento: String(a.vencimento), valor: Number(a.valor), categoria: ehCategoria(a.categoria) ? a.categoria : "outros" }));

/** Monta a visão geral a partir da foto do MedX e das contas do painel (a parte pura fica em calcularVisao). */
export async function visaoFinanceira(db: Db, centro: Centro, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const foto = await lerFotoMedx(db);
  const desde = `${mesAnterior(mesDe(hoje), 12)}-01`;
  const [painel, abertas, fixas, conferenciaMedx] = await Promise.all([
    lerPainel(db, centro, desde),
    lerAbertas(db, centro, mesDe(hoje)),
    db.select({ valor: contasFixas.valor, centro: contasFixas.centro }).from(contasFixas).where(eq(contasFixas.ativa, true)),
    lerConferenciaMedx(db),
  ]);
  const v = calcularVisao({
    hoje,
    centro,
    foto,
    painel,
    abertas,
    fixasMensal: r2(fixas.filter((f) => f.valor != null && (centro === "tudo" || f.centro === centro)).reduce((s, f) => s + Number(f.valor), 0)),
  });
  // A conferência do a receber com o MedX vale para a clínica (a sócia não tem a receber no MedX).
  return { ...v, conferenciaMedx: centro !== "socia" ? conferenciaMedx : null };
}

interface Entrada {
  hoje: string;
  centro: Centro;
  foto: FotoMedx | null;
  painel: { dia: string; valor: number; categoria: Categoria }[];
  abertas: { valor: number; categoria: Categoria }[];
  fixasMensal: number;
}

const pct = (a: number, b: number) => (b ? r2(((a - b) / Math.abs(b)) * 100) : null);
const fmtMes = (m: string) => {
  const nomes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const [a, n] = m.split("-").map(Number) as [number, number];
  return `${nomes[n - 1]}/${String(a).slice(2)}`;
};

/** "De onde veio o dinheiro" › Tipo e › Por onde entrou: os 3 meses fechados e o mês atual, do maior para o menor. */
function tresMesesReceita(por: Record<string, Record<string, number>> | undefined, mesAtual: string) {
  const out: Record<string, number> = {};
  for (const m of [mesAnterior(mesAtual, 1), mesAnterior(mesAtual, 2), mesAnterior(mesAtual, 3)]) for (const [k, v] of Object.entries(por?.[m] ?? {})) somar(out, k, v);
  for (const [k, v] of Object.entries(por?.[mesAtual] ?? {})) somar(out, k, v);
  return Object.entries(out)
    .map(([nome, total]) => ({ nome, total }))
    .sort((a, b) => b.total - a.total);
}

/** Quantas barras cada aba de "De onde veio o dinheiro" mostra antes da barra "Outros" (a mesma conta da tela). */
export const BARRAS_ORIGEM = { tipo: 8, conta: 8, profissional: 8, procedimento: 10 } as const;
export type GrupoOrigem = keyof typeof BARRAS_ORIGEM;
/** A chave do detalhe de uma barra: "grupo|nome" ou, para a barra "Outros", "grupo|*outros*". */
export const OUTROS_ORIGEM = "*outros*";

/** Todos os números da visão (pura, testada). */
export function calcularVisao(e: Entrada) {
  const { hoje, centro, foto } = e;
  const comReceitas = centro !== "socia" && !!foto;
  const mesAtual = mesDe(hoje);
  const diaHoje = Number(hoje.slice(8, 10));

  // Séries diárias de entradas e saídas.
  const entradasDia: Record<string, number> = comReceitas ? { ...foto!.receitasDia } : {};
  const saidasDia: Record<string, number> = centro !== "socia" && foto ? { ...foto.despesasDia } : {};
  const saidasMesCat: Record<string, Record<string, number>> = {};
  if (centro !== "socia" && foto) for (const [m, cats] of Object.entries(foto.despesasMesCat)) saidasMesCat[m] = { ...cats };
  for (const p of e.painel) {
    somar(saidasDia, p.dia, p.valor);
    somar((saidasMesCat[mesDe(p.dia)] ??= {}), p.categoria, p.valor);
  }
  const somaMes = (serie: Record<string, number>, mes: string, ateDia = 31) =>
    r2(Object.entries(serie).reduce((s, [d, v]) => (mesDe(d) === mes && Number(d.slice(8, 10)) <= ateDia ? s + v : s), 0));

  // 1. Blocos: o mês até hoje × o mesmo período do mês anterior.
  const mesPassado = mesAnterior(mesAtual);
  const diaComparado = Math.min(diaHoje, diasNoMes(mesPassado));
  const entradasMes = somaMes(entradasDia, mesAtual, diaHoje);
  const entradasAnt = somaMes(entradasDia, mesPassado, diaComparado);
  const saidasMes = somaMes(saidasDia, mesAtual, diaHoje);
  const saidasAnt = somaMes(saidasDia, mesPassado, diaComparado);
  const resultadoMes = r2(entradasMes - saidasMes);
  const resultadoAnt = r2(entradasAnt - saidasAnt);
  const margemMes = entradasMes ? r2((resultadoMes / entradasMes) * 100) : null;
  const margemAnt = entradasAnt ? r2((resultadoAnt / entradasAnt) * 100) : null;
  const blocos = {
    periodo: { mes: mesAtual, ateDia: diaHoje, comparadoCom: mesPassado, ateDiaComparado: diaComparado },
    entradas: { valor: entradasMes, anterior: entradasAnt, variacao: pct(entradasMes, entradasAnt) },
    saidas: { valor: saidasMes, anterior: saidasAnt, variacao: pct(saidasMes, saidasAnt) },
    resultado: { valor: resultadoMes, anterior: resultadoAnt, variacao: pct(resultadoMes, resultadoAnt) },
    margem: { valor: margemMes, anterior: margemAnt, variacao: margemMes != null && margemAnt != null ? r2(margemMes - margemAnt) : null },
  };

  // 2. Doze meses: os 11 anteriores e o atual (parcial).
  const meses: string[] = [];
  for (let i = 12; i >= 0; i--) meses.push(mesAnterior(mesAtual, i));
  const mesAMes = meses.slice(1).map((m) => {
    const ent = somaMes(entradasDia, m);
    const sai = somaMes(saidasDia, m);
    return { mes: m, rotulo: fmtMes(m), entradas: ent, saidas: sai, resultado: r2(ent - sai), parcial: m === mesAtual };
  });

  // 3. Para onde foi o dinheiro: este mês (pago + em aberto com vencimento no mês) × média dos 3 meses anteriores (pago).
  const ultimos3 = [1, 2, 3].map((n) => mesAnterior(mesAtual, n));
  const atualCat: Record<string, number> = { ...(saidasMesCat[mesAtual] ?? {}) };
  for (const a of e.abertas) somar(atualCat, a.categoria, a.valor);
  const cats = new Set<string>([...Object.keys(atualCat), ...ultimos3.flatMap((m) => Object.keys(saidasMesCat[m] ?? {}))]);
  const categorias = [...cats]
    .map((c) => {
      const media = r2(ultimos3.reduce((s, m) => s + (saidasMesCat[m]?.[c] ?? 0), 0) / 3);
      const atual = r2(atualCat[c] ?? 0);
      const variacao = pct(atual, media);
      return { categoria: c, nome: CATEGORIAS[c as Categoria] ?? c, atual, media, variacao, estourou: media > 0 && atual > media * 1.2 && atual - media >= 200 };
    })
    .filter((c) => c.atual > 0 || c.media > 0)
    .sort((a, b) => b.atual - a.atual || b.media - a.media);

  // 4. De onde veio (só a clínica tem receitas).
  const origem = comReceitas
    ? {
        porTipo: tresMesesReceita(foto!.receitasMesTipo, mesAtual),
        porConta: tresMesesReceita(foto!.receitasMesConta, mesAtual),
        porProfissional: foto!.profissionais,
        porProcedimento: foto!.procedimentos,
      }
    : null;

  // 5. Saúde (base: os 3 meses fechados).
  const receita3 = r2(ultimos3.reduce((s, m) => s + somaMes(entradasDia, m), 0));
  const despCat3: Record<string, number> = {};
  for (const m of ultimos3) for (const [k, v] of Object.entries(saidasMesCat[m] ?? {})) somar(despCat3, k, v);
  const variaveis3 = r2(VARIAVEIS.reduce((s, c) => s + (despCat3[c] ?? 0), 0));
  const total3 = r2(Object.values(despCat3).reduce((s, v) => s + v, 0));
  const fixos3 = r2(total3 - variaveis3);
  const margemContrib = receita3 ? 1 - variaveis3 / receita3 : null;
  const pacientes3 = comReceitas ? ultimos3.reduce((s, m) => s + (foto!.pacientesMes[m] ?? 0), 0) : 0;
  const saude = comReceitas
    ? {
        base: ultimos3.slice().reverse().map(fmtMes).join(", "),
        receitaMedia: r2(receita3 / 3),
        custoFixoMedio: r2(fixos3 / 3),
        custoVariavelMedio: r2(variaveis3 / 3),
        contasFixasCadastradas: e.fixasMensal,
        pontoEquilibrio: margemContrib && margemContrib > 0 ? r2(fixos3 / 3 / margemContrib) : null,
        custoFixoPct: receita3 ? r2((fixos3 / receita3) * 100) : null,
        insumosPct: receita3 ? r2(((despCat3.insumos ?? 0) / receita3) * 100) : null,
        ticketMedio: pacientes3 ? r2(receita3 / pacientes3) : null,
        pacientesMes: foto!.pacientesMes[mesAtual] ?? 0,
        pacientesMesAnterior: foto!.pacientesMes[mesPassado] ?? 0,
      }
    : null;

  return {
    hoje,
    centro,
    medx: foto ? { geradoEm: foto.geradoEm, avisos: foto.avisos, periodos: foto.periodos, fonteEntradas: foto.fonteEntradas ?? "recebimentos", contagens: foto.contagens ?? null } : null,
    blocos,
    mesAMes,
    categorias,
    origem,
    saude,
  };
}

/** Aba "A receber": quem deve e quem mais paga (só a clínica). */
export async function aReceber(db: Db) {
  const foto = await lerFotoMedx(db);
  if (!foto) return { medx: null, aReceber: null, ranking: [], conferenciaMedx: null };
  return {
    medx: { geradoEm: foto.geradoEm, avisos: foto.avisos, periodos: foto.periodos, fonteEntradas: foto.fonteEntradas ?? "recebimentos" },
    aReceber: foto.aReceber,
    ranking: foto.ranking,
    conferenciaMedx: await lerConferenciaMedx(db),
  };
}

// ───────────── detalhe: a lista por trás de cada número ─────────────

export const TIPOS_DETALHE = ["entradas", "saidas", "categoria", "parcelas", "paciente", "saude", "origem"] as const;
export type TipoDetalhe = (typeof TIPOS_DETALHE)[number];

export interface LinhaDetalhe {
  id: string;
  /** Data do lançamento (ou o vencimento, nas parcelas). */
  data: string | null;
  nome: string;
  descricao?: string;
  extra?: string;
  dias?: number;
  situacao?: string;
  origem?: "MedX" | "Painel";
  /** Conta do painel (para "Abrir conta") e o centro dela (a tela troca Clínica/Sócia para achar a conta). */
  contaId?: string;
  centro?: string;
  /** Saúde: "fixo" ou "variável". */
  grupo?: string;
  valor: number;
}

export interface PedidoDetalhe {
  hoje: string;
  centro: Centro;
  foto: FotoMedx | null;
  painel: ContaPainelPaga[];
  abertas: ContaPainelAberta[];
  tipo: TipoDetalhe;
  mes: string;
  /** Até que dia do mês (o mês atual vai até hoje, como nos cartões). */
  ateDia?: number;
  chave?: string;
}

/** Monta a lista por trás de um número da Visão geral ou da aba A receber, com a mesma regra do número (pura, testada). */
export function montarDetalhe(e: PedidoDetalhe) {
  const { foto, centro, mes } = e;
  const ateDia = e.ateDia ?? 31;
  const noMes = (dia: string, ate = ateDia) => mesDe(dia) === mes && Number(dia.slice(8, 10)) <= ate;
  const comMedx = centro !== "socia" && !!foto;
  let semLista = false;
  const subtotais: { rotulo: string; valor: number }[] = [];
  const soma = (ls: LinhaDetalhe[]) => r2(ls.reduce((s, l) => s + l.valor, 0));

  const entradas = (filtro: (i: EntradaItem) => boolean): LinhaDetalhe[] => {
    if (!comMedx) return [];
    if (!foto!.entradasLista) {
      semLista = true;
      return [];
    }
    const faturas = (foto!.fonteEntradas ?? "recebimentos") === "faturas";
    return foto!.entradasLista
      .filter(filtro)
      .map((i) => ({ id: `m${i.id}`, data: i.dia, nome: i.paciente, descricao: faturas ? i.profissional : i.tipo, extra: faturas ? undefined : i.conta, situacao: faturas ? i.situacao : undefined, origem: "MedX" as const, valor: i.valor }));
  };
  const despesasMedx = (filtro: (d: DespesaItem) => boolean): LinhaDetalhe[] => {
    if (!comMedx) return [];
    if (!foto!.despesasLista) {
      semLista = true;
      return [];
    }
    return foto!.despesasLista
      .filter(filtro)
      .map((d) => ({ id: `m${d.id}`, data: d.dia, nome: d.descricao, descricao: CATEGORIAS[d.categoria] ?? d.categoria, extra: d.conta, situacao: "Paga", origem: "MedX" as const, valor: d.valor, grupo: VARIAVEIS.includes(d.categoria) ? "variável" : "fixo" }));
  };
  const pagasPainel = (filtro: (p: ContaPainelPaga) => boolean): LinhaDetalhe[] =>
    e.painel
      .filter(filtro)
      .map((p) => ({
        id: `p${p.id}`,
        data: p.dia,
        nome: p.fornecedor,
        descricao: CATEGORIAS[p.categoria] ?? p.categoria,
        extra: [p.descricao, p.centro === "socia" ? "sócia" : null].filter(Boolean).join(" · ") || undefined,
        situacao: "Paga",
        origem: "Painel" as const,
        contaId: p.id,
        centro: p.centro,
        valor: p.valor,
        grupo: VARIAVEIS.includes(p.categoria) ? "variável" : "fixo",
      }));
  const ordenar = (ls: LinhaDetalhe[]) => ls.sort((a, b) => (b.data ?? "").localeCompare(a.data ?? "") || b.valor - a.valor);

  let linhas: LinhaDetalhe[] = [];
  switch (e.tipo) {
    case "entradas":
      linhas = ordenar(entradas((i) => noMes(i.dia)));
      break;
    case "saidas":
      linhas = ordenar([...despesasMedx((d) => noMes(d.dia)), ...pagasPainel((p) => noMes(p.dia))]);
      break;
    case "categoria": {
      // Mesma regra de "Para onde foi o dinheiro": pago no mês (MedX + painel) e, no mês atual, o em aberto com vencimento no mês.
      const cat = e.chave ?? "";
      const pagas = [...despesasMedx((d) => d.categoria === cat && noMes(d.dia, 31)), ...pagasPainel((p) => p.categoria === cat && noMes(p.dia, 31))];
      const abertas =
        mes === mesDe(e.hoje)
          ? e.abertas
              .filter((a) => a.categoria === cat && mesDe(a.vencimento) === mes)
              .map((a) => ({
                id: `p${a.id}`,
                data: a.vencimento,
                nome: a.fornecedor,
                descricao: a.descricao ?? undefined,
                extra: a.centro === "socia" ? "sócia" : undefined,
                situacao: a.vencimento < e.hoje ? "Vencida" : "A pagar",
                origem: "Painel" as const,
                contaId: a.id,
                centro: a.centro,
                valor: a.valor,
              }))
          : [];
      linhas = ordenar([...pagas, ...abertas]);
      if (abertas.length) subtotais.push({ rotulo: "Pago", valor: soma(pagas) }, { rotulo: "Em aberto", valor: soma(abertas) });
      break;
    }
    case "parcelas":
    case "paciente": {
      if (!foto || centro === "socia") break;
      if (!foto.parcelasAbertas) {
        semLista = true;
        break;
      }
      // Pelo dia da leitura do MedX, como os cartões.
      const h = foto.hoje;
      const lim = somaDias(h, 30);
      const diasDe = (p: ParcelaItem) => Math.round((Date.parse(`${h}T12:00:00Z`) - Date.parse(`${p.vencimento}T12:00:00Z`)) / DIA);
      // Faixa de atraso ("faixa1" a "faixa4"): pela idade de cada parcela, a mesma regra de agregarAReceber.
      const faixa = /^faixa([1-4])$/.exec(e.chave ?? "");
      const LIMITES = [0, 30, 60, 90, Infinity];
      const filtro = faixa
        ? (p: ParcelaItem) => p.vencimento < h && diasDe(p) > LIMITES[Number(faixa[1]) - 1]! && diasDe(p) <= LIMITES[Number(faixa[1])]!
        : e.tipo === "paciente"
          ? (p: ParcelaItem) => p.chave === e.chave && p.vencimento < h
          : e.chave === "avencer"
            ? (p: ParcelaItem) => p.vencimento >= h && p.vencimento <= lim
            : (p: ParcelaItem) => p.vencimento < h;
      linhas = foto.parcelasAbertas
        .filter(filtro)
        .map((p) => ({
          id: `m${p.id}`,
          data: p.vencimento,
          nome: p.paciente,
          descricao: p.descricao || undefined,
          dias: Math.round((Date.parse(`${h}T12:00:00Z`) - Date.parse(`${p.vencimento}T12:00:00Z`)) / DIA),
          origem: "MedX" as const,
          valor: p.valor,
        }))
        .sort((a, b) => (e.chave === "avencer" ? (a.data ?? "").localeCompare(b.data ?? "") : b.dias - a.dias || b.valor - a.valor));
      break;
    }
    case "origem": {
      // Mesma regra de "De onde veio o dinheiro": a barra (ou "Outros", as que passam do limite de barras) e a sua lista.
      if (!comMedx) break;
      const i = (e.chave ?? "").indexOf("|");
      const grupo = (i > 0 ? (e.chave ?? "").slice(0, i) : "") as GrupoOrigem;
      const nome = i > 0 ? (e.chave ?? "").slice(i + 1) : "";
      if (!(grupo in BARRAS_ORIGEM)) break;
      const mesAtual = mesDe(e.hoje);
      const ranking =
        grupo === "tipo"
          ? tresMesesReceita(foto!.receitasMesTipo, mesAtual)
          : grupo === "conta"
            ? tresMesesReceita(foto!.receitasMesConta, mesAtual)
            : grupo === "profissional"
              ? (foto!.profissionais ?? [])
              : (foto!.procedimentos ?? []);
      const nomes = new Set(nome === OUTROS_ORIGEM ? ranking.slice(BARRAS_ORIGEM[grupo]).map((x) => x.nome) : [nome]);
      const faturas = (foto!.fonteEntradas ?? "recebimentos") === "faturas";
      if (grupo === "tipo" || grupo === "conta") {
        const meses = new Set([mesAtual, mesAnterior(mesAtual, 1), mesAnterior(mesAtual, 2), mesAnterior(mesAtual, 3)]);
        const campo = (x: EntradaItem) => (grupo === "conta" ? x.conta : faturas ? x.profissional : x.tipo) ?? "";
        linhas = ordenar(entradas((x) => meses.has(mesDe(x.dia)) && nomes.has(campo(x))));
      } else if (grupo === "profissional") {
        // Faturas dos 90 dias até a leitura. Foto antiga sem a lista: usa as entradas quando elas já são as faturas.
        const ini90 = somaDias(foto!.hoje, -89);
        if (foto!.faturasLista)
          linhas = ordenar(
            foto!.faturasLista
              .filter((f) => f.dia >= ini90 && nomes.has(f.profissional))
              .map((f) => ({ id: `m${f.id}`, data: f.dia, nome: f.paciente, descricao: f.profissional, situacao: f.situacao, origem: "MedX" as const, valor: f.valor })),
          );
        else if (faturas && foto!.entradasLista) linhas = ordenar(entradas((x) => x.dia >= ini90 && x.dia <= foto!.hoje && nomes.has(x.profissional ?? "")));
        else semLista = true;
      } else if (!foto!.itensLista) semLista = true;
      else
        linhas = ordenar(
          foto!.itensLista
            .filter((x) => nomes.has(x.procedimento))
            .map((x) => ({ id: `m${x.faturaId}-${x.id}`, data: x.dia, nome: x.paciente, descricao: x.procedimento, extra: `${x.quantidade} vendido(s)`, origem: "MedX" as const, valor: x.valor })),
        );
      break;
    }
    case "saude": {
      // Base dos indicadores: os 3 meses fechados antes do mês atual.
      const mesAtual = mesDe(e.hoje);
      const ultimos3 = [1, 2, 3].map((n) => mesAnterior(mesAtual, n));
      const nos3 = (dia: string) => ultimos3.includes(mesDe(dia));
      if (e.chave === "pacientes" || e.chave === "ticket") {
        const meses = e.chave === "pacientes" ? [mesAtual] : ultimos3;
        const brutas = entradas((i) => meses.includes(mesDe(i.dia)));
        const porId = new Map((foto?.entradasLista ?? []).map((x) => [`m${x.id}`, x]));
        const por = new Map<string, LinhaDetalhe & { n: number }>();
        for (const l of brutas) {
          const item = porId.get(l.id)!;
          const k = `${mesDe(item.dia)}|${item.pacienteId ?? "sem"}`;
          const x = por.get(k) ?? { id: k, data: mesDe(item.dia), nome: item.pacienteId == null ? "Sem paciente identificado" : item.paciente, valor: 0, n: 0, origem: "MedX" as const };
          x.valor = r2(x.valor + l.valor);
          x.n++;
          por.set(k, x);
        }
        linhas = [...por.values()].map(({ n, ...l }) => ({ ...l, extra: `${n} lançamento(s)` })).sort((a, b) => (b.data ?? "").localeCompare(a.data ?? "") || b.valor - a.valor);
        const pacientes = [...por.keys()].filter((k) => !k.endsWith("|sem")).length;
        subtotais.push({ rotulo: "Pacientes", valor: pacientes });
        if (e.chave === "ticket") subtotais.push({ rotulo: "Ticket médio", valor: pacientes ? r2(soma(linhas) / pacientes) : 0 });
        break;
      }
      const todas = [...despesasMedx((d) => nos3(d.dia)), ...pagasPainel((p) => nos3(p.dia))];
      linhas = ordenar(
        e.chave === "insumos"
          ? todas.filter((l) => l.descricao === CATEGORIAS.insumos)
          : e.chave === "variaveis"
            ? todas.filter((l) => l.grupo === "variável")
            : e.chave === "fixos"
              ? todas.filter((l) => l.grupo === "fixo")
              : todas,
      );
      if (!e.chave || e.chave === "todas") subtotais.push({ rotulo: "Custo fixo (3 meses)", valor: soma(linhas.filter((l) => l.grupo === "fixo")) }, { rotulo: "Custo variável (3 meses)", valor: soma(linhas.filter((l) => l.grupo === "variável")) });
      const receita3 = r2(ultimos3.reduce((s, m) => s + (comMedx ? Object.entries(foto!.receitasDia).reduce((t, [d, v]) => (mesDe(d) === m ? t + v : t), 0) : 0), 0));
      subtotais.push({ rotulo: "Receita (3 meses)", valor: receita3 });
      break;
    }
  }
  return {
    tipo: e.tipo,
    chave: e.chave ?? null,
    mes,
    ateDia: e.ateDia ?? null,
    fonteEntradas: foto?.fonteEntradas ?? "recebimentos",
    medxLidoEm: foto?.geradoEm ?? null,
    semLista,
    linhas,
    total: soma(linhas),
    subtotais,
  };
}

/** Rota GET /api/financeiro/detalhe: lê a foto do MedX e as contas do painel e monta a lista. */
export async function detalheFinanceiro(db: Db, q: { tipo: TipoDetalhe; centro: Centro; mes?: string; ateDia?: number; chave?: string }, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const mes = q.mes ?? mesDe(hoje);
  const foto = await lerFotoMedx(db);
  const desde = `${mesAnterior(mesDe(hoje), 12)}-01`;
  const precisaPainel = q.tipo === "saidas" || q.tipo === "categoria" || q.tipo === "saude";
  const [painel, abertas] = precisaPainel ? await Promise.all([lerPainel(db, q.centro, desde), q.tipo === "categoria" ? lerAbertas(db, q.centro, mesDe(hoje)) : Promise.resolve([])]) : [[], []];
  return montarDetalhe({ hoje, centro: q.centro, foto, painel, abertas, tipo: q.tipo, mes, ateDia: q.ateDia, chave: q.chave });
}
