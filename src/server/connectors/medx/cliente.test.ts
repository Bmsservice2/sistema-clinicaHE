import { describe, expect, it } from "vitest";
import { MedxCliente, MedxErro } from "./cliente.js";

type Chamada = { url: string; init: RequestInit };

function falso(respostas: ((c: Chamada) => Response)[]) {
  const chamadas: Chamada[] = [];
  let i = 0;
  const f = (async (url: string | URL, init?: RequestInit) => {
    const c = { url: String(url), init: init ?? {} };
    chamadas.push(c);
    const r = respostas[Math.min(i++, respostas.length - 1)]!;
    return r(c);
  }) as typeof fetch;
  return { f, chamadas };
}

const json = (status: number, corpo: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json", ...headers } });
const token = () => json(200, { accessToken: "jwt-1", expiresInSeconds: 900, scope: "agenda:read contatos:read" });
const cliente = (f: typeof fetch) =>
  new MedxCliente({ baseUrl: "https://medx.test/api/integration/v1", integrationToken: "pessoal", fetch: f, esperar: async () => {} });

describe("MedxCliente", () => {
  it("troca o token pessoal por JWT e usa Bearer", async () => {
    const { f, chamadas } = falso([token, () => json(200, { id: 7, nome: "Integração Painel", profissionalDaAgenda: false })]);
    const u = await cliente(f).usuarioAtual();
    expect(u.nome).toBe("Integração Painel");
    expect(chamadas[0]!.url).toBe("https://medx.test/api/integration/v1/token");
    expect(JSON.parse(String(chamadas[0]!.init.body))).toEqual({ integrationToken: "pessoal" });
    expect((chamadas[1]!.init.headers as Record<string, string>).authorization).toBe("Bearer jwt-1");
  });

  it("renova o JWT uma vez após 401", async () => {
    const { f, chamadas } = falso([token, () => json(401, {}), token, () => json(200, { id: 1, profissionalDaAgenda: false })]);
    await cliente(f).usuarioAtual();
    expect(chamadas.map((c) => new URL(c.url).pathname.split("/").pop())).toEqual(["token", "usuario-atual", "token", "usuario-atual"]);
  });

  it("respeita 429 com Retry-After e repete", async () => {
    const esperas: number[] = [];
    const { f } = falso([token, () => json(429, {}, { "retry-after": "3" }), () => json(200, { id: 1, profissionalDaAgenda: false })]);
    const c = new MedxCliente({ baseUrl: "https://m/api", integrationToken: "x", fetch: f, esperar: async (ms) => void esperas.push(ms) });
    await c.usuarioAtual();
    expect(esperas).toContain(3000);
  });

  it("percorre as páginas pelo cursor sem alterá-lo", async () => {
    const { f, chamadas } = falso([
      token,
      () => json(200, { items: [{ id: 1 }, { id: 2 }], page: { limit: 100, hasMore: true, nextCursor: "abc==" } }),
      () => json(200, { items: [{ id: 3 }], page: { limit: 100, hasMore: false, nextCursor: null } }),
    ]);
    const ids: number[] = [];
    for await (const a of cliente(f).agendaDetalhada({ inicio: "2026-12-01T00:00:00-03:00", fim: "2026-12-31T00:00:00-03:00" })) ids.push(a.id);
    expect(ids).toEqual([1, 2, 3]);
    expect(new URL(chamadas[2]!.url).searchParams.get("cursor")).toBe("abc==");
    expect(new URL(chamadas[1]!.url).searchParams.get("limit")).toBe("100");
  });

  it("executa com Idempotency-Key igual ao operationId", async () => {
    const { f, chamadas } = falso([token, () => json(200, { operationId: "op-9", acao: "agenda.criar" })]);
    await cliente(f).executar("agenda/operacoes", "op-9");
    const h = chamadas[1]!.init.headers as Record<string, string>;
    expect(chamadas[1]!.url).toMatch(/\/agenda\/operacoes\/executar$/);
    expect(h["Idempotency-Key"]).toBe("op-9");
    expect(JSON.parse(String(chamadas[1]!.init.body))).toEqual({ operationId: "op-9" });
  });

  it("devolve ProblemDetails com code e traceId", async () => {
    const { f } = falso([token, () => json(409, { detail: "Prévia desatualizada", code: "stale_preview", traceId: "t-1" })]);
    const e = await cliente(f).executar("agenda/operacoes", "op").catch((x) => x);
    expect(e).toBeInstanceOf(MedxErro);
    expect((e as MedxErro).status).toBe(409);
    expect((e as MedxErro).traceId).toBe("t-1");
  });

  it("token inválido: 401 invalid_client", async () => {
    const { f } = falso([() => json(401, { error: "invalid_client" })]);
    const e = await cliente(f).usuarioAtual().catch((x) => x);
    expect((e as MedxErro).problema?.code).toBe("invalid_client");
  });

  it("limita o ritmo por minuto", async () => {
    let agora = 0;
    const esperas: number[] = [];
    const { f } = falso([token, () => json(200, { id: 1, profissionalDaAgenda: false })]);
    const c = new MedxCliente({
      baseUrl: "https://m/api",
      integrationToken: "x",
      fetch: f,
      maxPorMinuto: 2,
      agora: () => agora,
      esperar: async (ms) => {
        esperas.push(ms);
        agora += ms;
      },
    });
    await c.usuarioAtual();
    await c.usuarioAtual();
    await c.usuarioAtual();
    expect(esperas.length).toBe(1);
  });
});
