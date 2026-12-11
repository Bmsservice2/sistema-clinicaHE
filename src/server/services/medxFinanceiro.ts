import type { Db } from "../db/client.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import type { Lancamento } from "../connectors/medx/tipos.js";
import { diaNaClinica } from "../lib/datas.js";
import { CATEGORIAS, CHAVES_CATEGORIA, categoriaDoSubgrupo, type Categoria } from "./categorias.js";
import { lerRegra } from "./regras.js";

/**
 * C4 · Onde a despesa paga entra no MedX: a conta corrente (de onde saiu o dinheiro) e o subgrupo
 * do plano de contas (o que foi pago). As listas vêm da API do MedX (/financas/subgrupos e
 * /financas/contas-correntes) e a sugestão sai das despesas já pagas no próprio MedX nos últimos 90 dias.
 */

const DIA = 86400_000;
let cache: { em: number; dados: Awaited<ReturnType<typeof montar>> } | null = null;

/** Conta quantas vezes cada id aparece e devolve do mais usado ao menos usado (pura). */
export function maisUsados(ids: (number | null | undefined)[]) {
  const n = new Map<number, number>();
  for (const id of ids) if (id != null) n.set(id, (n.get(id) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([id, vezes]) => ({ id, vezes }));
}

/** De-para inicial categoria → subgrupo pelo nome dos subgrupos, preferindo os já usados em despesas (pura). */
export function sugerirCategorias(subgrupos: { id: number; nome?: string | null }[], usados: { id: number; vezes: number }[]) {
  const uso = new Map(usados.map((u) => [u.id, u.vezes]));
  const out: Partial<Record<Categoria, number>> = {};
  const ordenados = [...subgrupos].sort((a, b) => (uso.get(b.id) ?? 0) - (uso.get(a.id) ?? 0));
  for (const s of ordenados) {
    const c = s.nome ? categoriaDoSubgrupo(s.nome) : null;
    if (c && out[c] == null) out[c] = s.id;
  }
  return out;
}

async function montar(medx: MedxCliente, agora: Date) {
  const fim = diaNaClinica(agora);
  const ini = diaNaClinica(new Date(agora.getTime() - 89 * DIA));
  const [sub, contas, pagas] = await Promise.all([
    medx.catalogoCompleto("subgrupos"),
    medx.catalogoCompleto("contas-correntes"),
    medx.todos<Lancamento>("/financas/lancamentos", { tipo: "pagar", status: "pago", pagamentoInicio: ini, pagamentoFim: fim, limit: 100 }, 1000).catch(() => [] as Lancamento[]),
  ]);
  const contasUsadas = maisUsados(pagas.map((l) => l.conta?.id));
  const subgruposUsados = maisUsados(pagas.map((l) => l.subgrupo?.id));
  return {
    lidoEm: agora.toISOString(),
    subgrupos: sub.subgrupos.map((s) => ({ id: s.id, nome: s.nome ?? `Subgrupo ${s.id}`, grupoId: s.grupoId ?? null, usos: subgruposUsados.find((u) => u.id === s.id)?.vezes ?? 0 })),
    contas: contas.contasCorrentes.map((c) => ({ id: c.id, nome: c.nome ?? `Conta ${c.id}`, tipo: c.tipo ?? null, usos: contasUsadas.find((u) => u.id === c.id)?.vezes ?? 0 })),
    despesasLidas: pagas.length,
    sugestao: {
      contaId: contasUsadas[0]?.id ?? null,
      subgrupoId: subgruposUsados[0]?.id ?? null,
      categorias: sugerirCategorias(sub.subgrupos, subgruposUsados),
    },
  };
}

/** Listas do MedX + o que está configurado hoje + a sugestão. Lê o MedX no máximo a cada 10 min. */
export async function configuracaoMedx(db: Db, medx: MedxCliente | null, recarregar = false, agora = new Date()) {
  const [subgrupoId, contaId, categorias] = await Promise.all([
    lerRegra(db, "financeiro.medx_subgrupo_id"),
    lerRegra(db, "financeiro.medx_conta_id"),
    lerRegra(db, "financeiro.categorias_medx"),
  ]);
  const atual = { subgrupoId, contaId, categorias };
  const nomesCategorias = CHAVES_CATEGORIA.map((c) => ({ chave: c, nome: CATEGORIAS[c] }));
  if (!medx) return { conectado: false as const, atual, categorias: nomesCategorias };
  if (recarregar || !cache || agora.getTime() - cache.em > 10 * 60_000) cache = { em: agora.getTime(), dados: await montar(medx, agora) };
  return { conectado: true as const, atual, categorias: nomesCategorias, ...cache.dados };
}
