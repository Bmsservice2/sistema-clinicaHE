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
  it("comercial não abre a Agenda, mas abre Regras; recepção abre a Agenda", () => {
    expect(rotaLiberada(eu("comercial"), "/agenda")).toBe(false);
    expect(rotaLiberada(eu("comercial"), "/regras")).toBe(true);
    expect(rotaLiberada(eu("recepcao"), "/agenda")).toBe(true);
    expect(rotaLiberada(eu("recepcao"), "/usuarios")).toBe(false);
  });
  it("Módulos só para o admin; direção abre Usuários e Auditoria", () => {
    expect(rotaLiberada(eu("admin"), "/modulos")).toBe(true);
    expect(rotaLiberada(eu("direcao"), "/modulos")).toBe(false);
    expect(rotaLiberada(eu("direcao"), "/usuarios")).toBe(true);
    expect(rotaLiberada(eu("direcao"), "/auditoria")).toBe(true);
  });
});

describe("contadores do menu e do sino", () => {
  const todos = { conversas: 1, agenda: 2, objecoes: 3, reabordagem: 4, financeiro: 5, confirmacoes: 6, estoque: 7, aplicacoes: 8 };
  it("comercial não recebe o contador da Agenda (lê a agenda, mas não tem a tela)", () => {
    expect(Object.keys(contadoresDoPerfil("comercial", todos)).sort()).toEqual(["confirmacoes", "conversas", "objecoes", "reabordagem"]);
  });
  it("enfermagem só recebe Aplicações e Estoque; admin recebe todos", () => {
    expect(contadoresDoPerfil("enfermagem", todos)).toEqual({ estoque: 7, aplicacoes: 8 });
    expect(contadoresDoPerfil("admin", todos)).toEqual(todos);
  });
});
