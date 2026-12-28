import Fastify from "fastify";
import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { rotasFinanceiro } = await import("./financeiro.js");

/** Perfis sem a tela Financeiro não abrem as listas novas (mesma permissão da Visão geral). */
async function pedir(perfil: string, url: string) {
  const app = Fastify();
  app.addHook("onRequest", async (req) => {
    req.usuario = { id: "u", perfil, trocarSenha: false } as never;
    req.mfaOk = true;
  });
  // Sem banco: só as respostas recusadas antes de chegar nele são conferidas aqui.
  rotasFinanceiro(app, { db: {} as never, env: {} as never, fila: {} as never, totp: {} as never, conectores: {} as never });
  const r = await app.inject({ method: "GET", url });
  await app.close();
  return r.statusCode;
}

describe("listas do Financeiro (segunda leva): permissões", () => {
  const rotas = [
    "/api/financeiro/detalhe?tipo=origem&chave=tipo%7CConsultas",
    "/api/financeiro/detalhe?tipo=entradas&mes=2026-11",
    "/api/financeiro/previsao/detalhe?de=2026-12-14&ate=2026-12-20",
    "/api/financeiro/movimentos?tipo=pix_recebido",
    "/api/financeiro?status=abertas&dia=2026-12-20",
  ];
  for (const perfil of ["enfermagem", "recepcao", "comercial"])
    for (const url of rotas)
      it(`${perfil} leva 403 em ${url}`, async () => {
        expect(await pedir(perfil, url)).toBe(403);
      });
  it("pedido inválido leva 400 (para quem tem acesso)", async () => {
    expect(await pedir("direcao", "/api/financeiro/movimentos?tipo=inventado")).toBe(400);
    expect(await pedir("direcao", "/api/financeiro/previsao/detalhe?de=2026-12-20&ate=2026-12-14")).toBe(400);
    expect(await pedir("admin", "/api/financeiro/previsao/detalhe?de=ontem&ate=2026-12-14")).toBe(400);
  });
});

describe("listas do Financeiro: permissões", () => {
  const rotas = ["/api/financeiro/detalhe?tipo=entradas", "/api/financeiro/detalhe?tipo=parcelas&chave=vencidas", "/api/financeiro/categorias/contas?mes=2026-12", "/api/financeiro?filtro=vencidas"];
  for (const perfil of ["enfermagem", "recepcao", "comercial"])
    for (const url of rotas)
      it(`${perfil} leva 403 em ${url}`, async () => {
        expect(await pedir(perfil, url)).toBe(403);
      });
  it("pedido inválido leva 400 (para quem tem acesso)", async () => {
    expect(await pedir("direcao", "/api/financeiro/detalhe?tipo=inventado")).toBe(400);
    expect(await pedir("admin", "/api/financeiro/detalhe?tipo=entradas&mes=2026-13")).toBe(400);
  });
});
