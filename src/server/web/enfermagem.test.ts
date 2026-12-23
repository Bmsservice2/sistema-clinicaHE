import { describe, expect, it, vi } from "vitest";
import type { Contexto } from "./contexto.js";

/**
 * Enfermagem só usa Aplicações e Estoque (HE-01/02/04, reunião de 25/11).
 * Com uma sessão de enfermagem, toda rota da API fora dessas telas responde 403 antes de abrir o banco.
 * Rota nova em outra área que esqueça o `exigir(...)` certo quebra este teste.
 */
vi.mock("../auth/sessoes.js", async (original) => ({
  ...(await original<typeof import("../auth/sessoes.js")>()),
  lerSessao: async () => ({
    sessao: { id: "sessao-teste", mfaOk: true },
    usuario: { id: "00000000-0000-4000-8000-000000000001", nome: "Enfermagem Teste", email: "enf@exemplo.com", perfil: "enfermagem", ativo: true, trocarSenha: false, recebeCasosClinicos: false },
  }),
}));
vi.mock("../services/modulos.js", async (original) => ({
  ...(await original<typeof import("../services/modulos.js")>()),
  moduloLigado: async () => true,
}));

// O serviço do pedido é simulado: aqui só interessa que a rota deixa a enfermagem passar (e com podeAprovar falso).
// As regras de cada mudança de status estão em src/server/services/compras.test.ts.
const chamadas: { acao: string; podeAprovar?: boolean }[] = [];
vi.mock("../services/compras.js", async (original) => ({
  ...(await original<typeof import("../services/compras.js")>()),
  mudarStatus: async (_db: unknown, _u: unknown, _id: string, acao: string, d: { podeAprovar: boolean }) => {
    chamadas.push({ acao, podeAprovar: d.podeAprovar });
  },
  receber: async () => {
    chamadas.push({ acao: "receber" });
    return { completo: true };
  },
  moverItem: async (_db: unknown, _u: unknown, _id: string, _item: number, _f: string, podeAprovar: boolean) => {
    chamadas.push({ acao: "mover", podeAprovar });
    return { pedidoId: "p2", numero: 2 };
  },
}));

const { criarApp } = await import("./app.js");

/** O que a enfermagem usa: não roda aqui (o handler abriria o banco), só fica fora da conferência do 403. */
const DA_ENFERMAGEM = new Set([
  "GET /api/saude",
  "GET /api/menu",
  "GET /api/estoque",
  "POST /api/estoque/ler",
  "GET /api/estoque/buscar",
  "POST /api/estoque/acompanhar",
  "GET /api/compras",
  "POST /api/compras/sugerir",
  "POST /api/compras",
  "POST /api/compras/:id/itens",
  "POST /api/compras/:id/dados",
  "POST /api/compras/:id/mover",
  "GET /api/fornecedores/:id/ocorrencias",
  "POST /api/fornecedores/:id/ocorrencias",
  "GET /api/aplicacoes",
  "POST /api/aplicacoes/ler",
  "GET /api/aplicacoes/procedimentos",
  "POST /api/aplicacoes/tratamentos/:id/programar",
  "POST /api/aplicacoes/tratamentos/:id/sugerir",
  "GET /api/aplicacoes/baixas",
  "POST /api/aplicacoes/baixas/:id",
]);
// A própria conta (entrar, 2FA, senha, foto, novidades, sair) é de todos os perfis.
const daConta = (url: string) => url.startsWith("/api/auth/");

const ctx = {
  env: { NODE_ENV: "test", PUBLIC_URL: "http://localhost:3300", APP_ROLE: "web", MP_PAYOUT: "desligado", MEDX_ESCRITA: "desligado", WA_ENVIO: "desligado", MP_COBRANCA: "desligado" },
  db: { execute: async () => [] },
  fila: { send: async () => null },
  conectores: { medx: null, medxEscrita: null, whatsapp: null, claude: null, mercadopago: null, gmail: null },
  totp: {},
} as unknown as Contexto;

describe("perfil enfermagem nas rotas", async () => {
  const app = await criarApp(ctx);
  await app.ready();
  const rotas = app.rotasRegistradas.filter((r) => r.url.startsWith("/api/"));
  const uuid = "00000000-0000-4000-8000-000000000000";
  const chamar = (metodo: string, url: string) =>
    app.inject({ method: metodo as "GET", url, cookies: { he_sessao: "token-teste" }, headers: { origin: "http://localhost:3300", "content-type": "application/json" }, payload: metodo === "GET" ? undefined : "{}" });

  it("toda rota fora de Aplicações e Estoque responde 403", async () => {
    const abertas: string[] = [];
    for (const r of rotas) {
      const chave = `${r.metodo} ${r.url}`;
      if (DA_ENFERMAGEM.has(chave) || daConta(r.url)) continue;
      // :acao vira "aprovar": em /api/compras/:id/:acao é a ação da direção, que precisa dar 403.
      const url = r.url.replace(/:acao/g, "aprovar").replace(/:chave/g, "consulta.valor").replace(/:nome/g, "modelo").replace(/:[a-zA-Z]+/g, uuid);
      const res = await chamar(r.metodo, url);
      if (res.statusCode !== 403) abertas.push(`${chave} → ${res.statusCode}`);
    }
    expect(abertas).toEqual([]);
  });

  it("aprovar e devolver pedido, receita, fornecedor e cadastro do item são da direção", async () => {
    for (const [m, u] of [
      ["POST", `/api/compras/${uuid}/aprovar`],
      ["POST", `/api/compras/${uuid}/devolver`],
      ["GET", `/api/compras/${uuid}/receita`],
      ["POST", "/api/fornecedores"],
      ["POST", `/api/fornecedores/${uuid}/bloqueio`],
      ["DELETE", `/api/fornecedores/${uuid}/ocorrencias/${uuid}`],
      ["POST", "/api/estoque/itens/1"],
      ["POST", "/api/estoque/itens/1/deixar"],
      ["POST", "/api/estoque/itens/1/compra"],
      ["POST", "/api/aplicacoes/protocolos"],
      ["POST", "/api/aplicacoes/insumos"],
    ] as const) {
      expect((await chamar(m, u)).statusCode, `${m} ${u}`).toBe(403);
    }
  });

  it("ainda manda para aprovação, marca o envio, registra a entrega e cancela o rascunho", async () => {
    chamadas.length = 0;
    for (const acao of ["pedir_aprovacao", "enviado", "cancelar"]) {
      const res = await chamar("POST", `/api/compras/${uuid}/${acao}`);
      expect(res.statusCode, acao).toBe(200);
    }
    const rec = await app.inject({
      method: "POST",
      url: `/api/compras/${uuid}/receber`,
      cookies: { he_sessao: "token-teste" },
      headers: { origin: "http://localhost:3300", "content-type": "application/json" },
      payload: JSON.stringify({ itens: [{ itemId: 10, quantidade: 2 }] }),
    });
    expect(rec.statusCode).toBe(200);
    expect(chamadas).toEqual([
      { acao: "pedir_aprovacao", podeAprovar: false },
      { acao: "enviado", podeAprovar: false },
      { acao: "cancelar", podeAprovar: false },
      { acao: "receber" },
    ]);
  });

  it("move item do rascunho com podeAprovar falso (o que aguarda aprovação o serviço recusa com 403)", async () => {
    chamadas.length = 0;
    const res = await app.inject({
      method: "POST",
      url: `/api/compras/${uuid}/mover`,
      cookies: { he_sessao: "token-teste" },
      headers: { origin: "http://localhost:3300", "content-type": "application/json" },
      payload: JSON.stringify({ itemId: 10, fornecedorId: uuid }),
    });
    expect(res.statusCode).toBe(200);
    expect(chamadas).toEqual([{ acao: "mover", podeAprovar: false }]);
  });

  it("a lista do que a enfermagem usa só tem rotas que existem", () => {
    const existentes = new Set(rotas.map((r) => `${r.metodo} ${r.url}`));
    expect([...DA_ENFERMAGEM].filter((r) => !existentes.has(r))).toEqual([]);
  });
});
