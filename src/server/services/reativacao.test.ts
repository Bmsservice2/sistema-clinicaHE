import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { consolidarBase, frasePadrao } = await import("./reativacao.js");

const agora = new Date("2026-12-03T12:00:00-03:00");
let n = 0;
const ag = (pac: number, inicio: string, status: number, nome = `P${pac}`) =>
  ({ id: ++n, inicio, fim: inicio, paciente: { id: pac, nome }, status: { id: status } }) as never;

describe("base sem retorno (R1)", () => {
  const passado = [
    ag(1, "2026-09-10T09:00:00-03:00", 11, "Fábio"), // consultou há ~3 meses → A
    ag(2, "2026-03-05T09:00:00-03:00", 2, "Rita"), // há ~9 meses → B
    ag(3, "2026-08-01T09:00:00-03:00", 3, "Júlio"), // faltou, nunca veio → C
    ag(4, "2026-11-20T09:00:00-03:00", 11, "Mirela"), // consultou há 2 semanas → fora
    ag(5, "2026-10-01T09:00:00-03:00", 11, "Sônia"), // tem consulta futura → fora
    ag(6, "2026-11-30T09:00:00-03:00", 0, "Otávio"), // desmarcou há 3 dias → fora por ora
    ag(1, "2026-05-10T09:00:00-03:00", 11, "Fábio"),
  ];
  const r = consolidarBase(passado, new Set([5]), agora, 60);
  const por = (id: number) => r.find((c) => c.pacienteMedxId === id)!;

  it("segmenta por última consulta e por falta", () => {
    expect(por(1)).toMatchObject({ segmento: "A", vezesCompareceu: 2, motivoExclusao: null });
    expect(por(2)).toMatchObject({ segmento: "B", motivoExclusao: null });
    expect(por(3)).toMatchObject({ segmento: "C", motivoExclusao: null });
  });
  it("tira quem tem consulta marcada, consultou há pouco ou faltou há poucos dias", () => {
    expect(por(4).motivoExclusao).toBe("consultou_recentemente");
    expect(por(5).motivoExclusao).toBe("tem_consulta_marcada");
    expect(por(6).motivoExclusao).toBe("faltou_ha_poucos_dias");
  });
  it("prioriza A, depois B, depois C; dentro do segmento, o mais recente", () => {
    const elegiveis = r.filter((c) => !c.motivoExclusao).map((c) => c.pacienteMedxId);
    expect(elegiveis).toEqual([1, 2, 3]);
  });
});

describe("frase padrão do lote (R2)", () => {
  it("cita o mês da última consulta no segmento A", () => {
    expect(frasePadrao("A", new Date("2026-09-10T12:00:00-03:00"))).toContain("setembro");
    expect(frasePadrao("C", null)).not.toMatch(/falt/);
  });
});
