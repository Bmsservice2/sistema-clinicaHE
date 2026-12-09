import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { quantosParametros } from "./templates.js";

// Regras da Meta para modelos: variável não pode abrir nem fechar o texto, numeração em sequência,
// e cada uso do painel preenche um número certo de variáveis.
const PARAMS: Record<string, number> = { reabordagem: 1, reativacao: 2, lembrete: 3, vaga: 2, retorno: 2, aplicacao: 3, fim_tratamento: 2 };

describe("modelos sugeridos", () => {
  const sql = readFileSync(new URL(`../../../drizzle/${readdirSync(new URL("../../../drizzle/", import.meta.url)).find((f) => f.includes("modelos_sugeridos"))}`, import.meta.url), "utf8");
  const linhas = [...sql.matchAll(/\('([a-z0-9_]+)', 'pt_BR', '(\w+)', '((?:[^']|'')+)', NULL, false, '(\w+)'\)/g)];
  it("há um modelo para cada uso", () => {
    expect(new Set(linhas.map((l) => l[4]))).toEqual(new Set(Object.keys(PARAMS)));
  });
  for (const [, nome, , corpo, uso] of linhas) {
    it(nome!, () => {
      const t = corpo!.replace(/''/g, "'");
      expect(quantosParametros(t)).toBe(PARAMS[uso!]);
      expect(t.trim().startsWith("{{")).toBe(false);
      expect(t.trim().endsWith("}}")).toBe(false);
      const nums = [...t.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
      expect([...new Set(nums)].sort()).toEqual(Array.from({ length: PARAMS[uso!]! }, (_, i) => i + 1));
      expect(t.length).toBeLessThan(1024);
    });
  }
});
