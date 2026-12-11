import type { Db } from "../db/client.js";
import { listarObjetos, situacaoBackup } from "../lib/s3.js";
import { integracoesStatus } from "../db/schema.js";
import type { Env } from "../env.js";
import { ClaudeCliente } from "../connectors/claude/cliente.js";
import { garantirOrcamentoIa } from "./iaOrcamento.js";
import { MedxCliente } from "../connectors/medx/cliente.js";
import { EscritaMedx } from "../connectors/medx/escrita.js";
import { GmailCliente } from "../connectors/gmail/cliente.js";
import { escolherCaixa } from "../connectors/email/caixa.js";
import { MicrosoftCaixa } from "../connectors/email/microsoft.js";
import { lerRegra } from "./regras.js";
import { MercadoPagoCliente } from "../connectors/mercadopago/cliente.js";
import { WhatsappCliente } from "../connectors/whatsapp/cliente.js";

/**
 * Limite de chamadas ao MedX por processo (pura). Em produção o site (web) e as rotinas (worker)
 * rodam em containers separados, cada um com seu contador: o limite total é dividido — 1/3 para
 * as telas, 2/3 para as leituras em lote — para a soma nunca passar de MEDX_MAX_RPM.
 */
export function ritmoMedx(total: number, papel: string) {
  if (papel === "web") return Math.max(5, Math.floor(total / 3));
  if (papel === "worker") return Math.max(5, total - Math.floor(total / 3));
  return total;
}

export type NomeConector = "medx" | "whatsapp" | "claude" | "mercadopago" | "email" | "backup";

/** Monta os conectores que têm credencial. Os demais ficam null e aparecem como "não configurado" no S12. */
export function criarConectores(env: Env, db: Db) {
  const medx = env.MEDX_INTEGRATION_TOKEN
    ? new MedxCliente({ baseUrl: env.MEDX_BASE_URL, integrationToken: env.MEDX_INTEGRATION_TOKEN, maxPorMinuto: ritmoMedx(env.MEDX_MAX_RPM, env.APP_ROLE) })
    : null;
  return {
    medx,
    medxEscrita: medx ? new EscritaMedx(db, medx, env.MEDX_ESCRITA, env.MEDX_PACIENTES_TESTE) : null,
    whatsapp:
      env.WA_PHONE_NUMBER_ID && env.WA_ACCESS_TOKEN
        ? new WhatsappCliente({ graphVersion: env.WA_GRAPH_VERSION, phoneNumberId: env.WA_PHONE_NUMBER_ID, accessToken: env.WA_ACCESS_TOKEN })
        : null,
    claude: env.ANTHROPIC_API_KEY
      ? new ClaudeCliente(env.ANTHROPIC_API_KEY, { classificacao: env.CLAUDE_MODELO_CLASSIFICACAO, rascunho: env.CLAUDE_MODELO_RASCUNHO }, () =>
          garantirOrcamentoIa(db),
        )
      : null,
    mercadopago: env.MP_ACCESS_TOKEN ? new MercadoPagoCliente({ accessToken: env.MP_ACCESS_TOKEN, baseUrl: env.MP_BASE_URL }) : null,
    microsoft:
      env.MS_TENANT_ID && env.MS_CLIENT_ID && env.MS_CLIENT_SECRET
        ? new MicrosoftCaixa({ tenantId: env.MS_TENANT_ID, clientId: env.MS_CLIENT_ID, clientSecret: env.MS_CLIENT_SECRET })
        : null,
    gmail:
      env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN
        ? new GmailCliente({ clientId: env.GMAIL_CLIENT_ID, clientSecret: env.GMAIL_CLIENT_SECRET, refreshToken: env.GMAIL_REFRESH_TOKEN })
        : null,
  };
}
export type Conectores = ReturnType<typeof criarConectores>;

export async function registrarStatus(db: Db, conector: NomeConector, ok: boolean | null, detalhes?: Record<string, unknown>, erro?: string) {
  const agora = new Date();
  await db
    .insert(integracoesStatus)
    .values({
      conector,
      ok,
      ultimoOkEm: ok ? agora : null,
      ultimoErroEm: ok === false ? agora : null,
      ultimoErro: ok === false ? (erro ?? null) : null,
      detalhes: detalhes ?? null,
      atualizadoEm: agora,
    })
    .onConflictDoUpdate({
      target: integracoesStatus.conector,
      set: {
        ok,
        detalhes: detalhes ?? null,
        atualizadoEm: agora,
        ...(ok ? { ultimoOkEm: agora } : {}),
        ...(ok === false ? { ultimoErroEm: agora, ultimoErro: erro ?? null } : {}),
      },
    });
}

/** Rotina de saúde (a cada 5 min no worker): uma chamada barata por conector. */
export async function verificarConectores(db: Db, env: Env, c: Conectores) {
  const checar = async (nome: NomeConector, configurado: boolean, f: () => Promise<Record<string, unknown>>) => {
    if (!configurado) return registrarStatus(db, nome, null, { configurado: false });
    try {
      await registrarStatus(db, nome, true, { configurado: true, ...(await f()) });
    } catch (e) {
      await registrarStatus(db, nome, false, { configurado: true }, e instanceof Error ? e.message : String(e));
    }
  };
  await Promise.all([
    checar("medx", !!c.medx, async () => {
      const u = await c.medx!.usuarioAtual();
      return { usuario: u.nome, escopos: await c.medx!.escopos(), escrita: env.MEDX_ESCRITA };
    }),
    checar("whatsapp", !!c.whatsapp, async () => ({ ...(await c.whatsapp!.numero()), envio: env.WA_ENVIO })),
    checar("claude", !!c.claude, async () => c.claude!.saude()),
    checar("mercadopago", !!c.mercadopago, async () => {
      const u = await c.mercadopago!.conta();
      return { conta: u.nickname ?? u.id, cobranca: env.MP_COBRANCA };
    }),
    checar("email", !!(c.gmail || c.microsoft), async () => {
      const endereco = await lerRegra(db, "financeiro.email_caixa");
      const caixa = escolherCaixa(c, endereco);
      if (!caixa) throw new Error(`Sem credencial para ler ${endereco} (Gmail ou Microsoft 365).`);
      const p = await caixa.perfil();
      return { caixa: p.emailAddress, provedor: caixa.provedor };
    }),
    // B11: o backup do Coolify chegou no bucket nas últimas N horas e não está vazio?
    checar("backup", !!(env.BACKUP_S3_ENDPOINT && env.BACKUP_S3_BUCKET && env.BACKUP_S3_CHAVE && env.BACKUP_S3_SEGREDO), async () => {
      const objs = await listarObjetos({
        endpoint: env.BACKUP_S3_ENDPOINT!,
        bucket: env.BACKUP_S3_BUCKET!,
        prefixo: env.BACKUP_S3_PREFIXO,
        cred: { chave: env.BACKUP_S3_CHAVE!, segredo: env.BACKUP_S3_SEGREDO!, regiao: env.BACKUP_S3_REGIAO },
      });
      const s = situacaoBackup(objs, env.BACKUP_MAX_HORAS);
      const info = { ultimo: s.ultimo?.chave ?? null, em: s.ultimo?.modificadoEm ?? null, horas: s.horas, tamanhoMb: s.ultimo ? Math.round((s.ultimo.tamanho / 1048576) * 10) / 10 : null, arquivos: s.arquivos };
      if (!s.emDia) throw new Error(s.ultimo ? `Último backup há ${s.horas} h (limite ${env.BACKUP_MAX_HORAS} h)${s.ultimo.tamanho ? "" : " e vazio"}: ${s.ultimo.chave}` : "Nenhum backup no bucket.");
      return info;
    }),
  ]);
}
