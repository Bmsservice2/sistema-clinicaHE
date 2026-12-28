import { describe, expect, it } from "vitest";
import { rotaLiberada } from "../../web/src/acesso";
import { contadoresDoPerfil, permissoesDoPerfil, telasDoPerfil } from "./auth/permissoes.js";
import type { Perfil } from "./db/schema.js";

/** O que o navegador deixa abrir e os links que mostra (sino, novidades, roteiro) seguem a MATRIZ do servidor. */
const eu = (perfil: Perfil) => ({ perfil, telas: telasDoPerfil(perfil).map((chave) => ({ chave })), permissoes: [...permissoesDoPerfil(perfil)] });

describe("rotas liberadas no painel", () => {
  it("enfermagem abre só Aplicações e Estoque (com aba), Roteiro e Perfil", () => {
    const e = eu("enfermagem");
    for (const r of ["/aplicacoes", "/aplicacoes?aba=baixas", "/estoque?aba=pedidos", "/roteiro", "/perfil"]) expect(rotaLiberada(e, r), r).toBe(true);
    for (const r of ["/inicio", "/conversas", "/agenda", "/confirmacoes", "/financeiro?aba=receber", "/regras", "/usuarios", "/auditoria", "/modulos", "/integracoes", "/direcao"]) expect(rotaLiberada(e, r), r).toBe(false);
  });
  it("trava de 28/12: fora do admin só Financeiro, Aplicações e Estoque (dentro do perfil); nada de Configuração", () => {
    for (const p of ["comercial", "recepcao"] as const)
      for (const r of ["/inicio", "/conversas", "/agenda", "/confirmacoes", "/objecoes", "/reabordagem", "/regras", "/usuarios", "/financeiro"]) expect(rotaLiberada(eu(p), r), `${p} ${r}`).toBe(false);
    for (const r of ["/financeiro", "/aplicacoes", "/estoque", "/perfil"]) expect(rotaLiberada(eu("direcao"), r), r).toBe(true);
    for (const r of ["/inicio", "/conversas", "/direcao", "/integracoes", "/regras"]) expect(rotaLiberada(eu("direcao"), r), r).toBe(false);
  });
  it("Módulos, Usuários e Auditoria só para o admin (trava de 28/12)", () => {
    expect(rotaLiberada(eu("admin"), "/modulos")).toBe(true);
    expect(rotaLiberada(eu("admin"), "/usuarios")).toBe(true);
    expect(rotaLiberada(eu("admin"), "/inicio")).toBe(true);
    expect(rotaLiberada(eu("direcao"), "/modulos")).toBe(false);
    expect(rotaLiberada(eu("direcao"), "/usuarios")).toBe(false);
    expect(rotaLiberada(eu("direcao"), "/auditoria")).toBe(false);
  });
});

describe("contadores do menu e do sino", () => {
  const todos = { conversas: 1, agenda: 2, objecoes: 3, reabordagem: 4, financeiro: 5, confirmacoes: 6, estoque: 7, aplicacoes: 8 };
  it("trava de 28/12: comercial não recebe contador; direção só Financeiro, Aplicações e Estoque", () => {
    expect(Object.keys(contadoresDoPerfil("comercial", todos))).toEqual([]);
    expect(Object.keys(contadoresDoPerfil("direcao", todos)).sort()).toEqual(["aplicacoes", "estoque", "financeiro"].filter((k) => k in todos).sort());
  });
  it("enfermagem só recebe Aplicações e Estoque; admin recebe todos", () => {
    expect(contadoresDoPerfil("enfermagem", todos)).toEqual({ estoque: 7, aplicacoes: 8 });
    expect(contadoresDoPerfil("admin", todos)).toEqual(todos);
  });
});
