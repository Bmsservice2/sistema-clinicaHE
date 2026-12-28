import { describe, expect, it } from "vitest";
import { escolherUnidade } from "./baixaDose.js";

/** Conta do MedX com duas unidades (Geral = 1, Parceria Ellos = 128477659): de qual sai a baixa (28/12). */
describe("baixa por dose: unidade da saída", () => {
  it("sem saldo por unidade, deixa o MedX decidir", () => {
    expect(escolherUnidade([{ quantidade: 1, saldos: [] }])).toBeNull();
  });
  it("escolhe a unidade que tem saldo do item", () => {
    expect(escolherUnidade([{ quantidade: 1, saldos: [{ unidadeId: 1, saldo: 0 }, { unidadeId: 128477659, saldo: 6 }] }])).toBe(128477659);
  });
  it("prefere a unidade que cobre todos os itens", () => {
    const itens = [
      { quantidade: 2, saldos: [{ unidadeId: 1, saldo: 10 }, { unidadeId: 9, saldo: 1 }] },
      { quantidade: 1, saldos: [{ unidadeId: 1, saldo: 1 }, { unidadeId: 9, saldo: 50 }] },
    ];
    expect(escolherUnidade(itens)).toBe(1);
  });
  it("sem saldo suficiente, usa a que tem mais", () => {
    expect(escolherUnidade([{ quantidade: 5, saldos: [{ unidadeId: 1, saldo: 1 }, { unidadeId: 9, saldo: 3 }] }])).toBe(9);
  });
});
