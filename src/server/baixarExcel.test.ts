import { describe, expect, it } from "vitest";
import { converter, nomeArquivo } from "../../web/src/pages/baixarExcel";

/** "Baixar em Excel" dos menus suspensos: o texto da tela vira número, data ou porcentagem na planilha. */
describe("baixar em Excel", () => {
  it("reais viram número (positivo e negativo)", () => {
    expect(converter("R$\u00a01.400,00").v).toBe(1400);
    expect(converter("-R$\u00a05.441,10").v).toBe(-5441.1);
    expect(converter("− R$\u00a013.639,25").v).toBe(-13639.25);
    expect(converter("R$ 12,00").fmt).toContain("R$");
  });
  it("datas dd/mm/aaaa viram data; texto fica texto", () => {
    expect(converter("29/12/2026").v).toEqual(new Date(Date.UTC(2026, 11, 29)));
    expect(converter("Elisa Prado").v).toBe("Elisa Prado");
    expect(converter("há 5").v).toBe("há 5");
    expect(converter("—").v).toBe("—");
  });
  it("inteiro só vira número em coluna numérica; porcentagem vira fração", () => {
    expect(converter("12", true).v).toBe(12);
    expect(converter("12").v).toBe("12");
    expect(converter("77,5%").v).toBeCloseTo(0.775);
  });
  it("nome do arquivo: título sem acento nem palavras curtas + data", () => {
    expect(nomeArquivo("Entradas de dezembro até o dia 29", new Date("2026-12-29T15:00:00Z"))).toBe("Entradas-dezembro-ate-29-2026-12-29.xlsx");
    expect(nomeArquivo("Parcelas vencidas há 31 a 60 dias", new Date("2026-12-29T15:00:00Z"))).toBe("Parcelas-vencidas-ha-31-60-dias-2026-12-29.xlsx");
  });
});

/** Botão "Excel" das tabelas da tela (29/12): as linhas vêm dos dados da lista inteira, com o texto da tela. */
describe("baixar em Excel: tabela da tela", () => {
  it("cabeçalho, linhas convertidas (número, data, reais) e linha de total", async () => {
    const { linhasDaTabela } = await import("../../web/src/pages/baixarExcel");
    const { linhas, maxCols } = linhasDaTabela(
      [{ t: "Paciente" }, { t: "Valor", num: true }, { t: "Saldo", num: true }, { t: "Vencido desde" }],
      [
        ["Elisa Prado", 1850, "1.234,5", "23/09/2026"],
        ["Ana Souza", "R$\u00a0900,00", null, "—"],
      ],
      [["Total", "R$\u00a02.750,00"]],
    );
    expect(maxCols).toBe(4);
    expect(linhas[0]).toEqual({ tipo: "cabecalho", celulas: [{ v: "Paciente" }, { v: "Valor" }, { v: "Saldo" }, { v: "Vencido desde" }] });
    expect(linhas[1]!.celulas.map((c) => c.v)).toEqual(["Elisa Prado", 1850, 1234.5, new Date(Date.UTC(2026, 8, 23))]);
    expect(linhas[2]!.celulas[1]!.v).toBe(900);
    expect(linhas[2]!.celulas[2]!.v).toBeNull();
    expect(linhas.at(-1)).toMatchObject({ tipo: "total", celulas: [{ v: "Total" }, { v: 2750 }] });
  });
  it("linha de total com vários valores: cada um embaixo da sua coluna (30/12)", async () => {
    const { linhasDaTabela } = await import("../../web/src/pages/baixarExcel");
    const { linhas } = linhasDaTabela(
      [{ t: "Categoria" }, { t: "Pago", num: true }, { t: "Em aberto", num: true }, { t: "Sócia", num: true }],
      [["Aluguel", "R$\u00a01.000,00", "R$\u00a00,00", "R$\u00a050,00"]],
      [["Total", "R$\u00a01.000,00", null, 50]],
    );
    expect(linhas.at(-1)).toMatchObject({ tipo: "total", celulas: [{ v: "Total" }, { v: 1000 }, { v: null }, { v: 50 }] });
    expect(linhas[1]!.celulas[2]!.v).toBe(0);
  });
  it("número com vírgula ou ponto de milhar só vira número em coluna numérica", () => {
    expect(converter("1.234", true).v).toBe(1234);
    expect(converter("12,5", true).v).toBe(12.5);
    expect(converter("12,5").v).toBe("12,5");
  });
});
