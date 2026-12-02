import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { avisosClinicos } = await import("./objecoes.js");
const { pode } = await import("../auth/permissoes.js");

describe("banco de objeções (S5)", () => {
  it("avisa conteúdo clínico na resposta", () => {
    expect(avisosClinicos("Pode tomar 50 mg junto com o remédio")).toEqual(expect.arrayContaining(["50 mg", "remédio", "Pode tomar"]));
    expect(avisosClinicos("Vale saber que a consulta é com dois especialistas no mesmo dia.")).toEqual([]);
  });
  it("só a direção aprova; a BMS (admin) faz curadoria", () => {
    expect(pode("direcao", "objecoes:aprovar")).toBe(true);
    expect(pode("admin", "objecoes:aprovar")).toBe(false);
    expect(pode("admin", "objecoes:editar")).toBe(true);
    expect(pode("recepcao", "objecoes:editar")).toBe(false);
    expect(pode("recepcao", "objecoes:ler")).toBe(true);
  });
});
