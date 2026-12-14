import type { EmailCobranca, GmailCliente } from "../gmail/cliente.js";
import type { MicrosoftCaixa } from "./microsoft.js";

/**
 * C1 · Caixa de cobranças: o endereço vem da regra financeiro.email_caixa e o provedor é escolhido
 * por ele — @gmail.com (ou Workspace sem credencial Microsoft) pelo Gmail; o resto pelo Microsoft 365.
 * Os dois provedores fazem o mesmo: ler as cobranças e enviar o resumo da direção.
 * Só o que parece cobrança sai da caixa: e-mails de outros assuntos não são gravados nem vão para a IA.
 */

export interface CaixaCobrancas {
  provedor: "gmail" | "microsoft";
  endereco: string;
  /** IDs dos e-mails que parecem cobrança, mais novos primeiro. */
  buscar(palavras: string[], dias: number, max?: number): Promise<string[]>;
  ler(id: string): Promise<EmailCobranca>;
  perfil(): Promise<{ emailAddress: string; messagesTotal?: number }>;
  /** Envia um e-mail a partir desta mesma caixa (resumo da direção). */
  enviar(para: string[], assunto: string, html: string): Promise<void>;
}

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** O e-mail parece cobrança? Alguma palavra da regra no assunto ou no começo do corpo (pura). */
export function pareceCobranca(e: { assunto: string; previa: string }, palavras: string[]) {
  const t = sem(`${e.assunto}\n${e.previa}`);
  return palavras.some((p) => p.trim().length >= 2 && t.includes(sem(p.trim())));
}

/** Busca do Gmail a partir das palavras e da janela (pura). */
export function consultaGmail(palavras: string[], dias: number) {
  const termos = palavras.map((p) => p.trim()).filter((p) => p.length >= 2).map((p) => (/\s/.test(p) ? `"${p.replace(/"/g, "")}"` : p));
  return `newer_than:${dias}d (${termos.join(" OR ")})`;
}

/** Os IDs do Microsoft levam o prefixo "ms:" para nunca colidir com os do Gmail na mesma tabela. */
const PREFIXO_MS = "ms:";

export function escolherCaixa(c: { gmail: GmailCliente | null; microsoft: MicrosoftCaixa | null }, endereco: string): CaixaCobrancas | null {
  const dominio = endereco.split("@")[1]?.toLowerCase() ?? "";
  const usarGmail = dominio === "gmail.com" || dominio === "googlemail.com" || !c.microsoft;
  if (usarGmail) {
    const g = c.gmail;
    if (!g) return null;
    return {
      provedor: "gmail",
      endereco,
      buscar: (palavras, dias, max = 50) => g.buscar(consultaGmail(palavras, dias), max),
      ler: (id) => g.ler(id),
      enviar: (para, assunto, html) => g.enviar(endereco, para, assunto, html),
      // O Gmail só lê a conta que autorizou: o endereço da regra tem de ser o mesmo.
      perfil: async () => {
        const p = await g.perfil();
        if (p.emailAddress.toLowerCase() !== endereco.toLowerCase()) throw new Error(`O acesso ao Gmail é da conta ${p.emailAddress}, mas a regra aponta para ${endereco}. Gere o acesso com a conta certa.`);
        return p;
      },
    };
  }
  const m = c.microsoft!;
  return {
    provedor: "microsoft",
    endereco,
    buscar: async (palavras, dias, max = 50) => {
      const lista = await m.listar(endereco, dias);
      return lista.filter((e) => pareceCobranca(e, palavras)).slice(0, max).map((e) => PREFIXO_MS + e.id);
    },
    ler: async (id) => {
      const e = await m.ler(endereco, id.startsWith(PREFIXO_MS) ? id.slice(PREFIXO_MS.length) : id);
      return { ...e, id: PREFIXO_MS + e.id };
    },
    perfil: () => m.perfil(endereco),
    enviar: (para, assunto, html) => m.enviar(endereco, para, assunto, html),
  };
}
