import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { FILAS } from "../../queue/fila.js";
import {
  aprovarLote,
  descartarLote,
  editarItem,
  ErroReativacao,
  listarElegiveis,
  montarLote,
  painelReativacao,
  tirarDoLote,
} from "../../services/reativacao.js";
import { exigir, type Contexto } from "../contexto.js";

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroReativacao) return reply.code(e.status).send({ erro: e.message });
  if (e instanceof z.ZodError) return reply.code(400).send({ erro: "Dados inválidos." });
  throw e;
}

export function rotasReativacao(app: FastifyInstance, ctx: Contexto) {
  const { db, env, fila, conectores } = ctx;
  const permitido = { preHandler: exigir("reativacao:aprovar_lote") };
  const id = (req: { params: unknown }) => (req.params as { id: string }).id;

  app.get("/api/reativacao", permitido, async () => painelReativacao(db, env));
  app.get("/api/reativacao/contatos", permitido, async () => listarElegiveis(db, 150));

  /** Atualiza a base agora (o worker também roda toda madrugada). */
  app.post("/api/reativacao/base", permitido, async (_req, reply) => {
    if (!conectores.medx) return reply.code(503).send({ erro: "Configure o token do MedX: a base vem da agenda do MedX." });
    await fila.send(FILAS.reativacaoBase, {}, { singletonKey: "base", singletonSeconds: 600 });
    return { ok: true };
  });

  app.post("/api/reativacao/lotes", permitido, async (req, reply) => {
    try {
      const d = z.object({ tamanho: z.number().int().min(1).max(2000), template: z.string(), usarIa: z.boolean().default(true) }).parse(req.body);
      const l = await montarLote(db, conectores.claude, req.usuario!, d, req.ip);
      return { id: l.id, numero: l.numero, quantidade: l.quantidade };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/reativacao/lotes/:id/aprovar", permitido, async (req, reply) => {
    try {
      return await aprovarLote(db, fila, env, req.usuario!, id(req), req.ip);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/reativacao/lotes/:id/descartar", permitido, async (req, reply) => {
    try {
      await descartarLote(db, req.usuario!, id(req), req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.patch("/api/reativacao/itens/:id", permitido, async (req, reply) => {
    try {
      const { parametros } = z.object({ parametros: z.array(z.string().max(300)).max(10) }).parse(req.body);
      await editarItem(db, id(req), parametros);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.delete("/api/reativacao/itens/:id", permitido, async (req, reply) => {
    try {
      await tirarDoLote(db, id(req));
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });
}
