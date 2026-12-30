import { z } from "zod";

const lista = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []));

// Modo de envio/gravação para fora. Antes de 22/12 nada sai para paciente:
// "desligado" bloqueia tudo, "somente_teste" libera só os destinos/pacientes de teste.
const modo = z.enum(["desligado", "somente_teste", "liberado"]);

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_ROLE: z.enum(["web", "worker", "all"]).default("all"),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default("0.0.0.0"),
  // Sem barra no fim: os endereços de aviso são montados como `${PUBLIC_URL}/webhooks/...`.
  PUBLIC_URL: z.string().trim().url().default("http://localhost:3000").transform((v) => v.replace(/\/+$/, "")),
  TZ_CLINICA: z.string().default("America/Sao_Paulo"),

  DATABASE_URL: z.string().min(1),
  // 32 bytes em hex ou base64. Cifra os segredos de 2FA guardados no banco.
  APP_SECRET: z.string().min(32),
  SESSION_HOURS: z.coerce.number().default(12),
  /** Dias que um navegador marcado como "lembrar" dispensa o código do 2FA. */
  LEMBRAR_DIAS: z.coerce.number().default(30),

  // MedX · API de Integração v1
  MEDX_BASE_URL: z.string().url().default("https://integracao-app.medx.med.br/api/integration/v1"),
  MEDX_INTEGRATION_TOKEN: z.string().optional(),
  MEDX_MAX_RPM: z.coerce.number().default(60),
  MEDX_ESCRITA: modo.default("desligado"),
  MEDX_PACIENTES_TESTE: lista,

  // WhatsApp Cloud API (Meta)
  WA_GRAPH_VERSION: z.string().default("v23.0"),
  WA_PHONE_NUMBER_ID: z.string().optional(),
  /** Conta do WhatsApp Business (WABA): para sincronizar o status dos templates. */
  WA_WABA_ID: z.string().optional(),
  WA_ACCESS_TOKEN: z.string().optional(),
  WA_APP_SECRET: z.string().optional(),
  WA_VERIFY_TOKEN: z.string().optional(),
  WA_ENVIO: modo.default("desligado"),
  WA_NUMEROS_TESTE: lista,

  // Claude API
  ANTHROPIC_API_KEY: z.string().optional(),
  CLAUDE_MODELO_CLASSIFICACAO: z.string().default("claude-haiku-5-5"),
  CLAUDE_MODELO_RASCUNHO: z.string().default("claude-sonnet-5-5"),

  // Gmail (caixa de cobranças, só leitura)
  GMAIL_CLIENT_ID: z.string().optional(),
  GMAIL_CLIENT_SECRET: z.string().optional(),
  GMAIL_REFRESH_TOKEN: z.string().optional(),
  // Microsoft 365 (Graph) para a caixa de cobranças em Outlook/Exchange: app com Mail.Read (aplicativo).
  MS_TENANT_ID: z.string().optional(),
  MS_CLIENT_ID: z.string().optional(),
  MS_CLIENT_SECRET: z.string().optional(),

  /**
   * Senhas dos PDFs de cobrança (ex.: fatura da Light): "remetente=senha;dominio=senha;*=senha" (30/12).
   * Só no Coolify, nunca no repositório. Formato em src/server/lib/pdfSenha.ts e docs/financeiro.md.
   */
  FINANCEIRO_PDF_SENHAS: z.string().optional(),

  // Mercado Pago
  // B11 · conferência do backup diário que o Coolify grava no S3 (só leitura/listagem).
  BACKUP_S3_ENDPOINT: z.string().url().optional(),
  BACKUP_S3_REGIAO: z.string().default("us-east-1"),
  BACKUP_S3_BUCKET: z.string().optional(),
  BACKUP_S3_PREFIXO: z.string().optional(),
  BACKUP_S3_CHAVE: z.string().optional(),
  BACKUP_S3_SEGREDO: z.string().optional(),
  BACKUP_MAX_HORAS: z.coerce.number().default(26),
  MP_ACCESS_TOKEN: z.string().optional(),
  MP_WEBHOOK_SECRET: z.string().optional(),
  MP_COBRANCA: modo.default("desligado"),
  /** C5 · Pix a fornecedor pela API Payouts. somente_teste = ambiente de teste do Mercado Pago. */
  MP_PAYOUT: modo.default("desligado"),
  /** E-mail usado como pagador do Pix quando o paciente não informa o dele (a Orders API exige). */
  MP_EMAIL_PAGADOR_PADRAO: z.string().email().optional(),
  MP_BASE_URL: z.string().url().optional(),
});

export type Env = z.infer<typeof schema>;

export function lerEnv(fonte: NodeJS.ProcessEnv = process.env): Env {
  const r = schema.safeParse(fonte);
  if (!r.success) {
    const faltas = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n  ");
    throw new Error(`Configuração inválida:\n  ${faltas}`);
  }
  return r.data;
}

export const env = lerEnv();
