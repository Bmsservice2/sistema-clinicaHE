/**
 * Exceções por fornecedor (23/12) — regras puras, sem banco.
 * Pesquisa no OneDrive: quem compra é a Dra. Renata; o prazo varia por fornecedor e por item (1 a 20 dias);
 * ela troca de fornecedor por promoção ou falta; há fornecedores descartados por qualidade; item controlado
 * exige a receita na quantidade exata.
 */

export const TIPOS_OCORRENCIA = ["atraso", "entrega_parcial", "item_errado", "validade_curta", "falta_produto", "outro"] as const;
export type TipoOcorrencia = (typeof TIPOS_OCORRENCIA)[number];
export const CANAIS_PEDIDO = ["whatsapp", "email", "telefone", "outro"] as const;

/** Janela do histórico do fornecedor (ocorrências e atraso médio). */
export const JANELA_HISTORICO_DIAS = 180;

const DIA = 86400_000;

/** Prazo de entrega usado para o item: o do item → o do fornecedor → o padrão da regra. */
export function prazoDoItem(item: { prazoEntregaDias: number | null } | null | undefined, fornecedor: { prazoEntregaDias: number | null } | null | undefined, padrao: number) {
  return item?.prazoEntregaDias ?? fornecedor?.prazoEntregaDias ?? padrao;
}

/** De onde veio o prazo usado: do item, do fornecedor ou da regra padrão. */
export function origemDoPrazo(item: { prazoEntregaDias: number | null } | null | undefined, fornecedor: { prazoEntregaDias: number | null } | null | undefined): "item" | "fornecedor" | "padrao" {
  return item?.prazoEntregaDias != null ? "item" : fornecedor?.prazoEntregaDias != null ? "fornecedor" : "padrao";
}

/** Soma dias a uma data "AAAA-MM-DD" (calendário, sem fuso). */
export function somarDias(dia: string, dias: number) {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA).toISOString().slice(0, 10);
}

/** Dias entre duas datas "AAAA-MM-DD" (b − a). */
export function diasEntre(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DIA);
}

/**
 * Previsão de entrega: hoje + prazo; se o fornecedor só entrega em certos dias da semana (0 = domingo … 6 = sábado),
 * pula para o próximo desses dias. Vazio/nulo = qualquer dia.
 */
export function previsaoDeEntrega(hoje: string, prazo: number, diasEntrega: number[] | null | undefined) {
  let d = somarDias(hoje, Math.max(0, prazo));
  const dias = new Set((diasEntrega ?? []).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6));
  if (!dias.size) return d;
  for (let i = 0; i < 7 && !dias.has(new Date(`${d}T00:00:00Z`).getUTCDay()); i++) d = somarDias(d, 1);
  return d;
}

export type FornecedorUso = { id: string; nome: string; ativo: boolean; bloqueado: boolean; motivoBloqueio?: string | null };

/** Fornecedor que pode receber pedido: ativo e não bloqueado. */
export const fornecedorUsavel = (f: FornecedorUso | null | undefined): boolean => !!f && f.ativo && !f.bloqueado;

/**
 * Para qual fornecedor vai o item no pedido sugerido: o principal; se ele estiver bloqueado (ou inativo), o
 * alternativo (ativo e não bloqueado). Sem saída → motivo para a lista "sem fornecedor".
 */
export function escolherFornecedor(item: { fornecedorId: string | null; fornecedorAlternativoId?: string | null }, fornecedores: Map<string, FornecedorUso>): { fornecedorId: string; alternativo: boolean } | { motivo: string } {
  if (!item.fornecedorId) return { motivo: "sem fornecedor cadastrado" };
  const principal = fornecedores.get(item.fornecedorId);
  if (principal && fornecedorUsavel(principal)) return { fornecedorId: principal.id, alternativo: false };
  const alt = item.fornecedorAlternativoId ? fornecedores.get(item.fornecedorAlternativoId) : undefined;
  if (alt && fornecedorUsavel(alt) && alt.id !== item.fornecedorId) return { fornecedorId: alt.id, alternativo: true };
  if (!principal) return { motivo: "sem fornecedor cadastrado" };
  return { motivo: principal.bloqueado ? "fornecedor bloqueado" : "fornecedor inativo" };
}

/**
 * Atraso médio (em dias) das entregas que chegaram depois da previsão. `entregas` = previsão e dia em que
 * chegou ("AAAA-MM-DD"). null se nenhuma atrasou.
 */
export function atrasoMedio(entregas: { previsao: string | null; entregue: string | null }[]) {
  const atrasos = entregas.filter((e) => e.previsao && e.entregue).map((e) => diasEntre(e.previsao!, e.entregue!)).filter((d) => d > 0);
  if (!atrasos.length) return { media: null as number | null, atrasadas: 0 };
  return { media: Math.round((atrasos.reduce((s, d) => s + d, 0) / atrasos.length) * 10) / 10, atrasadas: atrasos.length };
}

export type Aviso = { tipo: "pedido_minimo" | "receita_no_pedido" | "atraso" | "bloqueado"; texto: string };

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * "Costuma atrasar" só a partir de 2 entregas atrasadas em 6 meses (decisão do usuário, 23/12: um atraso é erro,
 * a repetição é desleixo). Devolve o atraso médio para o aviso, ou null.
 */
export const ATRASOS_PARA_AVISO = 2;
export function atrasoParaAviso(h: { atrasoMedioDias: number | null; entregasAtrasadas: number } | null | undefined) {
  return h && h.entregasAtrasadas >= ATRASOS_PARA_AVISO ? h.atrasoMedioDias : null;
}

/** Avisos de um pedido (ou grupo do sugerido) para o fornecedor dele. */
export function avisosDoPedido(
  fornecedor: { nome: string; bloqueado: boolean; motivoBloqueio: string | null; pedidoMinimo: number | null; receitaNoPedido: boolean } | null | undefined,
  itens: { quantidade: number; custoUnitario: number | null; controlado: boolean }[],
  atraso: number | null,
  status = "rascunho",
): Aviso[] {
  if (!fornecedor) return [];
  const avisos: Aviso[] = [];
  if (fornecedor.bloqueado) {
    const saida = ["rascunho", "aguarda_aprovacao"].includes(status) ? "Troque o fornecedor ou mova os itens." : "Cancele este pedido e refaça com outro fornecedor.";
    avisos.push({ tipo: "bloqueado", texto: `Fornecedor bloqueado${fornecedor.motivoBloqueio ? `: ${fornecedor.motivoBloqueio}` : ""}. ${saida}` });
  }
  if (fornecedor.pedidoMinimo != null && fornecedor.pedidoMinimo > 0 && itens.length) {
    const valor = itens.reduce((s, i) => s + i.quantidade * (i.custoUnitario ?? 0), 0);
    const semCusto = itens.some((i) => i.custoUnitario == null);
    if (valor < fornecedor.pedidoMinimo)
      avisos.push({ tipo: "pedido_minimo", texto: `Abaixo do pedido mínimo de ${reais(fornecedor.pedidoMinimo)} (este pedido: ${reais(valor)}${semCusto ? ", sem contar itens sem custo" : ""}).` });
  }
  if (fornecedor.receitaNoPedido && itens.some((i) => i.controlado)) avisos.push({ tipo: "receita_no_pedido", texto: "Este fornecedor pede a receita do item controlado junto do pedido: envie a receita com o pedido." });
  if (atraso != null && atraso >= 1) {
    const n = Math.round(atraso);
    avisos.push({ tipo: "atraso", texto: `Este fornecedor costuma atrasar ${n} ${n === 1 ? "dia" : "dias"}.` });
  }
  return avisos;
}

/** Recusa de pedido para fornecedor bloqueado (aprovar, mandar para aprovação, enviar, criar, trocar). */
export function bloqueioDoFornecedor(f: { nome: string; bloqueado: boolean; motivoBloqueio?: string | null } | null | undefined, acao = "aprovar", status?: string): string | null {
  if (!f?.bloqueado) return null;
  const inicio = `O fornecedor "${f.nome}" está bloqueado${f.motivoBloqueio ? ` (${f.motivoBloqueio})` : ""}.`;
  // Depois de aprovado o pedido não troca de fornecedor nem move itens: só cancelar e refazer.
  if (status && !["rascunho", "aguarda_aprovacao"].includes(status)) return `${inicio} Cancele este pedido e refaça com outro fornecedor.`;
  return `${inicio} Troque o fornecedor ou mova os itens para outro antes de ${acao}.`;
}

/**
 * Ocorrências automáticas ao registrar a entrega: atraso (previsão vencida) e entrega parcial.
 * `existentes` = tipos automáticos já gravados para o pedido (não duplica).
 */
export function ocorrenciasAutomaticas(a: { previsao: string | null; hoje: string; completo: boolean; existentes: string[] }): { tipo: TipoOcorrencia; descricao: string }[] {
  const r: { tipo: TipoOcorrencia; descricao: string }[] = [];
  const ja = new Set(a.existentes);
  if (a.previsao && a.previsao < a.hoje && !ja.has("atraso")) {
    const n = diasEntre(a.previsao, a.hoje);
    r.push({ tipo: "atraso", descricao: `Entrega ${n} ${n === 1 ? "dia" : "dias"} depois da previsão (${a.previsao.split("-").reverse().join("/")}).` });
  }
  if (!a.completo && !ja.has("entrega_parcial")) r.push({ tipo: "entrega_parcial", descricao: "Entregou só parte do pedido." });
  return r;
}

/** Normaliza os dias de entrega: inteiros 0–6, sem repetir, em ordem; vazio vira null. */
export function normalizarDiasEntrega(d: number[] | null | undefined) {
  if (!d) return null;
  const v = [...new Set(d.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort((a, b) => a - b);
  return v.length ? v : null;
}
