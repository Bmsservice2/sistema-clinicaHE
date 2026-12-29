import { and, asc, eq, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { contasPagar, sincronizacoes, usuarios } from "../db/schema.js";
import { escolherCaixa } from "../connectors/email/caixa.js";
import type { Conectores } from "./conectores.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import { diaNaClinica } from "../lib/datas.js";
import { previsaoCaixa } from "./previsaoCaixa.js";
import { lerRegra } from "./regras.js";

/**
 * Resumo financeiro por e-mail para a direção (diário nos dias úteis ou semanal na segunda):
 * contas vencidas, que vencem nos próximos dias, a revisar (leitura com dúvida: PDF com senha, valor que não
 * bate…), esperando aprovação (só as já conferidas), pagas sem lançamento no MedX e o menor saldo previsto em
 * 30 dias. Duplicadas nunca entram (são a mesma cobrança de outra conta da lista). Sai pela caixa do Microsoft 365 da regra financeiro.email_caixa.
 */

const DIA = 86400_000;
const reais = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dataBr = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Hoje é dia de mandar? diário = segunda a sexta; semanal = segunda (pura). */
export function diaDeEnviar(frequencia: "diario" | "semanal" | "desligado", agora: Date) {
  const dia = new Date(`${diaNaClinica(agora)}T12:00:00Z`).getUTCDay();
  if (frequencia === "desligado") return false;
  if (frequencia === "semanal") return dia === 1;
  return dia >= 1 && dia <= 5;
}

export async function destinatarios(db: Db) {
  const definidos = await lerRegra(db, "financeiro.resumo_destinatarios");
  if (definidos.length) return definidos;
  const us = await db.select({ email: usuarios.email }).from(usuarios).where(and(eq(usuarios.ativo, true), inArray(usuarios.perfil, ["direcao", "admin"])));
  return us.map((u) => u.email);
}

export async function montarResumo(db: Db, medx: MedxCliente | null, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const frequencia = await lerRegra(db, "financeiro.resumo_frequencia");
  const janela = frequencia === "semanal" ? 14 : 7;
  const ate = diaNaClinica(new Date(agora.getTime() + janela * DIA));
  const campos = { id: contasPagar.id, fornecedor: contasPagar.fornecedor, valor: contasPagar.valor, vencimento: contasPagar.vencimento, status: contasPagar.status, centro: contasPagar.centro, leitura: contasPagar.leitura };
  const [vencidas, vencem, abertas, semMedx] = await Promise.all([
    db.select(campos).from(contasPagar).where(and(inArray(contasPagar.status, ["a_pagar", "aprovada"]), lt(contasPagar.vencimento, hoje))).orderBy(asc(contasPagar.vencimento)),
    db
      .select(campos)
      .from(contasPagar)
      .where(and(inArray(contasPagar.status, ["a_pagar", "aprovada"]), sql`${contasPagar.vencimento} >= ${hoje}::date`, lte(contasPagar.vencimento, ate)))
      .orderBy(asc(contasPagar.vencimento)),
    db.select(campos).from(contasPagar).where(eq(contasPagar.status, "a_pagar")).orderBy(asc(contasPagar.vencimento)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(contasPagar)
      .where(and(eq(contasPagar.status, "paga"), eq(contasPagar.centro, "clinica"), ne(sql`coalesce(${contasPagar.medxStatus}, 'pendente')`, "lancada"))),
  ]);
  // "A revisar" (a leitura tem dúvida) fica separado do que já pode ser aprovado.
  const revisar = abertas.filter((c) => c.leitura === "revisar");
  const aprovar = abertas.filter((c) => c.leitura !== "revisar");
  let previsao: { menorSaldo: { dia: string; saldo: number }; em30: { entradas: number; saidas: number; saldoFinal: number }; temSaldo: boolean } | null = null;
  try {
    const p = await previsaoCaixa(db, medx, agora, 30);
    previsao = { menorSaldo: p.menorSaldo, em30: p.em30, temSaldo: !!p.saldoAtual };
  } catch {
    previsao = null;
  }
  const num = (l: { valor: string | null }[]) => l.reduce((a, c) => a + Number(c.valor ?? 0), 0);
  const lista = (titulo: string, l: typeof vencidas, vazio: string, marcarRevisar = true) =>
    `<h3 style="margin:18px 0 6px;font-size:15px">${esc(titulo)} (${l.length}${l.length ? ` · ${reais(num(l))}` : ""})</h3>` +
    (l.length
      ? `<table style="border-collapse:collapse;font-size:13px;width:100%">${l
          .slice(0, 25)
          .map(
            (c) =>
              `<tr><td style="padding:3px 8px 3px 0;border-bottom:1px solid #eee">${dataBr(c.vencimento)}</td><td style="padding:3px 8px;border-bottom:1px solid #eee">${esc(c.fornecedor)}${c.centro === "socia" ? " <i>(sócia)</i>" : ""}${c.status === "aprovada" ? " · <i>aprovada</i>" : ""}${marcarRevisar && c.leitura === "revisar" ? " · <i>a revisar</i>" : ""}</td><td style="padding:3px 0;border-bottom:1px solid #eee;text-align:right">${reais(c.valor != null ? Number(c.valor) : null)}</td></tr>`,
          )
          .join("")}</table>${l.length > 25 ? `<p style="font-size:12px;color:#666">e mais ${l.length - 25}…</p>` : ""}`
      : `<p style="font-size:13px;color:#666">${esc(vazio)}</p>`);
  const assunto = `Financeiro · ${dataBr(hoje)} · ${vencidas.length ? `${vencidas.length} vencida(s), ` : ""}${vencem.length} vencem em ${janela} dias, ${aprovar.length} para aprovar${revisar.length ? `, ${revisar.length} a revisar` : ""}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#2a2018;max-width:640px">
<h2 style="font-size:18px;margin:0 0 4px">Resumo financeiro · Clínica HE</h2>
<p style="margin:0;color:#666;font-size:13px">${dataBr(hoje)} · ${frequencia === "semanal" ? "resumo semanal" : "resumo diário"}</p>
${lista("Vencidas", vencidas, "Nenhuma conta vencida.")}
${lista(`Vencem nos próximos ${janela} dias`, vencem, "Nenhuma conta vencendo.")}
${lista("A revisar antes de aprovar (valor ou vencimento a conferir)", revisar, "Nenhuma conta a revisar.", false)}
${lista("Esperando aprovação do pagamento", aprovar, "Nada esperando aprovação.", false)}
${semMedx[0]?.n ? `<p style="font-size:13px"><b>${semMedx[0].n}</b> conta(s) paga(s) da clínica ainda sem lançamento no MedX.</p>` : ""}
${
  previsao
    ? `<h3 style="margin:18px 0 6px;font-size:15px">Previsão de caixa (30 dias)</h3><p style="font-size:13px;margin:0">Entradas previstas ${reais(previsao.em30.entradas)} · saídas ${reais(previsao.em30.saidas)}.<br>${
        previsao.temSaldo
          ? `Menor saldo previsto: <b style="color:${previsao.menorSaldo.saldo < 0 ? "#b3261e" : "#2a2018"}">${reais(previsao.menorSaldo.saldo)}</b> em ${dataBr(previsao.menorSaldo.dia)}.`
          : "Informe o saldo em conta no painel para ver o saldo previsto."
      }</p>`
    : ""
}
<p style="font-size:12px;color:#888;margin-top:20px">Enviado pelo Painel Clínica HE. Para aprovar ou ver detalhes, abra Financeiro no painel.</p>
</div>`;
  return { hoje, frequencia, janela, assunto, html, contagem: { vencidas: vencidas.length, vencem: vencem.length, aprovar: aprovar.length, revisar: revisar.length, semMedx: semMedx[0]?.n ?? 0 }, previsao };
}

async function registrar(db: Db, ok: boolean, resumo: string) {
  await db
    .insert(sincronizacoes)
    .values({ chave: "financeiro.resumo", executadaEm: new Date(), ok, resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok, resumo } });
}

/** Rotina (forcar = false: respeita a frequência) ou botão "Enviar agora" (forcar = true). */
export async function enviarResumo(db: Db, c: Pick<Conectores, "gmail" | "microsoft" | "medx">, ator: Ator, forcar = false, agora = new Date()) {
  const frequencia = await lerRegra(db, "financeiro.resumo_frequencia");
  if (!forcar && !diaDeEnviar(frequencia, agora)) return { enviado: false, motivo: "fora do dia de envio" };
  const para = await destinatarios(db);
  if (!para.length) {
    await registrar(db, false, "sem destinatários (cadastre a direção ou preencha a regra)");
    return { enviado: false, motivo: "sem destinatários" };
  }
  const caixa = escolherCaixa(c, await lerRegra(db, "financeiro.email_caixa"));
  if (!caixa) {
    await registrar(db, false, "não enviado: e-mail da caixa de cobranças não configurado (Gmail ou Microsoft 365)");
    return { enviado: false, motivo: "Configure o acesso à caixa de cobranças: Gmail (GMAIL_*, escopos gmail.readonly e gmail.send) ou Microsoft 365 (MS_*, com Mail.Send)." };
  }
  const r = await montarResumo(db, c.medx, agora);
  try {
    await caixa.enviar(para, r.assunto, r.html);
  } catch (e) {
    await registrar(db, false, e instanceof Error ? e.message : String(e));
    throw e;
  }
  await registrar(db, true, `enviado para ${para.length} pessoa(s): ${r.assunto}`);
  await auditar(db, ator, "financeiro.resumo_enviado", { dados: { para: para.length, forcado: forcar } });
  return { enviado: true, para: para.length, assunto: r.assunto };
}
