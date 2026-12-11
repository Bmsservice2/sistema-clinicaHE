import { TIPO_ANEXO } from "../../lib/arquivos.js";

/**
 * C1 · Leitura da caixa de cobranças pela Gmail API (Workspace ou @gmail.com), só leitura.
 * Autorização: OAuth com refresh token do escopo gmail.readonly (gerado uma vez; ver docs).
 * Só são lidos os e-mails que batem com a busca da regra financeiro.email_busca.
 */

export interface EmailCobranca {
  id: string;
  assunto: string;
  remetente: string;
  recebidoEm: Date;
  texto: string;
  anexos: { nome: string; tipo: string; base64: string }[];
}

interface Parte {
  mimeType?: string;
  filename?: string;
  body?: { data?: string; attachmentId?: string; size?: number };
  parts?: Parte[];
  headers?: { name: string; value: string }[];
}

const ANEXO_MAX = 5 * 1024 * 1024;

export class GmailCliente {
  private token: { valor: string; expira: number } | null = null;
  constructor(
    private o: { clientId: string; clientSecret: string; refreshToken: string; fetch?: typeof fetch },
  ) {}

  private async acesso() {
    if (this.token && this.token.expira - 60_000 > Date.now()) return this.token.valor;
    const res = await (this.o.fetch ?? fetch)("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: this.o.clientId, client_secret: this.o.clientSecret, refresh_token: this.o.refreshToken, grant_type: "refresh_token" }),
    });
    if (!res.ok) throw new Error(`Gmail: autorização recusada (HTTP ${res.status}). Gere o refresh token de novo.`);
    const j = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { valor: j.access_token, expira: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  private async get<T>(rota: string): Promise<T> {
    const res = await (this.o.fetch ?? fetch)(`https://gmail.googleapis.com/gmail/v1/users/me/${rota}`, {
      headers: { authorization: `Bearer ${await this.acesso()}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`Gmail HTTP ${res.status} em ${rota.split("?")[0]}`);
    return (await res.json()) as T;
  }

  async perfil() {
    return this.get<{ emailAddress: string; messagesTotal: number }>("profile");
  }

  async buscar(consulta: string, max = 50): Promise<string[]> {
    const r = await this.get<{ messages?: { id: string }[] }>(`messages?q=${encodeURIComponent(consulta)}&maxResults=${max}`);
    return (r.messages ?? []).map((m) => m.id);
  }

  async ler(id: string): Promise<EmailCobranca> {
    const m = await this.get<{ id: string; internalDate: string; payload: Parte }>(`messages/${id}?format=full`);
    const cab = (n: string) => m.payload.headers?.find((h) => h.name.toLowerCase() === n)?.value ?? "";
    const textos: { tipo: string; texto: string }[] = [];
    const anexos: EmailCobranca["anexos"] = [];
    const percorrer = async (p: Parte) => {
      if (p.filename && p.body?.attachmentId && TIPO_ANEXO.test((p.mimeType ?? "").toLowerCase()) && (p.body.size ?? 0) <= ANEXO_MAX) {
        const a = await this.get<{ data: string }>(`messages/${id}/attachments/${p.body.attachmentId}`);
        anexos.push({ nome: p.filename, tipo: p.mimeType!, base64: Buffer.from(a.data, "base64url").toString("base64") });
      } else if (p.body?.data && /^text\/(plain|html)/.test(p.mimeType ?? "")) {
        textos.push({ tipo: p.mimeType!, texto: Buffer.from(p.body.data, "base64url").toString("utf8") });
      }
      for (const f of p.parts ?? []) await percorrer(f);
    };
    await percorrer(m.payload);
    const plano = textos.find((t) => t.tipo === "text/plain")?.texto ?? htmlParaTexto(textos.find((t) => t.tipo === "text/html")?.texto ?? "");
    return { id: m.id, assunto: cab("subject"), remetente: cab("from"), recebidoEm: new Date(Number(m.internalDate)), texto: plano.slice(0, 20_000), anexos: anexos.slice(0, 3) };
  }
}

export function htmlParaTexto(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}
