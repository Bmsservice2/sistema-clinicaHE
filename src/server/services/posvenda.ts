import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { posvenda, reabordagens, sincronizacoes, type Usuario } from "../db/schema.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import type { FaturaResumo } from "../connectors/medx/tipos.js";
import { isoBrasilia } from "./sincronizacao.js";
import { conversaDoTelefone, melhorTelefone, pacienteComTelefone } from "./pacientes.js";
import { criarReabordagem, ErroReabordagem } from "./reabordagem.js";
import { lerRegra } from "./regras.js";

/**
 * P4 · Pós-venda de protocolo (T9). Na saída da consulta a recepção registra no MedX o
 * orçamento do protocolo indicado (fatura.orcamento = true): é o "indicado". O que virou
 * fatura é o "fechado" (orçamento convertido, ou fatura com orcamentoOrigemId). Quem não
 * fecha em N dias entra na sequência de pós-venda — a reabordagem de origem "protocolo",
 * com aprovação de cada envio. Fechou: a sequência para.
 */

const DIA = 86400_000;

export class ErroPosvenda extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

export const ehOrcamento = (f: Pick<FaturaResumo, "tipo">) => /or[cç]amento/i.test(f.tipo ?? "");
const cancelado = (f: Pick<FaturaResumo, "status">) => /cancel/i.test(f.status ?? "");

/**
 * Cruza orçamentos e faturas (puro): fechado se o orçamento foi convertido ou se alguma
 * fatura aponta para ele em orcamentoOrigemId. Devolve a fatura que fechou, se achou.
 */
export function cruzarOrcamentos(lista: FaturaResumo[]) {
  const faturasPorOrigem = new Map<number, FaturaResumo>();
  for (const f of lista) if (!ehOrcamento(f) && f.orcamentoOrigemId != null && !cancelado(f)) faturasPorOrigem.set(f.orcamentoOrigemId, f);
  return lista
    .filter(ehOrcamento)
    .map((o) => {
      const fatura = faturasPorOrigem.get(o.id) ?? null;
      const situacao: "fechado" | "perdido" | "indicado" = fatura || o.convertido ? "fechado" : cancelado(o) ? "perdido" : "indicado";
      return { orcamento: o, fatura, situacao };
    });
}

/** Lê orçamentos e faturas do MedX e atualiza o pós-venda. */
export async function sincronizarPosvenda(db: Db, medx: MedxCliente, agora = new Date()) {
  const janela = await lerRegra(db, "posvenda.janela_dias");
  const inicio = new Date(agora.getTime() - janela * DIA);
  const lista: FaturaResumo[] = [];
  // O MedX aceita no máximo 90 dias por consulta: lê em janelas de 89 dias.
  const fim = new Date(agora.getTime() + DIA);
  for (let ini = inicio; ini < fim; ini = new Date(ini.getTime() + 89 * DIA)) {
    const ate = new Date(Math.min(ini.getTime() + 89 * DIA, fim.getTime()));
    for (const tipo of ["orcamento", "fatura"]) for await (const f of medx.faturas({ dataInicio: isoBrasilia(ini), dataFim: isoBrasilia(ate), tipo })) lista.push(f);
  }

  let novos = 0;
  let fecharam = 0;
  for (const { orcamento: o, fatura, situacao } of cruzarOrcamentos(lista)) {
    const [atual] = await db.select().from(posvenda).where(eq(posvenda.orcamentoMedxId, o.id));
    if (!atual) {
      let itens: unknown = null;
      try {
        itens = (await medx.itensFatura(o.id)).map((i) => ({ procedimento: i.procedimento ?? `#${i.procedimentoId}`, quantidade: i.quantidade, valorTotal: i.valorTotal, sessoes: i.sessoes ?? null }));
      } catch {
        /* itens são só para leitura na tela */
      }
      await db.insert(posvenda).values({
        orcamentoMedxId: o.id,
        data: new Date(o.data),
        pacienteMedxId: o.paciente?.id ?? null,
        pacienteNome: o.paciente?.nome ?? null,
        profissional: o.profissional?.nome ?? null,
        valor: o.valor.toFixed(2),
        itens: itens as object,
        statusMedx: o.status ?? null,
        situacao,
        faturaMedxId: fatura?.id ?? null,
        valorFechado: situacao === "fechado" ? (fatura?.valor ?? o.valor).toFixed(2) : null,
        fechadoEm: situacao === "fechado" ? new Date(fatura?.data ?? o.data) : null,
      });
      novos++;
      continue;
    }
    if (situacao === "fechado" && atual.situacao !== "fechado") {
      await db
        .update(posvenda)
        .set({ situacao: "fechado", faturaMedxId: fatura?.id ?? null, valorFechado: (fatura?.valor ?? o.valor).toFixed(2), fechadoEm: new Date(fatura?.data ?? agora), statusMedx: o.status ?? null, atualizadoEm: new Date() })
        .where(eq(posvenda.id, atual.id));
      // Fechou: a sequência para e conta como "voltou".
      if (atual.reabordagemId)
        await db
          .update(reabordagens)
          .set({ status: "voltou", encerradaMotivo: "voltou", atualizadaEm: new Date() })
          .where(and(eq(reabordagens.id, atual.reabordagemId), inArray(reabordagens.status, ["ativa", "aguarda_aprovacao", "respondeu"])));
      fecharam++;
    } else if (situacao === "perdido" && ["indicado", "sequencia"].includes(atual.situacao)) {
      await db.update(posvenda).set({ situacao: "perdido", motivo: "orçamento cancelado no MedX", statusMedx: o.status ?? null, atualizadoEm: new Date() }).where(eq(posvenda.id, atual.id));
    }
  }
  return { lidos: lista.length, orcamentos: lista.filter(ehOrcamento).length, novos, fecharam };
}

/** Coloca o orçamento na sequência (reabordagem "protocolo"). */
export async function iniciarSequencia(db: Db, medx: MedxCliente | null, ator: Ator, id: string) {
  const [p] = await db.select().from(posvenda).where(eq(posvenda.id, id));
  if (!p) throw new ErroPosvenda(404, "Orçamento não encontrado.");
  if (p.situacao !== "indicado" && p.situacao !== "sem_contato") throw new ErroPosvenda(409, "Esse orçamento já está na sequência ou foi fechado.");
  if (p.pacienteMedxId == null) throw new ErroPosvenda(409, "Orçamento sem paciente no MedX.");
  const pac = await pacienteComTelefone(db, medx, p.pacienteMedxId, p.pacienteNome ?? "Paciente");
  const telefone = pac ? melhorTelefone(pac.telefones) : null;
  if (!telefone) {
    await db.update(posvenda).set({ situacao: "sem_contato", motivo: "sem celular no MedX", pacienteId: pac?.id ?? null, atualizadoEm: new Date() }).where(eq(posvenda.id, p.id));
    throw new ErroPosvenda(409, "Paciente sem celular no MedX.");
  }
  const conv = await conversaDoTelefone(db, { telefone, nome: pac!.nomeSocial ?? pac!.nome, pacienteId: pac!.id, fila: "comercial" });
  try {
    const r = await criarReabordagem(db, ator, { conversaId: conv.id, origem: "protocolo", automatica: ator.tipo === "sistema", base: p.data });
    await db.update(posvenda).set({ situacao: "sequencia", reabordagemId: r.id, pacienteId: pac!.id, motivo: null, atualizadoEm: new Date() }).where(eq(posvenda.id, p.id));
    return r;
  } catch (e) {
    if (e instanceof ErroReabordagem) {
      await db.update(posvenda).set({ motivo: e.message, pacienteId: pac!.id, atualizadoEm: new Date() }).where(eq(posvenda.id, p.id));
      throw new ErroPosvenda(e.status, e.message);
    }
    throw e;
  }
}

export async function marcarPerdido(db: Db, u: Usuario, id: string, motivo: string, ip?: string) {
  const [p] = await db.select().from(posvenda).where(eq(posvenda.id, id));
  if (!p) throw new ErroPosvenda(404, "Orçamento não encontrado.");
  if (p.situacao === "fechado") throw new ErroPosvenda(409, "Esse orçamento já foi fechado.");
  await db.update(posvenda).set({ situacao: "perdido", motivo: motivo.slice(0, 300), atualizadoEm: new Date() }).where(eq(posvenda.id, id));
  if (p.reabordagemId)
    await db
      .update(reabordagens)
      .set({ status: "encerrada", encerradaMotivo: "perdido", atualizadaEm: new Date() })
      .where(and(eq(reabordagens.id, p.reabordagemId), inArray(reabordagens.status, ["ativa", "aguarda_aprovacao", "respondeu"])));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "posvenda.perdido", { entidade: "posvenda", entidadeId: p.orcamentoMedxId, dados: { motivo } });
}

/** Rotina diária: lê o MedX, põe na sequência quem não fechou no prazo e fecha a conta de quem saiu dela. */
export async function rotinaPosvenda(db: Db, medx: MedxCliente) {
  const sinc = await sincronizarPosvenda(db, medx);
  let entraram = 0;
  if (await lerRegra(db, "posvenda.sequencia_automatica")) {
    const dias = await lerRegra(db, "posvenda.dias_para_sequencia");
    const prontos = await db
      .select({ id: posvenda.id })
      .from(posvenda)
      .where(and(eq(posvenda.situacao, "indicado"), lt(posvenda.data, new Date(Date.now() - dias * DIA)), gte(posvenda.data, new Date(Date.now() - 60 * DIA))))
      .limit(100);
    for (const p of prontos) {
      try {
        await iniciarSequencia(db, medx, { tipo: "sistema" }, p.id);
        entraram++;
      } catch {
        /* sem celular, opt-out ou já em reabordagem: fica registrado no motivo */
      }
    }
  }
  // Sequência terminou sem fechar: perdido.
  await db.execute(sql`
    update posvenda p set situacao = 'perdido', motivo = coalesce(r.encerrada_motivo, r.status), atualizado_em = now()
    from reabordagens r
    where r.id = p.reabordagem_id and p.situacao = 'sequencia' and r.status in ('encerrada','opt_out')`);
  const resumo = `${sinc.orcamentos} orçamentos lidos (${sinc.novos} novos, ${sinc.fecharam} fecharam) · ${entraram} na sequência`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "posvenda", executadaEm: new Date(), ok: true, resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo } });
  return { ...sinc, entraram };
}

/** Indicado × fechado no período, por profissional e por procedimento, e a lista. */
export async function painelPosvenda(db: Db, dias = 90, agora = new Date()) {
  const desde = new Date(agora.getTime() - dias * DIA);
  const [linhas, sinc, diasSeq, auto] = await Promise.all([
    db
      .select({
        id: posvenda.id,
        orcamentoMedxId: posvenda.orcamentoMedxId,
        data: posvenda.data,
        pacienteNome: posvenda.pacienteNome,
        profissional: posvenda.profissional,
        valor: posvenda.valor,
        itens: posvenda.itens,
        situacao: posvenda.situacao,
        valorFechado: posvenda.valorFechado,
        fechadoEm: posvenda.fechadoEm,
        motivo: posvenda.motivo,
        reabordagemId: posvenda.reabordagemId,
        reabordagemStatus: reabordagens.status,
        passo: reabordagens.passo,
        totalPassos: reabordagens.totalPassos,
        conversaId: reabordagens.conversaId,
      })
      .from(posvenda)
      .leftJoin(reabordagens, eq(reabordagens.id, posvenda.reabordagemId))
      .where(gte(posvenda.data, desde))
      .orderBy(desc(posvenda.data))
      .limit(500),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "posvenda")),
    lerRegra(db, "posvenda.dias_para_sequencia"),
    lerRegra(db, "posvenda.sequencia_automatica"),
  ]);
  const lista = linhas.map((l) => ({ ...l, valor: Number(l.valor), valorFechado: l.valorFechado == null ? null : Number(l.valorFechado) }));

  const agrupar = (chave: (l: (typeof lista)[number]) => string[]) => {
    const m = new Map<string, { nome: string; indicados: number; fechados: number; valorIndicado: number; valorFechado: number }>();
    for (const l of lista)
      for (const k of chave(l)) {
        const g = m.get(k) ?? { nome: k, indicados: 0, fechados: 0, valorIndicado: 0, valorFechado: 0 };
        g.indicados++;
        g.valorIndicado += l.valor;
        if (l.situacao === "fechado") {
          g.fechados++;
          g.valorFechado += l.valorFechado ?? l.valor;
        }
        m.set(k, g);
      }
    return [...m.values()].sort((a, b) => b.indicados - a.indicados);
  };
  const fechados = lista.filter((l) => l.situacao === "fechado");
  const viaSequencia = fechados.filter((l) => l.reabordagemId);
  return {
    dias,
    regra: { diasParaSequencia: diasSeq, automatica: auto },
    leitura: sinc[0] ? { em: sinc[0].executadaEm, resumo: sinc[0].resumo } : null,
    totais: {
      indicados: lista.length,
      fechados: fechados.length,
      taxa: lista.length ? Math.round((fechados.length / lista.length) * 100) : null,
      valorIndicado: lista.reduce((s, l) => s + l.valor, 0),
      valorFechado: fechados.reduce((s, l) => s + (l.valorFechado ?? l.valor), 0),
      emSequencia: lista.filter((l) => l.situacao === "sequencia").length,
      fechadosNaSequencia: viaSequencia.length,
      valorNaSequencia: viaSequencia.reduce((s, l) => s + (l.valorFechado ?? l.valor), 0),
      aguardando: lista.filter((l) => l.situacao === "indicado").length,
    },
    porProfissional: agrupar((l) => [l.profissional ?? "Sem profissional"]),
    porProcedimento: agrupar((l) => {
      const it = (l.itens as { procedimento: string }[] | null) ?? [];
      return it.length ? [...new Set(it.map((i) => i.procedimento))] : ["Sem itens"];
    }).slice(0, 15),
    lista,
  };
}
