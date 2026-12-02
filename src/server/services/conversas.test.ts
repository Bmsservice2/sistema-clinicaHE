import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { decidirRascunho, filasDoUsuario, podeResponder } = await import("./conversas.js");

const u = (perfil: "admin" | "direcao" | "recepcao" | "comercial" | "enfermagem", recebeCasosClinicos = false) => ({ perfil, recebeCasosClinicos });

describe("filas por perfil (S2)", () => {
  it("recepção vê a própria fila e acompanha a clínica", () => {
    expect(filasDoUsuario(u("recepcao"))).toEqual(["recepcao", "clinico"]);
    expect(podeResponder(u("recepcao"), "recepcao")).toBe(true);
    expect(podeResponder(u("recepcao"), "clinico")).toBe(false);
    expect(podeResponder(u("recepcao"), "comercial")).toBe(false);
  });
  it("comercial responde comercial e recepção", () => {
    expect(podeResponder(u("comercial"), "comercial")).toBe(true);
    expect(podeResponder(u("comercial"), "recepcao")).toBe(true);
    expect(filasDoUsuario(u("comercial"))).not.toContain("clinico");
  });
  it("quem recebe casos clínicos responde a fila clínica", () => {
    expect(podeResponder(u("comercial", true), "clinico")).toBe(true);
    expect(podeResponder(u("direcao"), "clinico")).toBe(true);
  });
  it("enfermagem não vê conversas", () => {
    expect(filasDoUsuario(u("enfermagem"))).toEqual([]);
    expect(podeResponder(u("enfermagem"), "recepcao")).toBe(false);
  });
});

describe("decisão do rascunho (T1)", () => {
  it("mesmo texto (fora espaços) = aprovado; qualquer mudança = editado", () => {
    expect(decidirRascunho("Oi, Ana!\nTudo bem?", "Oi, Ana!  Tudo bem? ")).toBe("aprovado");
    expect(decidirRascunho("Oi, Ana!", "Oi, Ana! 😊")).toBe("editado");
  });
});
