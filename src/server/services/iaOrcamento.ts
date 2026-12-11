import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { IaSemOrcamento } from "../connectors/claude/cliente.js";
import { lerRegra } from "./regras.js";

const TZ = "America/Sao_Paulo";

/** Gasto em US$ desde o início do dia ou do mês (horário de São Paulo): soma do custo de cada chamada registrada. */
async function gastoDesde(db: Db, periodo: "day" | "month") {
  const r = await db.execute<{ total: string | null }>(sql`
    select coalesce(sum(custo_usd), 0) as total from ia_chamadas
    where em >= (date_trunc(${periodo}, now() at time zone ${TZ}) at time zone ${TZ})`);
  return Number(r[0]?.total ?? 0);
}

/** Gasto com a IA hoje (dia de São Paulo), em US$. */
export const gastoIaHoje = (db: Db) => gastoDesde(db, "day");

/** Gasto com a IA no mês corrente (mês de São Paulo), em US$. */
export const gastoIaMes = (db: Db) => gastoDesde(db, "month");

/** Pode chamar? (pura). Limite 0 = IA pausada. */
export const dentroDoLimite = (gastoUsd: number, limiteUsd: number) => limiteUsd > 0 && gastoUsd < limiteUsd;

/** Roda antes de cada chamada paga à Claude API: respeita o teto do dia e o do mês. */
export async function garantirOrcamentoIa(db: Db) {
  const [hoje, limiteDia, mes, limiteMes] = await Promise.all([gastoIaHoje(db), lerRegra(db, "ia.limite_diario_usd"), gastoIaMes(db), lerRegra(db, "ia.limite_mensal_usd")]);
  if (!dentroDoLimite(mes, limiteMes)) throw new IaSemOrcamento(mes, limiteMes, "mes");
  if (!dentroDoLimite(hoje, limiteDia)) throw new IaSemOrcamento(hoje, limiteDia, "dia");
}

/**
 * Projeção do gasto do mês (pura): média por dia já corrido × dias do mês.
 * Só sai depois de 24 h de mês, para não multiplicar poucas horas por 30.
 */
export function projetarMes(gastoUsd: number, diasCorridos: number, diasNoMes: number): number | null {
  if (diasCorridos < 1) return null;
  return (gastoUsd / diasCorridos) * diasNoMes;
}

/** Uso da IA no mês, para a barra de uso: tudo somado das chamadas registradas em ia_chamadas. */
export async function usoIaMes(db: Db) {
  const [tot] = await db.execute<{
    chamadas: number; entrada: string; saida: string; lidos: string; gravados: string;
    corridos: string; dias_mes: number; mes: string;
  }>(sql`
    with lim as (select date_trunc('month', now() at time zone ${TZ}) as ini)
    select count(*)::int as chamadas,
      coalesce(sum(tokens_entrada), 0) as entrada,
      coalesce(sum(tokens_saida), 0) as saida,
      coalesce(sum(tokens_cache_lidos), 0) as lidos,
      coalesce(sum(tokens_cache_gravados), 0) as gravados,
      extract(epoch from ((now() at time zone ${TZ}) - (select ini from lim))) / 86400 as corridos,
      extract(day from ((select ini from lim) + interval '1 month' - interval '1 day'))::int as dias_mes,
      to_char((select ini from lim), 'YYYY-MM') as mes
    from ia_chamadas
    where em >= ((select ini from lim) at time zone ${TZ})`);
  const grupos = await db.execute<{ finalidade: string; chamadas: number; custo: string; tokens: string }>(sql`
    select finalidade, count(*)::int as chamadas, coalesce(sum(custo_usd), 0) as custo,
      coalesce(sum(coalesce(tokens_entrada,0) + coalesce(tokens_saida,0) + coalesce(tokens_cache_lidos,0) + coalesce(tokens_cache_gravados,0)), 0) as tokens
    from ia_chamadas
    where em >= (date_trunc('month', now() at time zone ${TZ}) at time zone ${TZ})
    group by finalidade`);
  const porFinalidade = grupos
    .map((g) => ({ finalidade: g.finalidade, chamadas: g.chamadas, custoUsd: Number(g.custo), tokens: Number(g.tokens) }))
    .sort((a, b) => b.custoUsd - a.custoUsd);
  const [limiteMensalUsd, limiteDiarioUsd, gastoHojeUsd] = await Promise.all([lerRegra(db, "ia.limite_mensal_usd"), lerRegra(db, "ia.limite_diario_usd"), gastoIaHoje(db)]);
  const t = tot!;
  const gastoUsd = porFinalidade.reduce((a, f) => a + f.custoUsd, 0);
  const tokens = { entrada: Number(t.entrada), saida: Number(t.saida), cacheLidos: Number(t.lidos), cacheGravados: Number(t.gravados) };
  const diasCorridos = Number(t.corridos);
  return {
    mes: t.mes,
    gastoUsd,
    chamadas: t.chamadas,
    tokens: { ...tokens, total: tokens.entrada + tokens.saida + tokens.cacheLidos + tokens.cacheGravados },
    limiteMensalUsd,
    limiteDiarioUsd,
    gastoHojeUsd,
    diasCorridos,
    diasNoMes: t.dias_mes,
    projecaoUsd: projetarMes(gastoUsd, diasCorridos, t.dias_mes),
    porFinalidade,
  };
}
