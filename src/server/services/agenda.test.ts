import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { mensagemDeConfirmacao, mensagemDoSinal, valorDoSinal } = await import("./agenda.js");

describe("sinal (A2)", () => {
  it("calcula o sinal pela regra", () => {
    expect(valorDoSinal(350, 50)).toBe(175);
    expect(valorDoSinal(333, 50)).toBe(166.5);
    expect(valorDoSinal(null, 50)).toBeNull();
    expect(valorDoSinal(0, 50)).toBeNull();
  });
  it("mensagem do Pix traz horário, valor e prazo, com o primeiro nome", () => {
    const m = mensagemDoSinal({
      nome: "Ana Rita Souza",
      inicio: new Date("2026-12-15T09:00:00-03:00"),
      profissional: "Dr. João",
      valor: 175,
      percentual: 50,
      expiraEm: new Date("2026-12-04T15:00:00-03:00"),
    });
    expect(m).toMatch(/^Oi, Ana!/);
    expect(m).toContain("15/12 às 09:00");
    expect(m).toContain("com Dr. João");
    expect(m).toMatch(/R\$\s?175,00 \(50% da consulta\)/);
    expect(m).toContain("04/12 às 15:00");
  });
  it("confirmação depois do pagamento", () => {
    expect(mensagemDeConfirmacao("Ana Rita", new Date("2026-12-15T09:00:00-03:00"), null)).toMatch(/^Recebemos o seu sinal, Ana! .*15\/12 às 09:00/);
  });
});
