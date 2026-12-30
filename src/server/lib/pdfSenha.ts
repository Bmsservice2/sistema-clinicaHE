import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * PDF com senha (30/12): faturas como as da Light chegam cifradas com a senha do cliente (CPF/CNPJ).
 * As senhas vêm SÓ da variável de ambiente FINANCEIRO_PDF_SENHAS (Coolify), nunca do repositório:
 *
 *   FINANCEIRO_PDF_SENHAS='faturadigital@light.com.br=SENHA1;light.com.br=SENHA2;*=SENHA3'
 *
 * Cada item é "remetente=senha", separados por ";". O remetente pode ser o e-mail exato, o domínio
 * (vale para o domínio e os subdomínios) ou "*" (qualquer remetente, tentado por último). A senha vai
 * até o fim do item (pode ter "="), mas não pode ter ";". Espaços nas pontas são ignorados.
 *
 * Para abrir, o painel usa o programa `qpdf` (instalado na imagem pelo nixpacks.toml). A senha vai para o
 * qpdf por um arquivo temporário (não aparece na lista de processos) e o arquivo é apagado em seguida.
 */

export interface SenhaPdf {
  remetente: string;
  senha: string;
}

/** Lê a variável no formato "remetente=senha;…" (pura). Itens sem "=" ou sem senha são ignorados. */
export function lerSenhasPdf(texto: string | null | undefined): SenhaPdf[] {
  if (!texto) return [];
  return texto
    .split(";")
    .map((item) => {
      const i = item.indexOf("=");
      if (i <= 0) return null;
      const remetente = item.slice(0, i).trim().toLowerCase().replace(/^@/, "");
      const senha = item.slice(i + 1).trim();
      return remetente && senha ? { remetente, senha } : null;
    })
    .filter((x): x is SenhaPdf => !!x);
}

/** O e-mail de "Nome <x@y.com>" ou "x@y.com" (pura). */
function emailDe(remetente: string) {
  const m = remetente.match(/<([^>]+)>/);
  return (m ? m[1]! : remetente).trim().toLowerCase();
}

/** As senhas a tentar para um remetente, na ordem: e-mail exato, domínio, "*" (pura, sem repetir). */
export function senhasPara(remetente: string | null | undefined, lista: SenhaPdf[]): string[] {
  const email = emailDe(remetente ?? "");
  const dominio = email.includes("@") ? email.split("@").pop()! : "";
  const exatas = lista.filter((s) => s.remetente.includes("@") && s.remetente === email);
  const doDominio = lista.filter((s) => !s.remetente.includes("@") && s.remetente !== "*" && !!dominio && (dominio === s.remetente || dominio.endsWith(`.${s.remetente}`)));
  const todas = lista.filter((s) => s.remetente === "*");
  return [...new Set([...exatas, ...doDominio, ...todas].map((s) => s.senha))];
}

/** PDF protegido por senha (ex.: fatura da Light, aberta com o CPF/CNPJ): ninguém lê sem a senha. Puro. */
export function pdfComSenha(base64: string) {
  return /\/Encrypt\b/.test(Buffer.from(base64, "base64").toString("latin1"));
}

const rodar = (args: string[]) =>
  new Promise<{ codigo: number; erro: string }>((resolve) => {
    execFile("qpdf", args, { timeout: 30_000 }, (err, _out, stderr) => {
      const codigo = err ? (typeof (err as { code?: unknown }).code === "number" ? ((err as { code: number }).code) : -1) : 0;
      resolve({ codigo, erro: String(stderr ?? "") });
    });
  });

let qpdfCache: boolean | null = null;
/** O programa qpdf está instalado neste container? (guardado depois da 1ª consulta) */
export async function qpdfDisponivel() {
  // Só o "sim" fica guardado: uma falha passageira na 1ª consulta não desliga a leitura para sempre.
  if (qpdfCache) return true;
  qpdfCache = (await rodar(["--version"])).codigo === 0 ? true : null;
  return qpdfCache === true;
}

/**
 * Tenta abrir o PDF sem senha (PDF só com trava de edição abre assim) e depois com cada senha. Devolve o PDF
 * sem senha (base64) ou null se nenhuma abriu (ou se o qpdf não está instalado). Nunca registra a senha.
 */
export async function abrirPdfComSenha(base64: string, senhas: string[]): Promise<string | null> {
  if (!(await qpdfDisponivel())) return null;
  const dir = await mkdtemp(join(tmpdir(), "pdf-"));
  try {
    const entrada = join(dir, "entrada.pdf");
    const saida = join(dir, "saida.pdf");
    const arqSenha = join(dir, "senha");
    await writeFile(entrada, Buffer.from(base64, "base64"));
    for (const senha of ["", ...senhas.filter(Boolean)]) {
      if (senha) await writeFile(arqSenha, senha, { mode: 0o600 });
      // 0 = ok; 3 = ok com avisos (PDF meio torto, mas aberto); 2 = erro (senha errada).
      const r = await rodar([...(senha ? [`--password-file=${arqSenha}`] : []), "--decrypt", entrada, saida]);
      if (senha) await rm(arqSenha, { force: true });
      if (r.codigo === 0 || r.codigo === 3) {
        const aberto = await readFile(saida).catch(() => null);
        if (aberto && aberto.length && !pdfComSenha(aberto.toString("base64"))) return aberto.toString("base64");
      }
    }
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
