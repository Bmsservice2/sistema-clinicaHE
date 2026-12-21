import { and, asc, desc, eq, gte, ilike, inArray, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { normalizar, pontuarVarios } from "../lib/busca.js";
import { auditar } from "../auditoria.js";
import { pode } from "../auth/permissoes.js";
import type { Db } from "../db/client.js";
import {
  agendamentos,
  cobrancas,
  consentimentos,
  conversas,
  mensagens,
  pacientes,
  rascunhos,
  reabordagens,
  usuarios,
  type Usuario,
} from "../db/schema.js";
import type { Env } from "../env.js";
import type { Fila } from "../queue/fila.js";
import { enviarTexto } from "./atendimento.js";

/**
 * S2 · Conversas. Filas separadas por perfil; o Dr. João recebe os casos clínicos.
 * Nada sai sem o clique da atendente: o rascunho da IA vira "aprovado" (enviado como veio)
 * ou "editado" (a atendente mudou), e os dois textos ficam guardados (T1).
 */

export type NomeFilaConversa = "recepcao" | "comercial" | "clinico";
const TODAS: NomeFilaConversa[] = ["recepcao", "comercial", "clinico"];

/** Filas que o usuário enxerga. A recepção acompanha os casos clínicos que encaminhou. */
export function filasDoUsuario(u: Pick<Usuario, "perfil" | "recebeCasosClinicos">): NomeFilaConversa[] {
  const base: Record<Usuario["perfil"], NomeFilaConversa[]> = {
    admin: TODAS,
    direcao: TODAS,
    recepcao: ["recepcao", "clinico"],
    comercial: ["comercial", "recepcao"],
    enfermagem: [],
  };
  const f = new Set(base[u.perfil]);
  if (u.recebeCasosClinicos) f.add("clinico");
  return [...f];
}

/** Responder caso clínico é do Dr. João (ou de quem a direção liberar). */
export function podeResponder(u: Pick<Usuario, "perfil" | "recebeCasosClinicos">, fila: string): boolean {
  if (!pode(u.perfil, "conversas:responder")) return false;
  if (fila !== "clinico") return filasDoUsuario(u).includes(fila as NomeFilaConversa);
  return pode(u.perfil, "conversas:clinico") || u.recebeCasosClinicos;
}

const normaliza = (t: string) => t.replace(/\s+/g, " ").trim();
/** "aprovado" quando a atendente enviou o texto da IA sem mudar nada (fora espaços). */
export const decidirRascunho = (textoIa: string, textoFinal: string) => (normaliza(textoIa) === normaliza(textoFinal) ? "aprovado" : "editado");

export const GRUPOS_TIPO: Record<string, string[]> = {
  objecao: ["objecao"],
  agendar: ["agendamento", "contato_novo"],
  remarcacao: ["remarcacao", "confirmacao"],
  sinal: ["pagamento"],
  clinico: ["caso_clinico"],
};

export class ErroConversa extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

const nomeSql = sql<string>`coalesce(${pacientes.nomeSocial}, ${pacientes.nome}, ${conversas.nomeWhatsapp}, ${conversas.telefone})`;

export async function listarConversas(
  db: Db,
  u: Usuario,
  q: { fila?: string; tipo?: string; estado?: "aguardando" | "abertas" | "encerradas" | "todas"; busca?: string },
) {
  const filas = filasDoUsuario(u);
  const alvo = q.fila && filas.includes(q.fila as NomeFilaConversa) ? [q.fila] : filas;
  if (!alvo.length) return [];
  const filtros: (SQL | undefined)[] = [inArray(conversas.fila, alvo as NomeFilaConversa[])];
  if (q.estado === "encerradas") filtros.push(eq(conversas.status, "encerrada"));
  else if (q.estado !== "todas") filtros.push(ne(conversas.status, "encerrada"));
  if (q.estado === "aguardando") filtros.push(sql`${conversas.naoLidas} > 0`);
  if (q.tipo && GRUPOS_TIPO[q.tipo]) {
    const grupo = inArray(conversas.classificacao, GRUPOS_TIPO[q.tipo]!);
    filtros.push(q.tipo === "clinico" ? or(grupo, eq(conversas.fila, "clinico")) : grupo);
  }
  // Busca que tolera acentos e erros de letra: pontua os nomes de todas as conversas do filtro e fica
  // com as que parecem. "parecido" marca as achadas com algum erro (o painel mostra como sugestão).
  let pontos: Map<string, number> | null = null;
  const busca = q.busca?.trim();
  if (busca) {
    const digitos = busca.replace(/\D/g, "");
    const soNumero = digitos.length >= 4 && !/[a-z]/i.test(normalizar(busca));
    const candidatas = await db
      .select({ id: conversas.id, nome: pacientes.nome, social: pacientes.nomeSocial, whats: conversas.nomeWhatsapp, telefone: conversas.telefone })
      .from(conversas)
      .leftJoin(pacientes, eq(pacientes.id, conversas.pacienteId))
      .where(and(...filtros))
      .orderBy(desc(conversas.ultimaMensagemEm))
      .limit(5000);
    pontos = new Map();
    for (const c of candidatas) {
      const p = soNumero
        ? c.telefone.replace(/\D/g, "").includes(digitos) ? 0 : null
        : pontuarVarios(busca, [c.nome, c.social, c.whats]);
      if (p != null) pontos.set(c.id, p);
    }
    if (!pontos.size) return [];
    filtros.push(inArray(conversas.id, [...pontos.keys()].slice(0, 1000)));
  }
  const linhas = await db
    .select({
      id: conversas.id,
      nome: nomeSql,
      telefone: conversas.telefone,
      fila: conversas.fila,
      status: conversas.status,
      classificacao: conversas.classificacao,
      classificacaoDetalhe: conversas.classificacaoDetalhe,
      naoLidas: conversas.naoLidas,
      optOut: conversas.optOut,
      janelaAte: conversas.janelaAte,
      ultimaMensagemEm: conversas.ultimaMensagemEm,
      pacienteId: conversas.pacienteId,
      ultimoTexto: sql<string | null>`(select coalesce(${mensagens.texto}, '[' || ${mensagens.tipo} || ']') from ${mensagens} where ${mensagens.conversaId} = ${conversas.id} order by ${mensagens.em} desc limit 1)`,
      ultimaDirecao: sql<string | null>`(select ${mensagens.direcao} from ${mensagens} where ${mensagens.conversaId} = ${conversas.id} order by ${mensagens.em} desc limit 1)`,
      rascunhoPronto: sql<boolean>`exists(select 1 from ${rascunhos} where ${rascunhos.conversaId} = ${conversas.id} and ${rascunhos.status} = 'pendente')`,
    })
    .from(conversas)
    .leftJoin(pacientes, eq(pacientes.id, conversas.pacienteId))
    .where(and(...filtros))
    .orderBy(desc(sql`${conversas.naoLidas} > 0`), desc(conversas.ultimaMensagemEm))
    .limit(pontos ? 1000 : 150);
  if (!pontos) return linhas.map((l) => ({ ...l, parecido: false }));
  // Com busca: primeiro as achadas sem erro, depois as parecidas (menos erros primeiro).
  const ordem = new Map(linhas.map((l, i) => [l.id, i]));
  return linhas
    .map((l) => ({ ...l, parecido: (pontos!.get(l.id) ?? 0) > 0 }))
    .sort((a, b) => (pontos!.get(a.id)! - pontos!.get(b.id)!) || ordem.get(a.id)! - ordem.get(b.id)!)
    .slice(0, 150);
}

async function carregarConversa(db: Db, u: Usuario, id: string) {
  const [c] = await db.select().from(conversas).where(eq(conversas.id, id));
  if (!c || !filasDoUsuario(u).includes(c.fila)) throw new ErroConversa(404, "Conversa não encontrada.");
  return c;
}

export async function detalharConversa(db: Db, u: Usuario, id: string) {
  const c = await carregarConversa(db, u, id);
  const [pac] = c.pacienteId ? await db.select().from(pacientes).where(eq(pacientes.id, c.pacienteId)) : [];
  const agora = new Date();

  const [msgs, rascunho, proxima, ultima, cobs, consents, reab] = await Promise.all([
    db
      .select({
        id: mensagens.id,
        direcao: mensagens.direcao,
        tipo: mensagens.tipo,
        texto: mensagens.texto,
        status: mensagens.status,
        erro: mensagens.erro,
        em: mensagens.em,
        enviadaPor: sql<string | null>`coalesce(${usuarios.nome}, case when ${mensagens.payload}->>'origem' = 'celular' then 'celular da clínica' end)`,
        rascunhoId: mensagens.rascunhoId,
      })
      .from(mensagens)
      .leftJoin(usuarios, eq(usuarios.id, mensagens.enviadaPor))
      .where(eq(mensagens.conversaId, c.id))
      .orderBy(desc(mensagens.em))
      .limit(100),
    db
      .select()
      .from(rascunhos)
      .where(and(eq(rascunhos.conversaId, c.id), eq(rascunhos.status, "pendente")))
      .orderBy(desc(rascunhos.criadoEm))
      .limit(1),
    pac?.medxId != null
      ? db
          .select()
          .from(agendamentos)
          .where(and(eq(agendamentos.pacienteMedxId, pac.medxId), gte(agendamentos.inicio, agora), ne(agendamentos.status, 0)))
          .orderBy(asc(agendamentos.inicio))
          .limit(1)
      : Promise.resolve([]),
    pac?.medxId != null
      ? db
          .select()
          .from(agendamentos)
          .where(and(eq(agendamentos.pacienteMedxId, pac.medxId), lt(agendamentos.inicio, agora), inArray(agendamentos.status, [2, 10, 11])))
          .orderBy(desc(agendamentos.inicio))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({ id: cobrancas.id, valor: cobrancas.valor, status: cobrancas.status, expiraEm: cobrancas.expiraEm, pagaEm: cobrancas.pagaEm })
      .from(cobrancas)
      .where(or(eq(cobrancas.conversaId, c.id), c.pacienteId ? eq(cobrancas.pacienteId, c.pacienteId) : undefined))
      .orderBy(desc(cobrancas.criadaEm))
      .limit(3),
    db
      .selectDistinctOn([consentimentos.finalidade], {
        finalidade: consentimentos.finalidade,
        situacao: consentimentos.situacao,
        baseLegal: consentimentos.baseLegal,
        em: consentimentos.em,
      })
      .from(consentimentos)
      .where(eq(consentimentos.telefone, c.telefone))
      .orderBy(consentimentos.finalidade, desc(consentimentos.em)),
    db
      .select()
      .from(reabordagens)
      .where(and(eq(reabordagens.conversaId, c.id), inArray(reabordagens.status, ["ativa", "aguarda_aprovacao", "respondeu"])))
      .limit(1),
  ]);

  const consulta = (a: typeof agendamentos.$inferSelect | undefined) =>
    a ? { medxId: a.medxId, profissionalId: a.profissionalId, inicio: a.inicio, profissional: a.profissional, tipo: a.tipoNome, status: a.statusNome, confirmacao: a.confirmacao } : null;

  return {
    conversa: {
      id: c.id,
      nome: pac?.nomeSocial ?? pac?.nome ?? c.nomeWhatsapp ?? c.telefone,
      nomeWhatsapp: c.nomeWhatsapp,
      telefone: c.telefone,
      fila: c.fila,
      status: c.status,
      classificacao: c.classificacao,
      classificacaoDetalhe: c.classificacaoDetalhe,
      janelaAte: c.janelaAte,
      optOut: c.optOut,
      podeResponder: podeResponder(u, c.fila),
      origem: c.origem,
      origemDetalhe: c.origemDetalhe as { como?: string; indicadoPor?: string | null; titulo?: string | null; trecho?: string } | null,
      primeiroContatoEm: c.primeiroContatoEm,
    },
    paciente: pac ? { id: pac.id, medxId: pac.medxId, numeroFicha: pac.numeroFicha, nome: pac.nome, origem: pac.origem, indicadoPor: pac.indicadoPor } : null,
    mensagens: msgs.reverse(),
    rascunho: rascunho[0]
      ? {
          id: rascunho[0].id,
          texto: rascunho[0].textoIa,
          modelo: rascunho[0].modelo,
          instrucao: rascunho[0].instrucao,
          baseUsada: rascunho[0].baseUsada as { trechos?: string[]; encaminharDrJoao?: boolean } | null,
          criadoEm: rascunho[0].criadoEm,
        }
      : null,
    lateral: {
      proximaConsulta: consulta(proxima[0]),
      ultimaConsulta: consulta(ultima[0]),
      cobrancas: cobs,
      consentimentos: consents,
      reabordagem: reab[0] ? { origem: reab[0].origem, passo: reab[0].passo, totalPassos: reab[0].totalPassos, status: reab[0].status } : null,
    },
  };
}

export async function responder(
  db: Db,
  fila: Fila,
  env: Env,
  u: Usuario,
  args: { conversaId: string; texto: string; rascunhoId?: string | null; ip?: string },
) {
  const c = await carregarConversa(db, u, args.conversaId);
  if (!podeResponder(u, c.fila)) throw new ErroConversa(403, "Esta conversa está na fila clínica: só o Dr. João responde.");
  const texto = args.texto.trim();
  if (!texto) throw new ErroConversa(400, "Escreva a mensagem.");
  if (texto.length > 4096) throw new ErroConversa(400, "Mensagem longa demais para o WhatsApp (máx. 4.096 caracteres).");

  let rascunho: typeof rascunhos.$inferSelect | undefined;
  if (args.rascunhoId) {
    [rascunho] = await db.select().from(rascunhos).where(and(eq(rascunhos.id, args.rascunhoId), eq(rascunhos.conversaId, c.id)));
    if (!rascunho || rascunho.status !== "pendente") throw new ErroConversa(409, "Este rascunho já foi usado ou substituído. Recarregue a conversa.");
  }

  const msg = await enviarTexto(db, fila, env, { conversaId: c.id, texto, usuarioId: u.id, rascunhoId: rascunho?.id ?? null, ip: args.ip });

  if (rascunho) {
    const decisao = decidirRascunho(rascunho.textoIa, texto);
    await db
      .update(rascunhos)
      .set({ status: decisao, textoFinal: texto, decididoPor: u.id, decididoEm: new Date() })
      .where(eq(rascunhos.id, rascunho.id));
    await auditar(db, { tipo: "usuario", usuarioId: u.id, ip: args.ip }, `rascunho.${decisao}`, { entidade: "rascunho", entidadeId: rascunho.id });
  }
  // Respondeu: qualquer outro rascunho pendente perde o sentido.
  await db
    .update(rascunhos)
    .set({ status: "substituido" })
    .where(and(eq(rascunhos.conversaId, c.id), eq(rascunhos.status, "pendente")));
  return msg;
}

export async function descartarRascunho(db: Db, u: Usuario, rascunhoId: string, ip?: string) {
  const [r] = await db.select().from(rascunhos).where(eq(rascunhos.id, rascunhoId));
  if (!r) throw new ErroConversa(404, "Rascunho não encontrado.");
  await carregarConversa(db, u, r.conversaId);
  if (r.status !== "pendente") return;
  await db.update(rascunhos).set({ status: "descartado", decididoPor: u.id, decididoEm: new Date() }).where(eq(rascunhos.id, r.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "rascunho.descartado", { entidade: "rascunho", entidadeId: r.id });
}

export async function moverFila(db: Db, u: Usuario, conversaId: string, nova: NomeFilaConversa, ip?: string) {
  const c = await carregarConversa(db, u, conversaId);
  if (!TODAS.includes(nova)) throw new ErroConversa(400, "Fila inválida.");
  // Encaminhar ao Dr. João qualquer um pode; tirar da fila clínica só quem responde caso clínico.
  if (c.fila === "clinico" && nova !== "clinico" && !podeResponder(u, "clinico")) throw new ErroConversa(403, "Caso clínico: só o Dr. João (ou quem a direção liberar) tira da fila clínica.");
  await db.update(conversas).set({ fila: nova }).where(eq(conversas.id, c.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "conversa.fila", { entidade: "conversa", entidadeId: c.id, dados: { de: c.fila, para: nova } });
}

export async function mudarStatus(db: Db, u: Usuario, conversaId: string, acao: "encerrar" | "reabrir", ip?: string) {
  const c = await carregarConversa(db, u, conversaId);
  await db
    .update(conversas)
    .set(acao === "encerrar" ? { status: "encerrada", naoLidas: 0 } : { status: "aberta" })
    .where(eq(conversas.id, c.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, `conversa.${acao}`, { entidade: "conversa", entidadeId: c.id });
}

/** Conversa sem pacote: devolve a classificação no formato que o rascunho espera. */
export async function classificacaoAtual(db: Db, conversaId: string) {
  const [c] = await db.select({ cat: conversas.classificacao, det: conversas.classificacaoDetalhe }).from(conversas).where(eq(conversas.id, conversaId));
  if (!c?.cat) return null;
  const d = (c.det ?? {}) as { objecao?: string | null; urgente?: boolean; resumo?: string };
  return { categoria: c.cat, objecao: d.objecao ?? null, urgente: !!d.urgente, resumo: d.resumo ?? "" };
}

export async function ultimaEntrada(db: Db, conversaId: string) {
  const [m] = await db
    .select({ id: mensagens.id })
    .from(mensagens)
    .where(and(eq(mensagens.conversaId, conversaId), eq(mensagens.direcao, "entrada")))
    .orderBy(desc(mensagens.em))
    .limit(1);
  return m?.id ?? null;
}

export { carregarConversa };
