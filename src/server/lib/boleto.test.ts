import { describe, expect, it } from "vitest";
import { dataDoFator, lerLinhaDigitavel, mod10, mod11Bancario } from "./boleto.js";

/** Monta uma linha digitável válida a partir dos campos (para testar ida e volta). */
function linhaBancaria(fator: number, centavos: number, livre = "1234567890123456789012345") {
  const fv = String(fator).padStart(4, "0") + String(centavos).padStart(10, "0");
  const sem = "0019" + fv + livre;
  const dv = mod11Bancario(sem);
  const c1 = "0019" + livre.slice(0, 5);
  const c2 = livre.slice(5, 15);
  const c3 = livre.slice(15, 25);
  return `${c1}${mod10(c1)}${c2}${mod10(c2)}${c3}${mod10(c3)}${dv}${fv}`;
}

describe("linha digitável (C1)", () => {
  const ref = new Date("2026-12-03T12:00:00Z");

  it("lê valor e vencimento do boleto bancário (fator do ciclo novo)", () => {
    // fator 1000 = 22/02/2025 → 22/02/2025 + 650 dias = 04/12/2026
    const l = linhaBancaria(1650, 438000);
    const r = lerLinhaDigitavel(l.replace(/(\d{5})(\d{5})/, "$1.$2 "), ref)!;
    expect(r).toMatchObject({ tipo: "bancario", valido: true, valor: 4380, vencimento: "2026-12-04" });
    expect(r.codigoBarras).toHaveLength(44);
  });

  it("acusa dígito errado", () => {
    const l = linhaBancaria(1650, 438000);
    const errada = l.slice(0, 40) + ((Number(l[40]) + 1) % 10) + l.slice(41);
    expect(lerLinhaDigitavel(errada, ref)!.valido).toBe(false);
  });

  it("fator escolhe o ciclo mais próximo da data", () => {
    expect(dataDoFator(9999, new Date("2025-02-20T00:00:00Z"))).toBe("2025-02-21");
    expect(dataDoFator(1000, new Date("2025-03-01T00:00:00Z"))).toBe("2025-02-22");
  });

  it("arrecadação: valor sem vencimento", () => {
    // Código de barras de arrecadação com valor efetivo (3º dígito 6) e DVs mod 10.
    // 8 · segmento 4 · 6 (valor efetivo, mod 10) · DV · valor em 11 dígitos · resto
    const b44 = ("846" + "0" + "00000074215" + "1".repeat(29)).slice(0, 44);
    const dvg = mod10(b44.slice(0, 3) + b44.slice(4));
    const cod = b44.slice(0, 3) + dvg + b44.slice(4);
    const linha = [0, 1, 2, 3].map((i) => { const b = cod.slice(i * 11, i * 11 + 11); return b + mod10(b); }).join("");
    const r = lerLinhaDigitavel(linha, ref)!;
    expect(r).toMatchObject({ tipo: "arrecadacao", valido: true, vencimento: null });
    expect(r.valor).toBe(742.15);
  });

  it("ignora texto que não é linha", () => {
    expect(lerLinhaDigitavel("123")).toBeNull();
  });
});
