import { lerLinhaDigitavel } from "./boleto.js";

/**
 * C1 sem IA · lê do texto do e-mail o que dá para ler com segurança: linha digitável (conferida
 * pelos dígitos verificadores), Pix copia e cola, valor e vencimento escritos, e o fornecedor
 * pelo remetente. Usada quando a Claude API não está configurada ou o limite do dia acabou.
 * PDF anexo não é lido aqui: a conta entra como "revisar" e a pessoa confere pelo arquivo.
 */

export interface LeituraTexto {
  pareceCobranca: boolean;
  /** Pagamento já feito (comprovante, recibo): não vira conta a pagar. */
  comprovante: boolean;
  numeroDocumento: string | null;
  parcela: string | null; // "1/3"
  fornecedor: string;
  linhaDigitavel: string | null;
  pixCopiaECola: string | null;
  valor: number | null;
  vencimento: string | null; // yyyy-MM-dd
}

const PALAVRAS = /boleto|fatura|cobran[cç]a|vencimento|segunda via|2ª via|conta (de|do|da)|nota fiscal|nf-?e|pagamento pendente|pague/i;

/** "Light S.A." <fatura@light.com.br> → Light S.A.; sem nome → light (domínio). */
export function fornecedorDoRemetente(remetente: string) {
  const nome = remetente.match(/^\s*"?([^"<]+?)"?\s*</)?.[1]?.trim();
  if (nome && !/@/.test(nome)) return nome.slice(0, 120);
  const dominio = remetente.match(/@([a-z0-9.-]+)/i)?.[1]?.toLowerCase();
  if (!dominio) return remetente.trim().slice(0, 120) || "Fornecedor";
  const partes = dominio.split(".").filter((p) => !["com", "br", "net", "org", "gov", "mail", "email", "www"].includes(p));
  const base = partes[partes.length - 1] ?? dominio;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

const paraNumero = (br: string) => Number(br.replace(/\./g, "").replace(",", "."));

export function lerCobrancaDoTexto(e: { assunto: string; remetente: string; texto: string }, agora = new Date()): LeituraTexto {
  const texto = `${e.assunto}\n${e.texto}`;

  // Linha digitável: sequências de 47/48 dígitos (com pontos, espaços e hífens) que passam no DV.
  let linhaDigitavel: string | null = null;
  let daLinha: { valor: number | null; vencimento: string | null } | null = null;
  for (const m of texto.matchAll(/\d[\d.\s-]{42,70}\d/g)) {
    const d = m[0].replace(/\D/g, "");
    const l = d.length === 47 || d.length === 48 ? lerLinhaDigitavel(d, agora) : null;
    if (l?.valido) {
      linhaDigitavel = d;
      daLinha = { valor: l.valor, vencimento: l.vencimento };
      break;
    }
  }

  // Pix copia e cola (BR Code): começa em 000201 e termina no CRC (6304 + 4 hex).
  const pixCopiaECola = texto.match(/000201[^\r\n]{20,500}?6304[0-9A-Fa-f]{4}/)?.[0] ?? null;

  // Valor: o rotulado ("valor", "total", "a pagar") vence; senão o primeiro R$.
  const rotulado = texto.match(/(?:valor|total|a pagar|montante)[^\n\d]{0,40}?R\$\s*([\d.]{1,12},\d{2})/i)?.[1];
  const primeiro = texto.match(/R\$\s*([\d.]{1,12},\d{2})/)?.[1];
  const escrito = rotulado ?? primeiro;
  const valor = daLinha?.valor ?? (escrito ? paraNumero(escrito) : null);

  // Vencimento escrito: "vencimento: 15/12/2026", "vence em 15/12/2026", "data de vencimento 15/12/26".
  const v = texto.match(/venc[a-zçã.]*[^\n\d]{0,30}?(\d{2})\/(\d{2})\/(\d{2,4})/i);
  const escritoVenc = v ? `${v[3]!.length === 2 ? `20${v[3]}` : v[3]}-${v[2]}-${v[1]}` : null;
  const vencimento = daLinha?.vencimento ?? (escritoVenc && !Number.isNaN(Date.parse(escritoVenc)) ? escritoVenc : null);

  const comprovante = /comprovante|recibo de pagamento|pagamento (realizado|efetuado|confirmado|aprovado)|pagamento recebido/i.test(e.assunto);
  const pareceCobranca = !comprovante && (!!linhaDigitavel || !!pixCopiaECola || (valor != null && !!vencimento) || PALAVRAS.test(e.assunto));
  const p = texto.match(/parcela\s*(\d{1,3})\s*(?:de|\/)\s*(\d{1,3})/i);
  const parcela = p ? `${Number(p[1])}/${Number(p[2])}` : null;
  const numeroDocumento = texto.match(/(?:nota fiscal|nf-?e?|nfs-?e)\s*(?:n[º°o.]*\s*|n[uú]mero\s*)?:?\s*(\d[\d.]{2,14})/i)?.[1]?.replace(/\./g, "") ?? null;
  return { pareceCobranca, comprovante, numeroDocumento, parcela, fornecedor: fornecedorDoRemetente(e.remetente), linhaDigitavel, pixCopiaECola, valor, vencimento };
}
