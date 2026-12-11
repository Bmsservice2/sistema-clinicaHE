import { TIPO_ANEXO } from "../../lib/arquivos.js";
import { htmlParaTexto, type EmailCobranca } from "../gmail/cliente.js";

/**
 * C1 · Caixa de cobranças no Microsoft 365 (Outlook/Exchange Online) pela Microsoft Graph, só leitura.
 * App registrado no Entra ID com a permissão de aplicativo Mail.Read (consentida pelo administrador)
 * e, recomendado, uma Application Access Policy que limita o app à caixa de cobranças.
 * A caixa lida é a da regra financeiro.email_caixa — muda pela tela de Regras, sem deploy.
 */

const GRAPH = "https://graph.microsoft.com/v1.0";
const ANEXO_MAX = 5 * 1024 * 1024;

interface MensagemGraph {
  id: string;
  subject?: string | null;
  from?: { emailAddress?: { name?: string; address?: string } } | null;
  receivedDateTime: string;
  bodyPreview?: string;
  hasAttachments?: boolean;
  body?: { contentType: "text" | "html"; content: string };
}

export interface ResumoMensagem {
  id: string;
  assunto: string;
  remetente: string;
  previa: string;
  temAnexo: boolean;
  recebidoEm: Date;
}

const remetenteDe = (m: MensagemGraph) => {
  const e = m.from?.emailAddress;
  return e?.name && e.address ? `"${e.name}" <${e.address}>` : (e?.address ?? e?.name ?? "");
};

export class MicrosoftCaixa {
  readonly provedor = "microsoft";
  private token: { valor: string; expira: number } | null = null;
  constructor(private o: { tenantId: string; clientId: string; clientSecret: string; fetch?: typeof fetch }) {}

  private async acesso() {
    if (this.token && this.token.expira - 60_000 > Date.now()) return this.token.valor;
    const res = await (this.o.fetch ?? fetch)(`https://login.microsoftonline.com/${encodeURIComponent(this.o.tenantId)}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: this.o.clientId, client_secret: this.o.clientSecret, scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials" }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Microsoft 365: autorização recusada (HTTP ${res.status}). Confira MS_TENANT_ID, MS_CLIENT_ID e o segredo do app.`);
    const j = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { valor: j.access_token, expira: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  private async get<T>(rota: string, prefer?: string): Promise<T> {
    const res = await (this.o.fetch ?? fetch)(`${GRAPH}/${rota}`, {
      headers: { authorization: `Bearer ${await this.acesso()}`, ...(prefer ? { prefer } : {}) },
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 403) throw new Error("Microsoft 365: o app não tem acesso a esta caixa (permissão Mail.Read ou política de acesso).");
    if (res.status === 404) throw new Error("Microsoft 365: caixa não encontrada. Confira o endereço em Regras → financeiro.email_caixa.");
    if (!res.ok) throw new Error(`Microsoft 365 HTTP ${res.status} em ${rota.split("?")[0]?.replace(/users\/[^/]+/, "users/…")}`);
    return (await res.json()) as T;
  }

  private caixa = (endereco: string) => `users/${encodeURIComponent(endereco)}`;

  /** Saúde: a caixa existe e o app lê (sem abrir mensagem). */
  async perfil(endereco: string) {
    const f = await this.get<{ totalItemCount: number }>(`${this.caixa(endereco)}/mailFolders/inbox?$select=totalItemCount`);
    return { emailAddress: endereco, messagesTotal: f.totalItemCount };
  }

  /** Cabeçalhos da caixa de entrada dos últimos N dias (até 200, mais novos primeiro). O filtro de cobrança é feito por quem chama. */
  async listar(endereco: string, dias: number, max = 200): Promise<ResumoMensagem[]> {
    const desde = new Date(Date.now() - dias * 86400_000).toISOString();
    let rota: string | null =
      `${this.caixa(endereco)}/mailFolders/inbox/messages?$filter=${encodeURIComponent(`receivedDateTime ge ${desde}`)}` +
      `&$orderby=receivedDateTime desc&$top=50&$select=id,subject,from,receivedDateTime,bodyPreview,hasAttachments`;
    const out: ResumoMensagem[] = [];
    while (rota && out.length < max) {
      const r: { value: MensagemGraph[]; "@odata.nextLink"?: string } = await this.get(rota);
      for (const m of r.value)
        out.push({ id: m.id, assunto: m.subject ?? "", remetente: remetenteDe(m), previa: m.bodyPreview ?? "", temAnexo: !!m.hasAttachments, recebidoEm: new Date(m.receivedDateTime) });
      rota = r["@odata.nextLink"]?.replace(`${GRAPH}/`, "") ?? null;
    }
    return out.slice(0, max);
  }

  /**
   * Envia um e-mail a partir da caixa `de` (resumo financeiro para a direção).
   * Exige a permissão de aplicativo Mail.Send no mesmo app (e a caixa liberada na política de acesso).
   */
  async enviar(de: string, para: string[], assunto: string, html: string) {
    const res = await (this.o.fetch ?? fetch)(`${GRAPH}/${this.caixa(de)}/sendMail`, {
      method: "POST",
      headers: { authorization: `Bearer ${await this.acesso()}`, "content-type": "application/json" },
      body: JSON.stringify({
        message: { subject: assunto, body: { contentType: "HTML", content: html }, toRecipients: para.map((address) => ({ emailAddress: { address } })) },
        saveToSentItems: true,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 403) throw new Error("Microsoft 365: o app não pode enviar por esta caixa (falta a permissão Mail.Send, com consentimento do administrador).");
    if (!res.ok) throw new Error(`Microsoft 365: envio recusado (HTTP ${res.status}).`);
  }

  async ler(endereco: string, id: string): Promise<EmailCobranca> {
    const m = await this.get<MensagemGraph>(`${this.caixa(endereco)}/messages/${encodeURIComponent(id)}?$select=id,subject,from,receivedDateTime,body,hasAttachments`, 'outlook.body-content-type="text"');
    const texto = m.body ? (m.body.contentType === "html" ? htmlParaTexto(m.body.content) : m.body.content) : "";
    const anexos: EmailCobranca["anexos"] = [];
    if (m.hasAttachments) {
      const a = await this.get<{ value: { "@odata.type": string; name: string; contentType: string; size: number; isInline?: boolean; contentBytes?: string }[] }>(
        `${this.caixa(endereco)}/messages/${encodeURIComponent(id)}/attachments`,
      );
      for (const x of a.value) {
        if (x["@odata.type"] !== "#microsoft.graph.fileAttachment" || x.isInline || !x.contentBytes) continue;
        if (!TIPO_ANEXO.test((x.contentType ?? "").toLowerCase()) || x.size > ANEXO_MAX) continue;
        anexos.push({ nome: x.name, tipo: x.contentType.toLowerCase(), base64: x.contentBytes });
      }
    }
    return { id: m.id, assunto: m.subject ?? "", remetente: remetenteDe(m), recebidoEm: new Date(m.receivedDateTime), texto: texto.slice(0, 20_000), anexos: anexos.slice(0, 3) };
  }
}
