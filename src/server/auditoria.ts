import type { Db } from "./db/client.js";
import { sql } from "drizzle-orm";
import { auditoria } from "./db/schema.js";

export type Ator =
  | { tipo: "usuario"; usuarioId: string; ip?: string | null }
  | { tipo: "sistema" | "ia" | "webhook" };

/**
 * Log de auditoria (B4). Toda ação relevante passa por aqui: quem aprovou,
 * o que a IA sugeriu, o que foi gravado no MedX, o que entrou por webhook.
 * Nunca guardar aqui texto clínico nem segredos.
 * Só INSERT: um gatilho no banco recusa UPDATE, DELETE e TRUNCATE (drizzle/0024).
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
    // Nome e perfil do momento da ação: o registro continua legível se a conta mudar ou for excluída.
    usuarioNome: ator.tipo === "usuario" ? sql`(select nome from usuarios where id = ${ator.usuarioId})` : null,
    usuarioPerfil: ator.tipo === "usuario" ? sql`(select perfil::text from usuarios where id = ${ator.usuarioId})` : null,
    ip: ator.tipo === "usuario" ? (ator.ip ?? null) : null,
    acao,
    entidade: alvo?.entidade ?? null,
    entidadeId: alvo?.entidadeId != null ? String(alvo.entidadeId) : null,
    dados: alvo?.dados ?? null,
  });
}
