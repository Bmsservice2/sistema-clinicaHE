import { describe, expect, it } from "vitest";
import { mod10, mod11Bancario } from "../lib/boleto.js";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { conferirLeitura, fornecedorParecido, lerRelatorioMp, pdfComSenha } = await import("./financeiro.js");

function linha(fator: number, centavos: number) {
  const livre = "1234567890123456789012345";
  const fv = String(fator).padStart(4, "0") + String(centavos).padStart(10, "0");
  const dv = mod11Bancario("0019" + fv + livre);
  const c1 = "0019" + livre.slice(0, 5), c2 = livre.slice(5, 15), c3 = livre.slice(15, 25);
  return `${c1}${mod10(c1)}${c2}${mod10(c2)}${c3}${mod10(c3)}${dv}${fv}`;
}
const ref = new Date("2026-12-03T12:00:00Z");

describe("conferência da leitura (C1)", () => {
  it("IA e boleto batem: conferida", () => {
    const r = conferirLeitura({ fornecedor: "X", valor: 4380, vencimento: "2026-12-04", linhaDigitavel: linha(1650, 438000) }, ref);
    expect(r.leitura).toBe("conferida");
  });
  it("valor divergente: revisar, com aviso", () => {
    const r = conferirLeitura({ fornecedor: "X", valor: 438, vencimento: "2026-12-04", linhaDigitavel: linha(1650, 438000) }, ref);
    expect(r.leitura).toBe("revisar");
    expect(r.detalhe.avisos[0]).toContain("4380.00");
  });
  it("sem valor/vencimento lidos: completa pela linha", () => {
    const r = conferirLeitura({ fornecedor: "X", linhaDigitavel: linha(1650, 18990) }, ref);
    expect(r).toMatchObject({ valor: 189.9, vencimento: "2026-12-04", leitura: "conferida" });
  });
  it("sem linha: revisar", () => {
    expect(conferirLeitura({ fornecedor: "X", valor: 10, vencimento: "2026-12-10" }, ref).leitura).toBe("revisar");
  });
});

describe("relatório do Mercado Pago (C3)", () => {
  it("lê o release report (crédito/débito) e classifica", () => {
    const csv = [
      "DATE;SOURCE_ID;EXTERNAL_REFERENCE;RECORD_TYPE;DESCRIPTION;NET_CREDIT_AMOUNT;NET_DEBIT_AMOUNT;PAYMENT_METHOD_TYPE",
      "2026-12-02T10:00:00.000-03:00;111;9b1c3f2e-8a7d-4c1b-9f0e-123456789abc;release;payment;175.00;0.00;bank_transfer",
      "2026-12-02T11:00:00.000-03:00;112;;release;payment;300.00;0.00;credit_card",
      "2026-12-02T12:00:00.000-03:00;113;;release;Pagamento de conta;0.00;4380.00;account_money",
      "2026-12-02T12:00:00.000-03:00;114;;release;fee;0.00;3.20;",
    ].join("\n");
    const m = lerRelatorioMp(csv);
    expect(m.map((x) => [x.tipo, x.valor])).toEqual([
      ["pix_recebido", 175],
      ["point", 300],
      ["conta_paga", -4380],
      ["tarifa", -3.2],
    ]);
    expect(m[0]!.referencia).toBe("9b1c3f2e-8a7d-4c1b-9f0e-123456789abc");
  });
  it("lê o extrato do app em português (vírgula decimal, data dd/mm/aaaa)", () => {
    const m = lerRelatorioMp('Data;Descrição;Valor;ID da operação\n02/12/2026;Pix recebido de Ana;"175,00";9\n03/12/2026;Pagamento de conta Light;"-742,15";10');
    expect(m.map((x) => [x.tipo, x.valor])).toEqual([
      ["pix_recebido", 175],
      ["conta_paga", -742.15],
    ]);
  });
});

describe("duplicada: mesmo fornecedor com nome escrito de outro jeito", () => {
  it("reconhece variações do nome", () => {
    expect(fornecedorParecido("Tecnoponto", "Tecnoponto Tecnologia")).toBe(true);
    expect(fornecedorParecido("Raro Fibra", "Provedor do Brasil (Raro Fibra)")).toBe(true);
    expect(fornecedorParecido("Vivo (Telefônica Brasil)", "Vivo")).toBe(true);
    expect(fornecedorParecido("SND Distribuição", "SND Distribuição de Produtos de Informática S/A")).toBe(true);
    expect(fornecedorParecido("ENEL", "enel")).toBe(true);
  });
  it("não confunde fornecedores diferentes", () => {
    expect(fornecedorParecido("Tecnoponto", "Adobe")).toBe(false);
    expect(fornecedorParecido("Banco Itaú", "Banco Bradesco")).toBe(false);
    expect(fornecedorParecido("Clínica Alfa", "Clínica Beta")).toBe(false);
    expect(fornecedorParecido("Vivo", "Claro")).toBe(false);
  });
});

describe("PDF com senha (ex.: fatura da Light)", () => {
  const b64 = (t: string) => Buffer.from(t, "latin1").toString("base64");
  it("reconhece o PDF protegido pelo dicionário /Encrypt", () => {
    expect(pdfComSenha(b64("%PDF-1.7\n1 0 obj<<>>endobj\ntrailer<</Root 1 0 R/Encrypt 5 0 R/ID[<a><b>]>>\n%%EOF"))).toBe(true);
  });
  it("PDF comum passa", () => {
    expect(pdfComSenha(b64("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"))).toBe(false);
    expect(pdfComSenha(b64("%PDF-1.4 /EncryptMetadata false"))).toBe(false);
  });
});
