import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { IaSemOrcamento } from "../connectors/claude/cliente.js";
import { lerRegra } from "./regras.js";

/** Gasto com a IA hoje (dia de São Paulo), em US$. */
export async function gastoIaHoje(db: Db) {
  const r = await db.execute<{ total: string | null }>(sql`
    select coalesce(sum(custo_usd), 0) as total from ia_chamadas
    where em >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`);
  return Number(r[0]?.total ?? 0);
}

/** Pode chamar? (pura). Limite 0 = IA pausada. */
export const dentroDoLimite = (gastoUsd: number, limiteUsd: number) => limiteUsd > 0 && gastoUsd < limiteUsd;

/** Roda antes de cada chamada paga à Claude API. */
export async function garantirOrcamentoIa(db: Db) {
  const [gasto, limite] = await Promise.all([gastoIaHoje(db), lerRegra(db, "ia.limite_diario_usd")]);
  if (!dentroDoLimite(gasto, limite)) throw new IaSemOrcamento(gasto, limite);
}
