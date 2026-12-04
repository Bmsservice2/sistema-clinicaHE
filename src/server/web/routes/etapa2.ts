import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { MedxErro } from "../../connectors/medx/cliente.js";
import { EscritaBloqueada } from "../../connectors/medx/escrita.js";
import { FILAS } from "../../queue/fila.js";
import { ErroAgenda } from "../../services/agenda.js";
import { carregarConversa } from "../../services/conversas.js";
import { alterarItem, aprovarLote, montarLote, telaConfirmacoes } from "../../services/lembretes.js";
import { ErroPosvenda, iniciarSequencia, marcarPerdido, painelPosvenda } from "../../services/posvenda.js";
import { definirOrigem, ORIGENS, painelPrimeiroContato, type Origem } from "../../services/primeiroContato.js";
import { exigir, type Contexto } from "../contexto.js";

/** Etapa 2 · agenda e recorrência: A1 primeiro contato, A3 lembretes (S4) e P4 pós-venda. */

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroAgenda || e instanceof ErroPosvenda) return reply.code(e.status).send({ erro: e.message });
  if (e instanceof EscritaBloqueada) return reply.code(409).send({ erro: e.message, codigo: "escrita_bloqueada" });
  if (e instanceof MedxErro) return reply.code(502).send({ erro: `MedX: ${e.problema?.detail ?? e.problema?.title ?? `HTTP ${e.status}`}` });
  if (e instanceof z.ZodError) return reply.code(400).send({ erro: "Dados inválidos." });
  throw e;
}

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export function rotasEtapa2(app: FastifyInstance, ctx: Contexto) {
  const { db, env, fila, conectores: c } = ctx;

  // ───────────── A1 · primeiro contato ─────────────

  app.get("/api/primeiro-contato", { preHandler: exigir("agenda:ler") }, async (req) => {
    const { dias } = z.object({ dias: z.coerce.number().int().min(1).max(180).default(30) }).parse(req.query);
    return painelPrimeiroContato(db, dias);
  });

  app.post("/api/conversas/:id/origem", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    try {
      const id = (req.params as { id: string }).id;
      const d = z.object({ origem: z.enum(Object.keys(ORIGENS) as [Origem, ...Origem[]]), indicadoPor: z.string().max(120).nullish() }).parse(req.body);
      await carregarConversa(db, req.usuario!, id);
      await definirOrigem(db, { tipo: "usuario", usuarioId: req.usuario!.id, ip: req.ip }, id, d.origem, d.indicadoPor);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── A3 · lembretes e confirmações (S4) ─────────────

  app.get("/api/confirmacoes", { preHandler: exigir("agenda:ler") }, async (req) => {
    const q = z.object({ dia: dia.optional() }).parse(req.query);
    return {
      ...(await telaConfirmacoes(db, q.dia)),
      conectores: { medx: !!c.medx, mercadoPago: !!c.mercadopago },
      modos: { medxEscrita: env.MEDX_ESCRITA, cobranca: env.MP_COBRANCA, whatsapp: env.WA_ENVIO },
    };
  });

  app.post("/api/confirmacoes/montar", { preHandler: exigir("agenda:ler") }, async (req, reply) => {
    try {
      const d = z.object({ dia: dia.optional() }).parse(req.body ?? {});
      return await montarLote(db, c.medx, d.dia);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/confirmacoes/itens/:id", { preHandler: exigir("cobranca:criar") }, async (req, reply) => {
    try {
      const d = z.object({ incluir: z.boolean().optional(), comSinal: z.boolean().optional() }).parse(req.body);
      await alterarItem(db, req.usuario!, (req.params as { id: string }).id, d);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/confirmacoes/aprovar", { preHandler: exigir("cobranca:criar") }, async (req, reply) => {
    try {
      const d = z.object({ dia, template: z.string().min(1).max(512) }).parse(req.body);
      const r = await aprovarLote(db, { env, fila, mp: c.mercadopago }, req.usuario!, d.dia, d.template, req.ip);
      return { enviados: r.enviados, bloqueados: r.bloqueados, optOut: r.optOut };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── P4 · pós-venda de protocolo ─────────────

  app.get("/api/posvenda", { preHandler: exigir("reabordagem:aprovar") }, async (req) => {
    const { dias } = z.object({ dias: z.coerce.number().int().min(7).max(365).default(90) }).parse(req.query);
    return { ...(await painelPosvenda(db, dias)), conectores: { medx: !!c.medx } };
  });

  app.post("/api/posvenda/ler", { preHandler: exigir("reabordagem:aprovar") }, async (_req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX: orçamentos e faturas vêm de lá." });
    await fila.send(FILAS.posvendaRotina, {}, { singletonKey: "posvenda", singletonSeconds: 30 });
    return { ok: true };
  });

  app.post("/api/posvenda/:id/sequencia", { preHandler: exigir("reabordagem:aprovar") }, async (req, reply) => {
    try {
      const r = await iniciarSequencia(db, c.medx, { tipo: "usuario", usuarioId: req.usuario!.id, ip: req.ip }, (req.params as { id: string }).id);
      return { reabordagemId: r.id };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/posvenda/:id/perdido", { preHandler: exigir("reabordagem:aprovar") }, async (req, reply) => {
    try {
      const d = z.object({ motivo: z.string().min(2).max(300) }).parse(req.body);
      await marcarPerdido(db, req.usuario!, (req.params as { id: string }).id, d.motivo, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });
}
