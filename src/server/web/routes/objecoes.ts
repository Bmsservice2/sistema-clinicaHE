import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { IaRecusou, IaSemOrcamento } from "../../connectors/claude/cliente.js";
import { iaChamadas } from "../../db/schema.js";
import { montarBase } from "../../services/ia.js";
import {
  aprovarObjecao,
  arquivarObjecao,
  CATEGORIAS,
  criarObjecao,
  curadoria,
  devolverObjecao,
  editarObjecao,
  enviarParaAprovacao,
  ErroObjecao,
  listarObjecoes,
  tratarOcorrencia,
  versoesDaObjecao,
} from "../../services/objecoes.js";
import { exigir, type Contexto } from "../contexto.js";

const Campos = z.object({
  categoria: z.enum(CATEGORIAS).optional(),
  gatilho: z.string().min(2).max(300).optional(),
  proposta: z.string().max(2000).nullish(),
  regra: z.string().max(200).nullish(),
});

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroObjecao) return reply.code(e.status).send({ erro: e.message });
  if (e instanceof z.ZodError) return reply.code(400).send({ erro: "Dados inválidos." });
  throw e;
}

export function rotasObjecoes(app: FastifyInstance, ctx: Contexto) {
  const { db, conectores } = ctx;
  const id = (req: { params: unknown }) => (req.params as { id: string }).id;

  app.get("/api/objecoes", { preHandler: exigir("objecoes:ler") }, async (req) => {
    const q = z.object({ categoria: z.string().optional(), status: z.string().optional() }).parse(req.query);
    return listarObjecoes(db, q);
  });

  app.get("/api/objecoes/curadoria", { preHandler: exigir("objecoes:editar") }, async () => curadoria(db));

  app.get("/api/objecoes/:id/versoes", { preHandler: exigir("objecoes:ler") }, async (req) => versoesDaObjecao(db, id(req)));

  app.post("/api/objecoes", { preHandler: exigir("objecoes:editar") }, async (req, reply) => {
    try {
      const d = Campos.extend({ categoria: z.enum(CATEGORIAS), gatilho: z.string().min(2).max(300), ocorrenciaId: z.string().uuid().nullish() }).parse(req.body);
      const o = await criarObjecao(db, req.usuario!, { ...d, origem: d.ocorrenciaId ? "conversa" : "equipe" }, req.ip);
      return { id: o.id, numero: o.numero };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.patch("/api/objecoes/:id", { preHandler: exigir("objecoes:editar") }, async (req, reply) => {
    try {
      await editarObjecao(db, req.usuario!, id(req), Campos.parse(req.body), req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/objecoes/:id/enviar", { preHandler: exigir("objecoes:editar") }, async (req, reply) => {
    try {
      await enviarParaAprovacao(db, req.usuario!, id(req), req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/objecoes/:id/aprovar", { preHandler: exigir("objecoes:aprovar") }, async (req, reply) => {
    try {
      const { texto } = z.object({ texto: z.string().max(2000).nullish() }).parse(req.body ?? {});
      await aprovarObjecao(db, req.usuario!, id(req), texto, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/objecoes/:id/devolver", { preHandler: exigir("objecoes:aprovar") }, async (req, reply) => {
    try {
      const { motivo } = z.object({ motivo: z.string().max(500) }).parse(req.body);
      await devolverObjecao(db, req.usuario!, id(req), motivo, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  for (const [rota, arquivar] of [
    ["arquivar", true],
    ["reativar", false],
  ] as const) {
    app.post(`/api/objecoes/:id/${rota}`, { preHandler: exigir("objecoes:editar") }, async (req, reply) => {
      try {
        await arquivarObjecao(db, req.usuario!, id(req), arquivar, req.ip);
        return { ok: true };
      } catch (e) {
        return tratar(reply, e);
      }
    });
  }

  /** Sugestão da IA para a resposta (sem dado de paciente). */
  app.post("/api/objecoes/sugerir", { preHandler: exigir("objecoes:editar") }, async (req, reply) => {
    const c = z.object({ categoria: z.enum(CATEGORIAS), gatilho: z.string().min(2).max(300), atual: z.string().max(2000).nullish() }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Informe a categoria e como o paciente diz." });
    if (!conectores.claude) return reply.code(503).send({ erro: "A Claude API ainda não está configurada neste ambiente." });
    try {
      const { texto, uso } = await conectores.claude.sugerirRespostaObjecao({ base: await montarBase(db), ...c.data });
      await db.insert(iaChamadas).values({
        finalidade: "sugerir_objecao",
        modelo: uso.modelo,
        tokensEntrada: uso.tokensEntrada,
        tokensSaida: uso.tokensSaida,
        tokensCacheLidos: uso.tokensCacheLidos,
        tokensCacheGravados: uso.tokensCacheGravados,
        custoUsd: String(uso.custoUsd),
        duracaoMs: uso.duracaoMs,
        stopReason: uso.stopReason,
      });
      return { texto };
    } catch (e) {
      if (e instanceof IaRecusou) return reply.code(422).send({ erro: "A IA não sugeriu texto para esta objeção." });
      if (e instanceof IaSemOrcamento) return reply.code(429).send({ erro: e.message });
      req.log.error(e);
      return reply.code(502).send({ erro: "A IA não respondeu agora. Tente de novo." });
    }
  });

  app.post("/api/objecoes/ocorrencias/:id/:acao", { preHandler: exigir("objecoes:editar") }, async (req, reply) => {
    const { acao } = req.params as { acao: string };
    if (acao !== "ignorar" && acao !== "vincular") return reply.code(404).send({ erro: "Ação inválida." });
    try {
      const { objecaoId } = z.object({ objecaoId: z.string().uuid().optional() }).parse(req.body ?? {});
      await tratarOcorrencia(db, req.usuario!, id(req), acao, objecaoId, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });
}
