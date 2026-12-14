import { describe, expect, it } from "vitest";
import { custoUsd } from "../connectors/claude/cliente.js";
import { dentroDoLimite, projetarMes } from "./iaOrcamento.js";

describe("custo da IA", () => {
  it("Sonnet 5.5 com cache", () => {
    // 1.000 entrada × 2 + 4.000 lidos × 0,1 + 2.000 gravados × 2,5 + 300 saída × 10 (por milhão)
    expect(custoUsd("claude-sonnet-5-5", { input_tokens: 1000, output_tokens: 300, cache_read_input_tokens: 4000, cache_creation_input_tokens: 2000 })).toBeCloseTo(0.0104, 6);
  });
  it("Haiku 5.5: US$ 0,10 / 0,50 até 100 mil tokens e 5× acima disso", () => {
    expect(custoUsd("claude-haiku-5-5", { input_tokens: 800, output_tokens: 60 })).toBeCloseTo(0.00011, 6);
    expect(custoUsd("claude-haiku-5-5", { input_tokens: 120_000, output_tokens: 1000 })).toBeCloseTo(0.0625, 6);
  });

  it("Haiku 4.5", () => {
    expect(custoUsd("claude-haiku-4-5", { input_tokens: 800, output_tokens: 60 })).toBeCloseTo(0.0011, 6);
  });
  it("Opus 5.5: leitura de cache a US$ 0,20 por milhão", () => {
    expect(custoUsd("claude-opus-5-5", { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 })).toBe(0.2);
  });
  it("modelo fora da tabela conta pelo preço mais caro (não subestima)", () => {
    expect(custoUsd("claude-desconhecido", { input_tokens: 1_000_000, output_tokens: 0 })).toBe(8);
  });
});

describe("limite diário", () => {
  it("abaixo do limite passa; no limite para; 0 pausa", () => {
    expect(dentroDoLimite(4.99, 5)).toBe(true);
    expect(dentroDoLimite(5, 5)).toBe(false);
    expect(dentroDoLimite(0, 0)).toBe(false);
  });
});

describe("projeção do mês", () => {
  it("média por dia corrido × dias do mês; antes de 1 dia não projeta", () => {
    expect(projetarMes(10, 10, 31)).toBeCloseTo(31, 6);
    expect(projetarMes(3, 0.5, 30)).toBeNull();
  });
});
