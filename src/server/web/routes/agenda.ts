import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { MedxErro } from "../../connectors/medx/cliente.js";
import { EscritaBloqueada } from "../../connectors/medx/escrita.js";
import { FILAS } from "../../queue/fila.js";
import { cancelarPreReserva, criarPreReserva, enviarPix, ErroAgenda, horariosLivres, profissionais, quadroSinal } from "../../services/agenda.js";
import { carregarConversa } from "../../services/conversas.js";
import { exigir, type Contexto } from "../contexto.js";

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroAgenda) return reply.code(e.status).send({ erro: e.message });
  if (e instanceof EscritaBloqueada) return reply.code(409).send({ erro: e.message, codigo: "escrita_bloqueada" });
  if (e instanceof MedxErro) return reply.code(502).send({ erro: `MedX: ${e.problema?.detail ?? e.problema?.title ?? `HTTP ${e.status}`}` });
  if (e instanceof z.ZodError) return reply.code(400).send({ erro: "Dados inválidos." });
  throw e;
}

export function rotasAgenda(app: FastifyInstance, ctx: Contexto) {
  const { db, env, fila, conectores: c } = ctx;
  const ler = { preHandler: exigir("agenda:ler") };
  const gravar = { preHandler: exigir("cobranca:criar") };

  app.get("/api/agenda/sinal", ler, async () => ({
    ...(await quadroSinal(db)),
    conectores: { medx: !!c.medx, mercadoPago: !!c.mercadopago },
    modos: { medxEscrita: env.MEDX_ESCRITA, cobranca: env.MP_COBRANCA, whatsapp: env.WA_ENVIO },
  }));

  app.get("/api/agenda/profissionais", ler, async (_req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX." });
    try {
      return await profissionais(c.medx);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.get("/api/agenda/horarios", ler, async (req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX." });
    try {
      const q = z
        .object({ profissionalId: z.coerce.number().int(), aPartirDe: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), dias: z.coerce.number().int().min(1).max(14).optional() })
        .parse(req.query);
      return await horariosLivres(db, c.medx, q);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/agenda/pre-reservas", gravar, async (req, reply) => {
    try {
      const d = z
        .object({
          conversaId: z.string().uuid().nullish(),
          nome: z.string().min(3).max(120),
          email: z.string().email().nullish().or(z.literal("")),
          profissionalId: z.number().int(),
          profissionalNome: z.string().max(120).nullish(),
          inicio: z.string().min(16).max(40),
          enviarWhatsapp: z.boolean().default(true),
        })
        .parse(req.body);
      if (d.conversaId) await carregarConversa(db, req.usuario!, d.conversaId);
      const r = await criarPreReserva(db, { env, medx: c.medx, escrita: c.medxEscrita, mp: c.mercadopago, fila }, req.usuario!, d, req.ip);
      return { id: r.cobranca.id, status: r.cobranca.status, pix: r.cobranca.pixCopiaECola, envio: r.envio };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/agenda/cobrancas/:id/reenviar", gravar, async (req, reply) => {
    try {
      return { envio: await enviarPix(db, fila, env, req.usuario!, (req.params as { id: string }).id, req.ip) };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/agenda/cobrancas/:id/cancelar", gravar, async (req, reply) => {
    try {
      await cancelarPreReserva(db, { escrita: c.medxEscrita, mp: c.mercadopago }, req.usuario!, (req.params as { id: string }).id, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  /** Roda a conferência agora (normalmente a cada 5 min no worker). */
  app.post("/api/agenda/conferir", ler, async () => {
    await fila.send(FILAS.agendaSinal, {}, { singletonKey: "sinal", singletonSeconds: 20 });
    return { ok: true };
  });
}
