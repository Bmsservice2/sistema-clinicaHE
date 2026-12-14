import { eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { IaRecusou, type Classificacao } from "../../connectors/claude/cliente.js";
import { conversas } from "../../db/schema.js";
import { EnvioBloqueado, registrarOptOut } from "../../services/atendimento.js";
import {
  carregarConversa,
  classificacaoAtual,
  descartarRascunho,
  detalharConversa,
  ErroConversa,
  listarConversas,
  moverFila,
  mudarStatus,
  podeResponder,
  responder,
  ultimaEntrada,
} from "../../services/conversas.js";
import { gerarRascunho } from "../../services/ia.js";
import { atorDe, exigir, type Contexto } from "../contexto.js";

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroConversa) return reply.code(e.status).send({ erro: e.message });
  if (e instanceof EnvioBloqueado) return reply.code(409).send({ erro: e.message, codigo: "envio_bloqueado" });
  throw e;
}

export function rotasConversas(app: FastifyInstance, ctx: Contexto) {
  const { db, env, fila, conectores } = ctx;
  const ler = { preHandler: exigir("conversas:ler") };

  app.get("/api/conversas", ler, async (req) => {
    const q = z
      .object({
        fila: z.string().optional(),
        tipo: z.string().optional(),
        estado: z.enum(["aguardando", "abertas", "encerradas", "todas"]).optional(),
        busca: z.string().max(80).optional(),
      })
      .parse(req.query);
    return listarConversas(db, req.usuario!, q);
  });

  app.get("/api/conversas/:id", ler, async (req, reply) => {
    try {
      return await detalharConversa(db, req.usuario!, (req.params as { id: string }).id);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/conversas/:id/enviar", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    const c = z.object({ texto: z.string(), rascunhoId: z.string().uuid().nullish() }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Dados inválidos." });
    try {
      const m = await responder(db, fila, env, req.usuario!, { conversaId: (req.params as { id: string }).id, ...c.data, ip: req.ip });
      return { ok: true, mensagemId: m.id };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  /** Novo rascunho (ou "outra versão" com instrução da atendente). */
  app.post("/api/conversas/:id/rascunho", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = z.object({ instrucao: z.string().max(500).nullish() }).safeParse(req.body ?? {});
    if (!c.success) return reply.code(400).send({ erro: "Instrução inválida." });
    try {
      const conv = await carregarConversa(db, req.usuario!, id);
      if (!podeResponder(req.usuario!, conv.fila)) return reply.code(403).send({ erro: "Sem permissão nesta fila." });
    } catch (e) {
      return tratar(reply, e);
    }
    if (!conectores.claude) return reply.code(503).send({ erro: "A Claude API ainda não está configurada neste ambiente." });
    try {
      const r = await gerarRascunho(db, conectores.medx, conectores.claude, {
        conversaId: id,
        mensagemId: await ultimaEntrada(db, id),
        classificacao: (await classificacaoAtual(db, id)) as Classificacao | null,
        instrucao: c.data.instrucao?.trim() || null,
      });
      if (!r) return reply.code(422).send({ erro: "A IA não gerou rascunho para esta conversa. Responda manualmente." });
      return { id: r.id, texto: r.textoIa };
    } catch (e) {
      if (e instanceof IaRecusou) return reply.code(422).send({ erro: e.message });
      req.log.error(e);
      return reply.code(502).send({ erro: "A IA não respondeu agora. Tente de novo em instantes ou responda manualmente." });
    }
  });

  app.post("/api/rascunhos/:id/descartar", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    try {
      await descartarRascunho(db, req.usuario!, (req.params as { id: string }).id, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/conversas/:id/fila", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    const c = z.object({ fila: z.enum(["recepcao", "comercial", "clinico"]) }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Fila inválida." });
    try {
      await moverFila(db, req.usuario!, (req.params as { id: string }).id, c.data.fila, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  for (const acao of ["encerrar", "reabrir"] as const) {
    app.post(`/api/conversas/:id/${acao}`, { preHandler: exigir("conversas:responder") }, async (req, reply) => {
      try {
        await mudarStatus(db, req.usuario!, (req.params as { id: string }).id, acao, req.ip);
        return { ok: true };
      } catch (e) {
        return tratar(reply, e);
      }
    });
  }

  /** Registro manual de opt-out (paciente pediu por telefone ou no balcão). */
  app.post("/api/conversas/:id/opt-out", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const c = await carregarConversa(db, req.usuario!, id);
      await db.update(conversas).set({ optOut: true }).where(eq(conversas.id, c.id));
      await registrarOptOut(db, atorDe(req), c.telefone, c.pacienteId, "registrado pela equipe");
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });
}
