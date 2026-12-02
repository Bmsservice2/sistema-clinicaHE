import { eq } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { cobrancas, webhookEventos } from "../db/schema.js";
import type { MercadoPagoCliente } from "../connectors/mercadopago/cliente.js";

const STATUS: Record<string, string> = {
  processed: "paga",
  expired: "expirada",
  canceled: "cancelada",
  failed: "falhou",
  refunded: "cancelada",
};

/**
 * Processa a notificação do Mercado Pago: consulta a order (o webhook só avisa que mudou)
 * e atualiza a cobrança local. A confirmação da consulta no MedX entra no fluxo A2.
 */
export async function processarWebhookMp(db: Db, mp: MercadoPagoCliente | null, eventoId: string) {
  const [ev] = await db.select().from(webhookEventos).where(eq(webhookEventos.id, eventoId));
  if (!ev || ev.processadoEm) return;
  const dataId = (ev.payload as { _dataId?: string })._dataId;
  if (!mp || !dataId) {
    await db.update(webhookEventos).set({ processadoEm: new Date(), erro: mp ? "sem data.id" : "Mercado Pago não configurado" }).where(eq(webhookEventos.id, ev.id));
    return;
  }
  const order = await mp.order(dataId);
  const novo = STATUS[order.status];
  const [cob] = await db.select().from(cobrancas).where(eq(cobrancas.mpOrderId, order.id));
  if (cob && novo && cob.status !== novo) {
    await db
      .update(cobrancas)
      .set({ status: novo, payload: order as unknown as object, ...(novo === "paga" ? { pagaEm: new Date() } : {}) })
      .where(eq(cobrancas.id, cob.id));
    await auditar(db, { tipo: "webhook" }, `cobranca.${novo}`, { entidade: "cobranca", entidadeId: cob.id });
  }
  await db
    .update(webhookEventos)
    .set({ processadoEm: new Date(), erro: cob ? null : "order sem cobrança local" })
    .where(eq(webhookEventos.id, ev.id));
}
