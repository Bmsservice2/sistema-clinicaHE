import { hmacSha256Hex, iguaisSeguro } from "../../lib/crypto.js";

/**
 * B7 · WhatsApp Cloud API (Meta).
 * Webhook: verificação GET (hub.challenge) e POST assinado (X-Hub-Signature-256, HMAC do corpo cru com o App Secret).
 * Envio: texto livre só dentro da janela de 24 h desde a última mensagem do paciente; fora dela, só template aprovado.
 */

export function assinaturaMetaValida(appSecret: string, corpoCru: Buffer, cabecalho: string | undefined): boolean {
  if (!cabecalho?.startsWith("sha256=")) return false;
  return iguaisSeguro(cabecalho.slice(7), hmacSha256Hex(appSecret, corpoCru));
}

export type EnvioWhatsapp =
  | { tipo: "texto"; para: string; texto: string; respondendoA?: string }
  | {
      tipo: "template";
      para: string;
      nome: string;
      idioma?: string;
      /** Parâmetros posicionais do corpo ({{1}}, {{2}}…). */
      parametros?: string[];
    };

export class WhatsappErro extends Error {
  constructor(
    public status: number,
    public codigo: number | undefined,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "WhatsappErro";
  }
  /** 131047: fora da janela de 24 h; 131026: número sem WhatsApp; 1xx de parâmetro não adianta repetir. */
  get definitivo() {
    return this.status === 400 || this.codigo === 131047 || this.codigo === 131026;
  }
}

export class WhatsappCliente {
  constructor(
    private o: { graphVersion: string; phoneNumberId: string; accessToken: string; fetch?: typeof fetch },
  ) {}

  private get url() {
    return `https://graph.facebook.com/${this.o.graphVersion}/${this.o.phoneNumberId}/messages`;
  }

  async enviar(m: EnvioWhatsapp): Promise<{ waMessageId: string }> {
    const corpo =
      m.tipo === "texto"
        ? {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: m.para,
            type: "text",
            text: { body: m.texto, preview_url: false },
            ...(m.respondendoA ? { context: { message_id: m.respondendoA } } : {}),
          }
        : {
            messaging_product: "whatsapp",
            to: m.para,
            type: "template",
            template: {
              name: m.nome,
              language: { code: m.idioma ?? "pt_BR" },
              ...(m.parametros?.length
                ? { components: [{ type: "body", parameters: m.parametros.map((text) => ({ type: "text", text })) }] }
                : {}),
            },
          };
    const res = await (this.o.fetch ?? fetch)(this.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.o.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(20_000),
    });
    const j = (await res.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string; code?: number; error_data?: { details?: string } };
    };
    if (!res.ok || !j.messages?.[0]) {
      throw new WhatsappErro(res.status, j.error?.code, j.error?.error_data?.details ?? j.error?.message ?? `HTTP ${res.status}`);
    }
    return { waMessageId: j.messages[0].id };
  }

  async marcarLida(waMessageId: string) {
    await (this.o.fetch ?? fetch)(this.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.o.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: waMessageId }),
    });
  }

  /** Templates da conta (WABA), com status de aprovação da Meta. */
  async templates(wabaId: string) {
    const out: { name: string; status: string; category: string; language: string; components?: { type: string; text?: string }[] }[] = [];
    let url: string | null = `https://graph.facebook.com/${this.o.graphVersion}/${wabaId}/message_templates?fields=name,status,category,language,components&limit=100`;
    while (url) {
      const res = await (this.o.fetch ?? fetch)(url, { headers: { authorization: `Bearer ${this.o.accessToken}` } });
      if (!res.ok) throw new WhatsappErro(res.status, undefined, `HTTP ${res.status} ao listar templates`);
      const j = (await res.json()) as { data: typeof out; paging?: { next?: string } };
      out.push(...j.data);
      url = j.paging?.next ?? null;
    }
    return out;
  }

  /** Saúde do conector: lê o próprio número (nome verificado, qualidade, limite). */
  async numero() {
    const res = await (this.o.fetch ?? fetch)(
      `https://graph.facebook.com/${this.o.graphVersion}/${this.o.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,messaging_limit_tier`,
      { headers: { authorization: `Bearer ${this.o.accessToken}` } },
    );
    if (!res.ok) throw new WhatsappErro(res.status, undefined, `HTTP ${res.status}`);
    return (await res.json()) as Record<string, string>;
  }
}

// ───────────── leitura do webhook ─────────────

export interface MensagemRecebida {
  waMessageId: string;
  de: string;
  nomePerfil?: string;
  em: Date;
  tipo: string;
  texto: string | null;
  respondendoA?: string;
  referral?: { source_type?: string; source_id?: string; source_url?: string; headline?: string; body?: string; ctwa_clid?: string };
  bruto: unknown;
}
/**
 * Coexistência (número no app WhatsApp Business do celular e na API ao mesmo tempo): a mensagem que a
 * recepção manda pelo celular chega no webhook como eco ("smb_message_echoes"), com `to` = paciente.
 */
export interface EcoDoCelular {
  waMessageId: string;
  para: string;
  em: Date;
  tipo: string;
  texto: string | null;
  bruto: unknown;
}
export interface StatusRecebido {
  waMessageId: string;
  status: string; // sent | delivered | read | failed
  em: Date;
  erro?: string;
}

interface WebhookMeta {
  entry?: {
    changes?: {
      field?: string;
      value?: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: {
          id: string;
          from: string;
          timestamp: string;
          type: string;
          text?: { body: string };
          button?: { text: string };
          interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
          image?: { caption?: string };
          document?: { caption?: string; filename?: string };
          context?: { id: string };
          /** Anúncio "clique para o WhatsApp" (Click to WhatsApp) ou post impulsionado. */
          referral?: { source_type?: string; source_id?: string; source_url?: string; headline?: string; body?: string; ctwa_clid?: string };
        }[];
        statuses?: { id: string; status: string; timestamp: string; errors?: { title?: string; message?: string }[] }[];
        /** Coexistência: mensagens enviadas pelo app WhatsApp Business do celular (campo smb_message_echoes). */
        message_echoes?: {
          id: string;
          from: string;
          to: string;
          timestamp: string;
          type: string;
          text?: { body: string };
          image?: { caption?: string };
          document?: { caption?: string; filename?: string };
          video?: { caption?: string };
        }[];
      };
    }[];
  }[];
}

export function lerWebhookMeta(payload: unknown): { mensagens: MensagemRecebida[]; status: StatusRecebido[]; ecos: EcoDoCelular[] } {
  const p = (payload ?? {}) as WebhookMeta;
  const mensagens: MensagemRecebida[] = [];
  const status: StatusRecebido[] = [];
  const ecos: EcoDoCelular[] = [];
  for (const e of p.entry ?? [])
    for (const c of e.changes ?? []) {
      const v = c.value;
      if (!v) continue;
      const nomes = new Map((v.contacts ?? []).map((x) => [x.wa_id, x.profile?.name]));
      for (const m of v.messages ?? []) {
        const texto =
          m.text?.body ??
          m.button?.text ??
          m.interactive?.button_reply?.title ??
          m.interactive?.list_reply?.title ??
          m.image?.caption ??
          m.document?.caption ??
          null;
        mensagens.push({
          waMessageId: m.id,
          de: m.from,
          nomePerfil: nomes.get(m.from),
          em: new Date(Number(m.timestamp) * 1000),
          tipo: m.type,
          texto,
          respondendoA: m.context?.id,
          referral: m.referral,
          bruto: m,
        });
      }
      for (const s of v.statuses ?? [])
        status.push({
          waMessageId: s.id,
          status: s.status,
          em: new Date(Number(s.timestamp) * 1000),
          erro: s.errors?.map((x) => x.message ?? x.title).join("; "),
        });
      for (const m of v.message_echoes ?? [])
        ecos.push({
          waMessageId: m.id,
          para: m.to,
          em: new Date(Number(m.timestamp) * 1000),
          tipo: m.type,
          texto: m.text?.body ?? m.image?.caption ?? m.document?.caption ?? m.video?.caption ?? null,
          bruto: m,
        });
    }
  return { mensagens, status, ecos };
}
