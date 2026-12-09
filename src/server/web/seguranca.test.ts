import { describe, expect, it } from "vitest";
import { criarApp } from "./app.js";
import type { Contexto } from "./contexto.js";

/**
 * Fase de segurança: toda rota da API exige login (2FA conferido) — menos as públicas abaixo.
 * Rota nova sem `exigir(...)` quebra este teste.
 */
const PUBLICAS = new Set([
  "GET /api/saude",
  "POST /api/auth/entrar",
  // 2FA e troca de senha conferem a sessão parcial dentro da própria rota (401 sem sessão).
  "POST /api/auth/2fa/configurar",
  "POST /api/auth/2fa/verificar",
  "GET /api/auth/eu",
  "POST /api/auth/senha",
  "POST /api/auth/sair",
  "POST /api/auth/sair-de-todos",
]);

const ctx = {
  env: { NODE_ENV: "test", PUBLIC_URL: "http://localhost:3300", APP_ROLE: "web", MP_PAYOUT: "desligado", MEDX_ESCRITA: "desligado", WA_ENVIO: "desligado", MP_COBRANCA: "desligado" },
  db: { execute: async () => [] },
  fila: { send: async () => null },
  conectores: { medx: null, medxEscrita: null, whatsapp: null, claude: null, mercadopago: null, gmail: null },
  totp: {},
} as unknown as Contexto;

describe("segurança das rotas", async () => {
  const app = await criarApp(ctx);
  await app.ready();
  const rotas = app.rotasRegistradas.filter((r) => r.url.startsWith("/api/"));
  const uuid = "00000000-0000-4000-8000-000000000000";

  it("há rotas registradas", () => {
    expect(rotas.length).toBeGreaterThan(100);
  });

  it("toda rota da API recusa sem login", async () => {
    const abertas: string[] = [];
    for (const r of rotas) {
      const chave = `${r.metodo} ${r.url}`;
      const url = r.url.replace(/:acao/g, "aprovar").replace(/:chave/g, "consulta.valor").replace(/:[a-zA-Z]+/g, uuid);
      const res = await app.inject({ method: r.metodo as "GET", url, headers: { origin: "http://localhost:3300", "content-type": "application/json" }, payload: r.metodo === "GET" ? undefined : "{}" });
      if (PUBLICAS.has(chave)) continue;
      if (res.statusCode !== 401) abertas.push(`${chave} → ${res.statusCode}`);
    }
    expect(abertas).toEqual([]);
  });

  it("as rotas públicas de sessão respondem 401 sem sessão", async () => {
    for (const [m, u] of [["GET", "/api/auth/eu"], ["POST", "/api/auth/2fa/configurar"], ["POST", "/api/auth/senha"]] as const) {
      const res = await app.inject({ method: m, url: u, headers: { origin: "http://localhost:3300", "content-type": "application/json" }, payload: m === "GET" ? undefined : "{}" });
      expect([400, 401]).toContain(res.statusCode);
    }
  });
});
