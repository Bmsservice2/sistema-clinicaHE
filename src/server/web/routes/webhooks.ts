import type { FastifyInstance } from "fastify";
import { webhookEventos } from "../../db/schema.js";
import { assinaturaMpValida } from "../../connectors/mercadopago/cliente.js";
import { assinaturaMetaValida } from "../../connectors/whatsapp/cliente.js";
import { iguaisSeguro } from "../../lib/crypto.js";
import { FILAS } from "../../queue/fila.js";
import type { Contexto } from "../contexto.js";

/**
 * Webhooks (domínio hooks.). Padrão: confere a assinatura, grava o evento cru e responde 200 na hora;
 * o worker processa. Assinatura inválida é gravada como tal (para investigar) e não é processada.
 */
export function rotasWebhooks(app: FastifyInstance, ctx: Contexto) {
  const { db, env, fila } = ctx;

  app.get("/webhooks/meta", async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    if (q["hub.mode"] === "subscribe" && env.WA_VERIFY_TOKEN && q["hub.verify_token"] && iguaisSeguro(q["hub.verify_token"], env.WA_VERIFY_TOKEN)) {
      return reply.type("text/plain").send(q["hub.challenge"] ?? "");
    }
    return reply.code(403).send("forbidden");
  });

  app.post("/webhooks/meta", async (req, reply) => {
    const ok = !!env.WA_APP_SECRET && !!req.rawBody && assinaturaMetaValida(env.WA_APP_SECRET, req.rawBody, req.headers["x-hub-signature-256"] as string | undefined);
    const [ev] = await db
      .insert(webhookEventos)
      .values({ origem: "meta", externoId: null, assinaturaOk: ok, payload: (req.body as object) ?? {} })
      .returning({ id: webhookEventos.id });
    if (!ok) {
      req.log.warn("webhook da Meta com assinatura inválida");
      return reply.code(401).send();
    }
    await fila.send(FILAS.waProcessar, { eventoId: ev!.id });
    return reply.code(200).send();
  });

  // C5 · aviso de mudança no Pix a fornecedor: não confia no corpo, só antecipa a conferência
  // (o status vale depois de consultado em GET /v1/payouts/{id}).
  app.post("/webhooks/mercadopago/payouts", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (_req, reply) => {
    await fila.send(FILAS.financeiroPayouts, {}, { singletonKey: "payouts", singletonSeconds: 30 });
    return reply.code(200).send();
  });

  app.post("/webhooks/mercadopago", async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const corpo = (req.body as { data?: { id?: string }; type?: string; action?: string }) ?? {};
    const dataId = q["data.id"] ?? corpo.data?.id;
    const ok =
      !!env.MP_WEBHOOK_SECRET &&
      assinaturaMpValida({
        segredo: env.MP_WEBHOOK_SECRET,
        xSignature: req.headers["x-signature"] as string | undefined,
        xRequestId: req.headers["x-request-id"] as string | undefined,
        dataId,
      });
    const [ev] = await db
      .insert(webhookEventos)
      .values({
        origem: "mercadopago",
        externoId: ok && req.headers["x-request-id"] ? String(req.headers["x-request-id"]) : null,
        assinaturaOk: ok,
        payload: { ...corpo, _dataId: dataId },
      })
      .onConflictDoNothing()
      .returning({ id: webhookEventos.id });
    if (!ok) return reply.code(401).send();
    if (ev) await fila.send(FILAS.mpProcessar, { eventoId: ev.id });
    return reply.code(200).send();
  });
}
