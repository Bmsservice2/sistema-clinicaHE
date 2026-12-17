import { and, eq, inArray, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { excecoes } from "../db/schema.js";

/**
 * Tarefa que caiu na fila de falhas (pura). O erro da própria rotina já virou exceção no worker;
 * aqui só entra o que o worker não vê: a tarefa interrompida por passar do tempo máximo da fila.
 */
export function excecaoDaFalha(
  job: { sourceName?: string | null; sourceOutput?: unknown; sourceRetryCount?: number | null; data?: unknown },
  titulos: Record<string, string>,
) {
  const msg = (job.sourceOutput as { message?: string } | null)?.message ?? "";
  if (!job.sourceName || !/timed out|heartbeat/i.test(msg)) return null;
  return {
    origem: job.sourceName.split(".")[0]!,
    titulo: titulos[job.sourceName] ?? job.sourceName,
    detalhe:
      "Tempo esgotado: a rotina passou do tempo máximo e foi interrompida, sem erro. Ela roda de novo no próximo horário; se repetir, avise a BMS.",
    fila: job.sourceName,
    dadosJob: (job.data ?? {}) as object,
    tentativas: (job.sourceRetryCount ?? 0) + 1,
  };
}

/**
 * A mesma tarefa (mesma fila e mesmos dados) voltou a funcionar: as exceções abertas dela se
 * resolvem sozinhas. Tarefas de um item só (uma mensagem, um pagamento) só resolvem a do mesmo item.
 */
export async function resolverExcecoesDaTarefa(db: Db, fila: string, dados: unknown) {
  const r = await db
    .update(excecoes)
    .set({ status: "resolvida", resolvidaEm: new Date(), resolvidaPor: null })
    .where(
      and(
        eq(excecoes.fila, fila),
        inArray(excecoes.status, ["aberta", "reprocessando"]),
        sql`coalesce(${excecoes.dadosJob}, '{}'::jsonb) = ${JSON.stringify(dados ?? {})}::jsonb`,
      ),
    )
    .returning({ id: excecoes.id });
  if (r.length)
    await auditar(db, { tipo: "sistema" }, "excecao.resolvida_sozinha", { entidade: "excecao", entidadeId: r.map((x) => x.id).join(","), dados: { fila, quantas: r.length } });
  return r.length;
}
