import { describe, expect, it } from "vitest";
import { TELAS } from "../auth/permissoes.js";
import { CHAVES_MODULOS, MODULOS, moduloDaRota, moduloDaTela } from "./modulos.js";

describe("módulos", () => {
  it("cada tela de módulo existe e pertence a um módulo só", () => {
    const vistas = new Set<string>();
    for (const k of CHAVES_MODULOS)
      for (const t of MODULOS[k].telas) {
        expect(t in TELAS).toBe(true);
        expect(vistas.has(t)).toBe(false);
        vistas.add(t);
      }
  });

  it("Início e Integrações são da base: nunca desligam", () => {
    expect(moduloDaTela("inicio")).toBeNull();
    expect(moduloDaTela("integracoes")).toBeNull();
    expect(moduloDaTela("financeiro")).toBe("financeiro");
  });

  it("acha o módulo pela rota da API, sem pegar rota parecida", () => {
    expect(moduloDaRota("/api/financeiro/contas?x=1")).toBe("financeiro");
    expect(moduloDaRota("/api/financeiro")).toBe("financeiro");
    expect(moduloDaRota("/api/compras/123/aprovar")).toBe("estoque");
    expect(moduloDaRota("/api/reabordagens")).toBe("reabordagem");
    expect(moduloDaRota("/api/espera/1/sair")).toBe("confirmacoes");
    // Base: sempre ligada.
    for (const u of ["/api/auth/eu", "/api/menu", "/api/inicio", "/api/modulos", "/api/regras", "/api/integracoes", "/api/templates", "/api/lgpd/x", "/webhooks/meta"])
      expect(moduloDaRota(u)).toBeNull();
    // Prefixo parecido não conta.
    expect(moduloDaRota("/api/financeiro-x")).toBeNull();
  });
});
