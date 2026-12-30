import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { abrirPdfComSenha, lerSenhasPdf, pdfComSenha, qpdfDisponivel, senhasPara } from "./pdfSenha.js";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);

/** PDF mínimo de uma página com um texto (para cifrar no teste). */
function pdfSimples(texto: string) {
  const conteudo = `BT /F1 12 Tf 72 720 Td (${texto}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let s = "%PDF-1.4\n";
  const pos: number[] = [];
  objs.forEach((o, i) => {
    pos.push(s.length);
    s += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = s.length;
  s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  s += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(s, "latin1");
}

/** Cifra com o qpdf (senha de abrir = `senha`), como a fatura da Light. */
function cifrar(pdf: Buffer, senha: string, bits: "128" | "256" = "256") {
  const dir = mkdtempSync(join(tmpdir(), "teste-pdf-"));
  try {
    writeFileSync(join(dir, "a.pdf"), pdf);
    // 128 bits em RC4 (PDFs mais antigos): o qpdf só grava assim com --allow-weak-crypto; para abrir, não precisa.
    execFileSync("qpdf", [...(bits === "128" ? ["--allow-weak-crypto"] : []), "--encrypt", senha, `dono-${senha}`, bits, "--", join(dir, "a.pdf"), join(dir, "b.pdf")]);
    return readFileSync(join(dir, "b.pdf")).toString("base64");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** O conteúdo do PDF com os streams descomprimidos (para achar o texto). */
function textoDoPdf(base64: string) {
  const dir = mkdtempSync(join(tmpdir(), "teste-pdf-"));
  try {
    writeFileSync(join(dir, "a.pdf"), Buffer.from(base64, "base64"));
    execFileSync("qpdf", ["--stream-data=uncompress", join(dir, "a.pdf"), join(dir, "b.pdf")]);
    return readFileSync(join(dir, "b.pdf")).toString("latin1");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const temQpdf = await qpdfDisponivel();

describe("senhas dos PDFs (FINANCEIRO_PDF_SENHAS)", () => {
  it("lê remetente=senha separados por ';' (senha pode ter '='; itens ruins são ignorados)", () => {
    expect(lerSenhasPdf(" FaturaDigital@Light.com.br = 123=4 ; @light.com.br=abc;semigual;=x;y=;*=zzz")).toEqual([
      { remetente: "faturadigital@light.com.br", senha: "123=4" },
      { remetente: "light.com.br", senha: "abc" },
      { remetente: "*", senha: "zzz" },
    ]);
    expect(lerSenhasPdf(undefined)).toEqual([]);
  });
  it("ordem: e-mail exato, domínio (e subdomínio), '*'; sem repetir", () => {
    const l = lerSenhasPdf("faturadigital@light.com.br=A;light.com.br=B;outro@light.com.br=C;*=D;light.com=E;x.com.br=F;*=A");
    expect(senhasPara("Light <FaturaDigital@light.com.br>", l)).toEqual(["A", "B", "D"]);
    expect(senhasPara("avisos@envio.light.com.br", l)).toEqual(["B", "D", "A"]);
    expect(senhasPara("alguem@nada.com", l)).toEqual(["D", "A"]);
    expect(senhasPara(null, l)).toEqual(["D", "A"]);
  });
});

describe.skipIf(!temQpdf)("abrir PDF com senha (qpdf)", () => {
  const original = pdfSimples("Fatura Light teste R$ 123,45");
  it("abre com a senha certa (AES-256 e RC4 de 128 bits) e o resultado não tem mais senha", async () => {
    for (const bits of ["256", "128"] as const) {
      const cifrado = cifrar(original, "cpf-de-teste-000", bits);
      expect(pdfComSenha(cifrado)).toBe(true);
      const aberto = await abrirPdfComSenha(cifrado, ["errada", "cpf-de-teste-000"]);
      expect(aberto).not.toBeNull();
      expect(pdfComSenha(aberto!)).toBe(false);
      expect(textoDoPdf(aberto!)).toContain("Fatura Light teste");
    }
  });
  it("senha errada ou nenhuma senha: não abre (fica como hoje, para revisar)", async () => {
    const cifrado = cifrar(original, "cpf-de-teste-000");
    expect(await abrirPdfComSenha(cifrado, ["errada"])).toBeNull();
    expect(await abrirPdfComSenha(cifrado, [])).toBeNull();
  });
  it("e-mail com PDF trancado: abre só com a senha do remetente, o resto passa igual", async () => {
    const { abrirAnexosComSenha } = await import("../services/financeiro.js");
    const cifrado = cifrar(original, "cpf-de-teste-000");
    const comum = { nome: "nota.pdf", tipo: "application/pdf", base64: original.toString("base64") };
    const fatura = { nome: "fatura.pdf", tipo: "application/pdf", base64: cifrado };
    const antes = process.env.FINANCEIRO_PDF_SENHAS;
    try {
      process.env.FINANCEIRO_PDF_SENHAS = "faturadigital@light.com.br=cpf-de-teste-000";
      const ok = await abrirAnexosComSenha([comum, fatura], "Light <faturadigital@light.com.br>");
      expect(ok.trancados).toEqual([]);
      expect(ok.abertos).toBe(1);
      expect(ok.anexos[0]).toBe(comum);
      expect(pdfComSenha(ok.anexos[1]!.base64)).toBe(false);
      const outro = await abrirAnexosComSenha([fatura], "golpe@outro.com");
      expect(outro.trancados).toEqual([fatura]);
      expect(outro.anexos[0]!.base64).toBe(cifrado);
    } finally {
      if (antes === undefined) delete process.env.FINANCEIRO_PDF_SENHAS;
      else process.env.FINANCEIRO_PDF_SENHAS = antes;
    }
  });
});
