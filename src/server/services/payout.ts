import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { contasPagar, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import { MercadoPagoErro, type MercadoPagoCliente, type Payout, type TipoChavePix } from "../connectors/mercadopago/cliente.js";
import { diaNaClinica } from "../lib/datas.js";
import { ErroFinanceiro, marcarPaga } from "./financeiro.js";
import { lerRegra } from "./regras.js";

/**
 * C5 · Pix a fornecedor pelo painel (API Payouts do Mercado Pago). Só para conta já aprovada
 * pela direção, com chave Pix do fornecedor e dentro do limite da regra. O pedido sai com
 * idempotência (repetir não paga duas vezes); o resultado é conferido no Mercado Pago a cada
 * 10 minutos (e quando chega o aviso). Pago → conta paga → lançamento no MedX (C4).
 * Boleto não passa por aqui: a API Payouts só faz Pix e transferência.
 */

/** Tipo e formato da chave Pix (pura). Devolve null se não der para reconhecer. */
export function lerChavePix(bruta: string): { tipo: TipoChavePix; chave: string } | null {
  const t = bruta.trim();
  if (!t) return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) return { tipo: "EVP", chave: t.toLowerCase() };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return { tipo: "EMAIL", chave: t.toLowerCase() };
  const d = t.replace(/\D/g, "");
  if (t.startsWith("+") || /^\(?\d{2}\)?\s?9\d{4}-?\d{4}$/.test(t)) {
    const fone = d.length === 11 ? `+55${d}` : d.length === 13 && d.startsWith("55") ? `+${d}` : null;
    if (fone) return { tipo: "PHONE", chave: fone };
  }
  if (d.length === 11 && cpfValido(d)) return { tipo: "CPF", chave: d };
  if (d.length === 14 && cnpjValido(d)) return { tipo: "CNPJ", chave: d };
  return null;
}

function cpfValido(c: string) {
  if (/^(\d)\1{10}$/.test(c)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}

function cnpjValido(c: string) {
  if (/^(\d)\1{13}$/.test(c)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((a, p, i) => a + p * Number(c[i]), 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

/** Situação do pagamento pelo retorno do Mercado Pago (pura). */
export function situacaoDoPayout(p: Pick<Payout, "status" | "transactions">): "processando" | "pago" | "falhou" | "cancelado" {
  const t = p.transactions?.[0];
  const st = (t?.status ?? "").toLowerCase();
  const det = (t?.status_detail ?? "").toLowerCase();
  if (st === "success" || (st === "processed" && det === "approved") || (p.status === "completed" && !["error", "rejected", "refunded"].includes(st))) return "pago";
  if (["error", "rejected", "refunded"].includes(st)) return "falhou";
  if (st === "canceled" || p.status === "canceled") return "cancelado";
  return "processando";
}

/** Grava (ou troca) a chave Pix do fornecedor na conta. */
export async function definirChavePix(db: Db, ator: Ator, contaId: string, bruta: string) {
  const [c] = await db.select().from(contasPagar).where(eq(contasPagar.id, contaId));
  if (!c) throw new ErroFinanceiro(404, "Conta não encontrada.");
  if (c.status === "paga" || ["enviado", "processando"].includes(c.payoutStatus ?? "")) throw new ErroFinanceiro(409, "Conta paga ou com Pix em andamento: a chave não muda.");
  const k = lerChavePix(bruta);
  if (!k) throw new ErroFinanceiro(400, "Chave Pix não reconhecida (CPF, CNPJ, e-mail, celular com DDD ou chave aleatória).");
  // Trocar a chave de uma conta aprovada desfaz a aprovação: a direção aprova para onde vai o dinheiro.
  const perdeAprovacao = c.status === "aprovada" && c.pixChave !== k.chave;
  await db
    .update(contasPagar)
    .set({ pixChaveTipo: k.tipo, pixChave: k.chave, atualizadaEm: new Date(), ...(perdeAprovacao ? { status: "a_pagar", aprovadaPor: null, aprovadaEm: null } : {}) })
    .where(eq(contasPagar.id, contaId));
  await auditar(db, ator, "financeiro.chave_pix", { entidade: "conta", entidadeId: contaId, dados: { tipo: k.tipo, aprovacaoDesfeita: perdeAprovacao } });
  return k;
}

/** Última chave Pix usada para o mesmo fornecedor (sugestão). */
export async function chaveSugerida(db: Db, fornecedor: string) {
  const [c] = await db
    .select({ tipo: contasPagar.pixChaveTipo, chave: contasPagar.pixChave })
    .from(contasPagar)
    .where(and(sql`lower(${contasPagar.fornecedor}) = lower(${fornecedor})`, isNotNull(contasPagar.pixChave)))
    .orderBy(desc(contasPagar.atualizadaEm))
    .limit(1);
  return c?.chave ? c : null;
}

/** Envia o Pix ao fornecedor. A aprovação da direção já aconteceu; aqui é o clique de "pagar". */
export async function pagarViaPix(db: Db, ctx: { env: Env; mp: MercadoPagoCliente | null }, u: Usuario, contaId: string, ip?: string) {
  const { env, mp } = ctx;
  if (env.MP_PAYOUT === "desligado") throw new ErroFinanceiro(409, "Pix a fornecedor desligado neste ambiente (MP_PAYOUT=desligado).");
  if (env.MP_PAYOUT === "liberado")
    throw new ErroFinanceiro(409, "Produção depende da assinatura do Mercado Pago (X-signature), entregue na habilitação dos Payouts na conta PJ. Até lá, pague pelo app do Mercado Pago.");
  if (!mp) throw new ErroFinanceiro(503, "Configure o Mercado Pago.");
  const [c] = await db.select().from(contasPagar).where(eq(contasPagar.id, contaId));
  if (!c) throw new ErroFinanceiro(404, "Conta não encontrada.");
  if (c.status !== "aprovada") throw new ErroFinanceiro(409, "Só conta aprovada pela direção pode ser paga pelo painel.");
  if (["enviado", "processando", "pago"].includes(c.payoutStatus ?? "")) throw new ErroFinanceiro(409, "Este Pix já foi enviado.");
  if (!c.pixChave || !c.pixChaveTipo) throw new ErroFinanceiro(400, "Informe a chave Pix do fornecedor.");
  const valor = Number(c.valor);
  if (!(valor > 0)) throw new ErroFinanceiro(400, "Conta sem valor.");
  const limite = await lerRegra(db, "financeiro.payout_limite");
  if (valor > limite) throw new ErroFinanceiro(409, `Acima do limite de R$ ${limite.toLocaleString("pt-BR")} por Pix (regra financeiro.payout_limite): pague pelo app.`);

  const tentativa = c.payoutTentativas + 1;
  // Até 50 caracteres: letras, números e hífen.
  const ref = `CP-${c.id.replace(/-/g, "").slice(0, 24)}-${tentativa}`;
  const ator: Ator = { tipo: "usuario", usuarioId: u.id, ip };
  try {
    const p = await mp.criarPayout({
      externalReference: ref,
      chaveIdem: `${c.id}:${tentativa}`,
      descricao: `Clinica HE ${c.fornecedor}`.replace(/[^\p{L}\p{N}\s_-]/gu, "").slice(0, 60),
      valor,
      pix: { tipo: c.pixChaveTipo as TipoChavePix, chave: c.pixChave },
      notificationUrl: env.PUBLIC_URL ? `${env.PUBLIC_URL}/webhooks/mercadopago/payouts` : undefined,
      teste: true,
    });
    await db
      .update(contasPagar)
      .set({ payoutId: p.id, payoutStatus: "enviado", payoutDetalhe: p.status, payoutTentativas: tentativa, payoutEnviadoEm: new Date(), payoutEnviadoPor: u.id, atualizadaEm: new Date() })
      .where(eq(contasPagar.id, c.id));
    await auditar(db, ator, "financeiro.pix_enviado", { entidade: "conta", entidadeId: c.id, dados: { payoutId: p.id, valor, tipoChave: c.pixChaveTipo } });
    return { payoutId: p.id, status: p.status };
  } catch (e) {
    const detalhe = e instanceof MercadoPagoErro ? `Mercado Pago ${e.status}: ${JSON.stringify(e.corpo).slice(0, 200)}` : e instanceof Error ? e.message : String(e);
    await db.update(contasPagar).set({ payoutStatus: "falhou", payoutDetalhe: detalhe, payoutTentativas: tentativa, atualizadaEm: new Date() }).where(eq(contasPagar.id, c.id));
    await auditar(db, ator, "financeiro.pix_falhou", { entidade: "conta", entidadeId: c.id, dados: { detalhe } });
    throw new ErroFinanceiro(502, `O Mercado Pago não aceitou o Pix (${detalhe}).`);
  }
}

/** Rotina: confere no Mercado Pago os Pix em andamento; pago vira conta paga. */
export async function conferirPayouts(db: Db, mp: MercadoPagoCliente, aoPagar?: (contaId: string) => unknown) {
  const pend = await db.select().from(contasPagar).where(and(inArray(contasPagar.payoutStatus, ["enviado", "processando"]), isNotNull(contasPagar.payoutId)));
  let pagas = 0;
  for (const c of pend) {
    let p: Payout;
    try {
      p = await mp.payout(c.payoutId!);
    } catch {
      continue; // tenta na próxima
    }
    const s = situacaoDoPayout(p);
    const detalhe = [p.status, p.transactions?.[0]?.status, p.transactions?.[0]?.status_detail].filter(Boolean).join(" · ");
    if (s === "pago") {
      await db.update(contasPagar).set({ payoutStatus: "pago", payoutDetalhe: detalhe }).where(eq(contasPagar.id, c.id));
      const paga = await marcarPaga(db, { tipo: "sistema" }, c.id, diaNaClinica(), "payout");
      if (paga.centro === "clinica") await aoPagar?.(c.id);
      pagas++;
    } else if (s !== "processando" || c.payoutStatus !== "processando" || c.payoutDetalhe !== detalhe) {
      await db.update(contasPagar).set({ payoutStatus: s, payoutDetalhe: detalhe, atualizadaEm: new Date() }).where(eq(contasPagar.id, c.id));
    }
  }
  return { conferidos: pend.length, pagas };
}
