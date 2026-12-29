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
