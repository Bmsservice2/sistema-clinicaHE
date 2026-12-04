import { and, asc, eq, gte, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { estoqueItens, estoqueLotes, estoqueSaldos, sincronizacoes, type Usuario } from "../db/schema.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import type { ItemEstoque, LoteEstoque } from "../connectors/medx/tipos.js";
import { diaNaClinica } from "../lib/datas.js";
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

export type SituacaoItem = "zerado" | "abaixo" | "repor" | "ok" | "sem_consumo";

/** Situação do item (pura): zerado, abaixo do mínimo do MedX, cobertura menor que prazo + margem, ok. */
export function avaliarItem(a: { saldo: number; minimoMedx: number | null; consumoDia: number | null; prazo: number; margem: number }) {
  const cobertura = a.consumoDia && a.consumoDia > 0 ? Math.floor(a.saldo / a.consumoDia) : null;
  const minimoSugerido = a.consumoDia && a.consumoDia > 0 ? Math.ceil(a.consumoDia * (a.prazo + a.margem)) : null;
  let situacao: SituacaoItem;
  if (a.saldo <= 0) situacao = "zerado";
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
export async function sincronizarEstoque(db: Db, medx: MedxCliente, agora = new Date()) {
  const dia = diaNaClinica(agora);
  const lidos = new Map<number, ItemEstoque>();
  for (const i of await medx.itensEstoque({ somenteAbaixoDoMinimo: true, incluirOcultos: true })) lidos.set(i.itemId, i);
  const conhecidos = await db.select({ itemId: estoqueItens.itemId, nome: estoqueItens.nome }).from(estoqueItens);
  const naoAchados: number[] = [];
  for (const c of conhecidos) {
    if (lidos.has(c.itemId)) continue;
    const termo = c.nome.trim().slice(0, 100);
    if (termo.length < 2) continue;
    const r = await medx.itensEstoque({ query: termo, incluirOcultos: true });
    for (const i of r) lidos.set(i.itemId, i);
    if (!r.some((i) => i.itemId === c.itemId)) naoAchados.push(c.itemId);
  }
  for (const i of lidos.values()) await gravarItem(db, i, dia);

  // Lotes dos itens acompanhados (substitui o retrato anterior de cada um).
  let nLotes = 0;
  for (const itemId of lidos.keys()) {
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
  const resumo = `${lidos.size} itens e ${nLotes} lotes lidos${naoAchados.length ? ` · ${naoAchados.length} itens não encontrados pelo nome` : ""}`;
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
  const ja = new Set((await db.select({ itemId: estoqueItens.itemId }).from(estoqueItens)).map((x) => x.itemId));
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
    const lotes = await medx.lotesEstoque({ itemId: i.itemId });
    await db.delete(estoqueLotes).where(eq(estoqueLotes.itemId, i.itemId));
    if (lotes.length) await db.insert(estoqueLotes).values(lotes.map(paraLote));
    n++;
  }
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "estoque.acompanhar", { entidade: "estoque", dados: { itens: n } });
  return { incluidos: n };
}

/** Deixa de acompanhar (o histórico fica). Itens abaixo do mínimo voltam sozinhos. */
export async function deixarDeAcompanhar(db: Db, u: Usuario, itemId: number) {
  await db.delete(estoqueLotes).where(eq(estoqueLotes.itemId, itemId));
  await db.delete(estoqueItens).where(eq(estoqueItens.itemId, itemId));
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
  const [itens, serie, lotes, sinc] = await Promise.all([
    db.select().from(estoqueItens).orderBy(asc(estoqueItens.nome)),
    db.select().from(estoqueSaldos).where(gte(estoqueSaldos.dia, desde)),
    db.select().from(estoqueLotes).where(sql`${estoqueLotes.saldo} > 0`).orderBy(asc(estoqueLotes.validade)),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "medx.estoque")),
  ]);
  const porItem = new Map<number, { dia: string; saldo: number }[]>();
  for (const s of serie) porItem.set(s.itemId, [...(porItem.get(s.itemId) ?? []), { dia: s.dia, saldo: Number(s.saldo) }]);
  const lotesPorItem = new Map<number, typeof lotes>();
  for (const l of lotes) lotesPorItem.set(l.itemId, [...(lotesPorItem.get(l.itemId) ?? []), l]);

  const nomes = new Map(itens.map((i) => [i.itemId, i.nome]));
  // Só itens com saldo lido (os que entraram pelo alerta de vencimento aparecem só nos vencimentos).
  const linhas = itens.filter((i) => !i.oculto && i.lidoEm).map((i) => {
    const c = consumoDiario(porItem.get(i.itemId) ?? []);
    const prazo = i.prazoEntregaDias ?? prazoPadrao;
    const saldo = Number(i.saldo);
    const minimoMedx = i.minimoMedx == null ? null : Number(i.minimoMedx);
    const av = avaliarItem({ saldo, minimoMedx, consumoDia: c.porDia, prazo, margem });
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
      situacao: av.situacao,
      proximoVencimento: i.proximoVencimento,
      observacao: i.observacao,
      lotes: ls.map((l) => ({ lote: l.lote, validade: l.validade, saldo: Number(l.saldo), vencido: l.vencido, fefo: l.sugeridoFefo })),
      vencendo: ls.filter((l) => !l.vencido && l.validade && l.validade <= limiteVenc).reduce((s, l) => s + Number(l.saldo), 0),
      vencidoComSaldo: ls.filter((l) => l.vencido).reduce((s, l) => s + Number(l.saldo), 0),
    };
  });
  const ordem: Record<SituacaoItem, number> = { zerado: 0, abaixo: 1, repor: 2, ok: 3, sem_consumo: 4 };
  linhas.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || (a.cobertura ?? 1e9) - (b.cobertura ?? 1e9) || a.nome.localeCompare(b.nome));
  const vencimentos = lotes
    .filter((l) => l.vencido || (l.validade && l.validade <= limiteVenc))
    .map((l) => ({ itemId: l.itemId, item: nomes.get(l.itemId) ?? `Item ${l.itemId}`, lote: l.lote, validade: l.validade, saldo: Number(l.saldo), vencido: l.vencido }));
  const conta = (s: SituacaoItem) => linhas.filter((l) => l.situacao === s).length;
  const primeiraLeitura = serie.reduce<string | null>((m, s) => (!m || s.dia < m ? s.dia : m), null);
  return {
    regra: { janela, prazoPadrao, margem, alertaVenc },
    leitura: sinc[0] ? { em: sinc[0].executadaEm, resumo: sinc[0].resumo } : null,
    historicoDesde: primeiraLeitura,
    resumo: {
      itens: linhas.length,
      zerados: conta("zerado"),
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

/** Itens que pedem ação (zerados, abaixo do mínimo, cobertura curta): contador do menu. */
export async function itensParaRepor(db: Db) {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(estoqueItens)
    .where(and(eq(estoqueItens.oculto, false), sql`${estoqueItens.lidoEm} is not null`, sql`(${estoqueItens.saldo} <= 0 or ${estoqueItens.abaixoDoMinimo})`));
  return r?.n ?? 0;
}
