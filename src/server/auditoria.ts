import type { Db } from "./db/client.js";
import { auditoria } from "./db/schema.js";

export type Ator =
  | { tipo: "usuario"; usuarioId: string; ip?: string | null }
  | { tipo: "sistema" | "ia" | "webhook" };

/**
 * Log de auditoria (B4). Toda ação relevante passa por aqui: quem aprovou,
 * o que a IA sugeriu, o que foi gravado no MedX, o que entrou por webhook.
 * Nunca guardar aqui texto clínico nem segredos.
 */
export async function auditar(
  db: Db,
  ator: Ator,
  acao: string,
  alvo?: { entidade?: string; entidadeId?: string | number | null; dados?: unknown },
) {
  await db.insert(auditoria).values({
    atorTipo: ator.tipo,
    usuarioId: ator.tipo === "usuario" ? ator.usuarioId : null,
    ip: ator.tipo === "usuario" ? (ator.ip ?? null) : null,
    acao,
    entidade: alvo?.entidade ?? null,
    entidadeId: alvo?.entidadeId != null ? String(alvo.entidadeId) : null,
    dados: alvo?.dados ?? null,
  });
}
