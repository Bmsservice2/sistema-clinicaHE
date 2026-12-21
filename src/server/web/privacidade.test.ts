import { describe, expect, it } from "vitest";
import { criarApp } from "./app.js";
import type { Contexto } from "./contexto.js";

const ctx = {
  env: { NODE_ENV: "test", PUBLIC_URL: "http://localhost:3300", APP_ROLE: "web", MP_PAYOUT: "desligado", MEDX_ESCRITA: "desligado", WA_ENVIO: "desligado", MP_COBRANCA: "desligado" },
  db: { execute: async () => [] },
  fila: { send: async () => null },
  conectores: { medx: null, medxEscrita: null, whatsapp: null, claude: null, mercadopago: null, gmail: null },
  totp: {},
} as unknown as Contexto;

describe("política de privacidade pública", async () => {
  const app = await criarApp(ctx);
  await app.ready();

  it("abre sem login, em HTML, com o uso do Gmail e o contato", async () => {
    const res = await app.inject({ method: "GET", url: "/privacidade" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.body).toContain("Política de Privacidade");
    expect(res.body).toContain("Uso Limitado");
    expect(res.body).toContain("clinicaheperformance@gmail.com");
    expect(res.body).not.toMatch(/<script/i);
  });
});
