import { describe, expect, it } from "vitest";
import { hmacSha256Hex } from "../lib/crypto.js";
import { criarApp } from "./app.js";
import type { Contexto } from "./contexto.js";

/** Rota /webhooks/meta: o que a Meta faz ao cadastrar o webhook e a cada mensagem do número real. */
const SEGREDO = "segredo-do-app";
const gravados: { assinaturaOk: boolean; payload: unknown }[] = [];
const enviados: { fila: string; dados: unknown }[] = [];

const db = {
  execute: async () => [],
  insert: () => ({
    values: (v: { assinaturaOk: boolean; payload: unknown }) => {
      gravados.push(v);
      const r = { returning: async () => [{ id: `ev${gravados.length}` }] };
      return { ...r, onConflictDoNothing: () => r };
    },
  }),
};
const ctx = {
  env: { NODE_ENV: "test", PUBLIC_URL: "http://localhost:3300", APP_ROLE: "web", WA_APP_SECRET: SEGREDO, WA_VERIFY_TOKEN: "token-verificacao", MP_PAYOUT: "desligado", MEDX_ESCRITA: "desligado", WA_ENVIO: "desligado", MP_COBRANCA: "desligado" },
  db,
  fila: { send: async (fila: string, dados: unknown) => (enviados.push({ fila, dados }), null) },
  conectores: { medx: null, medxEscrita: null, whatsapp: null, claude: null, mercadopago: null, gmail: null },
  totp: {},
} as unknown as Contexto;

describe("webhook da Meta (rota)", async () => {
  const app = await criarApp(ctx);
  await app.ready();

  it("cadastro do webhook: devolve o desafio só com o código certo", async () => {
    const ok = await app.inject({ method: "GET", url: "/webhooks/meta?hub.mode=subscribe&hub.verify_token=token-verificacao&hub.challenge=12345" });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toBe("12345");
    const errado = await app.inject({ method: "GET", url: "/webhooks/meta?hub.mode=subscribe&hub.verify_token=outro&hub.challenge=12345" });
    expect(errado.statusCode).toBe(403);
    const semModo = await app.inject({ method: "GET", url: "/webhooks/meta?hub.verify_token=token-verificacao&hub.challenge=1" });
    expect(semModo.statusCode).toBe(403);
  });

  const corpo = JSON.stringify({ entry: [{ changes: [{ field: "smb_message_echoes", value: { message_echoes: [{ id: "eco1", from: "5521984606091", to: "5521999998888", timestamp: "1766300100", type: "text", text: { body: "Oi" } }] } }] }] });

  it("assinatura certa: grava o evento, põe na fila e responde 200 (inclusive eco do celular)", async () => {
    gravados.length = 0;
    enviados.length = 0;
    const res = await app.inject({ method: "POST", url: "/webhooks/meta", headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=" + hmacSha256Hex(SEGREDO, Buffer.from(corpo)) }, payload: corpo });
    expect(res.statusCode).toBe(200);
    expect(gravados).toHaveLength(1);
    expect(gravados[0]!.assinaturaOk).toBe(true);
    expect(enviados).toEqual([{ fila: "wa.processar-webhook", dados: { eventoId: "ev1" } }]);
  });

  it("assinatura errada, ausente ou de outro corpo: grava para investigar, responde 401 e não processa", async () => {
    gravados.length = 0;
    enviados.length = 0;
    const casos = [undefined, "sha256=00", "sha256=" + hmacSha256Hex("outro-segredo", Buffer.from(corpo)), "sha256=" + hmacSha256Hex(SEGREDO, Buffer.from(corpo + " "))];
    for (const sig of casos) {
      const res = await app.inject({ method: "POST", url: "/webhooks/meta", headers: { "content-type": "application/json", ...(sig ? { "x-hub-signature-256": sig } : {}) }, payload: corpo });
      expect(res.statusCode).toBe(401);
    }
    expect(gravados.map((g) => g.assinaturaOk)).toEqual([false, false, false, false]);
    expect(enviados).toEqual([]);
  });
});
