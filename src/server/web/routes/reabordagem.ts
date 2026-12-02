import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { EnvioBloqueado } from "../../services/atendimento.js";
import { carregarConversa } from "../../services/conversas.js";
import {
  adiar,
  aprovarEnvio,
  criarReabordagem,
  encerrar,
  enviosDaReabordagem,
  ErroReabordagem,
  listarReabordagens,
  pularPasso,
  rotinaReabordagem,
} from "../../services/reabordagem.js";
import { aprovarTemplate, listarTemplates, salvarTemplate, sincronizarTemplates, USOS } from "../../services/templates.js";
import { atorDe, exigir, type Contexto } from "../contexto.js";

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroReabordagem) return reply.code(e.status).send({ erro: e.message });
  if (e instanceof EnvioBloqueado) return reply.code(409).send({ erro: e.message, codigo: "envio_bloqueado" });
  if (e instanceof z.ZodError) return reply.code(400).send({ erro: "Dados inválidos." });
  throw e;
}

export function rotasReabordagem(app: FastifyInstance, ctx: Contexto) {
  const { db, env, fila, conectores } = ctx;
  const id = (req: { params: unknown }) => (req.params as { id: string }).id;
  const aprova = { preHandler: exigir("reabordagem:aprovar") };

  app.get("/api/reabordagens", aprova, async (req) => {
    const q = z.object({ origem: z.string().optional(), situacao: z.enum(["ativas", "encerradas"]).optional() }).parse(req.query);
    return listarReabordagens(db, q);
  });

  app.get("/api/reabordagens/:id/envios", aprova, async (req) => enviosDaReabordagem(db, id(req)));

  /** Pôr um contato em reabordagem a partir da conversa. */
  app.post("/api/reabordagens", aprova, async (req, reply) => {
    try {
      const d = z.object({ conversaId: z.string().uuid(), origem: z.enum(["primeira_consulta", "protocolo", "sinal_expirado"]).default("primeira_consulta") }).parse(req.body);
      await carregarConversa(db, req.usuario!, d.conversaId); // respeita as filas do perfil
      const r = await criarReabordagem(db, atorDe(req), { ...d, base: new Date() });
      return { id: r.id, proximoEnvioEm: r.proximoEnvioEm };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/reabordagens/:id/aprovar", aprova, async (req, reply) => {
    try {
      const d = z.object({ template: z.string().nullish(), parametros: z.array(z.string().max(200)).max(10).optional(), texto: z.string().max(4096).nullish() }).parse(req.body);
      await aprovarEnvio(db, fila, env, req.usuario!, id(req), d, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/reabordagens/:id/pular", aprova, async (req, reply) => {
    try {
      await pularPasso(db, req.usuario!, id(req), req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/reabordagens/:id/adiar", aprova, async (req, reply) => {
    try {
      const { dias } = z.object({ dias: z.number().int().min(1).max(60) }).parse(req.body);
      await adiar(db, req.usuario!, id(req), dias, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/reabordagens/:id/encerrar", aprova, async (req, reply) => {
    try {
      const { motivo } = z.object({ motivo: z.enum(["voltou", "desistiu", "sem_resposta", "outro"]) }).parse(req.body);
      await encerrar(db, atorDe(req), id(req), motivo);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  /** Roda a rotina agora (normalmente ela roda de hora em hora no worker). */
  app.post("/api/reabordagens/rotina", { preHandler: exigir("integracoes:gerir") }, async () => rotinaReabordagem(db));

  // ───────────── modelos de mensagem (templates) ─────────────

  app.get("/api/templates", aprova, async (req) => listarTemplates(db, (req.query as { uso?: string }).uso));

  app.put("/api/templates/:nome", { preHandler: exigir("objecoes:editar") }, async (req, reply) => {
    const { nome } = req.params as { nome: string };
    const d = z
      .object({
        categoria: z.enum(["marketing", "utility", "authentication"]),
        corpo: z.string().min(5).max(1024),
        uso: z.enum(USOS),
        idioma: z.string().default("pt_BR"),
        statusMeta: z.enum(["APPROVED", "PENDING", "REJECTED"]).nullish(),
      })
      .safeParse(req.body);
    if (!d.success || !/^[a-z0-9_]{1,512}$/.test(nome)) return reply.code(400).send({ erro: "Use o nome exato do modelo na Meta (minúsculas, números e _)." });
    await salvarTemplate(db, atorDe(req), { nome, ...d.data });
    return { ok: true };
  });

  app.post("/api/templates/:nome/:acao", { preHandler: exigir("objecoes:aprovar") }, async (req, reply) => {
    const { nome, acao } = req.params as { nome: string; acao: string };
    if (acao !== "aprovar" && acao !== "reprovar") return reply.code(404).send({ erro: "Ação inválida." });
    try {
      await aprovarTemplate(db, atorDe(req), nome, acao === "aprovar");
      return { ok: true };
    } catch (e) {
      return reply.code(404).send({ erro: (e as Error).message });
    }
  });

  app.post("/api/templates-sincronizar", { preHandler: exigir("objecoes:editar") }, async (req, reply) => {
    if (!conectores.whatsapp || !env.WA_WABA_ID) return reply.code(503).send({ erro: "Configure WA_WABA_ID e o token da Meta para sincronizar." });
    try {
      return await sincronizarTemplates(db, conectores.whatsapp, env.WA_WABA_ID);
    } catch (e) {
      req.log.error(e);
      return reply.code(502).send({ erro: "A Meta não respondeu. Tente de novo." });
    }
  });
}
