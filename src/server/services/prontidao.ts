import { createHash } from "node:crypto";
import { and, eq, inArray, isNotNull, like, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { contasPagar, integracoesStatus, objecoes, pacientes, protocolos, regras, templatesWhatsapp, usuarios } from "../db/schema.js";
import type { Env } from "../env.js";
import { DOIS_FATORES_LIGADO } from "../auth/sessoes.js";
import { DEMO_NOMES } from "../lib/demo.js";
import { lerRegra } from "./regras.js";
import { lerSenhasPdf, qpdfDisponivel } from "../lib/pdfSenha.js";

/**
 * Prontidão para a produção (22/12): o que ainda impede ligar a Fundação no número real.
 * "falta" bloqueia a virada; "aviso" é de etapa posterior ou recomendação. Só leituras.
 */

export type Situacao = "ok" | "falta" | "aviso";
export interface ItemProntidao {
  grupo: string;
  item: string;
  situacao: Situacao;
  detalhe: string;
}

/** sha256 do APP_SECRET do .env.example: produção não pode usar o segredo de exemplo. */
const SEGREDO_EXEMPLO = "94276c03335c10fb77ad33b6cae12f60656753e107733f1c264f19cb66d80234";

export interface Fatos {
  env: Pick<
    Env,
    "PUBLIC_URL" | "APP_SECRET" | "MEDX_INTEGRATION_TOKEN" | "MEDX_ESCRITA" | "WA_PHONE_NUMBER_ID" | "WA_ACCESS_TOKEN" | "WA_APP_SECRET" | "WA_VERIFY_TOKEN" | "WA_ENVIO" | "WA_NUMEROS_TESTE" | "ANTHROPIC_API_KEY" | "MP_ACCESS_TOKEN" | "MP_WEBHOOK_SECRET" | "MP_COBRANCA" | "MP_PAYOUT" | "GMAIL_REFRESH_TOKEN" | "MS_CLIENT_SECRET" | "BACKUP_S3_BUCKET" | "FINANCEIRO_PDF_SENHAS"
  >;
  /** 2FA ligado no código (DOIS_FATORES_LIGADO). */
  doisFatores: boolean;
  conectores: Record<string, boolean | null>; // último status: true ok, false erro, null não configurado
  usuarios: { perfil: string; com2fa: boolean }[];
  demo: { pacientes: number; contas: number };
  regrasDefinidas: string[];
  modelos: { uso: string; prontos: number }[];
  objecoesAprovadas: number;
  protocolos: number;
  caixaCobrancas?: string;
  /** O programa qpdf (que abre os PDFs com senha) está instalado neste container? */
  qpdf?: boolean;
}

const tem = (v: unknown) => typeof v === "string" ? v.trim().length > 0 : v != null && (!Array.isArray(v) || v.length > 0);

/** Avaliação (pura). */
export function avaliarProntidao(f: Fatos): ItemProntidao[] {
  const out: ItemProntidao[] = [];
  const add = (grupo: string, item: string, ok: boolean, detalhe: string, seNao: Situacao = "falta") => out.push({ grupo, item, situacao: ok ? "ok" : seNao, detalhe });
  const e = f.env;

  // Ambiente
  add("Ambiente", "Endereço público com HTTPS", (e.PUBLIC_URL ?? "").startsWith("https://"), e.PUBLIC_URL ?? "—");
  const segredo = e.APP_SECRET ?? "";
  const exemplo = createHash("sha256").update(segredo).digest("hex") === SEGREDO_EXEMPLO;
  add("Ambiente", "APP_SECRET próprio da produção", segredo.length >= 32 && !exemplo, exemplo ? "usando o segredo de exemplo do repositório: gere outro (openssl rand -hex 32) antes do 1º acesso real" : segredo.length < 32 ? "curto: use 32+ caracteres" : "ok");

  // Conectores da Fundação
  const con = (n: string, rotulo: string, configurado: boolean, seNao: Situacao = "falta") => {
    const st = f.conectores[n];
    add("Conectores", rotulo, configurado && st === true, !configurado ? "sem credencial no Coolify" : st === false ? "configurado, mas com erro (ver Integrações)" : st == null ? "ainda não verificado" : "funcionando", seNao);
  };
  con("medx", "MedX (token de produção)", tem(e.MEDX_INTEGRATION_TOKEN));
  con("whatsapp", "WhatsApp · número real", tem(e.WA_PHONE_NUMBER_ID) && tem(e.WA_ACCESS_TOKEN));
  add("Conectores", "WhatsApp · webhook (assinatura e verificação)", tem(e.WA_APP_SECRET) && tem(e.WA_VERIFY_TOKEN), tem(e.WA_APP_SECRET) && tem(e.WA_VERIFY_TOKEN) ? "WA_APP_SECRET e WA_VERIFY_TOKEN definidos" : "falta WA_APP_SECRET ou WA_VERIFY_TOKEN: as mensagens recebidas não entram");
  con("claude", "Claude API (rascunhos e classificação)", tem(e.ANTHROPIC_API_KEY));
  con("backup", "Backup diário no bucket", tem(e.BACKUP_S3_BUCKET));
  con("mercadopago", "Mercado Pago (etapa 2 · 19/01)", tem(e.MP_ACCESS_TOKEN) && tem(e.MP_WEBHOOK_SECRET), "aviso");
  con("email", "Caixa de cobranças (financeiro)", tem(e.GMAIL_REFRESH_TOKEN) || tem(e.MS_CLIENT_SECRET), "aviso");
  // PDF com senha (30/12): mostra só se está configurado e quantos remetentes; a senha nunca aparece.
  const senhasPdf = lerSenhasPdf(e.FINANCEIRO_PDF_SENHAS).length;
  add(
    "Conectores",
    "PDF com senha das faturas (ex.: Light)",
    senhasPdf > 0 && f.qpdf !== false,
    !senhasPdf
      ? tem(e.FINANCEIRO_PDF_SENHAS)
        ? "FINANCEIRO_PDF_SENHAS definida, mas fora do formato remetente=senha"
        : "FINANCEIRO_PDF_SENHAS não configurada: a fatura com senha entra como \"revisar\""
      : f.qpdf === false
        ? `configurada (${senhasPdf} remetente(s)), mas o programa qpdf não está instalado no container`
        : `configurada (${senhasPdf} remetente(s))`,
    "aviso",
  );
  add("Aprovações", "Caixa de cobranças é a da clínica", !/@bmsservice\.com\.br$/i.test(f.caixaCobrancas ?? ""), f.caixaCobrancas ? `lendo ${f.caixaCobrancas}` : "—", "aviso");

  // Travas na virada de 22/12: Fundação no número real; agenda/sinal e Pix ficam para as etapas.
  add("Travas", "WhatsApp liberado no dia 22/12", e.WA_ENVIO === "liberado", `WA_ENVIO=${e.WA_ENVIO} (na virada: liberado)`, "aviso");
  add("Travas", "Gravação no MedX só em teste até 19/01", e.MEDX_ESCRITA !== "liberado", `MEDX_ESCRITA=${e.MEDX_ESCRITA}`, "aviso");
  add("Travas", "Cobrança Pix desligada até 19/01", e.MP_COBRANCA !== "liberado", `MP_COBRANCA=${e.MP_COBRANCA}`, "aviso");
  add("Travas", "Pix a fornecedor desligado", e.MP_PAYOUT !== "liberado", `MP_PAYOUT=${e.MP_PAYOUT} (produção depende da assinatura do Mercado Pago)`);

  // Acessos
  const ativos = f.usuarios;
  const sem2fa = ativos.filter((u) => !u.com2fa).length;
  add("Acessos", "2FA ligado no login", f.doisFatores, f.doisFatores ? "ligado (navegador lembrado dispensa o código por até 30 dias)" : "desligado no código para a fase de testes: religar antes da virada");
  add("Acessos", "Todos com 2FA", ativos.length > 0 && sem2fa === 0, sem2fa ? `${sem2fa} de ${ativos.length} ainda sem 2FA (a pessoa ativa no 1º acesso)` : `${ativos.length} usuários`);
  for (const [perfil, rotulo] of [["recepcao", "recepção"], ["direcao", "direção"], ["enfermagem", "enfermagem"]] as const) {
    const n = ativos.filter((u) => u.perfil === perfil).length;
    add("Acessos", `Usuário de ${rotulo}`, n > 0, n ? `${n}` : "nenhum cadastrado", perfil === "enfermagem" ? "aviso" : "falta");
  }

  // Dados
  add("Dados", "Sem dados de demonstração", f.demo.pacientes + f.demo.contas === 0, f.demo.pacientes + f.demo.contas ? `${f.demo.pacientes} pacientes e ${f.demo.contas} contas de demonstração: Integrações › Dados de demonstração › Remover` : "limpo");

  // Aprovações da clínica (Fundação)
  const definida = (k: string) => f.regrasDefinidas.includes(k);
  add("Aprovações", "Voz do Dr. João aprovada", definida("voz.dr_joao"), definida("voz.dr_joao") ? "salva em Regras" : "ainda o texto provisório (Regras → voz.dr_joao)");
  add(
    "Aprovações",
    "Lançamento no MedX: conta e subgrupo definidos (etapa 2)",
    definida("financeiro.medx_conta_id") && definida("financeiro.medx_subgrupo_id"),
    definida("financeiro.medx_conta_id") ? "definidos em Financeiro › Lançamento no MedX" : "defina em Financeiro › Lançamento no MedX",
    "aviso",
  );
  add("Aprovações", "Valor da consulta confirmado", definida("consulta.valor"), definida("consulta.valor") ? "salvo em Regras" : "ainda o padrão do levantamento (R$ 1.200)");
  add("Aprovações", "Campos da ficha da IA confirmados", definida("ia.ficha.campos"), definida("ia.ficha.campos") ? "salvo em Regras" : "ainda o padrão", "aviso");
  const modelo = (uso: string) => f.modelos.find((m) => m.uso === uso)?.prontos ?? 0;
  add("Aprovações", "Modelo de lembrete aprovado (Meta + Dr. João)", modelo("lembrete") > 0, `${modelo("lembrete")} pronto(s)`);
  add("Aprovações", "Modelos de reabordagem aprovados", modelo("reabordagem") > 0, `${modelo("reabordagem")} pronto(s)`);
  add("Aprovações", "Respostas de objeção aprovadas", f.objecoesAprovadas > 0, `${f.objecoesAprovadas} aprovada(s)`, "aviso");
  add("Aprovações", "Protocolos cadastrados (etapa 3)", f.protocolos > 0, `${f.protocolos}`, "aviso");
  return out;
}

export async function coletarFatos(db: Db, env: Env): Promise<Fatos> {
  const [status, us, demoPac, demoCon, rs, mods, obj, prot] = await Promise.all([
    db.select().from(integracoesStatus),
    db.select({ perfil: usuarios.perfil, com2fa: usuarios.totpAtivo }).from(usuarios).where(eq(usuarios.ativo, true)),
    db.select({ n: sql<number>`count(*)::int` }).from(pacientes).where(and(eq(pacientes.origem, "demo"), inArray(pacientes.nome, DEMO_NOMES))),
    db.select({ n: sql<number>`count(*)::int` }).from(contasPagar).where(like(contasPagar.fornecedor, "(demo)%")),
    db.select({ chave: regras.chave }).from(regras).where(isNotNull(regras.atualizadoPor)),
    db
      .select({ uso: templatesWhatsapp.uso, prontos: sql<number>`count(*)::int` })
      .from(templatesWhatsapp)
      .where(and(eq(templatesWhatsapp.aprovadoDrJoao, true), eq(templatesWhatsapp.statusMeta, "APPROVED")))
      .groupBy(templatesWhatsapp.uso),
    db.select({ n: sql<number>`count(*)::int` }).from(objecoes).where(eq(objecoes.status, "aprovada")),
    db.select({ n: sql<number>`count(*)::int` }).from(protocolos).where(eq(protocolos.ativo, true)),
  ]);
  return {
    env,
    doisFatores: DOIS_FATORES_LIGADO,
    conectores: Object.fromEntries(status.map((s) => [s.conector, s.ok])),
    usuarios: us,
    demo: { pacientes: demoPac[0]?.n ?? 0, contas: demoCon[0]?.n ?? 0 },
    regrasDefinidas: rs.map((r) => r.chave),
    modelos: mods,
    objecoesAprovadas: obj[0]?.n ?? 0,
    protocolos: prot[0]?.n ?? 0,
    caixaCobrancas: await lerRegra(db, "financeiro.email_caixa"),
    qpdf: await qpdfDisponivel(),
  };
}

export async function prontidao(db: Db, env: Env) {
  const itens = avaliarProntidao(await coletarFatos(db, env));
  return { itens, faltas: itens.filter((i) => i.situacao === "falta").length, avisos: itens.filter((i) => i.situacao === "aviso").length };
}
