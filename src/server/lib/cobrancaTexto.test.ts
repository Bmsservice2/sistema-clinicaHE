import { describe, expect, it } from "vitest";
import { mod10, mod11Bancario } from "./boleto.js";
import { fornecedorDoRemetente, lerCobrancaDoTexto } from "./cobrancaTexto.js";

function linhaBancaria(fator: number, centavos: number, livre = "1234567890123456789012345") {
  const fv = String(fator).padStart(4, "0") + String(centavos).padStart(10, "0");
  const dv = mod11Bancario("0019" + fv + livre);
  const c1 = "0019" + livre.slice(0, 5);
  const c2 = livre.slice(5, 15);
  const c3 = livre.slice(15, 25);
  return `${c1}${mod10(c1)}${c2}${mod10(c2)}${c3}${mod10(c3)}${dv}${fv}`;
}
const formatar = (l: string) => `${l.slice(0, 5)}.${l.slice(5, 10)} ${l.slice(10, 15)}.${l.slice(15, 21)} ${l.slice(21, 26)}.${l.slice(26, 32)} ${l[32]} ${l.slice(33)}`;

describe("leitura da cobrança pelo texto do e-mail (sem IA)", () => {
  const ref = new Date("2026-12-11T12:00:00Z");

  it("boleto: a linha digitável formatada dá valor e vencimento", () => {
    const l = linhaBancaria(1650, 438000);
    const r = lerCobrancaDoTexto({ assunto: "Sua fatura chegou", remetente: '"Light S.A." <fatura@light.com.br>', texto: `Olá!\nLinha digitável: ${formatar(l)}\nObrigado.` }, ref);
    expect(r.linhaDigitavel).toBe(l);
    expect(r.valor).toBe(4380);
    expect(r.vencimento).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.fornecedor).toBe("Light S.A.");
    expect(r.pareceCobranca).toBe(true);
  });

  it("sem linha: valor e vencimento escritos", () => {
    const r = lerCobrancaDoTexto({ assunto: "Aviso", remetente: "cobranca@distribuidoraxyz.com.br", texto: "Valor total: R$ 1.234,56\nData de vencimento: 20/12/2026" }, ref);
    expect(r).toMatchObject({ valor: 1234.56, vencimento: "2026-12-20", linhaDigitavel: null, pareceCobranca: true, fornecedor: "Distribuidoraxyz" });
  });

  it("Pix copia e cola", () => {
    const pix = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865406150.005802BR5913FORNECEDOR XY6008RIO JANEIRO62070503***6304ABCD";
    const r = lerCobrancaDoTexto({ assunto: "Pagamento", remetente: "a@b.com", texto: `Pague com Pix:\n${pix}\n` }, ref);
    expect(r.pixCopiaECola).toBe(pix);
    expect(r.pareceCobranca).toBe(true);
  });

  it("newsletter não parece cobrança; linha com DV errado é ignorada", () => {
    const l = linhaBancaria(1650, 438000);
    const errada = l.slice(0, 9) + ((Number(l[9]) + 1) % 10) + l.slice(10);
    const r = lerCobrancaDoTexto({ assunto: "Novidades da semana", remetente: "news@loja.com", texto: `Confira! ${errada}` }, ref);
    expect(r.linhaDigitavel).toBeNull();
    expect(r.pareceCobranca).toBe(false);
  });

  it("fornecedor pelo remetente", () => {
    expect(fornecedorDoRemetente("Imobiliária Y <aluguel@imobiliariay.com.br>")).toBe("Imobiliária Y");
    expect(fornecedorDoRemetente("boletos@vivo.com.br")).toBe("Vivo");
  });
});

describe("anexos servidos com tipo seguro", async () => {
  const { tipoParaServir } = await import("./arquivos.js");
  it("só PDF, PNG e JPEG mantêm o tipo", () => {
    expect(tipoParaServir("application/pdf")).toBe("application/pdf");
    expect(tipoParaServir("image/jpg")).toBe("image/jpeg");
    expect(tipoParaServir("text/html")).toBe("application/octet-stream");
    expect(tipoParaServir("application/javascript")).toBe("application/octet-stream");
    expect(tipoParaServir("text/html; x=application/pdf")).toBe("application/octet-stream");
    expect(tipoParaServir(null)).toBe("application/octet-stream");
  });
});

describe("comprovante, nota e parcela pelo texto", () => {
  it("comprovante de pagamento não é cobrança", () => {
    const r = lerCobrancaDoTexto({ assunto: "Comprovante de pagamento - Boleto", remetente: "banco@bradesco.com.br", texto: "Valor R$ 300,00 vencimento 10/12/2026" });
    expect(r).toMatchObject({ comprovante: true, pareceCobranca: false });
  });
  it("NF e parcela da medicação parcelada", () => {
    const r = lerCobrancaDoTexto({ assunto: "Boleto NF 12345 - parcela 2 de 3", remetente: "Distribuidora <fin@dist.com.br>", texto: "Nota Fiscal nº 12.345" });
    expect(r).toMatchObject({ numeroDocumento: "12345", parcela: "2/3", comprovante: false, pareceCobranca: true });
  });
});
