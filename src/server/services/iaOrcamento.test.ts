import { describe, expect, it } from "vitest";
import { custoUsd } from "../connectors/claude/cliente.js";
import { dentroDoLimite } from "./iaOrcamento.js";

describe("custo da IA", () => {
  it("Sonnet 5.5 com cache", () => {
    // 1.000 entrada × 2 + 4.000 lidos × 0,2 + 2.000 gravados × 2,5 + 300 saída × 10 (por milhão)
    expect(custoUsd("claude-sonnet-5-5", { input_tokens: 1000, output_tokens: 300, cache_read_input_tokens: 4000, cache_creation_input_tokens: 2000 })).toBeCloseTo(0.0108, 6);
  });
  it("Haiku 4.5", () => {
    expect(custoUsd("claude-haiku-4-5", { input_tokens: 800, output_tokens: 60 })).toBeCloseTo(0.0011, 6);
  });
  it("modelo fora da tabela conta pelo preço do Opus (não subestima)", () => {
    expect(custoUsd("claude-desconhecido", { input_tokens: 1_000_000, output_tokens: 0 })).toBe(4);
  });
});

describe("limite diário", () => {
  it("abaixo do limite passa; no limite para; 0 pausa", () => {
    expect(dentroDoLimite(4.99, 5)).toBe(true);
    expect(dentroDoLimite(5, 5)).toBe(false);
    expect(dentroDoLimite(0, 0)).toBe(false);
  });
});
