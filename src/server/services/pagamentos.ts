import { eq } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { cobrancas, webhookEventos } from "../db/schema.js";
import type { MercadoPagoCliente, OrderPix } from "../connectors/mercadopago/cliente.js";

const STATUS: Record<string, string> = {
  processed: "paga",
  expired: "expirada",
  canceled: "cancelada",
  failed: "falhou",
  refunded: "cancelada",
};

/** Aplica o status da order à cobrança local. Devolve o novo status quando mudou. */
export async function atualizarPorOrder(db: Db, order: OrderPix): Promise<{ cobrancaId: string; status: string } | null> {
  const [cob] = await db.select().from(cobrancas).where(eq(cobrancas.mpOrderId, order.id));
  if (!cob) return null;
  await db.update(cobrancas).set({ conferidaEm: new Date() }).where(eq(cobrancas.id, cob.id));
  const novo = STATUS[order.status];
  // Pago vale mesmo que a pré-reserva já tenha expirado do nosso lado (a recepção decide o que fazer).
  if (!novo || cob.status === novo || (cob.status === "paga" && novo !== "cancelada")) return null;
  await db
    .update(cobrancas)
    .set({ status: novo, payload: order as unknown as object, ...(novo === "paga" ? { pagaEm: new Date() } : {}) })
    .where(eq(cobrancas.id, cob.id));
  await auditar(db, { tipo: "webhook" }, `cobranca.${novo}`, { entidade: "cobranca", entidadeId: cob.id });
  return { cobrancaId: cob.id, status: novo };
}

/**
 * Processa a notificação do Mercado Pago: consulta a order (o webhook só avisa que mudou)
 * e atualiza a cobrança local. A confirmação da consulta no MedX vem em seguida (agenda e sinal).
 */
export async function processarWebhookMp(db: Db, mp: MercadoPagoCliente | null, eventoId: string) {
  const [ev] = await db.select().from(webhookEventos).where(eq(webhookEventos.id, eventoId));
  if (!ev || ev.processadoEm) return null;
  const dataId = (ev.payload as { _dataId?: string })._dataId;
  if (!mp || !dataId) {
    await db.update(webhookEventos).set({ processadoEm: new Date(), erro: mp ? "sem data.id" : "Mercado Pago não configurado" }).where(eq(webhookEventos.id, ev.id));
    return null;
  }
  const r = await atualizarPorOrder(db, await mp.order(dataId));
  await db
    .update(webhookEventos)
    .set({ processadoEm: new Date(), erro: r ? null : "order sem mudança ou sem cobrança local" })
    .where(eq(webhookEventos.id, ev.id));
  return r;
}
