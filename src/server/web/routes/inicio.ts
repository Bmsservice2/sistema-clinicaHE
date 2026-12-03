import type { FastifyInstance } from "fastify";
import { pode } from "../../auth/permissoes.js";
import { carregarInicio } from "../../services/inicio.js";
import { exigir, type Contexto } from "../contexto.js";

export function rotasInicio(app: FastifyInstance, ctx: Contexto) {
  app.get("/api/inicio", { preHandler: exigir("conversas:ler") }, async (req) => carregarInicio(ctx.db, { aprovaObjecoes: pode(req.usuario!.perfil, "objecoes:aprovar"), financeiro: pode(req.usuario!.perfil, "financeiro:ler") }));
}
