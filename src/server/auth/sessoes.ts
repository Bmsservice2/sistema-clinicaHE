import { and, eq, gt, lt, ne } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { dispositivosConfiaveis, sessoes, usuarios, type Usuario } from "../db/schema.js";
import { sha256, tokenAleatorio } from "../lib/crypto.js";

export const COOKIE_SESSAO = "he_sessao";

/**
 * 2FA no login. Desligado no código durante a fase de testes: o login pede só e-mail e senha.
 * Para religar, troque para true e publique. A prontidão acusa falta enquanto estiver false.
 */
export const DOIS_FATORES_LIGADO = false;
/** Navegador lembrado: dispensa o código do 2FA (a senha continua sendo pedida). */
export const COOKIE_DISPOSITIVO = "he_dispositivo";

export async function lembrarDispositivo(db: Db, usuarioId: string, dias: number, agente?: string) {
  const token = tokenAleatorio();
  const expiraEm = new Date(Date.now() + dias * 86_400_000);
  await db.insert(dispositivosConfiaveis).values({ tokenHash: sha256(token), usuarioId, agente, expiraEm });
  return { token, expiraEm };
}

/** true se o cookie é de um navegador lembrado por ESTE usuário e ainda vale. */
export async function dispositivoConfiavel(db: Db, usuarioId: string, token: string | undefined) {
  if (!token) return false;
  const [d] = await db
    .select({ id: dispositivosConfiaveis.id })
    .from(dispositivosConfiaveis)
    .where(and(eq(dispositivosConfiaveis.tokenHash, sha256(token)), eq(dispositivosConfiaveis.usuarioId, usuarioId), gt(dispositivosConfiaveis.expiraEm, new Date())))
    .limit(1);
  return !!d;
}

/** Troca de senha, "sair de todos", bloqueio ou 2FA zerado pelo admin: nenhum navegador continua lembrado. */
export async function esquecerDispositivos(db: Db, usuarioId: string) {
  await db.delete(dispositivosConfiaveis).where(eq(dispositivosConfiaveis.usuarioId, usuarioId));
}

export async function criarSessao(db: Db, usuarioId: string, horas: number, meta: { ip?: string; agente?: string; mfaOk?: boolean }) {
  const token = tokenAleatorio();
  const expiraEm = new Date(Date.now() + horas * 3600_000);
  await db.insert(sessoes).values({ tokenHash: sha256(token), usuarioId, ip: meta.ip, agente: meta.agente, expiraEm, mfaOk: meta.mfaOk ?? false });
  return { token, expiraEm };
}

export async function lerSessao(db: Db, token: string | undefined) {
  if (!token) return null;
  const [linha] = await db
    .select({ sessao: sessoes, usuario: usuarios })
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .where(and(eq(sessoes.tokenHash, sha256(token)), gt(sessoes.expiraEm, new Date())))
    .limit(1);
  if (!linha || !linha.usuario.ativo) return null;
  // "vista em" a cada 5 min no máximo, para não escrever em toda requisição.
  if (Date.now() - linha.sessao.vistaEm.getTime() > 5 * 60_000) {
    await db.update(sessoes).set({ vistaEm: new Date() }).where(eq(sessoes.id, linha.sessao.id));
  }
  return linha as { sessao: typeof sessoes.$inferSelect; usuario: Usuario };
}

export async function marcarMfa(db: Db, sessaoId: string) {
  await db.update(sessoes).set({ mfaOk: true }).where(eq(sessoes.id, sessaoId));
}

export async function encerrarSessao(db: Db, token: string) {
  await db.delete(sessoes).where(eq(sessoes.tokenHash, sha256(token)));
}

/** Derruba todas as sessões e esquece os navegadores lembrados (bloqueio, desativação, redefinição, "sair de todos"). */
export async function encerrarSessoesDoUsuario(db: Db, usuarioId: string) {
  await db.delete(sessoes).where(eq(sessoes.usuarioId, usuarioId));
  await esquecerDispositivos(db, usuarioId);
}

/** Troca de senha: derruba as outras sessões e mantém a atual. */
export async function encerrarOutrasSessoes(db: Db, usuarioId: string, manterSessaoId: string) {
  await db.delete(sessoes).where(and(eq(sessoes.usuarioId, usuarioId), ne(sessoes.id, manterSessaoId)));
}

export async function limparSessoesVencidas(db: Db) {
  await db.delete(sessoes).where(lt(sessoes.expiraEm, new Date()));
  await db.delete(dispositivosConfiaveis).where(lt(dispositivosConfiaveis.expiraEm, new Date()));
}
