import { and, asc, eq, gte, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { estoqueItens, estoqueLotes, estoqueSaldos, fornecedores, sincronizacoes, type Usuario } from "../db/schema.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import type { ItemEstoque, LoteEstoque } from "../connectors/medx/tipos.js";
import { diaNaClinica } from "../lib/datas.js";
import { DEMO_ID0 } from "../lib/demo.js";
import { origemDoPrazo, prazoDoItem } from "./fornecedorRegras.js";
import { lerRegra } from "./regras.js";

/**
 * E1 · Estoque × mínimo × consumo, lido do MedX (T7a). O MedX dá saldo, mínimo, próximo
 * vencimento e lotes (FEFO), mas não as movimentações: o painel guarda o saldo de cada dia
 * e calcula o consumo pela queda do saldo (entradas são ignoradas). Daí saem a cobertura em
 * dias, o mínimo sugerido (consumo × (prazo de entrega + margem)) e os alertas.
 */

const DIA = 86400_000;

export class ErroEstoque extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

/**
 * Consumo médio por dia (puro). Soma só as quedas de saldo entre dias seguidos com leitura
 * (subida = entrada de compra) e divide pelos dias cobertos.
 */
export function consumoDiario(serie: { dia: string; saldo: number }[]): { porDia: number | null; dias: number; saidas: number } {
  const s = [...serie].sort((a, b) => a.dia.localeCompare(b.dia));
  let saidas = 0;
  let dias = 0;
  for (let i = 1; i < s.length; i++) {
    const gap = Math.round((new Date(s[i]!.dia).getTime() - new Date(s[i - 1]!.dia).getTime()) / DIA);
    if (gap <= 0) continue;
    dias += gap;
    saidas += Math.max(0, s[i - 1]!.saldo - s[i]!.saldo);
  }
  // Menos de uma semana de leituras: ainda não dá para afirmar o consumo.
  return { porDia: dias >= 7 ? saidas / dias : null, dias, saidas };
}

export type SituacaoItem = "negativo" | "zerado" | "abaixo" | "repor" | "ok" | "sem_consumo" | "parado";

/** Situações que pedem ação: entram em "Pedem ação", no número do menu e no pedido sugerido. */
export const PEDEM_ACAO: SituacaoItem[] = ["negativo", "zerado", "abaixo", "repor"];

/**
 * Situação do item (pura).
 * - negativo: saldo abaixo de zero no MedX (saiu mais do que entrou: falta lançar uma entrada);
 * - parado: saldo zero e nenhuma saída desde que o painel começou a ler (item que a clínica não usa);
 * - zerado: saldo zero de um item que teve saída; abaixo do mínimo do MedX; repor (cobertura curta); ok.
 */
export function avaliarItem(a: { saldo: number; minimoMedx: number | null; consumoDia: number | null; prazo: number; margem: number; teveSaida?: boolean }) {
  const cobertura = a.consumoDia && a.consumoDia > 0 ? Math.floor(a.saldo / a.consumoDia) : null;
  const minimoSugerido = a.consumoDia && a.consumoDia > 0 ? Math.ceil(a.consumoDia * (a.prazo + a.margem)) : null;
  let situacao: SituacaoItem;
  if (a.saldo < 0) situacao = "negativo";
  else if (a.saldo <= 0 && a.teveSaida === false) situacao = "parado";
  else if (a.saldo <= 0) situacao = "zerado";
  else if (a.minimoMedx != null && a.minimoMedx > 0 && a.saldo < a.minimoMedx) situacao = "abaixo";
  else if (cobertura != null && cobertura < a.prazo + a.margem) situacao = "repor";
  else if (a.consumoDia == null || a.consumoDia === 0) situacao = "sem_consumo";
  else situacao = "ok";
  return { cobertura, minimoSugerido, situacao };
}

/**
 * Lê itens e lotes do MedX, atualiza o espelho e grava o saldo do dia. A API não lista o
 * estoque inteiro: exige busca por nome (2+ letras) ou "somente abaixo do mínimo". Por isso
 * o painel acompanha (1) todos os itens abaixo do mínimo e (2) os itens que a equipe incluiu
 * pela busca — cada um relido pelo nome. Lotes: por item acompanhado + alertas de vencimento.
 */
/**
 * Trechos de busca da varredura: apresentações comuns da clínica e sílabas frequentes em português.
 * A ordem importa: os primeiros acham a maior parte do catálogo; a varredura para cedo quando
 * várias buscas seguidas não trazem item novo.
 */
export const TRECHOS_VARREDURA = [
  // Pares de letras mais comuns primeiro: cada um pega itens de qualquer apresentação.
  "AR", "ER", "OR", "AN", "EN", "IN", "ON", "AL", "TA", "TE", "RA", "MA", "CO", "DE", "NA", "TI", "TO", "RE", "RI", "RO",
  "NE", "NO", "ME", "MI", "MO", "CA", "DA", "DO", "LA", "LI", "PA", "PO", "SA", "SE", "VI", "TR", "PR", "CR", "UM", "UL",
  "IC", "AC", "EL", "IL", "OL", "AS", "ES", "IS", "OS",
  // Apresentações comuns, para o que ainda faltar.
  "AMPOLA", "FRASCO", "INJET", "IMPLANTE", "POTE", "SORO", "CAPS", "COMP", "SACH", "KIT", "CAIXA", "BOLSA", "UNID", "TUBO", "PELLET", "BUJ",
];
/** Buscas que sempre são feitas, antes de valer a parada por falta de item novo. */
export const VARREDURA_MINIMO = 25;
/** Buscas seguidas sem nenhum item novo que encerram a varredura (depois do mínimo). */
export const VARREDURA_PARA_APOS = 8;

/** Varre o catálogo do MedX pela busca e junta tudo em `lidos`. Devolve quantas buscas fez e quantos itens novos achou. */
export async function varrerCatalogo(medx: Pick<MedxCliente, "itensEstoque">, lidos: Map<number, ItemEstoque>, trechos = TRECHOS_VARREDURA, minimo = VARREDURA_MINIMO) {
  let buscas = 0;
  let semNovos = 0;
  const antes = lidos.size;
  for (const t of trechos) {
    const r = await medx.itensEstoque({ query: t, incluirOcultos: true });
    buscas++;
    let novos = 0;
    for (const i of r) {
      if (!lidos.has(i.itemId)) novos++;
      lidos.set(i.itemId, i);
    }
    semNovos = novos ? 0 : semNovos + 1;
    if (buscas >= minimo && semNovos >= VARREDURA_PARA_APOS) break;
  }
  return { buscas, novos: lidos.size - antes };
}

export async function sincronizarEstoque(db: Db, medx: MedxCliente, agora = new Date()) {
  const dia = diaNaClinica(agora);
  const lidos = new Map<number, ItemEstoque>();
  for (const i of await medx.itensEstoque({ somenteAbaixoDoMinimo: true, incluirOcultos: true })) lidos.set(i.itemId, i);
  // Leitura completa: o MedX não lista o estoque inteiro, então o painel varre a busca com trechos
  // comuns de nome e apresentação (a busca olha nome, apresentação, marca e código de barras).
  // Assim o consumo de TODOS os itens é medido desde já, e não só depois que ficam abaixo do mínimo.
  const varredura = await varrerCatalogo(medx, lidos);
  const conhecidos = await db.select({ itemId: estoqueItens.itemId, nome: estoqueItens.nome }).from(estoqueItens);
  const naoAchados: number[] = [];
  for (const c of conhecidos) {
    if (lidos.has(c.itemId)) continue;
    // Item de demonstração não existe no MedX: não gasta busca nem entra em "não encontrados".
    if (c.itemId >= DEMO_ID0 && c.nome.includes("(demo)")) continue;
    const termo = c.nome.trim().slice(0, 100);
    if (termo.length < 2) continue;
    const r = await medx.itensEstoque({ query: termo, incluirOcultos: true });
    for (const i of r) lidos.set(i.itemId, i);
    if (!r.some((i) => i.itemId === c.itemId)) naoAchados.push(c.itemId);
  }
  for (const i of lidos.values()) await gravarItem(db, i, dia);

  // Lotes dos itens com saldo (substitui o retrato anterior de cada um). Item sem saldo, oculto ou
  // deixado de lado pela equipe não tem lote a mostrar.
  const deixados = new Set((await db.select({ itemId: estoqueItens.itemId }).from(estoqueItens).where(sql`${estoqueItens.deixadoEm} is not null`)).map((x) => x.itemId));
  let nLotes = 0;
  for (const [itemId, item] of lidos) {
    if (item.oculto || item.saldoTotal <= 0 || deixados.has(itemId)) {
      await db.delete(estoqueLotes).where(and(eq(estoqueLotes.itemId, itemId), sql`${estoqueLotes.vencido} = false`));
      continue;
    }
    const lotes = await medx.lotesEstoque({ itemId });
    await db.transaction(async (tx) => {
      await tx.delete(estoqueLotes).where(eq(estoqueLotes.itemId, itemId));
      if (lotes.length) await tx.insert(estoqueLotes).values(lotes.map(paraLote));
    });
    nLotes += lotes.length;
  }
  // Vencidos e vencendo de itens que ninguém acompanha ainda: entram para não passar batido.
  for (const alerta of ["vencidos", "vencendo"] as const) {
    for (const l of await medx.lotesEstoque({ alerta })) {
      if (lidos.has(l.itemId)) continue;
      await db
        .insert(estoqueItens)
        .values({ itemId: l.itemId, nome: l.item ?? `Item ${l.itemId}`, saldo: "0", lidoEm: null })
        .onConflictDoNothing();
      const [ja] = await db.select({ id: estoqueLotes.id }).from(estoqueLotes).where(and(eq(estoqueLotes.itemId, l.itemId), sql`${estoqueLotes.lote} is not distinct from ${l.lote ?? null}`));
      if (!ja) await db.insert(estoqueLotes).values(paraLote(l));
    }
  }
  // Histórico de 400 dias basta para o consumo e para a comparação anual.
  await db.delete(estoqueSaldos).where(sql`${estoqueSaldos.dia} < current_date - 400`);
  const resumo = `${lidos.size} itens e ${nLotes} lotes lidos (${varredura.buscas} buscas no catálogo)${naoAchados.length ? ` · ${naoAchados.length} itens não encontrados pelo nome` : ""}`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "medx.estoque", executadaEm: new Date(), ok: true, resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo } });
  return { itens: lidos.size, lotes: nLotes, naoAchados: naoAchados.length };
}

/**
 * Validade como data (pura). O MedX guarda a validade do lote como texto digitado ("04/27",
 * "04/2027", "15/04/2027") e às vezes manda `vencimento` já em ISO. Mês/ano = último dia do mês.
 */
export function dataDeValidade(...valores: (string | null | undefined)[]): string | null {
  for (const v of valores) {
    const t = v?.trim();
    if (!t) continue;
    let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
    if (m) {
      const ano = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      const [d, mes] = [Number(m[1]), Number(m[2])];
      if (mes >= 1 && mes <= 12 && d >= 1 && d <= 31) return `${ano}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    m = t.match(/^(\d{1,2})[/.-](\d{2}|\d{4})$/);
    if (m) {
      const ano = m[2]!.length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
      const mes = Number(m[1]);
      if (mes >= 1 && mes <= 12) return new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
    }
  }
  return null;
}

const paraLote = (l: LoteEstoque) => ({
  itemId: l.itemId,
  lote: l.lote || null,
  validade: dataDeValidade(l.vencimento, l.validade),
  validadeTexto: l.validade || null,
  saldo: String(l.saldo),
  vencido: l.vencido,
  sugeridoFefo: l.sugeridoFefo,
});

async function gravarItem(db: Db, i: ItemEstoque, dia: string) {
  const valores = {
    nome: i.nome ?? `Item ${i.itemId}`,
    apresentacao: i.apresentacao ?? null,
    marca: i.marca ?? null,
    minimoMedx: i.estoqueMinimo == null ? null : String(i.estoqueMinimo),
    saldo: String(i.saldoTotal),
    abaixoDoMinimo: i.abaixoDoMinimo,
    proximoVencimento: dataDeValidade(i.proximoVencimento),
    oculto: i.oculto,
    saldos: i.saldos as object,
    lidoEm: new Date(),
    atualizadoEm: new Date(),
  };
  await db.insert(estoqueItens).values({ itemId: i.itemId, ...valores }).onConflictDoUpdate({ target: estoqueItens.itemId, set: valores });
  await db
    .insert(estoqueSaldos)
    .values({ itemId: i.itemId, dia, saldo: String(i.saldoTotal) })
    .onConflictDoUpdate({ target: [estoqueSaldos.itemId, estoqueSaldos.dia], set: { saldo: String(i.saldoTotal), lidoEm: new Date() } });
}

/** Busca no MedX pelo nome, para a equipe escolher quais itens o painel acompanha. */
export async function buscarNoMedx(db: Db, medx: MedxCliente, termo: string) {
  const t = termo.trim();
  if (t.length < 2) throw new ErroEstoque(400, "Digite pelo menos 2 letras.");
  const r = await medx.itensEstoque({ query: t.slice(0, 100), incluirOcultos: false });
  const ja = new Set((await db.select({ itemId: estoqueItens.itemId }).from(estoqueItens).where(sql`${estoqueItens.deixadoEm} is null`)).map((x) => x.itemId));
  return r.slice(0, 50).map((i) => ({ itemId: i.itemId, nome: i.nome, apresentacao: i.apresentacao, marca: i.marca, saldo: i.saldoTotal, estoqueMinimo: i.estoqueMinimo, acompanhado: ja.has(i.itemId) }));
}

/** Passa a acompanhar itens escolhidos na busca (grava já o saldo de hoje). */
export async function acompanhar(db: Db, medx: MedxCliente, u: Usuario, itens: { itemId: number; nome: string }[]) {
  const dia = diaNaClinica();
  let n = 0;
  for (const it of itens) {
    const r = await medx.itensEstoque({ query: it.nome.trim().slice(0, 100), incluirOcultos: true });
    const i = r.find((x) => x.itemId === it.itemId);
    if (!i) continue;
    await gravarItem(db, i, dia);
    await db.update(estoqueItens).set({ deixadoEm: null }).where(eq(estoqueItens.itemId, i.itemId));
    const lotes = await medx.lotesEstoque({ itemId: i.itemId });
    await db.delete(estoqueLotes).where(eq(estoqueLotes.itemId, i.itemId));
    if (lotes.length) await db.insert(estoqueLotes).values(lotes.map(paraLote));
    n++;
  }
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "estoque.acompanhar", { entidade: "estoque", dados: { itens: n } });
  return { incluidos: n };
}

/**
 * Deixa de acompanhar: o item some do painel e não volta na leitura seguinte (fica marcado).
 * O saldo continua sendo guardado; para voltar, a equipe inclui o item pela busca.
 */
export async function deixarDeAcompanhar(db: Db, u: Usuario, itemId: number) {
  const [i] = await db.update(estoqueItens).set({ deixadoEm: new Date() }).where(eq(estoqueItens.itemId, itemId)).returning({ itemId: estoqueItens.itemId });
  if (!i) throw new ErroEstoque(404, "Item não encontrado.");
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "estoque.deixar", { entidade: "estoque_item", entidadeId: itemId });
}

export async function ajustarItem(db: Db, u: Usuario, itemId: number, d: { prazoEntregaDias?: number | null; observacao?: string | null }) {
  const [i] = await db
    .update(estoqueItens)
    .set({ ...(d.prazoEntregaDias !== undefined ? { prazoEntregaDias: d.prazoEntregaDias } : {}), ...(d.observacao !== undefined ? { observacao: d.observacao?.slice(0, 300) ?? null } : {}), atualizadoEm: new Date() })
    .where(eq(estoqueItens.itemId, itemId))
    .returning({ itemId: estoqueItens.itemId });
  if (!i) throw new ErroEstoque(404, "Item não encontrado.");
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "estoque.item_ajustado", { entidade: "estoque_item", entidadeId: itemId, dados: d });
}

/** Tela S9: itens com consumo, cobertura, mínimo sugerido e alertas de vencimento. */
export async function painelEstoque(db: Db, agora = new Date()) {
  const [janela, prazoPadrao, margem, alertaVenc] = await Promise.all([
    lerRegra(db, "estoque.janela_consumo_dias"),
    lerRegra(db, "estoque.prazo_padrao_dias"),
    lerRegra(db, "estoque.margem_dias"),
    lerRegra(db, "estoque.vencimento_alerta_dias"),
  ]);
  const desde = diaNaClinica(new Date(agora.getTime() - janela * DIA));
  const limiteVenc = diaNaClinica(new Date(agora.getTime() + alertaVenc * DIA));
  const [itens, serie, lotes, sinc, comSaida, forn] = await Promise.all([
    db.select().from(estoqueItens).orderBy(asc(estoqueItens.nome)),
    db.select().from(estoqueSaldos).where(gte(estoqueSaldos.dia, desde)),
    db.select().from(estoqueLotes).where(sql`${estoqueLotes.saldo} > 0`).orderBy(asc(estoqueLotes.validade)),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "medx.estoque")),
    itensComSaida(db),
    db.select({ id: fornecedores.id, prazoEntregaDias: fornecedores.prazoEntregaDias }).from(fornecedores),
  ]);
  const prazoFornecedor = new Map(forn.map((f) => [f.id, f]));
  const porItem = new Map<number, { dia: string; saldo: number }[]>();
  for (const s of serie) porItem.set(s.itemId, [...(porItem.get(s.itemId) ?? []), { dia: s.dia, saldo: Number(s.saldo) }]);
  const lotesPorItem = new Map<number, typeof lotes>();
  for (const l of lotes) lotesPorItem.set(l.itemId, [...(lotesPorItem.get(l.itemId) ?? []), l]);

  const nomes = new Map(itens.map((i) => [i.itemId, i.nome]));
  // Só itens com saldo lido (os que entraram pelo alerta de vencimento aparecem só nos vencimentos).
  const linhas = itens.filter((i) => !i.oculto && !i.deixadoEm && i.lidoEm).map((i) => {
    const c = consumoDiario(porItem.get(i.itemId) ?? []);
    const fDoItem = i.fornecedorId ? prazoFornecedor.get(i.fornecedorId) : null;
    const prazo = prazoDoItem(i, fDoItem, prazoPadrao);
    const saldo = Number(i.saldo);
    const minimoMedx = i.minimoMedx == null ? null : Number(i.minimoMedx);
    const av = avaliarItem({ saldo, minimoMedx, consumoDia: c.porDia, prazo, margem, teveSaida: comSaida.has(i.itemId) });
    const ls = lotesPorItem.get(i.itemId) ?? [];
    return {
      itemId: i.itemId,
      nome: i.nome,
      apresentacao: i.apresentacao,
      marca: i.marca,
      saldo,
      minimoMedx,
      minimoSugerido: av.minimoSugerido,
      consumoDia: c.porDia == null ? null : Math.round(c.porDia * 100) / 100,
      consumoPeriodo: Math.round(c.saidas * 100) / 100,
      diasComLeitura: c.dias,
      cobertura: av.cobertura,
      prazoEntregaDias: i.prazoEntregaDias,
      prazoUsado: prazo,
      prazoOrigem: origemDoPrazo(i, fDoItem),
      situacao: av.situacao,
      proximoVencimento: i.proximoVencimento,
      observacao: i.observacao,
      lotes: ls.map((l) => ({ lote: l.lote, validade: l.validade, saldo: Number(l.saldo), vencido: l.vencido, fefo: l.sugeridoFefo })),
      vencendo: ls.filter((l) => !l.vencido && l.validade && l.validade <= limiteVenc).reduce((s, l) => s + Number(l.saldo), 0),
      vencidoComSaldo: ls.filter((l) => l.vencido).reduce((s, l) => s + Number(l.saldo), 0),
    };
  });
  const ordem: Record<SituacaoItem, number> = { negativo: 0, zerado: 1, abaixo: 2, repor: 3, ok: 4, sem_consumo: 5, parado: 6 };
  linhas.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || (a.cobertura ?? 1e9) - (b.cobertura ?? 1e9) || a.nome.localeCompare(b.nome));
  const fora = new Set(itens.filter((i) => i.oculto || i.deixadoEm).map((i) => i.itemId));
  const vencimentos = lotes
    .filter((l) => !fora.has(l.itemId) && (l.vencido || (l.validade && l.validade <= limiteVenc)))
    .map((l) => ({ itemId: l.itemId, item: nomes.get(l.itemId) ?? `Item ${l.itemId}`, lote: l.lote, validade: l.validade, saldo: Number(l.saldo), vencido: l.vencido }));
  const conta = (s: SituacaoItem) => linhas.filter((l) => l.situacao === s).length;
  const primeiraLeitura = serie.reduce<string | null>((m, s) => (!m || s.dia < m ? s.dia : m), null);
  return {
    regra: { janela, prazoPadrao, margem, alertaVenc },
    leitura: sinc[0] ? { em: sinc[0].executadaEm, resumo: sinc[0].resumo } : null,
    historicoDesde: primeiraLeitura,
    resumo: {
      itens: linhas.length,
      // Zerados que pedem compra: zero ou negativo de item em uso (os parados ficam de fora).
      zerados: conta("zerado") + conta("negativo"),
      negativos: conta("negativo"),
      parados: conta("parado"),
      abaixo: conta("abaixo"),
      repor: conta("repor"),
      semMinimo: linhas.filter((l) => !l.minimoMedx).length,
      lotesVencendo: vencimentos.filter((v) => !v.vencido).length,
      lotesVencidos: vencimentos.filter((v) => v.vencido).length,
    },
    itens: linhas,
    vencimentos,
  };
}

/** Itens cujo saldo caiu de um dia para o outro em algum momento do histórico guardado (até 400 dias). */
export async function itensComSaida(db: Db) {
  const r = await db.execute<{ item_id: number }>(sql`
    select distinct item_id from (
      select item_id, saldo, lag(saldo) over (partition by item_id order by dia) as anterior from ${estoqueSaldos}
    ) x where saldo < anterior`);
  return new Set(r.map((x) => Number(x.item_id)));
}

/**
 * Contador do menu: saldo negativo, zerado de item em uso e abaixo do mínimo.
 * Zerado parado (sem nenhuma saída no histórico) não conta: é item que a clínica não usa.
 */
export async function itensParaRepor(db: Db) {
  const [r] = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from ${estoqueItens} i
    where i.oculto = false and i.deixado_em is null and i.lido_em is not null
      and (
        i.saldo < 0
        or (i.saldo <= 0 and exists (
          select 1 from (select saldo, lag(saldo) over (order by dia) as anterior from ${estoqueSaldos} s where s.item_id = i.item_id) x
          where x.saldo < x.anterior))
        or (i.saldo > 0 and i.abaixo_do_minimo)
      )`);
  return Number(r?.n ?? 0);
}
