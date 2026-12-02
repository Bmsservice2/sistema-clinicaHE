import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { objecaoOcorrencias, objecaoVersoes, objecoes, usuarios, type Usuario } from "../db/schema.js";

/**
 * S5 · Banco de quebra de objeções.
 * Fluxo: curadoria (BMS/direção escrevem a proposta) → aguarda aprovação → Dr. João aprova
 * (pode ajustar o texto) ou devolve com motivo. Só a resposta aprovada vai para a IA; uma
 * revisão em aprovação não tira do ar a versão em uso.
 */

export const CATEGORIAS = ["preco", "decisao", "agenda", "distancia", "convenio", "outra"] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export class ErroObjecao extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

/** Termos que sugerem conteúdo clínico numa resposta comercial (avisa, não bloqueia). */
const TERMOS_CLINICOS = [
  /\b\d+\s?(mg|mcg|ml|ui)\b/i,
  /\bdose(s|gem)?\b/i,
  /\bmedica(ção|mento|mentos)\b/i,
  /\brem[eé]dio/i,
  /\bdiagn[oó]stic/i,
  /\bcolateral|colaterais\b/i,
  /\bcontraindica/i,
  /\bresultado (do|de) exame/i,
  /\bsuspend(a|er)\b/i,
  /\bpode tomar\b/i,
];
export function avisosClinicos(texto: string | null | undefined): string[] {
  if (!texto) return [];
  return TERMOS_CLINICOS.map((r) => texto.match(r)?.[0]).filter((x): x is string => !!x);
}

/** Respostas em uso pela IA: aprovadas, inclusive as que têm revisão aguardando. */
export const condicaoEmUso = and(isNotNull(objecoes.resposta), inArray(objecoes.status, ["aprovada", "aguarda_aprovacao"]));

const aprovador = alias(usuarios, "aprovador");

export async function listarObjecoes(db: Db, f: { categoria?: string; status?: string }) {
  const filtros = [
    f.categoria && CATEGORIAS.includes(f.categoria as Categoria) ? eq(objecoes.categoria, f.categoria) : undefined,
    // "aprovada" = em uso pela IA, inclusive quando há revisão aguardando o Dr. João.
    f.status === "aprovada" ? and(condicaoEmUso, sql`${objecoes.status} <> 'arquivada'`) : f.status ? eq(objecoes.status, f.status) : undefined,
  ].filter(Boolean);
  const trecho = sql`('objecao:' || ${objecoes.numero})`;
  const linhas = await db
    .select({
      id: objecoes.id,
      numero: objecoes.numero,
      categoria: objecoes.categoria,
      gatilho: objecoes.gatilho,
      resposta: objecoes.resposta,
      proposta: objecoes.proposta,
      versao: objecoes.versao,
      status: objecoes.status,
      regra: objecoes.regra,
      origem: objecoes.origem,
      motivoDevolucao: objecoes.motivoDevolucao,
      aprovadaEm: objecoes.aprovadaEm,
      aprovadaPor: aprovador.nome,
      atualizadaEm: objecoes.atualizadaEm,
      // Usos = rascunhos enviados (aprovados ou editados) que citaram esta resposta.
      usos: sql<number>`(select count(*)::int from rascunhos r where r.status in ('aprovado','editado') and r.base_usada->'trechos' ? ${trecho})`,
      // Fechou = dessas conversas, quantas pagaram o sinal depois do envio.
      fechou: sql<number>`(select count(distinct r.conversa_id)::int from rascunhos r
        where r.status in ('aprovado','editado') and r.base_usada->'trechos' ? ${trecho}
        and exists (select 1 from cobrancas c where c.conversa_id = r.conversa_id and c.status = 'paga' and c.paga_em > r.decidido_em))`,
    })
    .from(objecoes)
    .leftJoin(aprovador, eq(aprovador.id, objecoes.aprovadaPor))
    .where(filtros.length ? and(...filtros) : undefined)
    .orderBy(objecoes.numero);

  const [c] = await db
    .select({
      total: sql<number>`count(*)::int`,
      aprovada: sql<number>`(count(*) filter (where ${objecoes.resposta} is not null and ${objecoes.status} in ('aprovada','aguarda_aprovacao')))::int`,
      aguarda_aprovacao: sql<number>`(count(*) filter (where ${objecoes.status} = 'aguarda_aprovacao'))::int`,
      curadoria: sql<number>`(count(*) filter (where ${objecoes.status} = 'curadoria'))::int`,
      arquivada: sql<number>`(count(*) filter (where ${objecoes.status} = 'arquivada'))::int`,
    })
    .from(objecoes);

  return {
    objecoes: linhas.map((o) => ({ ...o, avisos: avisosClinicos(o.proposta ?? o.resposta) })),
    contagens: (c ?? { total: 0, aprovada: 0, aguarda_aprovacao: 0, curadoria: 0, arquivada: 0 }) as Record<string, number>,
  };
}

export async function versoesDaObjecao(db: Db, id: string) {
  const autor = alias(usuarios, "autor");
  return db
    .select({ versao: objecaoVersoes.versao, resposta: objecaoVersoes.resposta, em: objecaoVersoes.em, autor: autor.nome, aprovadaPor: aprovador.nome })
    .from(objecaoVersoes)
    .leftJoin(autor, eq(autor.id, objecaoVersoes.autorId))
    .leftJoin(aprovador, eq(aprovador.id, objecaoVersoes.aprovadaPor))
    .where(eq(objecaoVersoes.objecaoId, id))
    .orderBy(desc(objecaoVersoes.versao));
}

async function carregar(db: Db, id: string) {
  const [o] = await db.select().from(objecoes).where(eq(objecoes.id, id));
  if (!o) throw new ErroObjecao(404, "Objeção não encontrada.");
  return o;
}

const ator = (u: Usuario, ip?: string): Ator => ({ tipo: "usuario", usuarioId: u.id, ip });

export async function criarObjecao(
  db: Db,
  u: Usuario,
  d: { categoria: Categoria; gatilho: string; proposta?: string | null; regra?: string | null; origem?: string; ocorrenciaId?: string | null },
  ip?: string,
) {
  const [o] = await db
    .insert(objecoes)
    .values({
      categoria: d.categoria,
      gatilho: d.gatilho.trim(),
      proposta: d.proposta?.trim() || null,
      regra: d.regra?.trim() || "sem conteúdo clínico",
      origem: d.origem ?? "equipe",
      criadaPor: u.id,
    })
    .returning();
  if (d.ocorrenciaId) {
    await db.update(objecaoOcorrencias).set({ situacao: "virou_objecao", objecaoId: o!.id }).where(eq(objecaoOcorrencias.id, d.ocorrenciaId));
  }
  await auditar(db, ator(u, ip), "objecao.criada", { entidade: "objecao", entidadeId: o!.numero, dados: { categoria: d.categoria } });
  return o!;
}

export async function editarObjecao(
  db: Db,
  u: Usuario,
  id: string,
  d: { categoria?: Categoria; gatilho?: string; proposta?: string | null; regra?: string | null },
  ip?: string,
) {
  const o = await carregar(db, id);
  if (o.status === "arquivada") throw new ErroObjecao(409, "Reative a objeção antes de editar.");
  await db
    .update(objecoes)
    .set({
      ...(d.categoria ? { categoria: d.categoria } : {}),
      ...(d.gatilho !== undefined ? { gatilho: d.gatilho.trim() } : {}),
      ...(d.proposta !== undefined ? { proposta: d.proposta?.trim() || null } : {}),
      ...(d.regra !== undefined ? { regra: d.regra?.trim() || null } : {}),
      atualizadaEm: new Date(),
    })
    .where(eq(objecoes.id, id));
  await auditar(db, ator(u, ip), "objecao.editada", { entidade: "objecao", entidadeId: o.numero });
}

export async function enviarParaAprovacao(db: Db, u: Usuario, id: string, ip?: string) {
  const o = await carregar(db, id);
  if (!o.proposta?.trim()) throw new ErroObjecao(400, "Escreva a resposta proposta antes de enviar para aprovação.");
  await db
    .update(objecoes)
    .set({ status: "aguarda_aprovacao", enviadaPor: u.id, enviadaEm: new Date(), motivoDevolucao: null, atualizadaEm: new Date() })
    .where(eq(objecoes.id, id));
  await auditar(db, ator(u, ip), "objecao.enviada_aprovacao", { entidade: "objecao", entidadeId: o.numero });
}

/** Dr. João aprova; pode ajustar o texto na hora (o ajuste vira a versão aprovada). */
export async function aprovarObjecao(db: Db, u: Usuario, id: string, textoFinal: string | null | undefined, ip?: string) {
  const o = await carregar(db, id);
  if (o.status !== "aguarda_aprovacao") throw new ErroObjecao(409, "Esta objeção não está aguardando aprovação.");
  const texto = (textoFinal ?? o.proposta ?? "").trim();
  if (!texto) throw new ErroObjecao(400, "Não há texto para aprovar.");
  const versao = o.versao + 1;
  await db.transaction(async (tx) => {
    await tx
      .update(objecoes)
      .set({ resposta: texto, proposta: null, versao, status: "aprovada", aprovadaPor: u.id, aprovadaEm: new Date(), motivoDevolucao: null, atualizadaEm: new Date() })
      .where(eq(objecoes.id, id));
    await tx.insert(objecaoVersoes).values({ objecaoId: id, versao, resposta: texto, autorId: o.enviadaPor ?? o.criadaPor, aprovadaPor: u.id });
  });
  await auditar(db, ator(u, ip), "objecao.aprovada", {
    entidade: "objecao",
    entidadeId: o.numero,
    dados: { versao, ajustada: textoFinal != null && textoFinal.trim() !== (o.proposta ?? "").trim() },
  });
}

export async function devolverObjecao(db: Db, u: Usuario, id: string, motivo: string, ip?: string) {
  const o = await carregar(db, id);
  if (o.status !== "aguarda_aprovacao") throw new ErroObjecao(409, "Esta objeção não está aguardando aprovação.");
  if (!motivo.trim()) throw new ErroObjecao(400, "Diga o que precisa mudar.");
  await db
    .update(objecoes)
    .set({ status: o.resposta ? "aprovada" : "curadoria", motivoDevolucao: motivo.trim(), atualizadaEm: new Date() })
    .where(eq(objecoes.id, id));
  await auditar(db, ator(u, ip), "objecao.devolvida", { entidade: "objecao", entidadeId: o.numero });
}

export async function arquivarObjecao(db: Db, u: Usuario, id: string, arquivar: boolean, ip?: string) {
  const o = await carregar(db, id);
  await db
    .update(objecoes)
    .set({ status: arquivar ? "arquivada" : o.resposta ? "aprovada" : "curadoria", atualizadaEm: new Date() })
    .where(eq(objecoes.id, id));
  await auditar(db, ator(u, ip), arquivar ? "objecao.arquivada" : "objecao.reativada", { entidade: "objecao", entidadeId: o.numero });
}

// ───────────── curadoria ─────────────

/** Chamado pela classificação: guarda a frase do paciente para a curadoria. */
export async function registrarOcorrencia(db: Db, d: { conversaId: string; mensagemId: string; categoria: string; texto: string }) {
  await db
    .insert(objecaoOcorrencias)
    .values({ ...d, categoria: CATEGORIAS.includes(d.categoria as Categoria) ? d.categoria : "outra", texto: d.texto.slice(0, 500) })
    .onConflictDoNothing();
}

export async function curadoria(db: Db) {
  const [novas, porCategoria, semResposta] = await Promise.all([
    db
      .select({ id: objecaoOcorrencias.id, categoria: objecaoOcorrencias.categoria, texto: objecaoOcorrencias.texto, em: objecaoOcorrencias.em })
      .from(objecaoOcorrencias)
      .where(eq(objecaoOcorrencias.situacao, "nova"))
      .orderBy(desc(objecaoOcorrencias.em))
      .limit(40),
    db
      .select({ categoria: objecaoOcorrencias.categoria, n: sql<number>`count(*)::int` })
      .from(objecaoOcorrencias)
      .where(eq(objecaoOcorrencias.situacao, "nova"))
      .groupBy(objecaoOcorrencias.categoria),
    // Categorias que aparecem nas conversas e ainda não têm nenhuma resposta aprovada.
    db.execute<{ categoria: string; n: number }>(sql`
      select oc.categoria, count(*)::int as n from ${objecaoOcorrencias} oc
      where oc.em > now() - interval '30 days' and oc.situacao <> 'ignorada'
        and not exists (select 1 from ${objecoes} o where o.categoria = oc.categoria and o.resposta is not null and o.status in ('aprovada','aguarda_aprovacao'))
      group by oc.categoria order by n desc`),
  ]);
  return { novas, porCategoria, categoriasSemResposta: [...semResposta] };
}

export async function tratarOcorrencia(db: Db, u: Usuario, id: string, acao: "ignorar" | "vincular", objecaoId?: string, ip?: string) {
  if (acao === "vincular") {
    if (!objecaoId) throw new ErroObjecao(400, "Escolha a objeção.");
    await carregar(db, objecaoId);
  }
  const r = await db
    .update(objecaoOcorrencias)
    .set(acao === "ignorar" ? { situacao: "ignorada" } : { situacao: "vinculada", objecaoId })
    .where(and(eq(objecaoOcorrencias.id, id), eq(objecaoOcorrencias.situacao, "nova")))
    .returning({ id: objecaoOcorrencias.id });
  if (!r.length) throw new ErroObjecao(404, "Ocorrência já tratada.");
  await auditar(db, ator(u, ip), `objecao.ocorrencia_${acao}`, { entidade: "ocorrencia", entidadeId: id });
}
