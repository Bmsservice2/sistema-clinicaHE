import { describe, expect, it } from "vitest";
import { excecaoDaFalha } from "./excecoes.js";

describe("fila de falhas", () => {
  const titulos = { "medx.sinc-tratamentos": "MedX · tratamentos" };
  it("tarefa interrompida por tempo vira exceção \"tempo esgotado\"", () => {
    const ex = excecaoDaFalha({ sourceName: "medx.sinc-tratamentos", sourceOutput: { message: "job timed out" }, sourceRetryCount: 2, data: {} }, titulos);
    expect(ex).toMatchObject({ origem: "medx", titulo: "MedX · tratamentos", fila: "medx.sinc-tratamentos", tentativas: 3 });
    expect(ex?.detalhe).toMatch(/^Tempo esgotado/);
  });
  it("erro da própria rotina não duplica (o worker já registrou)", () => {
    expect(excecaoDaFalha({ sourceName: "medx.sinc-tratamentos", sourceOutput: { message: "MedX 404 em GET /x" } }, titulos)).toBeNull();
    expect(excecaoDaFalha({ sourceName: null, sourceOutput: { message: "job timed out" } }, titulos)).toBeNull();
  });
});
