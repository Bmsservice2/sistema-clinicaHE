import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { baixasDose, estoqueItens, estoqueLotes, estoqueSaldos, protocoloInsumos, type Usuario } from "../db/schema.js";
import { EscritaBloqueada, type EscritaMedx } from "../connectors/medx/escrita.js";
import { diaNaClinica } from "../lib/datas.js";
import { ErroAplicacao } from "./aplicacao.js";
import { consumoDiario } from "./estoque.js";
import { lerRegra } from "./regras.js";

/**
 * E4 · Baixa por dose (T7b). Cada sessão aplicada (compareceu/atendido na agenda, procedimento
 * de protocolo) gasta os insumos do protocolo. Duas formas, pela decisão D8:
 * - estoque.baixa_pelo_painel = true: o painel grava a saída no MedX (estoque/saidas, prévia →
 *   execução), com o lote sugerido pelo FEFO;
 * - false (padrão): a enfermagem baixa no MedX e marca aqui; o painel só confere.
 * Nos dois casos, a divergência compara o esperado pelas sessões com a queda do saldo.
 */

const DIA = 86400_000;
const COMPARECEU = [2, 10, 11];

export interface ItemBaixa {
  itemId: number;
  nome: string;
  quantidade: number;
  lote: string | null;
  validade: string | null;
}

/** Lote a usar (pura): FEFO — vence antes primeiro, sem vencidos, com saldo suficiente se houver. */
export function loteFefo(lotes: { lote: string | null; validade: string | null; validadeTexto: string | null; saldo: number; vencido: boolean; sugeridoFefo: boolean }[], quantidade: number) {
  const bons = lotes.filter((l) => !l.vencido && l.saldo > 0).sort((a, b) => (a.validade ?? "9999").localeCompare(b.validade ?? "9999"));
  return bons.find((l) => l.sugeridoFefo && l.saldo >= quantidade) ?? bons.find((l) => l.saldo >= quantidade) ?? bons[0] ?? null;
}

/** Divergência (pura): esperado pelas sessões × queda do saldo no MedX. */
export function divergencia(esperado: number, observado: number | null) {
  if (observado == null) return { diferenca: null, situacao: "sem_historico" as const };
  const diferenca = Math.round((observado - esperado) * 100) / 100;
  const tolerancia = Math.max(1, esperado * 0.1);
  return { diferenca, situacao: Math.abs(diferenca) <= tolerancia ? ("ok" as const) : diferenca < 0 ? ("sem_baixa" as const) : ("saida_a_mais" as const) };
}

// ───────────── insumos do protocolo ─────────────

export const insumosDosProtocolos = (db: Db) => db.select().from(protocoloInsumos).orderBy(asc(protocoloInsumos.procedimentoId), asc(protocoloInsumos.nome));

export async function salvarInsumo(db: Db, u: Usuario, d: { procedimentoId: number; itemId: number; quantidade: number }) {
  if (d.quantidade <= 0) {
    await db.delete(protocoloInsumos).where(and(eq(protocoloInsumos.procedimentoId, d.procedimentoId), eq(protocoloInsumos.itemId, d.itemId)));
  } else {
    const [it] = await db.select({ nome: estoqueItens.nome }).from(estoqueItens).where(eq(estoqueItens.itemId, d.itemId));
    if (!it) throw new ErroAplicacao(404, "Item não acompanhado no estoque: inclua pela busca na tela Estoque.");
    await db
      .insert(protocoloInsumos)
      .values({ procedimentoId: d.procedimentoId, itemId: d.itemId, nome: it.nome, quantidade: String(d.quantidade) })
      .onConflictDoUpdate({ target: [protocoloInsumos.procedimentoId, protocoloInsumos.itemId], set: { quantidade: String(d.quantidade), nome: it.nome } });
  }
  await auditar(db, { tipo: "usuario", usuarioId: u.id }, "estoque.insumo_protocolo", { entidade: "protocolo", entidadeId: d.procedimentoId, dados: d });
}

// ───────────── pendências ─────────────

/** Rotina: cada sessão aplicada (últimos 14 dias) de protocolo com insumos vira uma baixa pendente. */
export async function rotinaBaixas(db: Db) {
  // Protocolo da sessão: pelo procedimento ligado ou, sem ele (como o MedX registra hoje), pelo tipo da agenda.
  const r = await db.execute<{ id: string }>(sql`
    insert into baixas_dose (agendamento_medx_id, paciente_medx_id, paciente_nome, procedimento_id, inicio)
    select a.medx_id, a.paciente_medx_id, a.paciente_nome, p.procedimento_id, a.inicio
    from agendamentos a
    join lateral (
      select pr.procedimento_id from protocolos pr
      where pr.ativo and (a.procedimento_id = pr.procedimento_id
        or (a.procedimento_id is null and lower(a.tipo_nome) in (select lower(t) from unnest(pr.tipos_agenda) t)))
        and exists (select 1 from protocolo_insumos i where i.procedimento_id = pr.procedimento_id)
      order by pr.procedimento_id limit 1
    ) p on true
    where a.status in (2,10,11) and a.inicio > now() - interval '14 days' and a.inicio < now() + interval '1 day'
    on conflict (agendamento_medx_id) do nothing
    returning id`);
  return { novas: r.length };
}

/** Itens sugeridos para a baixa da sessão: insumos do protocolo com o lote FEFO. */
/**
 * A conta do MedX da clínica tem mais de uma unidade (Geral e Parceria Clínica HE - Ellos) e a saída precisa
 * dizer de qual sai (28/12). Escolhe pelo saldo por unidade da última leitura: a unidade que tem saldo de todos
 * os itens (a que tiver mais, se houver mais de uma); sem saldo em nenhuma, a que tiver qualquer saldo; sem
 * informação, deixa o MedX decidir (conta com uma unidade só).
 */
export function escolherUnidade(itens: { quantidade: number; saldos: { unidadeId?: number | null; saldo: number }[] }[]): number | null {
  const ids = [...new Set(itens.flatMap((i) => i.saldos.map((s) => s.unidadeId).filter((u): u is number => u != null)))];
  if (!ids.length) return null;
  const saldo = (u: number, i: (typeof itens)[number]) => i.saldos.filter((s) => s.unidadeId === u).reduce((a, s) => a + Number(s.saldo || 0), 0);
  const total = (u: number) => itens.reduce((a, i) => a + saldo(u, i), 0);
  const cobre = ids.filter((u) => itens.every((i) => saldo(u, i) >= i.quantidade));
  const candidatas = cobre.length ? cobre : ids.filter((u) => total(u) > 0);
  const lista = candidatas.length ? candidatas : ids;
  return lista.sort((a, b) => total(b) - total(a))[0] ?? null;
}

async function unidadeDaSaida(db: Db, itens: ItemBaixa[]): Promise<number | null> {
  const rows = await db.select({ itemId: estoqueItens.itemId, saldos: estoqueItens.saldos }).from(estoqueItens).where(inArray(estoqueItens.itemId, itens.map((i) => i.itemId)));
  return escolherUnidade(
    itens.map((i) => ({ quantidade: i.quantidade, saldos: ((rows.find((r) => r.itemId === i.itemId)?.saldos as { unidadeId?: number | null; saldo: number }[] | null) ?? []) })),
  );
}

async function sugestao(db: Db, procedimentoId: number): Promise<ItemBaixa[]> {
  const ins = await db.select().from(protocoloInsumos).where(eq(protocoloInsumos.procedimentoId, procedimentoId));
  const lotes = ins.length ? await db.select().from(estoqueLotes).where(inArray(estoqueLotes.itemId, ins.map((i) => i.itemId))) : [];
  return ins.map((i) => {
    const q = Number(i.quantidade);
    const l = loteFefo(
      lotes.filter((x) => x.itemId === i.itemId).map((x) => ({ ...x, saldo: Number(x.saldo) })),
      q,
    );
    return { itemId: i.itemId, nome: i.nome, quantidade: q, lote: l?.lote ?? null, validade: l?.validadeTexto ?? null };
  });
}

/**
 * Registra a baixa da sessão. `acao`: "gravar" (saída no MedX pelo painel, se a regra D8
 * permitir), "no_medx" (a enfermagem já baixou no MedX) ou "nao_usou".
 */
export async function registrarBaixa(
  db: Db,
  ctx: { escrita: EscritaMedx | null },
  u: Usuario,
  baixaId: string,
  acao: "gravar" | "no_medx" | "nao_usou",
  itens: ItemBaixa[] | null,
  ip?: string,
) {
  const [b] = await db.select().from(baixasDose).where(eq(baixasDose.id, baixaId));
  if (!b) throw new ErroAplicacao(404, "Baixa não encontrada.");
  if (["baixada", "no_medx", "nao_usou"].includes(b.situacao)) throw new ErroAplicacao(409, "Essa sessão já foi resolvida.");
  const ator: Ator = { tipo: "usuario", usuarioId: u.id, ip };
  const lista = itens ?? (await sugestao(db, b.procedimentoId));
  if (acao !== "gravar") {
    await db.update(baixasDose).set({ situacao: acao, itens: lista as object, registradaPor: u.id, registradaEm: new Date(), erro: null }).where(eq(baixasDose.id, b.id));
    await auditar(db, ator, `estoque.baixa_${acao}`, { entidade: "agendamento", entidadeId: b.agendamentoMedxId });
    return { situacao: acao };
  }
  if (!(await lerRegra(db, "estoque.baixa_pelo_painel"))) throw new ErroAplicacao(409, "A baixa pelo painel está desligada (D8): baixe no MedX e marque \"já baixei no MedX\".");
  if (!ctx.escrita) throw new ErroAplicacao(503, "Configure o MedX.");
  if (b.pacienteMedxId == null) throw new ErroAplicacao(409, "Sessão sem paciente no MedX.");
  const validos = lista.filter((i) => i.quantidade > 0);
  if (!validos.length) throw new ErroAplicacao(400, "Nenhum insumo para baixar.");
  const unidadeId = await unidadeDaSaida(db, validos);
  try {
    const { operacao } = await ctx.escrita.preparar({
      area: "estoque/saidas",
      pacienteId: b.pacienteMedxId,
      ator,
      liberadoPorRegra: true, // a regra estoque.baixa_pelo_painel já foi conferida acima
      motivo: "baixa por dose da sessão aplicada",
      pedido: {
        contatoId: b.pacienteMedxId,
        ...(unidadeId != null ? { unidadeId } : {}),
        itens: validos.map((i) => ({ itemId: i.itemId, quantidade: i.quantidade, ...(i.lote ? { lote: i.lote } : {}), ...(i.validade ? { validade: i.validade } : {}) })),
        observacao: `Sessão de ${b.inicio.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} · agendamento ${b.agendamentoMedxId} (painel)`,
        numeroDocumento: `AG${b.agendamentoMedxId}`,
      },
    });
    await ctx.escrita.executar(operacao.id, ator, true);
    await db.update(baixasDose).set({ situacao: "baixada", itens: validos as object, medxOperacaoId: operacao.id, registradaPor: u.id, registradaEm: new Date(), erro: null }).where(eq(baixasDose.id, b.id));
    await auditar(db, ator, "estoque.baixa_gravada", { entidade: "agendamento", entidadeId: b.agendamentoMedxId, dados: { itens: validos.length } });
    return { situacao: "baixada" };
  } catch (e) {
    const bloqueada = e instanceof EscritaBloqueada;
    await db
      .update(baixasDose)
      .set({ situacao: bloqueada ? "bloqueada" : "falhou", itens: validos as object, erro: e instanceof Error ? e.message.slice(0, 300) : String(e) })
      .where(eq(baixasDose.id, b.id));
    throw bloqueada ? new ErroAplicacao(409, e.message) : e;
  }
}

// ───────────── tela ─────────────

export async function painelBaixas(db: Db, dias = 30, agora = new Date()) {
  const desde = new Date(agora.getTime() - dias * DIA);
  const [pelo, pend, ins, recentes] = await Promise.all([
    lerRegra(db, "estoque.baixa_pelo_painel"),
    db
      .select()
      .from(baixasDose)
      .where(inArray(baixasDose.situacao, ["pendente", "bloqueada", "falhou"]))
      .orderBy(asc(baixasDose.inicio))
      .limit(200),
    insumosDosProtocolos(db),
    db.select().from(baixasDose).where(and(gte(baixasDose.inicio, desde), inArray(baixasDose.situacao, ["baixada", "no_medx", "nao_usou"]))).orderBy(desc(baixasDose.registradaEm)).limit(50),
  ]);
  const pendentes = await Promise.all(pend.map(async (b) => ({ ...b, sugestao: b.itens ? (b.itens as ItemBaixa[]) : await sugestao(db, b.procedimentoId) })));

  // Divergência por insumo: sessões aplicadas no período × queda do saldo.
  const itens = [...new Set(ins.map((i) => i.itemId))];
  const procs = [...new Set(ins.map((i) => i.procedimentoId))];
  const sessoes = procs.length
    ? await db.execute<{ procedimento_id: number; n: number }>(sql`
        select pr.procedimento_id, count(*)::int as n
        from agendamentos a join protocolos pr on pr.procedimento_id in ${procs}
          and (a.procedimento_id = pr.procedimento_id or (a.procedimento_id is null and lower(a.tipo_nome) in (select lower(t) from unnest(pr.tipos_agenda) t)))
        where a.status in ${COMPARECEU}
          and a.inicio >= ${desde.toISOString()}::timestamptz and a.inicio < ${agora.toISOString()}::timestamptz
        group by pr.procedimento_id`)
    : [];
  const porProc = new Map(sessoes.map((s) => [s.procedimento_id, s.n]));
  const serie = itens.length ? await db.select().from(estoqueSaldos).where(and(inArray(estoqueSaldos.itemId, itens), gte(estoqueSaldos.dia, diaNaClinica(desde)))) : [];
  const nomes = new Map(ins.map((i) => [i.itemId, i.nome]));
  const divergencias = itens.map((itemId) => {
    const esperado = ins.filter((i) => i.itemId === itemId).reduce((s, i) => s + Number(i.quantidade) * (porProc.get(i.procedimentoId) ?? 0), 0);
    const c = consumoDiario(serie.filter((s) => s.itemId === itemId).map((s) => ({ dia: s.dia, saldo: Number(s.saldo) })));
    const observado = c.dias >= 7 ? Math.round(c.saidas * 100) / 100 : null;
    return { itemId, nome: nomes.get(itemId) ?? `Item ${itemId}`, esperado: Math.round(esperado * 100) / 100, observado, diasComLeitura: c.dias, ...divergencia(esperado, observado) };
  });
  return {
    regra: { baixaPeloPainel: pelo, dias },
    insumos: ins.map((i) => ({ ...i, quantidade: Number(i.quantidade) })),
    pendentes,
    recentes,
    divergencias,
  };
}
