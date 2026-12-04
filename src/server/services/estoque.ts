import { and, asc, eq, gte, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { estoqueItens, estoqueLotes, estoqueSaldos, sincronizacoes, type Usuario } from "../db/schema.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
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

/** Lê itens e lotes do MedX, atualiza o espelho e grava o saldo do dia. */
export async function sincronizarEstoque(db: Db, medx: MedxCliente, agora = new Date()) {
  const itens = await medx.itensEstoque({ incluirOcultos: true });
  const dia = diaNaClinica(agora);
  for (const i of itens) {
    const valores = {
      nome: i.nome ?? `Item ${i.itemId}`,
      apresentacao: i.apresentacao ?? null,
      marca: i.marca ?? null,
      minimoMedx: i.estoqueMinimo == null ? null : String(i.estoqueMinimo),
      saldo: String(i.saldoTotal),
      abaixoDoMinimo: i.abaixoDoMinimo,
      proximoVencimento: i.proximoVencimento ? i.proximoVencimento.slice(0, 10) : null,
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
  const lotes = await medx.lotesEstoque({});
  await db.transaction(async (tx) => {
    await tx.delete(estoqueLotes);
    if (lotes.length)
      await tx.insert(estoqueLotes).values(
        lotes.map((l) => ({
          itemId: l.itemId,
          lote: l.lote ?? null,
          validade: l.validade ? l.validade.slice(0, 10) : null,
          saldo: String(l.saldo),
          vencido: l.vencido,
          sugeridoFefo: l.sugeridoFefo,
        })),
      );
  });
  // Histórico de 400 dias basta para o consumo e para a comparação anual.
  await db.delete(estoqueSaldos).where(sql`${estoqueSaldos.dia} < current_date - 400`);
  const resumo = `${itens.length} itens e ${lotes.length} lotes lidos`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "medx.estoque", executadaEm: new Date(), ok: true, resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo } });
  return { itens: itens.length, lotes: lotes.length };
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
    db.select().from(estoqueItens).where(eq(estoqueItens.oculto, false)).orderBy(asc(estoqueItens.nome)),
    db.select().from(estoqueSaldos).where(gte(estoqueSaldos.dia, desde)),
    db.select().from(estoqueLotes).where(sql`${estoqueLotes.saldo} > 0`).orderBy(asc(estoqueLotes.validade)),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "medx.estoque")),
  ]);
  const porItem = new Map<number, { dia: string; saldo: number }[]>();
  for (const s of serie) porItem.set(s.itemId, [...(porItem.get(s.itemId) ?? []), { dia: s.dia, saldo: Number(s.saldo) }]);
  const lotesPorItem = new Map<number, typeof lotes>();
  for (const l of lotes) lotesPorItem.set(l.itemId, [...(lotesPorItem.get(l.itemId) ?? []), l]);

  const linhas = itens.map((i) => {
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
    .map((l) => ({ itemId: l.itemId, item: itens.find((i) => i.itemId === l.itemId)?.nome ?? `Item ${l.itemId}`, lote: l.lote, validade: l.validade, saldo: Number(l.saldo), vencido: l.vencido }));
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
    .where(and(eq(estoqueItens.oculto, false), sql`(${estoqueItens.saldo} <= 0 or ${estoqueItens.abaixoDoMinimo})`));
  return r?.n ?? 0;
}
