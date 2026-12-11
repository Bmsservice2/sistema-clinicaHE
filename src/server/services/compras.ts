import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { estoqueItens, fornecedores, pedidoItens, pedidosCompra, usuarios, type Usuario } from "../db/schema.js";
import { diaNaClinica } from "../lib/datas.js";
import { ErroEstoque, painelEstoque } from "./estoque.js";
import { lerRegra } from "./regras.js";

/**
 * E2 · Pedido de compra: o painel sugere o pedido pelo consumo (por fornecedor), a equipe
 * ajusta e manda para a aprovação da Dra. Renata; item controlado só é aprovado com a
 * receita/notificação anexada.
 * E3 · Envio ao fornecedor (texto pronto para WhatsApp ou e-mail) e acompanhamento da
 * entrega: previsão pelo prazo do fornecedor, atraso, recebimento e a entrada percebida no
 * saldo do MedX.
 */

const DIA = 86400_000;
const ABERTOS = ["rascunho", "aguarda_aprovacao", "aprovado", "enviado", "parcial"];
const quem = (u: Usuario) => ({ tipo: "usuario" as const, usuarioId: u.id });

/** Quanto pedir (pura): cobrir o mínimo + N dias de consumo, descontando saldo e o que já está pedido. */
export function quantidadeSugerida(a: { saldo: number; minimoMedx: number | null; minimoSugerido: number | null; consumoDia: number | null; emPedido: number; diasCobertura: number }) {
  const minimo = a.minimoSugerido ?? a.minimoMedx ?? 0;
  const alvo = a.consumoDia && a.consumoDia > 0 ? minimo + a.consumoDia * a.diasCobertura : Math.max(minimo * 2, minimo + 1);
  return Math.max(0, Math.ceil(alvo - a.saldo - a.emPedido));
}

/** Texto do pedido para o fornecedor (puro). */
export function textoDoPedido(p: { numero: number; observacao: string | null }, itens: { nome: string; apresentacao: string | null; quantidade: number }[], fornecedor: { nome: string; contato: string | null } | null) {
  const linhas = itens.map((i) => `• ${i.quantidade.toLocaleString("pt-BR")} × ${i.nome}${i.apresentacao ? ` (${i.apresentacao})` : ""}`);
  return [
    `Olá${fornecedor?.contato ? `, ${fornecedor.contato}` : ""}! Aqui é da Clínica HE Performance.`,
    `Gostaríamos de fazer o pedido nº ${p.numero}:`,
    ...linhas,
    p.observacao ? `Obs.: ${p.observacao}` : null,
    "Pode nos confirmar a disponibilidade, o valor e a previsão de entrega? Obrigado!",
  ]
    .filter(Boolean)
    .join("\n");
}

// ───────────── fornecedores e cadastro do item ─────────────

export async function salvarFornecedor(db: Db, u: Usuario, d: { id?: string | null; nome: string; contato?: string | null; telefone?: string | null; email?: string | null; prazoEntregaDias?: number | null; observacao?: string | null; ativo?: boolean }) {
  const valores = {
    nome: d.nome.trim(),
    contato: d.contato?.trim() || null,
    telefone: d.telefone ? d.telefone.replace(/\D/g, "") || null : null,
    email: d.email?.trim() || null,
    prazoEntregaDias: d.prazoEntregaDias ?? null,
    observacao: d.observacao?.trim() || null,
    ativo: d.ativo ?? true,
    atualizadoEm: new Date(),
  };
  const [f] = d.id
    ? await db.update(fornecedores).set(valores).where(eq(fornecedores.id, d.id)).returning()
    : await db.insert(fornecedores).values(valores).returning();
  if (!f) throw new ErroEstoque(404, "Fornecedor não encontrado.");
  await auditar(db, quem(u), d.id ? "fornecedor.alterado" : "fornecedor.criado", { entidade: "fornecedor", entidadeId: f.id });
  return f;
}

export const listarFornecedores = (db: Db) => db.select().from(fornecedores).orderBy(desc(fornecedores.ativo), asc(fornecedores.nome));

export async function configurarItem(db: Db, u: Usuario, itemId: number, d: { fornecedorId?: string | null; controlado?: boolean; custoUnitario?: number | null }) {
  const set: Partial<typeof estoqueItens.$inferInsert> = { atualizadoEm: new Date() };
  if (d.fornecedorId !== undefined) set.fornecedorId = d.fornecedorId;
  if (d.controlado !== undefined) set.controlado = d.controlado;
  if (d.custoUnitario !== undefined) set.custoUnitario = d.custoUnitario == null ? null : d.custoUnitario.toFixed(2);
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
  const [painel, dias, emPedido, cadastro] = await Promise.all([
    painelEstoque(db),
    lerRegra(db, "estoque.dias_cobertura_pedido"),
    emPedidoPorItem(db),
    db.select().from(estoqueItens),
  ]);
  const cad = new Map(cadastro.map((c) => [c.itemId, c]));
  const porFornecedor = new Map<string, { itemId: number; nome: string; apresentacao: string | null; qtd: number; controlado: boolean; custo: string | null }[]>();
  const semFornecedor: string[] = [];
  for (const i of painel.itens) {
    if (!["zerado", "abaixo", "repor"].includes(i.situacao)) continue;
    const q = quantidadeSugerida({ ...i, emPedido: emPedido.get(i.itemId) ?? 0, diasCobertura: dias });
    if (q <= 0) continue;
    const c = cad.get(i.itemId);
    if (!c?.fornecedorId) {
      semFornecedor.push(i.nome);
      continue;
    }
    porFornecedor.set(c.fornecedorId, [
      ...(porFornecedor.get(c.fornecedorId) ?? []),
      { itemId: i.itemId, nome: i.nome, apresentacao: i.apresentacao, qtd: q, controlado: c.controlado, custo: c.custoUnitario },
    ]);
  }
  let pedidos = 0;
  let itens = 0;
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
    }
  }
  await auditar(db, quem(u), "compras.sugeridos", { entidade: "pedidos_compra", dados: { pedidos, itens, semFornecedor: semFornecedor.length } });
  return { pedidos, itens, semFornecedor };
}

async function carregar(db: Db, id: string) {
  const [p] = await db.select().from(pedidosCompra).where(eq(pedidosCompra.id, id));
  if (!p) throw new ErroEstoque(404, "Pedido não encontrado.");
  return p;
}

export async function novoPedido(db: Db, u: Usuario, fornecedorId: string | null) {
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
  const set: Partial<typeof pedidosCompra.$inferInsert> = { atualizadoEm: new Date() };
  if (d.fornecedorId !== undefined) set.fornecedorId = d.fornecedorId;
  if (d.observacao !== undefined) set.observacao = d.observacao?.slice(0, 500) ?? null;
  if (d.receita !== undefined) Object.assign(set, d.receita ? { receitaNome: d.receita.nome.slice(0, 200), receitaTipo: d.receita.tipo, receita: d.receita.base64 } : { receitaNome: null, receitaTipo: null, receita: null });
  await db.update(pedidosCompra).set(set).where(eq(pedidosCompra.id, pedidoId));
  await auditar(db, quem(u), d.receita ? "compras.receita_anexada" : "compras.pedido_alterado", { entidade: "pedido", entidadeId: p.numero });
}

/** Item controlado sem receita anexada bloqueia a aprovação (puro). */
export function bloqueioDeAprovacao(p: { fornecedorId: string | null; receita: string | null }, itens: { controlado: boolean; quantidade: number }[]): string | null {
  if (!itens.length) return "Pedido sem itens.";
  if (!p.fornecedorId) return "Escolha o fornecedor.";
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
  const agora = new Date();
  const set: Partial<typeof pedidosCompra.$inferInsert> = { atualizadoEm: agora };
  const exige = (st: string[]) => {
    if (!st.includes(p.status)) throw new ErroEstoque(409, `Pedido está "${p.status}".`);
  };
  if (acao === "pedir_aprovacao") {
    exige(["rascunho"]);
    const b = bloqueioDeAprovacao(p, itens.map((i) => ({ controlado: i.controlado, quantidade: Number(i.quantidade) })));
    if (b && !b.startsWith("Item controlado")) throw new ErroEstoque(409, b);
    Object.assign(set, { status: "aguarda_aprovacao", enviadoParaAprovacaoEm: agora, motivoDevolucao: null });
  }
  if (acao === "aprovar") {
    if (!d.podeAprovar) throw new ErroEstoque(403, "Só a direção aprova pedido de compra.");
    exige(["aguarda_aprovacao", "rascunho"]);
    const b = bloqueioDeAprovacao(p, itens.map((i) => ({ controlado: i.controlado, quantidade: Number(i.quantidade) })));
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
    const [f] = p.fornecedorId ? await db.select().from(fornecedores).where(eq(fornecedores.id, p.fornecedorId)) : [];
    const prazo = f?.prazoEntregaDias ?? (await lerRegra(db, "estoque.prazo_padrao_dias"));
    Object.assign(set, { status: "enviado", enviadoEm: agora, enviadoPor: u.id, enviadoComo: d.como ?? "whatsapp", previsaoEntrega: diaNaClinica(new Date(agora.getTime() + prazo * DIA)) });
    // Saldo de cada item no envio: a subida depois disso mostra a entrega no MedX.
    for (const i of itens) {
      const [c] = await db.select({ saldo: estoqueItens.saldo }).from(estoqueItens).where(eq(estoqueItens.itemId, i.itemId));
      await db.update(pedidoItens).set({ saldoNoEnvio: c?.saldo ?? null }).where(eq(pedidoItens.id, i.id));
    }
  }
  if (acao === "cancelar") {
    exige(ABERTOS);
    if (!["rascunho", "aguarda_aprovacao"].includes(p.status) && !d.podeAprovar) throw new ErroEstoque(403, "Pedido já aprovado: só a direção cancela.");
    Object.assign(set, { status: "cancelado", canceladoMotivo: d.motivo?.slice(0, 300) ?? null });
  }
  await db.update(pedidosCompra).set(set).where(eq(pedidosCompra.id, pedidoId));
  await auditar(db, quem(u), `compras.${acao}`, { entidade: "pedido", entidadeId: p.numero, dados: { motivo: d.motivo ?? null } });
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
  await auditar(db, quem(u), "compras.recebido", { entidade: "pedido", entidadeId: p.numero, dados: { completo } });
  return { completo };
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
    db.select({ itemId: estoqueItens.itemId, nome: estoqueItens.nome, apresentacao: estoqueItens.apresentacao, saldo: estoqueItens.saldo, fornecedorId: estoqueItens.fornecedorId, controlado: estoqueItens.controlado, custoUnitario: estoqueItens.custoUnitario }).from(estoqueItens).where(eq(estoqueItens.oculto, false)).orderBy(asc(estoqueItens.nome)),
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
      fornecedor: f ? { id: f.id, nome: f.nome, telefone: f.telefone, email: f.email, prazoEntregaDias: f.prazoEntregaDias } : null,
      itens: its,
      total: its.every((i) => i.custoUnitario != null) ? its.reduce((s, i) => s + i.quantidade * (i.custoUnitario ?? 0), 0) : null,
      atrasado: ["enviado", "parcial"].includes(p.status) && !!p.previsaoEntrega && p.previsaoEntrega < hoje,
      bloqueio: ["rascunho", "aguarda_aprovacao"].includes(p.status) ? bloqueioDeAprovacao(p, its) : null,
      texto: textoDoPedido(p, its, f ? { nome: f.nome, contato: f.contato } : null),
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
