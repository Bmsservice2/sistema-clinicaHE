import type { FastifyInstance } from "fastify";
import { carregarInicio } from "../../services/inicio.js";
import { exigir, type Contexto } from "../contexto.js";

export function rotasInicio(app: FastifyInstance, ctx: Contexto) {
  app.get("/api/inicio", { preHandler: exigir("conversas:ler") }, async () => carregarInicio(ctx.db));
}
