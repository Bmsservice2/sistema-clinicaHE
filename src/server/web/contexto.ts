import type { FastifyReply, FastifyRequest } from "fastify";
import type { Totp } from "../auth/credenciais.js";
import { pode, type Permissao } from "../auth/permissoes.js";
import { COOKIE_SESSAO, lerSessao } from "../auth/sessoes.js";
import type { Db } from "../db/client.js";
import type { Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import type { Fila } from "../queue/fila.js";
import type { Conectores } from "../services/conectores.js";

export interface Contexto {
  db: Db;
  env: Env;
  fila: Fila;
  totp: Totp;
  conectores: Conectores;
}

declare module "fastify" {
  interface FastifyRequest {
    usuario?: Usuario;
    sessaoId?: string;
    mfaOk?: boolean;
    rawBody?: Buffer;
  }
}

export class ErroHttp extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

/** Carrega a sessão do cookie (sem exigir). */
export function carregarSessao(ctx: Contexto) {
  return async (req: FastifyRequest) => {
    const r = await lerSessao(ctx.db, req.cookies[COOKIE_SESSAO]);
    if (r) {
      req.usuario = r.usuario;
      req.sessaoId = r.sessao.id;
      req.mfaOk = r.sessao.mfaOk;
    }
  };
}

/** Exige sessão com 2FA conferido, senha já trocada e (opcional) uma permissão. */
export function exigir(perm?: Permissao) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.usuario || !req.mfaOk) return reply.code(401).send({ erro: "Entre novamente." });
    if (req.usuario.trocarSenha) return reply.code(403).send({ erro: "Troque a senha para continuar.", codigo: "trocar_senha" });
    if (perm && !pode(req.usuario.perfil, perm)) return reply.code(403).send({ erro: "Seu perfil não tem acesso a isto." });
  };
}

export const atorDe = (req: FastifyRequest) => ({ tipo: "usuario" as const, usuarioId: req.usuario!.id, ip: req.ip });
