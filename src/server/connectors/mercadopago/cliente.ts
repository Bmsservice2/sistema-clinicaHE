import { hmacSha256Hex, iguaisSeguro } from "../../lib/crypto.js";

/**
 * B8 · Mercado Pago: Pix pela Orders API e webhook assinado.
 * A notificação só diz "a order X mudou": o status vale depois de consultado em GET /v1/orders/{id}.
 * Conferir com as credenciais de teste (prazo 02/12) antes de ligar em produção.
 */

/**
 * Assinatura do webhook: cabeçalho x-signature "ts=...,v1=..." e x-request-id.
 * Manifesto: "id:{data.id};request-id:{x-request-id};ts:{ts};" (partes ausentes são omitidas).
 */
export function assinaturaMpValida(args: {
  segredo: string;
  xSignature?: string;
  xRequestId?: string;
  dataId?: string;
  toleranciaSeg?: number;
  agora?: number;
}): boolean {
  if (!args.xSignature) return false;
  const partes = Object.fromEntries(
    args.xSignature.split(",").map((p) => {
      const [k, ...v] = p.trim().split("=");
      return [k, v.join("=")];
    }),
  ) as Record<string, string>;
  const ts = partes.ts;
  const v1 = partes.v1;
  if (!ts || !v1) return false;
  const tol = args.toleranciaSeg ?? 600;
  const tsMs = ts.length > 10 ? Number(ts) : Number(ts) * 1000;
  if (Math.abs((args.agora ?? Date.now()) - tsMs) > tol * 1000) return false;
  let manifesto = "";
  // IDs alfanuméricos chegam em minúsculas no manifesto.
  if (args.dataId) manifesto += `id:${/[a-z]/i.test(args.dataId) ? args.dataId.toLowerCase() : args.dataId};`;
  if (args.xRequestId) manifesto += `request-id:${args.xRequestId};`;
  manifesto += `ts:${ts};`;
  return iguaisSeguro(v1, hmacSha256Hex(args.segredo, manifesto));
}

export interface OrderPix {
  id: string;
  status: string; // created | processing | action_required | processed | canceled | expired | failed | refunded
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  transactions?: {
    payments?: {
      id: string;
      status: string;
      amount: string;
      date_of_expiration?: string;
      payment_method?: { id: string; type: string; qr_code?: string; qr_code_base64?: string; ticket_url?: string };
    }[];
  };
}

export type TipoChavePix = "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP";

export interface Payout {
  id: string;
  external_reference?: string;
  status: string; // created · pending · in_process · completed · canceled
  transactions?: { id: string; status?: string; status_detail?: string; amount?: { value: string | number }; external_reference?: string }[];
}

export class MercadoPagoErro extends Error {
  constructor(
    public status: number,
    public corpo: unknown,
  ) {
    super(`Mercado Pago HTTP ${status}`);
    this.name = "MercadoPagoErro";
  }
}

const reais = (v: number) => v.toFixed(2);

export class MercadoPagoCliente {
  constructor(private o: { accessToken: string; baseUrl?: string; fetch?: typeof fetch }) {}
  private get base() {
    return this.o.baseUrl ?? "https://api.mercadopago.com";
  }

  private async chamar<R>(metodo: "GET" | "POST", rota: string, corpo?: unknown, chaveIdem?: string, extras: Record<string, string> = {}): Promise<R> {
    const res = await (this.o.fetch ?? fetch)(`${this.base}${rota}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${this.o.accessToken}`,
        "content-type": "application/json",
        ...(chaveIdem ? { "X-Idempotency-Key": chaveIdem } : {}),
        ...extras,
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new MercadoPagoErro(res.status, j);
    return j as R;
  }

  /**
   * C5 · Pix de saída (Payouts, POST /v1/payouts). Em teste vai com `X-enforce-signature: false`
   * e `X-test-token: true`. Em produção o Mercado Pago exige a assinatura do corpo
   * (`X-signature`) com o par de chaves entregue na habilitação: `assinar` precisa existir.
   */
  criarPayout(a: {
    externalReference: string;
    chaveIdem: string;
    descricao: string;
    valor: number;
    pix: { tipo: TipoChavePix; chave: string };
    notificationUrl?: string;
    teste: boolean;
    assinar?: (corpo: string) => string;
  }) {
    const corpo = {
      external_reference: a.externalReference,
      description: a.descricao,
      ...(a.notificationUrl ? { config: { notification_url: a.notificationUrl } } : {}),
      transactions: [
        { external_reference: a.externalReference, type: "pix", pix: { type: a.pix.tipo, chave: a.pix.chave }, amount: { currency: "BRL", value: Number(a.valor.toFixed(2)) }, description: a.descricao },
      ],
    };
    const extras: Record<string, string> = a.teste
      ? { "X-enforce-signature": "false", "X-test-token": "true" }
      : { "X-enforce-signature": "true", "X-signature": a.assinar!(JSON.stringify(corpo)) };
    return this.chamar<Payout>("POST", "/v1/payouts", corpo, a.chaveIdem, extras);
  }

  payout(id: string) {
    return this.chamar<Payout>("GET", `/v1/payouts/${encodeURIComponent(id)}`);
  }

  /** Cria a cobrança Pix. `chave` = id local da cobrança (idempotência). */
  criarPix(args: { chave: string; valor: number; emailPagador: string; descricao: string; expiraEmHoras: number }) {
    return this.chamar<OrderPix>(
      "POST",
      "/v1/orders",
      {
        type: "online",
        processing_mode: "automatic",
        external_reference: args.chave,
        description: args.descricao,
        total_amount: reais(args.valor),
        payer: { email: args.emailPagador },
        transactions: {
          payments: [
            {
              amount: reais(args.valor),
              payment_method: { id: "pix", type: "bank_transfer" },
              expiration_time: `PT${Math.max(1, Math.round(args.expiraEmHoras))}H`,
            },
          ],
        },
      },
      args.chave,
    );
  }

  order(id: string) {
    return this.chamar<OrderPix>("GET", `/v1/orders/${encodeURIComponent(id)}`);
  }

  cancelar(id: string) {
    return this.chamar<OrderPix>("POST", `/v1/orders/${encodeURIComponent(id)}/cancel`, undefined, `cancel-${id}`);
  }

  /**
   * C3 · Relatório de liberações (release report) em CSV: pede a geração do período e
   * baixa o arquivo mais recente pronto. Conferir com as credenciais da conta PJ.
   */
  async pedirRelatorio(inicio: Date, fim: Date) {
    return this.chamar<unknown>("POST", "/v1/account/release_report", { begin_date: inicio.toISOString(), end_date: fim.toISOString() });
  }
  async listarRelatorios() {
    return this.chamar<{ file_name: string; date_created?: string; status?: string; begin_date?: string; end_date?: string }[]>("GET", "/v1/account/release_report/list");
  }
  async baixarRelatorio(nome: string): Promise<string> {
    const res = await (this.o.fetch ?? fetch)(`${this.base}/v1/account/release_report/${encodeURIComponent(nome)}`, {
      headers: { authorization: `Bearer ${this.o.accessToken}` },
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new MercadoPagoErro(res.status, await res.text().catch(() => null));
    return res.text();
  }

  /** Saúde: conta ligada ao token. */
  conta() {
    return this.chamar<{ id: number; nickname?: string; site_id?: string }>("GET", "/users/me");
  }
}

export const pixDaOrder = (o: OrderPix) => o.transactions?.payments?.[0]?.payment_method;
