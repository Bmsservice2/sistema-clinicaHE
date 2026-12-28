import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { estoqueItens, fornecedores, fornecedorOcorrencias, pedidoItens, pedidosCompra, usuarios, type Fornecedor, type Usuario } from "../db/schema.js";
import { diaNaClinica } from "../lib/datas.js";
import { ErroEstoque, PEDEM_ACAO, painelEstoque } from "./estoque.js";
import {
  atrasoMedio,
  avisosDoPedido,
  bloqueioDoFornecedor,
  escolherFornecedor,
  fornecedorUsavel,
  JANELA_HISTORICO_DIAS,
  normalizarDiasEntrega,
  ocorrenciasAutomaticas,
  prazoDoItem,
  previsaoDeEntrega,
  TIPOS_OCORRENCIA,
  type Aviso,
  type TipoOcorrencia,
  atrasoParaAviso,
} from "./fornecedorRegras.js";
import { lerRegra } from "./regras.js";

/**
 * E2 · Pedido de compra: o painel sugere o pedido pelo consumo (por fornecedor), a equipe
 * ajusta e manda para a aprovação da Dra. Renata; item controlado só é aprovado com a
 * receita/notificação anexada.
 * E3 · Envio ao fornecedor (texto pronto para WhatsApp ou e-mail) e acompanhamento da
 * entrega: previsão pelo prazo do fornecedor, atraso, recebimento e a entrada percebida no
 * saldo do MedX.
 */

const ABERTOS = ["rascunho", "aguarda_aprovacao", "aprovado", "enviado", "parcial"];
const quem = (u: Usuario) => ({ tipo: "usuario" as const, usuarioId: u.id });

/** Quanto pedir (pura): cobrir o mínimo + N dias de consumo, descontando saldo e o que já está pedido. */
export function quantidadeSugerida(a: { saldo: number; minimoMedx: number | null; minimoSugerido: number | null; consumoDia: number | null; emPedido: number; diasCobertura: number }) {
  const minimo = a.minimoSugerido ?? a.minimoMedx ?? 0;
  const alvo = a.consumoDia && a.consumoDia > 0 ? minimo + a.consumoDia * a.diasCobertura : Math.max(minimo * 2, minimo + 1);
  return Math.max(0, Math.ceil(alvo - a.saldo - a.emPedido));
}

/** Texto do pedido para o fornecedor (puro). */
export function textoDoPedido(p: { numero: number; observacao: string | null }, itens: { nome: string; apresentacao: string | null; quantidade: number; controlado?: boolean }[], fornecedor: { nome: string; contato: string | null; receitaNoPedido?: boolean } | null) {
  const receitaJunto = !!fornecedor?.receitaNoPedido && itens.some((i) => i.controlado);
  const linhas = itens.map((i) => `• ${i.quantidade.toLocaleString("pt-BR")} × ${i.nome}${i.apresentacao ? ` (${i.apresentacao})` : ""}`);
  return [
    `Olá${fornecedor?.contato ? `, ${fornecedor.contato}` : ""}! Aqui é da Clínica HE Performance.`,
    `Gostaríamos de fazer o pedido nº ${p.numero}:`,
    ...linhas,
    p.observacao ? `Obs.: ${p.observacao}` : null,
    receitaJunto ? "Segue junto a receita/notificação do item controlado." : null,
    "Pode nos confirmar a disponibilidade, o valor e a previsão de entrega? Obrigado!",
  ]
    .filter(Boolean)
    .join("\n");
}

// ───────────── fornecedores e cadastro do item ─────────────

export type DadosFornecedor = {
  id?: string | null;
  nome: string;
  contato?: string | null;
  telefone?: string | null;
  email?: string | null;
  prazoEntregaDias?: number | null;
  observacao?: string | null;
  ativo?: boolean;
  // Exceções por fornecedor: ausente (undefined) = não muda o que está gravado.
  canalPedido?: (typeof CANAIS)[number] | null;
  receitaNoPedido?: boolean;
  pedidoMinimo?: number | null;
  diasEntrega?: number[] | null;
};
const CANAIS = ["whatsapp", "email", "telefone", "outro"] as const;

export async function salvarFornecedor(db: Db, u: Usuario, d: DadosFornecedor) {
  const valores: Partial<typeof fornecedores.$inferInsert> = {
    nome: d.nome.trim(),
    contato: d.contato?.trim() || null,
    telefone: d.telefone ? d.telefone.replace(/\D/g, "") || null : null,
    email: d.email?.trim() || null,
    prazoEntregaDias: d.prazoEntregaDias ?? null,
    observacao: d.observacao?.trim() || null,
    ativo: d.ativo ?? true,
    atualizadoEm: new Date(),
  };
  if (d.canalPedido !== undefined) valores.canalPedido = d.canalPedido;
  if (d.receitaNoPedido !== undefined) valores.receitaNoPedido = d.receitaNoPedido;
  if (d.pedidoMinimo !== undefined) valores.pedidoMinimo = d.pedidoMinimo == null || d.pedidoMinimo <= 0 ? null : d.pedidoMinimo.toFixed(2);
  if (d.diasEntrega !== undefined) valores.diasEntrega = normalizarDiasEntrega(d.diasEntrega);
  const [f] = d.id
    ? await db.update(fornecedores).set(valores).where(eq(fornecedores.id, d.id)).returning()
    : await db.insert(fornecedores).values(valores as typeof fornecedores.$inferInsert).returning();
  if (!f) throw new ErroEstoque(404, "Fornecedor não encontrado.");
  await auditar(db, quem(u), d.id ? "fornecedor.alterado" : "fornecedor.criado", { entidade: "fornecedor", entidadeId: f.id });
  return f;
}

/** Bloquear (descartado por qualidade, problema…) exige o motivo; desbloquear limpa o motivo. */
export async function bloquearFornecedor(db: Db, u: Usuario, id: string, d: { bloqueado: boolean; motivo?: string | null }) {
  const motivo = d.motivo?.trim() || null;
  if (d.bloqueado && !motivo) throw new ErroEstoque(400, "Diga o motivo do bloqueio.");
  const [f] = await db
    .update(fornecedores)
    .set(d.bloqueado ? { bloqueado: true, motivoBloqueio: motivo!.slice(0, 300), bloqueadoEm: new Date(), atualizadoEm: new Date() } : { bloqueado: false, motivoBloqueio: null, bloqueadoEm: null, atualizadoEm: new Date() })
    .where(eq(fornecedores.id, id))
    .returning({ id: fornecedores.id });
  if (!f) throw new ErroEstoque(404, "Fornecedor não encontrado.");
  await auditar(db, quem(u), d.bloqueado ? "fornecedor.bloqueado" : "fornecedor.desbloqueado", { entidade: "fornecedor", entidadeId: id, dados: d.bloqueado ? { motivo } : undefined });
}

/**
 * Excluir fornecedor cadastrado por engano (ou de teste). Só se ele nunca teve pedido aprovado, enviado ou
 * entregue: o histórico de compras não se apaga (para esses, use Bloquear). Rascunhos e cancelados saem junto,
 * as ocorrências também, e os itens ficam sem esse fornecedor (principal ou alternativo).
 */
export async function excluirFornecedor(db: Db, u: Usuario, id: string) {
  const [f] = await db.select().from(fornecedores).where(eq(fornecedores.id, id));
  if (!f) throw new ErroEstoque(404, "Fornecedor não encontrado.");
  const peds = await db.select({ id: pedidosCompra.id, status: pedidosCompra.status }).from(pedidosCompra).where(eq(pedidosCompra.fornecedorId, id));
  const comHistorico = peds.filter((p) => !["rascunho", "aguarda_aprovacao", "cancelado"].includes(p.status));
  if (comHistorico.length)
    throw new ErroEstoque(409, `Este fornecedor já tem ${comHistorico.length} pedido(s) aprovado(s) ou enviado(s): o histórico de compras não pode ser apagado. Use Bloquear (ou desative) para não pedir mais a ele.`);
  const ids = peds.map((p) => p.id);
  if (ids.length) {
    await db.delete(pedidoItens).where(inArray(pedidoItens.pedidoId, ids));
    await db.delete(pedidosCompra).where(inArray(pedidosCompra.id, ids));
  }
  await db.delete(fornecedorOcorrencias).where(eq(fornecedorOcorrencias.fornecedorId, id));
  await db.update(estoqueItens).set({ fornecedorId: null }).where(eq(estoqueItens.fornecedorId, id));
  await db.update(estoqueItens).set({ fornecedorAlternativoId: null }).where(eq(estoqueItens.fornecedorAlternativoId, id));
  await db.delete(fornecedores).where(eq(fornecedores.id, id));
  await auditar(db, quem(u), "fornecedor.excluido", { entidade: "fornecedor", entidadeId: id, dados: { nome: f.nome, pedidosApagados: ids.length } });
  return { nome: f.nome, pedidosApagados: ids.length };
}

type Historico = { ocorrencias: { total: number; porTipo: Partial<Record<TipoOcorrencia, number>> }; atrasoMedioDias: number | null; entregasAtrasadas: number };
const historicoVazio = (): Historico => ({ ocorrencias: { total: 0, porTipo: {} }, atrasoMedioDias: null, entregasAtrasadas: 0 });

/** Histórico de cada fornecedor nos últimos 180 dias: ocorrências por tipo e atraso médio das entregas atrasadas. */
export async function historicoFornecedores(db: Db) {
  const [ocs, entregas] = await Promise.all([
    db.execute<{ fornecedor_id: string; tipo: string; n: number }>(sql`
      select fornecedor_id, tipo, count(*)::int as n from fornecedor_ocorrencias
      where em > now() - make_interval(days => ${JANELA_HISTORICO_DIAS}) group by fornecedor_id, tipo`),
    db.execute<{ fornecedor_id: string; previsao: string; entregue: string }>(sql`
      select fornecedor_id, previsao_entrega::text as previsao, (entregue_em at time zone 'America/Sao_Paulo')::date::text as entregue
      from pedidos_compra
      where fornecedor_id is not null and previsao_entrega is not null and entregue_em > now() - make_interval(days => ${JANELA_HISTORICO_DIAS})`),
  ]);
  const h = new Map<string, Historico>();
  const de = (id: string) => h.get(id) ?? (h.set(id, historicoVazio()), h.get(id)!);
  for (const o of ocs) {
    const x = de(o.fornecedor_id);
    x.ocorrencias.total += Number(o.n);
    x.ocorrencias.porTipo[o.tipo as TipoOcorrencia] = Number(o.n);
  }
  const porF = new Map<string, { previsao: string; entregue: string }[]>();
  for (const e of entregas) porF.set(e.fornecedor_id, [...(porF.get(e.fornecedor_id) ?? []), e]);
  for (const [id, lista] of porF) {
    const a = atrasoMedio(lista);
    Object.assign(de(id), { atrasoMedioDias: a.media, entregasAtrasadas: a.atrasadas });
  }
  return h;
}

const numero = (v: string | null) => (v == null ? null : Number(v));

/** Fornecedores com as exceções, o histórico de 180 dias e os itens que têm ele como alternativo. */
export async function listarFornecedores(db: Db) {
  const [forn, hist, alternativos] = await Promise.all([
    db.select().from(fornecedores).orderBy(desc(fornecedores.ativo), asc(fornecedores.bloqueado), asc(fornecedores.nome)),
    historicoFornecedores(db),
    db
      .select({ itemId: estoqueItens.itemId, nome: estoqueItens.nome, fornecedorAlternativoId: estoqueItens.fornecedorAlternativoId })
      .from(estoqueItens)
      .where(sql`${estoqueItens.fornecedorAlternativoId} is not null and ${estoqueItens.deixadoEm} is null`)
      .orderBy(asc(estoqueItens.nome)),
  ]);
  return forn.map((f) => ({
    ...f,
    pedidoMinimo: numero(f.pedidoMinimo),
    historico: hist.get(f.id) ?? historicoVazio(),
    itensAlternativos: alternativos.filter((a) => a.fornecedorAlternativoId === f.id).map((a) => ({ itemId: a.itemId, nome: a.nome })),
  }));
}

/** Fornecedor do pedido, para as regras de bloqueio e avisos (null se não houver). */
async function fornecedorDe(db: Db, id: string | null): Promise<Fornecedor | null> {
  if (!id) return null;
  const [f] = await db.select().from(fornecedores).where(eq(fornecedores.id, id));
  return f ?? null;
}

const paraAviso = (f: { nome: string; bloqueado: boolean; motivoBloqueio: string | null; pedidoMinimo: string | number | null; receitaNoPedido: boolean } | null) =>
  f ? { nome: f.nome, bloqueado: f.bloqueado, motivoBloqueio: f.motivoBloqueio, pedidoMinimo: f.pedidoMinimo == null ? null : Number(f.pedidoMinimo), receitaNoPedido: f.receitaNoPedido } : null;

export async function configurarItem(db: Db, u: Usuario, itemId: number, d: { fornecedorId?: string | null; fornecedorAlternativoId?: string | null; controlado?: boolean; custoUnitario?: number | null }) {
  const set: Partial<typeof estoqueItens.$inferInsert> = { atualizadoEm: new Date() };
  if (d.fornecedorId !== undefined) set.fornecedorId = d.fornecedorId;
  if (d.fornecedorAlternativoId !== undefined) set.fornecedorAlternativoId = d.fornecedorAlternativoId;
  if (d.controlado !== undefined) set.controlado = d.controlado;
  if (d.custoUnitario !== undefined) set.custoUnitario = d.custoUnitario == null ? null : d.custoUnitario.toFixed(2);
  if (d.fornecedorId !== undefined || d.fornecedorAlternativoId !== undefined) {
    const [atual] = await db.select({ fornecedorId: estoqueItens.fornecedorId, fornecedorAlternativoId: estoqueItens.fornecedorAlternativoId }).from(estoqueItens).where(eq(estoqueItens.itemId, itemId));
    if (!atual) throw new ErroEstoque(404, "Item não encontrado.");
    const principal = d.fornecedorId !== undefined ? d.fornecedorId : atual.fornecedorId;
    const alternativo = d.fornecedorAlternativoId !== undefined ? d.fornecedorAlternativoId : atual.fornecedorAlternativoId;
    if (alternativo && alternativo === principal) throw new ErroEstoque(409, "O fornecedor alternativo precisa ser diferente do principal.");
    if (d.fornecedorAlternativoId && !(await fornecedorDe(db, d.fornecedorAlternativoId))) throw new ErroEstoque(404, "Fornecedor alternativo não encontrado.");
  }
  const [i] = await db.update(estoqueItens).set(set).where(eq(estoqueItens.itemId, itemId)).returning({ itemId: estoqueItens.itemId });
  if (!i) throw new ErroEstoque(404, "Item não encontrado.");
  await auditar(db, quem(u), "estoque.item_compra", { entidade: "estoque_item", entidadeId: itemId, dados: d });
}

// ───────────── E2 · pedido sugerido ─────────────

/** Quanto de cada item já está pedido e não chegou. */
async function emPedidoPorItem(db: Db) {
  const r = await db.execute<{ item_id: number; falta: string }>(sql`
    select i.item_id, sum(greatest(i.quantidade - i.recebido, 0)) as falta
    from pedido_itens i join pedidos_compra p on p.id = i.pedido_id
    where p.status in ${ABERTOS} group by i.item_id`);
  return new Map(r.map((x) => [x.item_id, Number(x.falta)]));
}

/** Gera (ou completa) um rascunho por fornecedor com os itens que pedem ação. */
export async function gerarSugeridos(db: Db, u: Usuario) {
  const [painel, dias, emPedido, cadastro, forn, hist] = await Promise.all([
    painelEstoque(db),
    lerRegra(db, "estoque.dias_cobertura_pedido"),
    emPedidoPorItem(db),
    db.select().from(estoqueItens),
    db.select().from(fornecedores),
    historicoFornecedores(db),
  ]);
  const cad = new Map(cadastro.map((c) => [c.itemId, c]));
  const fMap = new Map(forn.map((f) => [f.id, f]));
  const porFornecedor = new Map<string, { itemId: number; nome: string; apresentacao: string | null; qtd: number; controlado: boolean; custo: string | null; alternativo: boolean }[]>();
  const semFornecedorDetalhe: { itemId: number; nome: string; motivo: string }[] = [];
  for (const i of painel.itens) {
    if (!PEDEM_ACAO.includes(i.situacao)) continue;
    const q = quantidadeSugerida({ ...i, emPedido: emPedido.get(i.itemId) ?? 0, diasCobertura: dias });
    if (q <= 0) continue;
    const c = cad.get(i.itemId);
    const destino = escolherFornecedor({ fornecedorId: c?.fornecedorId ?? null, fornecedorAlternativoId: c?.fornecedorAlternativoId ?? null }, fMap);
    if ("motivo" in destino) {
      semFornecedorDetalhe.push({ itemId: i.itemId, nome: i.nome, motivo: destino.motivo });
      continue;
    }
    porFornecedor.set(destino.fornecedorId, [
      ...(porFornecedor.get(destino.fornecedorId) ?? []),
      { itemId: i.itemId, nome: i.nome, apresentacao: i.apresentacao, qtd: q, controlado: c!.controlado, custo: c!.custoUnitario, alternativo: destino.alternativo },
    ]);
  }
  let pedidos = 0;
  let itens = 0;
  const grupos: { pedidoId: string; numero: number; fornecedorId: string; fornecedor: string; itensNovos: number; viaAlternativo: string[]; avisos: Aviso[] }[] = [];
  for (const [fornecedorId, lista] of porFornecedor) {
    let [rasc] = await db
      .select()
      .from(pedidosCompra)
      .where(and(eq(pedidosCompra.fornecedorId, fornecedorId), eq(pedidosCompra.status, "rascunho")))
      .limit(1);
    if (!rasc) {
      [rasc] = await db.insert(pedidosCompra).values({ fornecedorId, criadoPor: u.id }).returning();
      pedidos++;
    }
    const ja = new Set((await db.select({ itemId: pedidoItens.itemId }).from(pedidoItens).where(eq(pedidoItens.pedidoId, rasc!.id))).map((x) => x.itemId));
    let novos = 0;
    for (const i of lista) {
      if (ja.has(i.itemId)) continue;
      await db.insert(pedidoItens).values({
        pedidoId: rasc!.id,
        itemId: i.itemId,
        nome: i.nome,
        apresentacao: i.apresentacao,
        quantidadeSugerida: String(i.qtd),
        quantidade: String(i.qtd),
        custoUnitario: i.custo,
        controlado: i.controlado,
      });
      itens++;
      novos++;
    }
    // Avisos sobre o rascunho inteiro (o que já estava + o que entrou agora).
    const todos = await db.select().from(pedidoItens).where(eq(pedidoItens.pedidoId, rasc!.id));
    const f = fMap.get(fornecedorId) ?? null;
    grupos.push({
      pedidoId: rasc!.id,
      numero: rasc!.numero,
      fornecedorId,
      fornecedor: f?.nome ?? "",
      itensNovos: novos,
      viaAlternativo: lista.filter((i) => i.alternativo).map((i) => i.nome),
      avisos: avisosDoPedido(paraAviso(f), todos.map((t) => ({ quantidade: Number(t.quantidade), custoUnitario: numero(t.custoUnitario), controlado: t.controlado })), atrasoParaAviso(hist.get(fornecedorId))),
    });
  }
  await auditar(db, quem(u), "compras.sugeridos", { entidade: "pedidos_compra", dados: { pedidos, itens, semFornecedor: semFornecedorDetalhe.length } });
  return { pedidos, itens, semFornecedor: semFornecedorDetalhe.map((x) => x.nome), semFornecedorDetalhe, grupos };
}

async function carregar(db: Db, id: string) {
  const [p] = await db.select().from(pedidosCompra).where(eq(pedidosCompra.id, id));
  if (!p) throw new ErroEstoque(404, "Pedido não encontrado.");
  return p;
}

export async function novoPedido(db: Db, u: Usuario, fornecedorId: string | null) {
  const b = bloqueioDoFornecedor(await fornecedorDe(db, fornecedorId), "criar o pedido");
  if (b) throw new ErroEstoque(409, b);
  const [p] = await db.insert(pedidosCompra).values({ fornecedorId, criadoPor: u.id }).returning();
  return p!;
}

/** Itens do rascunho: incluir, mudar quantidade, tirar. */
export async function editarItens(db: Db, u: Usuario, pedidoId: string, mud: { itemId: number; quantidade: number }[]) {
  const p = await carregar(db, pedidoId);
  if (p.status !== "rascunho") throw new ErroEstoque(409, "Só dá para mudar itens no rascunho (devolva para ajustar).");
  for (const m of mud) {
    const [atual] = await db.select().from(pedidoItens).where(and(eq(pedidoItens.pedidoId, pedidoId), eq(pedidoItens.itemId, m.itemId)));
    if (m.quantidade <= 0) {
      if (atual) await db.delete(pedidoItens).where(eq(pedidoItens.id, atual.id));
    } else if (atual) await db.update(pedidoItens).set({ quantidade: String(m.quantidade) }).where(eq(pedidoItens.id, atual.id));
    else {
      const [c] = await db.select().from(estoqueItens).where(eq(estoqueItens.itemId, m.itemId));
      if (!c) throw new ErroEstoque(404, "Item não encontrado no estoque.");
      await db.insert(pedidoItens).values({ pedidoId, itemId: c.itemId, nome: c.nome, apresentacao: c.apresentacao, quantidade: String(m.quantidade), custoUnitario: c.custoUnitario, controlado: c.controlado });
    }
  }
  await db.update(pedidosCompra).set({ atualizadoEm: new Date() }).where(eq(pedidosCompra.id, pedidoId));
  await auditar(db, quem(u), "compras.itens", { entidade: "pedido", entidadeId: p.numero, dados: { mudancas: mud.length } });
}

export async function alterarPedido(db: Db, u: Usuario, pedidoId: string, d: { fornecedorId?: string | null; observacao?: string | null; receita?: { nome: string; tipo: string; base64: string } | null }) {
  const p = await carregar(db, pedidoId);
  const aberto = ["rascunho", "aguarda_aprovacao"].includes(p.status);
  if (!aberto && d.fornecedorId !== undefined) throw new ErroEstoque(409, "Pedido já aprovado: não muda de fornecedor.");
  // A receita é o que a direção viu ao aprovar: depois disso não troca.
  if (!aberto && d.receita !== undefined) throw new ErroEstoque(409, "Pedido já aprovado: a receita não muda.");
  if (d.fornecedorId) {
    const b = bloqueioDoFornecedor(await fornecedorDe(db, d.fornecedorId), "trocar");
    if (b) throw new ErroEstoque(409, b);
  }
  const set: Partial<typeof pedidosCompra.$inferInsert> = { atualizadoEm: new Date() };
  if (d.fornecedorId !== undefined) set.fornecedorId = d.fornecedorId;
  if (d.observacao !== undefined) set.observacao = d.observacao?.slice(0, 500) ?? null;
  if (d.receita !== undefined) Object.assign(set, d.receita ? { receitaNome: d.receita.nome.slice(0, 200), receitaTipo: d.receita.tipo, receita: d.receita.base64 } : { receitaNome: null, receitaTipo: null, receita: null });
  await db.update(pedidosCompra).set(set).where(eq(pedidosCompra.id, pedidoId));
  await auditar(db, quem(u), d.receita ? "compras.receita_anexada" : "compras.pedido_alterado", { entidade: "pedido", entidadeId: p.numero });
}

/** Item controlado sem receita anexada ou fornecedor bloqueado impedem a aprovação (puro). */
export function bloqueioDeAprovacao(
  p: { fornecedorId: string | null; receita: string | null },
  itens: { controlado: boolean; quantidade: number }[],
  fornecedor?: { nome: string; bloqueado: boolean; motivoBloqueio?: string | null } | null,
): string | null {
  if (!itens.length) return "Pedido sem itens.";
  if (!p.fornecedorId) return "Escolha o fornecedor.";
  const bloq = bloqueioDoFornecedor(fornecedor);
  if (bloq) return bloq;
  if (itens.some((i) => i.controlado) && !p.receita) return "Item controlado: anexe a receita ou a notificação antes de aprovar.";
  return null;
}

export async function mudarStatus(
  db: Db,
  u: Usuario,
  pedidoId: string,
  acao: "pedir_aprovacao" | "aprovar" | "devolver" | "enviado" | "cancelar",
  d: { motivo?: string | null; como?: string | null; podeAprovar: boolean },
) {
  const p = await carregar(db, pedidoId);
  const itens = await db.select().from(pedidoItens).where(eq(pedidoItens.pedidoId, pedidoId));
  const f = ["pedir_aprovacao", "aprovar", "enviado"].includes(acao) ? await fornecedorDe(db, p.fornecedorId) : null;
  const agora = new Date();
  const set: Partial<typeof pedidosCompra.$inferInsert> = { atualizadoEm: agora };
  const exige = (st: string[]) => {
    if (!st.includes(p.status)) throw new ErroEstoque(409, `Pedido está "${p.status}".`);
  };
  if (acao === "pedir_aprovacao") {
    exige(["rascunho"]);
    const b = bloqueioDeAprovacao(p, itens.map((i) => ({ controlado: i.controlado, quantidade: Number(i.quantidade) })), f);
    if (b && !b.startsWith("Item controlado")) throw new ErroEstoque(409, b);
    Object.assign(set, { status: "aguarda_aprovacao", enviadoParaAprovacaoEm: agora, motivoDevolucao: null });
  }
  if (acao === "aprovar") {
    if (!d.podeAprovar) throw new ErroEstoque(403, "Só a direção aprova pedido de compra.");
    exige(["aguarda_aprovacao", "rascunho"]);
    const b = bloqueioDeAprovacao(p, itens.map((i) => ({ controlado: i.controlado, quantidade: Number(i.quantidade) })), f);
    if (b) throw new ErroEstoque(409, b);
    Object.assign(set, { status: "aprovado", aprovadoPor: u.id, aprovadoEm: agora });
  }
  if (acao === "devolver") {
    if (!d.podeAprovar) throw new ErroEstoque(403, "Só a direção devolve pedido.");
    exige(["aguarda_aprovacao"]);
    Object.assign(set, { status: "rascunho", motivoDevolucao: d.motivo?.slice(0, 300) ?? "devolvido para ajuste" });
  }
  if (acao === "enviado") {
    exige(["aprovado"]);
    const bloq = bloqueioDoFornecedor(f, "enviar", p.status);
    if (bloq) throw new ErroEstoque(409, bloq);
    const padrao = await lerRegra(db, "estoque.prazo_padrao_dias");
    // Saldo de cada item no envio: a subida depois disso mostra a entrega no MedX.
    // Previsão: o maior prazo entre os itens (item → fornecedor → padrão), no próximo dia em que o fornecedor entrega.
    let prazo = itens.length ? 0 : prazoDoItem(null, f, padrao);
    for (const i of itens) {
      const [c] = await db.select({ saldo: estoqueItens.saldo, prazoEntregaDias: estoqueItens.prazoEntregaDias }).from(estoqueItens).where(eq(estoqueItens.itemId, i.itemId));
      prazo = Math.max(prazo, prazoDoItem(c, f, padrao));
      await db.update(pedidoItens).set({ saldoNoEnvio: c?.saldo ?? null }).where(eq(pedidoItens.id, i.id));
    }
    const como = d.como ?? f?.canalPedido ?? "whatsapp";
    Object.assign(set, { status: "enviado", enviadoEm: agora, enviadoPor: u.id, enviadoComo: como, previsaoEntrega: previsaoDeEntrega(diaNaClinica(agora), prazo, f?.diasEntrega) });
  }
  if (acao === "cancelar") {
    exige(ABERTOS);
    if (!["rascunho", "aguarda_aprovacao"].includes(p.status) && !d.podeAprovar) throw new ErroEstoque(403, "Pedido já aprovado: só a direção cancela.");
    Object.assign(set, { status: "cancelado", canceladoMotivo: d.motivo?.slice(0, 300) ?? null });
  }
  await db.update(pedidosCompra).set(set).where(eq(pedidosCompra.id, pedidoId));
  await auditar(db, quem(u), `compras.${acao}`, { entidade: "pedido", entidadeId: p.numero, dados: { motivo: d.motivo ?? null } });
}

/**
 * Move um item do rascunho (ou do que aguarda aprovação) para o rascunho de outro fornecedor — troca por
 * promoção ou falta. O destino precisa estar ativo e não bloqueado; se ele já tem o item, as quantidades somam.
 */
export async function moverItem(db: Db, u: Usuario, pedidoId: string, itemId: number, fornecedorId: string, podeAprovar: boolean) {
  const p = await carregar(db, pedidoId);
  if (!["rascunho", "aguarda_aprovacao"].includes(p.status)) throw new ErroEstoque(409, "Só dá para mover item de pedido em rascunho ou aguardando aprovação.");
  // O que aguarda aprovação está com a direção: só ela mexe nos itens.
  if (p.status === "aguarda_aprovacao" && !podeAprovar) throw new ErroEstoque(403, "Este pedido está aguardando a aprovação da direção: só a direção move os itens. Peça para devolver ao rascunho.");
  if (p.fornecedorId === fornecedorId) throw new ErroEstoque(409, "O item já está com esse fornecedor.");
  const f = await fornecedorDe(db, fornecedorId);
  if (!f) throw new ErroEstoque(404, "Fornecedor não encontrado.");
  const b = bloqueioDoFornecedor(f, "mover o item");
  if (b) throw new ErroEstoque(409, b);
  if (!fornecedorUsavel(f)) throw new ErroEstoque(409, `O fornecedor "${f.nome}" está inativo.`);
  const [item] = await db.select().from(pedidoItens).where(and(eq(pedidoItens.pedidoId, pedidoId), eq(pedidoItens.itemId, itemId)));
  if (!item) throw new ErroEstoque(404, "Item não está neste pedido.");
  let [destino] = await db.select().from(pedidosCompra).where(and(eq(pedidosCompra.fornecedorId, fornecedorId), eq(pedidosCompra.status, "rascunho"))).limit(1);
  if (!destino) [destino] = await db.insert(pedidosCompra).values({ fornecedorId, criadoPor: u.id }).returning();
  const [ja] = await db.select().from(pedidoItens).where(and(eq(pedidoItens.pedidoId, destino!.id), eq(pedidoItens.itemId, itemId)));
  if (ja) {
    await db.update(pedidoItens).set({ quantidade: String(Number(ja.quantidade) + Number(item.quantidade)) }).where(eq(pedidoItens.id, ja.id));
    await db.delete(pedidoItens).where(eq(pedidoItens.id, item.id));
  } else await db.update(pedidoItens).set({ pedidoId: destino!.id }).where(eq(pedidoItens.id, item.id));
  await db.update(pedidosCompra).set({ atualizadoEm: new Date() }).where(inArray(pedidosCompra.id, [pedidoId, destino!.id]));
  await auditar(db, quem(u), "compras.item_movido", { entidade: "pedido", entidadeId: p.numero, dados: { itemId, nome: item.nome, para: destino!.numero, fornecedor: f.nome } });
  return { pedidoId: destino!.id, numero: destino!.numero };
}

// ───────────── ocorrências por fornecedor ─────────────

export async function registrarOcorrencia(db: Db, u: Usuario, fornecedorId: string, d: { tipo: TipoOcorrencia; descricao?: string | null; pedidoId?: string | null }) {
  if (!TIPOS_OCORRENCIA.includes(d.tipo)) throw new ErroEstoque(400, "Tipo de ocorrência inválido.");
  const f = await fornecedorDe(db, fornecedorId);
  if (!f) throw new ErroEstoque(404, "Fornecedor não encontrado.");
  if (d.pedidoId) {
    const p = await carregar(db, d.pedidoId);
    if (p.fornecedorId !== fornecedorId) throw new ErroEstoque(409, "Esse pedido é de outro fornecedor.");
  }
  const [o] = await db
    .insert(fornecedorOcorrencias)
    .values({ fornecedorId, pedidoId: d.pedidoId ?? null, tipo: d.tipo, descricao: d.descricao?.trim().slice(0, 500) || null, automatica: false, registradaPor: u.id })
    .returning();
  await auditar(db, quem(u), "fornecedor.ocorrencia", { entidade: "fornecedor", entidadeId: fornecedorId, dados: { tipo: d.tipo, pedidoId: d.pedidoId ?? null } });
  return o!;
}

export async function listarOcorrencias(db: Db, fornecedorId: string) {
  const r = await db
    .select({ o: fornecedorOcorrencias, registradaPorNome: usuarios.nome, pedidoNumero: pedidosCompra.numero })
    .from(fornecedorOcorrencias)
    .leftJoin(usuarios, eq(usuarios.id, fornecedorOcorrencias.registradaPor))
    .leftJoin(pedidosCompra, eq(pedidosCompra.id, fornecedorOcorrencias.pedidoId))
    .where(eq(fornecedorOcorrencias.fornecedorId, fornecedorId))
    .orderBy(desc(fornecedorOcorrencias.em))
    .limit(200);
  return r.map(({ o, registradaPorNome, pedidoNumero }) => ({ ...o, registradaPorNome, pedidoNumero }));
}

/** Só a manual sai (a automática é o histórico da entrega). */
export async function apagarOcorrencia(db: Db, u: Usuario, fornecedorId: string, id: string) {
  const [o] = await db.select().from(fornecedorOcorrencias).where(eq(fornecedorOcorrencias.id, id));
  if (!o || o.fornecedorId !== fornecedorId) throw new ErroEstoque(404, "Ocorrência não encontrada.");
  if (o.automatica) throw new ErroEstoque(409, "Ocorrência automática (da entrega) não pode ser apagada.");
  await db.delete(fornecedorOcorrencias).where(eq(fornecedorOcorrencias.id, id));
  await auditar(db, quem(u), "fornecedor.ocorrencia_apagada", { entidade: "fornecedor", entidadeId: o.fornecedorId, dados: { tipo: o.tipo } });
}

/** E3 · recebimento (total ou parcial). */
export async function receber(db: Db, u: Usuario, pedidoId: string, recebidos: { itemId: number; quantidade: number }[]) {
  const p = await carregar(db, pedidoId);
  if (!["enviado", "parcial"].includes(p.status)) throw new ErroEstoque(409, "Esse pedido não está a caminho.");
  for (const r of recebidos) await db.update(pedidoItens).set({ recebido: String(Math.max(0, r.quantidade)) }).where(and(eq(pedidoItens.pedidoId, pedidoId), eq(pedidoItens.itemId, r.itemId)));
  const itens = await db.select().from(pedidoItens).where(eq(pedidoItens.pedidoId, pedidoId));
  const completo = itens.every((i) => Number(i.recebido) >= Number(i.quantidade));
  await db
    .update(pedidosCompra)
    .set({ status: completo ? "entregue" : "parcial", ...(completo ? { entregueEm: new Date() } : {}), atualizadoEm: new Date() })
    .where(eq(pedidosCompra.id, pedidoId));
  // Ocorrências automáticas do fornecedor: atraso (previsão vencida) e entrega parcial, uma de cada por pedido.
  const novas = await ocorrenciasDaEntrega(db, p, completo);
  await auditar(db, quem(u), "compras.recebido", { entidade: "pedido", entidadeId: p.numero, dados: { completo, ...(novas.length ? { ocorrencias: novas } : {}) } });
  return { completo, ocorrencias: novas };
}

async function ocorrenciasDaEntrega(db: Db, p: { id: string; fornecedorId: string | null; previsaoEntrega: string | null }, completo: boolean, agora = new Date()) {
  if (!p.fornecedorId) return [];
  const existentes = await db
    .select({ tipo: fornecedorOcorrencias.tipo })
    .from(fornecedorOcorrencias)
    .where(and(eq(fornecedorOcorrencias.pedidoId, p.id), eq(fornecedorOcorrencias.automatica, true)));
  const novas = ocorrenciasAutomaticas({ previsao: p.previsaoEntrega, hoje: diaNaClinica(agora), completo, existentes: existentes.map((e) => e.tipo) });
  for (const o of novas) await db.insert(fornecedorOcorrencias).values({ fornecedorId: p.fornecedorId, pedidoId: p.id, tipo: o.tipo, descricao: o.descricao, automatica: true }).onConflictDoNothing();
  return novas.map((o) => o.tipo);
}

// ───────────── tela ─────────────

export async function painelCompras(db: Db, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const [pedidos, itens, forn, cadastro, entradas] = await Promise.all([
    db
      .select({ p: pedidosCompra, criador: usuarios.nome })
      .from(pedidosCompra)
      .leftJoin(usuarios, eq(usuarios.id, pedidosCompra.criadoPor))
      .where(sql`${pedidosCompra.status} in ${ABERTOS} or ${pedidosCompra.atualizadoEm} > now() - interval '45 days'`)
      .orderBy(desc(pedidosCompra.numero))
      .limit(200),
    db.select().from(pedidoItens),
    listarFornecedores(db),
    db.select({ itemId: estoqueItens.itemId, nome: estoqueItens.nome, apresentacao: estoqueItens.apresentacao, saldo: estoqueItens.saldo, fornecedorId: estoqueItens.fornecedorId, fornecedorAlternativoId: estoqueItens.fornecedorAlternativoId, controlado: estoqueItens.controlado, custoUnitario: estoqueItens.custoUnitario }).from(estoqueItens).where(eq(estoqueItens.oculto, false)).orderBy(asc(estoqueItens.nome)),
    // Maior saldo lido depois do envio de cada pedido, por item.
    db.execute<{ pedido_id: string; item_id: number; maior: string }>(sql`
      select i.pedido_id, i.item_id, max(s.saldo) as maior
      from pedido_itens i join pedidos_compra p on p.id = i.pedido_id
      join estoque_saldos s on s.item_id = i.item_id and s.dia >= (p.enviado_em at time zone 'America/Sao_Paulo')::date
      where p.status in ('enviado','parcial') group by i.pedido_id, i.item_id`),
  ]);
  const maior = new Map(entradas.map((e) => [`${e.pedido_id}:${e.item_id}`, Number(e.maior)]));
  const fMap = new Map(forn.map((f) => [f.id, f]));
  const lista = pedidos.map(({ p, criador }) => {
    const its = itens
      .filter((i) => i.pedidoId === p.id)
      .map((i) => {
        const m = maior.get(`${p.id}:${i.itemId}`);
        const entrada = m != null && i.saldoNoEnvio != null ? Math.max(0, m - Number(i.saldoNoEnvio)) : null;
        return { ...i, quantidade: Number(i.quantidade), quantidadeSugerida: i.quantidadeSugerida == null ? null : Number(i.quantidadeSugerida), recebido: Number(i.recebido), custoUnitario: i.custoUnitario == null ? null : Number(i.custoUnitario), entradaNoMedx: entrada };
      });
    const f = p.fornecedorId ? fMap.get(p.fornecedorId) : undefined;
    const { receita: _r, ...semArquivo } = p;
    return {
      ...semArquivo,
      temReceita: !!p.receita,
      criador,
      fornecedor: f
        ? { id: f.id, nome: f.nome, telefone: f.telefone, email: f.email, prazoEntregaDias: f.prazoEntregaDias, canalPedido: f.canalPedido, bloqueado: f.bloqueado, motivoBloqueio: f.motivoBloqueio, receitaNoPedido: f.receitaNoPedido, pedidoMinimo: f.pedidoMinimo, diasEntrega: f.diasEntrega }
        : null,
      itens: its,
      total: its.every((i) => i.custoUnitario != null) ? its.reduce((s, i) => s + i.quantidade * (i.custoUnitario ?? 0), 0) : null,
      atrasado: ["enviado", "parcial"].includes(p.status) && !!p.previsaoEntrega && p.previsaoEntrega < hoje,
      bloqueio: ["rascunho", "aguarda_aprovacao"].includes(p.status) ? bloqueioDeAprovacao(p, its, f) : null,
      avisos: ["rascunho", "aguarda_aprovacao", "aprovado"].includes(p.status) ? avisosDoPedido(paraAviso(f ?? null), its, atrasoParaAviso(f?.historico), p.status) : [],
      texto: textoDoPedido(p, its, f ? { nome: f.nome, contato: f.contato, receitaNoPedido: f.receitaNoPedido } : null),
    };
  });
  const conta = (st: string[]) => lista.filter((p) => st.includes(p.status)).length;
  return {
    resumo: {
      rascunhos: conta(["rascunho"]),
      aguardandoAprovacao: conta(["aguarda_aprovacao"]),
      paraEnviar: conta(["aprovado"]),
      aCaminho: conta(["enviado", "parcial"]),
      atrasados: lista.filter((p) => p.atrasado).length,
    },
    pedidos: lista,
    fornecedores: forn,
    itens: cadastro.map((c) => ({ ...c, saldo: Number(c.saldo), custoUnitario: c.custoUnitario == null ? null : Number(c.custoUnitario) })),
  };
}

export async function receitaDoPedido(db: Db, pedidoId: string) {
  const p = await carregar(db, pedidoId);
  if (!p.receita) throw new ErroEstoque(404, "Sem receita anexada.");
  return { nome: p.receitaNome ?? "receita", tipo: p.receitaTipo ?? "application/octet-stream", arquivo: Buffer.from(p.receita, "base64") };
}

export async function pedidosParaAprovar(db: Db) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(pedidosCompra).where(inArray(pedidosCompra.status, ["aguarda_aprovacao"]));
  return r?.n ?? 0;
}
