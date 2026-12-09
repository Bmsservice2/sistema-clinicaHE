import { arrayOverlaps, eq, inArray, or, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import {
  agendamentos,
  baixasDose,
  cobrancas,
  consentimentos,
  conversas,
  lembretes,
  listaEspera,
  mensagens,
  objecaoOcorrencias,
  pacientes,
  posvenda,
  rascunhos,
  reabordagemEnvios,
  reabordagens,
  reativacaoContatos,
  retornos,
  tratamentos,
  webhookEventos,
} from "../db/schema.js";
import { normalizarTelefone, variacoesTelefone } from "../lib/telefone.js";
import { registrarOptOut } from "./atendimento.js";

/**
 * LGPD · direitos do titular no painel (art. 18): confirmar e acessar os dados (localizar e
 * exportar), parar o contato (oposição) e anonimizar o que o painel guarda. O cadastro e o
 * prontuário oficiais ficam no MedX — a clínica responde por eles lá (guarda obrigatória do
 * prontuário). A lista de opt-out guarda o telefone para continuar respeitando a oposição.
 */

export class ErroTitular extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

const REMOVIDO = "[removido a pedido do titular]";

/** Acha o titular pelo telefone ou pelo ID do MedX. */
async function alvo(db: Db, q: { telefone?: string | null; medxId?: number | null }) {
  const tels = new Set<string>();
  const n = q.telefone ? normalizarTelefone(q.telefone) : null;
  if (q.telefone && !n) throw new ErroTitular(400, "Telefone inválido.");
  if (n) for (const v of variacoesTelefone(n)) tels.add(v);
  const pacs = await db
    .select()
    .from(pacientes)
    .where(
      or(
        q.medxId != null ? eq(pacientes.medxId, q.medxId) : undefined,
        tels.size ? arrayOverlaps(pacientes.telefones, [...tels]) : undefined,
      ),
    );
  for (const p of pacs) for (const t of p.telefones) for (const v of variacoesTelefone(t)) tels.add(v);
  const medxIds = [...new Set([...(q.medxId != null ? [q.medxId] : []), ...pacs.map((p) => p.medxId).filter((x): x is number => x != null)])];
  const pacIds = pacs.map((p) => p.id);
  const telLista = [...tels];
  const convs = telLista.length || pacIds.length
    ? await db
        .select()
        .from(conversas)
        .where(or(telLista.length ? inArray(conversas.telefone, telLista) : undefined, pacIds.length ? inArray(conversas.pacienteId, pacIds) : undefined))
    : [];
  if (!pacs.length && !convs.length && !medxIds.length) throw new ErroTitular(404, "Nada encontrado no painel para esse telefone ou ID.");
  return { tels: telLista, pacs, pacIds, medxIds, convs, convIds: convs.map((c) => c.id) };
}

const qualquer = <T>(lista: T[], f: (l: T[]) => ReturnType<typeof inArray>) => (lista.length ? f(lista) : sql`false`);

/** Tudo o que o painel guarda do titular (para mostrar e exportar). */
export async function dadosDoTitular(db: Db, q: { telefone?: string | null; medxId?: number | null }) {
  const a = await alvo(db, q);
  const [msgs, cons, cobs, lems, esp, rets, reat, reab, posv, trat, ags] = await Promise.all([
    db.select({ conversaId: mensagens.conversaId, direcao: mensagens.direcao, tipo: mensagens.tipo, texto: mensagens.texto, em: mensagens.em }).from(mensagens).where(qualquer(a.convIds, (l) => inArray(mensagens.conversaId, l))).orderBy(mensagens.em),
    db.select().from(consentimentos).where(or(qualquer(a.tels, (l) => inArray(consentimentos.telefone, l)), qualquer(a.pacIds, (l) => inArray(consentimentos.pacienteId, l)))),
    db.select({ finalidade: cobrancas.finalidade, valor: cobrancas.valor, status: cobrancas.status, criadaEm: cobrancas.criadaEm, pagaEm: cobrancas.pagaEm }).from(cobrancas).where(or(qualquer(a.convIds, (l) => inArray(cobrancas.conversaId, l)), qualquer(a.pacIds, (l) => inArray(cobrancas.pacienteId, l)), qualquer(a.medxIds, (l) => inArray(cobrancas.pacienteMedxId, l)))),
    db.select({ inicio: lembretes.inicio, situacao: lembretes.situacao, resposta: lembretes.resposta, enviadoEm: lembretes.enviadoEm }).from(lembretes).where(qualquer(a.medxIds, (l) => inArray(lembretes.pacienteMedxId, l))),
    db.select({ situacao: listaEspera.situacao, preferencia: listaEspera.preferencia, criadoEm: listaEspera.criadoEm }).from(listaEspera).where(or(qualquer(a.medxIds, (l) => inArray(listaEspera.pacienteMedxId, l)), qualquer(a.convIds, (l) => inArray(listaEspera.conversaId, l)))),
    db.select({ devidoEm: retornos.devidoEm, situacao: retornos.situacao, enviadoEm: retornos.enviadoEm }).from(retornos).where(qualquer(a.medxIds, (l) => inArray(retornos.pacienteMedxId, l))),
    db.select({ segmento: reativacaoContatos.segmento, situacao: reativacaoContatos.situacao, enviadoEm: reativacaoContatos.enviadoEm }).from(reativacaoContatos).where(qualquer(a.medxIds, (l) => inArray(reativacaoContatos.pacienteMedxId, l))),
    db.select({ origem: reabordagens.origem, status: reabordagens.status, criadaEm: reabordagens.criadaEm }).from(reabordagens).where(qualquer(a.convIds, (l) => inArray(reabordagens.conversaId, l))),
    db.select({ data: posvenda.data, valor: posvenda.valor, situacao: posvenda.situacao }).from(posvenda).where(qualquer(a.medxIds, (l) => inArray(posvenda.pacienteMedxId, l))),
    db.select({ procedimento: tratamentos.procedimento, sessoes: tratamentos.sessoes, situacao: tratamentos.situacao, data: tratamentos.data }).from(tratamentos).where(qualquer(a.medxIds, (l) => inArray(tratamentos.pacienteMedxId, l))),
    db.select({ inicio: agendamentos.inicio, tipo: agendamentos.tipoNome, status: agendamentos.statusNome }).from(agendamentos).where(qualquer(a.medxIds, (l) => inArray(agendamentos.pacienteMedxId, l))),
  ]);
  const futuros = ags.filter((x) => x.inicio > new Date() && x.status !== "Desmarcado");
  return {
    geradoEm: new Date().toISOString(),
    observacao: "Dados guardados pelo Painel Central Clínica HE. Cadastro, prontuário e financeiro oficiais ficam no MedX.",
    cadastro: a.pacs.map((p) => ({ medxId: p.medxId, nome: p.nome, nomeSocial: p.nomeSocial, numeroFicha: p.numeroFicha, telefones: p.telefones, email: p.email, nascimento: p.nascimento, origem: p.origem, anonimizadoEm: p.anonimizadoEm })),
    conversas: a.convs.map((c) => ({ telefone: c.telefone, nomeWhatsapp: c.nomeWhatsapp, origem: c.origem, primeiroContatoEm: c.primeiroContatoEm, optOut: c.optOut, mensagens: msgs.filter((m) => m.conversaId === c.id).map(({ conversaId: _c, ...m }) => m) })),
    consentimentos: cons.map((c) => ({ finalidade: c.finalidade, situacao: c.situacao, baseLegal: c.baseLegal, origem: c.origem, em: c.em })),
    cobrancas: cobs,
    lembretes: lems,
    listaEspera: esp,
    retornos: rets,
    reativacao: reat,
    reabordagens: reab,
    posvenda: posv,
    tratamentos: trat,
    agendamentos: ags,
    resumo: {
      mensagens: msgs.length,
      consultasFuturas: futuros.length,
      tratamentosEmAndamento: trat.filter((t) => t.situacao === "em_andamento").length,
    },
  };
}

/** Oposição: o titular não recebe mais nenhuma mensagem que a clínica inicia. */
export async function pararContato(db: Db, ator: Ator, q: { telefone?: string | null; medxId?: number | null }) {
  const a = await alvo(db, q);
  const tels = [...new Set([...a.convs.map((c) => c.telefone), ...a.pacs.flatMap((p) => p.telefones)])];
  for (const t of tels) await registrarOptOut(db, ator, t, a.pacIds[0] ?? null, "pedido do titular (LGPD)");
  if (a.convIds.length) await db.update(conversas).set({ optOut: true }).where(inArray(conversas.id, a.convIds));
  return { telefones: tels.length };
}

/**
 * Anonimiza no painel: nomes, telefones e textos viram "[removido…]". Não roda para quem tem
 * consulta marcada ou tratamento em andamento (a clínica ainda precisa falar com a pessoa).
 */
export async function anonimizar(db: Db, ator: Ator, q: { telefone?: string | null; medxId?: number | null }, motivo: string) {
  const d = await dadosDoTitular(db, q);
  if (d.resumo.consultasFuturas || d.resumo.tratamentosEmAndamento)
    throw new ErroTitular(409, "Há consulta marcada ou tratamento em andamento: desmarque/encerre no MedX antes, ou use só “parar contato”.");
  await pararContato(db, ator, q);
  const a = await alvo(db, q);
  const anon = (id: string) => `anon-${id.slice(0, 8)}`;
  await db.transaction(async (tx) => {
    if (a.convIds.length) {
      await tx.update(mensagens).set({ texto: REMOVIDO, payload: null }).where(inArray(mensagens.conversaId, a.convIds));
      await tx.update(rascunhos).set({ textoIa: REMOVIDO, textoFinal: null, instrucao: null }).where(inArray(rascunhos.conversaId, a.convIds));
      await tx.update(objecaoOcorrencias).set({ texto: REMOVIDO }).where(inArray(objecaoOcorrencias.conversaId, a.convIds));
      await tx.update(reabordagemEnvios).set({ texto: null }).where(sql`${reabordagemEnvios.reabordagemId} in (select id from reabordagens where conversa_id in ${a.convIds})`);
      for (const c of a.convs) await tx.update(conversas).set({ telefone: anon(c.id), nomeWhatsapp: null, classificacaoDetalhe: null, origemDetalhe: null, optOut: true, status: "encerrada" }).where(eq(conversas.id, c.id));
      await tx.update(cobrancas).set({ pacienteNome: null, pixCopiaECola: null, payload: null }).where(inArray(cobrancas.conversaId, a.convIds));
    }
    if (a.pacIds.length)
      await tx.update(pacientes).set({ nome: "Anonimizado", nomeSocial: null, telefones: [], email: null, nascimento: null, indicadoPor: null, anonimizadoEm: new Date(), atualizadoEm: new Date() }).where(inArray(pacientes.id, a.pacIds));
    if (a.medxIds.length) {
      await tx.update(agendamentos).set({ pacienteNome: "Anonimizado", descricao: null }).where(inArray(agendamentos.pacienteMedxId, a.medxIds));
      await tx.update(lembretes).set({ nome: "Anonimizado", telefone: null, parametros: null, resposta: null }).where(inArray(lembretes.pacienteMedxId, a.medxIds));
      await tx.update(listaEspera).set({ nome: "Anonimizado", telefone: null, preferencia: null, situacao: "encerrada" }).where(inArray(listaEspera.pacienteMedxId, a.medxIds));
      await tx.update(retornos).set({ nome: "Anonimizado", telefone: null, situacao: "retirado", motivo: "LGPD" }).where(inArray(retornos.pacienteMedxId, a.medxIds));
      await tx.update(reativacaoContatos).set({ nome: "Anonimizado", telefone: null, parametros: null, situacao: "opt_out" }).where(inArray(reativacaoContatos.pacienteMedxId, a.medxIds));
      await tx.update(posvenda).set({ pacienteNome: "Anonimizado" }).where(inArray(posvenda.pacienteMedxId, a.medxIds));
      await tx.update(tratamentos).set({ pacienteNome: "Anonimizado" }).where(inArray(tratamentos.pacienteMedxId, a.medxIds));
      await tx.update(baixasDose).set({ pacienteNome: "Anonimizado" }).where(inArray(baixasDose.pacienteMedxId, a.medxIds));
      await tx.update(cobrancas).set({ pacienteNome: null, pixCopiaECola: null, payload: null }).where(inArray(cobrancas.pacienteMedxId, a.medxIds));
    }
    // Corpo cru dos webhooks com o telefone (guardado por até 90 dias).
    for (const t of a.tels) await tx.delete(webhookEventos).where(sql`${webhookEventos.payload}::text like ${"%" + t + "%"}`);
  });
  await auditar(db, ator, "lgpd.anonimizado", { entidade: "titular", entidadeId: a.medxIds[0] != null ? `medx:${a.medxIds[0]}` : `tel:…${(a.tels[0] ?? "").slice(-4)}`, dados: { motivo: motivo.slice(0, 200), conversas: a.convIds.length } });
  return { conversas: a.convIds.length, cadastros: a.pacIds.length };
}
