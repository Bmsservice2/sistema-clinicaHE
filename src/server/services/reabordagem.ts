import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { conversas, objecoes, pacientes, rascunhos, reabordagemEnvios, reabordagens, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import { horaDoDia, inicioDoDia } from "../lib/datas.js";
import type { Fila } from "../queue/fila.js";
import { enviarTemplate, enviarTexto } from "./atendimento.js";
import { lerRegra } from "./regras.js";
import { renderizarTemplate, templatesProntos } from "./templates.js";

/**
 * S6 · Reabordagem (T3). Quem não fechou entra numa cadência (regra reabordagem.cadencia_dias,
 * ex. 2, 5 e 15 dias). Quando chega a data, o envio do passo fica "aguardando aprovação":
 * a atendente confere a mensagem e aprova, pula ou encerra. Resposta do paciente para a
 * cadência; sinal pago ou consulta marcada contam como "voltou".
 */

export const ATIVOS = ["ativa", "aguarda_aprovacao"] as const;
const DIA = 86400_000;
export class ErroReabordagem extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

/** Envio do passo `passo`, contado a partir de `base`, sempre às 10h do dia na clínica. */
export function dataDoPasso(base: Date, cadenciaDias: number[], passo: number): Date {
  const dias = cadenciaDias[passo] ?? cadenciaDias[cadenciaDias.length - 1] ?? 3;
  return horaDoDia(new Date(base.getTime() + dias * DIA), 10);
}

/** Depois de enviar (ou pular) o passo atual: próximo passo, ou prazo final de resposta. */
export function avancar(r: { passo: number; totalPassos: number; cadenciaDias: number[] }, agora: Date, diasEsperaFinal: number) {
  const passo = r.passo + 1;
  if (passo < r.totalPassos) return { passo, status: "ativa" as const, proximoEnvioEm: dataDoPasso(agora, r.cadenciaDias, passo) };
  return { passo, status: "ativa" as const, proximoEnvioEm: new Date(agora.getTime() + diasEsperaFinal * DIA) };
}

/** Situação que a rotina aplica quando chega a data. */
export const aoVencer = (r: { passo: number; totalPassos: number }) => (r.passo >= r.totalPassos ? "encerrada" : "aguarda_aprovacao");

export const primeiroNome = (nome: string | null | undefined) => (nome?.trim().split(/\s+/)[0] ?? "").replace(/[^\p{L}'-]/gu, "") || "";

// ───────────── criação ─────────────

export async function criarReabordagem(
  db: Db,
  ator: Ator,
  args: { conversaId: string; origem: "primeira_consulta" | "protocolo" | "sinal_expirado"; automatica?: boolean; cobrancaId?: string | null; base?: Date },
) {
  const [c] = await db.select().from(conversas).where(eq(conversas.id, args.conversaId));
  if (!c) throw new ErroReabordagem(404, "Conversa não encontrada.");
  if (c.optOut) throw new ErroReabordagem(409, "Este contato pediu para não receber mensagens.");
  const [ja] = await db
    .select({ id: reabordagens.id })
    .from(reabordagens)
    .where(and(eq(reabordagens.conversaId, c.id), inArray(reabordagens.status, [...ATIVOS, "respondeu"])))
    .limit(1);
  if (ja) throw new ErroReabordagem(409, "Este contato já está em reabordagem.");

  // Resposta do banco usada por último nesta conversa (trecho "objecao:N" do rascunho enviado).
  const [usado] = await db.execute<{ numero: number | null }>(sql`
    select (regexp_match(t, '^objecao:(\\d+)$'))[1]::int as numero
    from ${rascunhos} r, jsonb_array_elements_text(r.base_usada->'trechos') t
    where r.conversa_id = ${c.id} and r.status in ('aprovado','editado') and t like 'objecao:%'
    order by r.decidido_em desc nulls last limit 1`);
  const numero = usado?.numero ?? null;
  const [obj] = numero != null ? await db.select({ id: objecoes.id, categoria: objecoes.categoria }).from(objecoes).where(eq(objecoes.numero, numero)) : [];
  const detalhe = (c.classificacaoDetalhe ?? {}) as { objecao?: string | null };

  const cadencia = await lerRegra(db, "reabordagem.cadencia_dias");
  const base = args.base ?? c.ultimaMensagemEm ?? new Date();
  const [r] = await db
    .insert(reabordagens)
    .values({
      conversaId: c.id,
      pacienteId: c.pacienteId,
      origem: args.origem,
      objecaoId: obj?.id ?? null,
      objecaoCategoria: obj?.categoria ?? detalhe.objecao ?? null,
      respostaNumero: numero,
      cobrancaId: args.cobrancaId ?? null,
      totalPassos: cadencia.length,
      cadenciaDias: cadencia,
      proximoEnvioEm: dataDoPasso(base, cadencia, 0),
      automatica: !!args.automatica,
      criadaPor: ator.tipo === "usuario" ? ator.usuarioId : null,
    })
    .returning();
  await auditar(db, ator, "reabordagem.criada", { entidade: "reabordagem", entidadeId: r!.id, dados: { origem: args.origem, automatica: !!args.automatica } });
  return r!;
}

// ───────────── leitura ─────────────

export async function listarReabordagens(db: Db, f: { origem?: string; situacao?: "ativas" | "encerradas" }) {
  const agora = new Date();
  const inicioMes = new Date(`${inicioDoDia(agora).toISOString().slice(0, 8)}01T03:00:00.000Z`);
  const nome = sql<string>`coalesce(${pacientes.nomeSocial}, ${pacientes.nome}, ${conversas.nomeWhatsapp}, ${conversas.telefone})`;
  const filtros = [
    f.origem ? eq(reabordagens.origem, f.origem) : undefined,
    f.situacao === "encerradas"
      ? inArray(reabordagens.status, ["voltou", "encerrada", "opt_out", "respondeu"])
      : inArray(reabordagens.status, [...ATIVOS, "respondeu"]),
  ].filter(Boolean);

  const [linhas, cont, modelos] = await Promise.all([
    db
      .select({
        id: reabordagens.id,
        conversaId: reabordagens.conversaId,
        nome,
        nomeWhatsapp: conversas.nomeWhatsapp,
        janelaAte: conversas.janelaAte,
        origem: reabordagens.origem,
        objecaoCategoria: reabordagens.objecaoCategoria,
        respostaNumero: reabordagens.respostaNumero,
        gatilho: objecoes.gatilho,
        passo: reabordagens.passo,
        totalPassos: reabordagens.totalPassos,
        proximoEnvioEm: reabordagens.proximoEnvioEm,
        ultimoEnvioEm: reabordagens.ultimoEnvioEm,
        status: reabordagens.status,
        encerradaMotivo: reabordagens.encerradaMotivo,
        automatica: reabordagens.automatica,
        atualizadaEm: reabordagens.atualizadaEm,
      })
      .from(reabordagens)
      .leftJoin(conversas, eq(conversas.id, reabordagens.conversaId))
      .leftJoin(pacientes, eq(pacientes.id, reabordagens.pacienteId))
      .leftJoin(objecoes, eq(objecoes.id, reabordagens.objecaoId))
      .where(and(...filtros))
      .orderBy(sql`case ${reabordagens.status} when 'aguarda_aprovacao' then 0 when 'respondeu' then 1 when 'ativa' then 2 else 3 end`, reabordagens.proximoEnvioEm, desc(reabordagens.atualizadaEm))
      .limit(300),
    db
      .select({
        emReabordagem: sql<number>`(count(*) filter (where ${reabordagens.status} in ('ativa','aguarda_aprovacao')))::int`,
        aguardando: sql<number>`(count(*) filter (where ${reabordagens.status} = 'aguarda_aprovacao'))::int`,
        responderam: sql<number>`(count(*) filter (where ${reabordagens.status} = 'respondeu'))::int`,
        voltaramMes: sql<number>`(count(*) filter (where ${reabordagens.status} = 'voltou' and ${reabordagens.atualizadaEm} >= ${inicioMes.toISOString()}::timestamptz))::int`,
        semRespostaMes: sql<number>`(count(*) filter (where ${reabordagens.status} = 'encerrada' and ${reabordagens.encerradaMotivo} = 'sem_resposta' and ${reabordagens.atualizadaEm} >= ${inicioMes.toISOString()}::timestamptz))::int`,
        optOutMes: sql<number>`(count(*) filter (where ${reabordagens.status} = 'opt_out' and ${reabordagens.atualizadaEm} >= ${inicioMes.toISOString()}::timestamptz))::int`,
        primeiraConsulta: sql<number>`(count(*) filter (where ${reabordagens.origem} in ('primeira_consulta','sinal_expirado') and ${reabordagens.status} in ('ativa','aguarda_aprovacao','respondeu')))::int`,
        protocolo: sql<number>`(count(*) filter (where ${reabordagens.origem} = 'protocolo' and ${reabordagens.status} in ('ativa','aguarda_aprovacao','respondeu')))::int`,
      })
      .from(reabordagens),
    templatesProntos(db, "reabordagem"),
  ]);

  const padrao = modelos[0];
  return {
    contagens: cont[0]!,
    modelos: modelos.map((m) => ({ nome: m.nome, corpo: m.corpo })),
    reabordagens: linhas.map((l) => {
      const parametros = [primeiroNome(l.nome)];
      return {
        ...l,
        janelaAberta: !!l.janelaAte && l.janelaAte.getTime() > agora.getTime(),
        previa: padrao ? { template: padrao.nome, parametros, texto: renderizarTemplate(padrao.corpo, parametros) } : null,
      };
    }),
  };
}

export async function enviosDaReabordagem(db: Db, id: string) {
  return db.select().from(reabordagemEnvios).where(eq(reabordagemEnvios.reabordagemId, id)).orderBy(reabordagemEnvios.passo);
}

// ───────────── decisões da atendente ─────────────

async function carregar(db: Db, id: string) {
  const [r] = await db.select().from(reabordagens).where(eq(reabordagens.id, id));
  if (!r) throw new ErroReabordagem(404, "Reabordagem não encontrada.");
  return r;
}
const cadenciaDe = async (db: Db, r: typeof reabordagens.$inferSelect) => (r.cadenciaDias?.length ? r.cadenciaDias : await lerRegra(db, "reabordagem.cadencia_dias"));

/** Aprova o envio do passo: template aprovado (fora da janela) ou texto livre (dentro da janela). */
export async function aprovarEnvio(
  db: Db,
  fila: Fila,
  env: Env,
  u: Usuario,
  id: string,
  d: { template?: string | null; parametros?: string[]; texto?: string | null },
  ip?: string,
) {
  const r = await carregar(db, id);
  if (r.status !== "aguarda_aprovacao") throw new ErroReabordagem(409, "Este envio não está aguardando aprovação.");
  if (!r.conversaId) throw new ErroReabordagem(409, "Reabordagem sem conversa.");
  const msg = d.texto?.trim()
    ? await enviarTexto(db, fila, env, { conversaId: r.conversaId, texto: d.texto.trim(), usuarioId: u.id, ip })
    : d.template
      ? await enviarTemplate(db, fila, env, { conversaId: r.conversaId, template: d.template, parametros: d.parametros ?? [], finalidade: "marketing", usuarioId: u.id, ip })
      : (() => {
          throw new ErroReabordagem(400, "Escolha o modelo de mensagem.");
        })();
  const agora = new Date();
  const prox = avancar({ ...r, cadenciaDias: await cadenciaDe(db, r) }, agora, await lerRegra(db, "reabordagem.dias_espera_resposta"));
  await db.insert(reabordagemEnvios).values({ reabordagemId: r.id, passo: r.passo, situacao: "enviado", mensagemId: msg.id, template: d.texto ? null : d.template, texto: msg.texto, decididoPor: u.id });
  await db.update(reabordagens).set({ ...prox, ultimoEnvioEm: agora, atualizadaEm: agora }).where(eq(reabordagens.id, r.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "reabordagem.envio_aprovado", { entidade: "reabordagem", entidadeId: r.id, dados: { passo: r.passo + 1 } });
}

export async function pularPasso(db: Db, u: Usuario, id: string, ip?: string) {
  const r = await carregar(db, id);
  if (r.status !== "aguarda_aprovacao") throw new ErroReabordagem(409, "Este envio não está aguardando aprovação.");
  const agora = new Date();
  const prox = avancar({ ...r, cadenciaDias: await cadenciaDe(db, r) }, agora, await lerRegra(db, "reabordagem.dias_espera_resposta"));
  await db.insert(reabordagemEnvios).values({ reabordagemId: r.id, passo: r.passo, situacao: "pulado", decididoPor: u.id });
  await db.update(reabordagens).set({ ...prox, atualizadaEm: agora }).where(eq(reabordagens.id, r.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "reabordagem.passo_pulado", { entidade: "reabordagem", entidadeId: r.id });
}

export async function adiar(db: Db, u: Usuario, id: string, dias: number, ip?: string) {
  const r = await carregar(db, id);
  if (!ATIVOS.includes(r.status as (typeof ATIVOS)[number])) throw new ErroReabordagem(409, "Reabordagem encerrada.");
  await db
    .update(reabordagens)
    .set({ status: "ativa", proximoEnvioEm: horaDoDia(new Date(Date.now() + dias * DIA), 10), atualizadaEm: new Date() })
    .where(eq(reabordagens.id, r.id));
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "reabordagem.adiada", { entidade: "reabordagem", entidadeId: r.id, dados: { dias } });
}

export async function encerrar(db: Db, ator: Ator, id: string, motivo: string) {
  const r = await carregar(db, id);
  const status = motivo === "voltou" ? "voltou" : motivo === "opt_out" ? "opt_out" : "encerrada";
  await db.update(reabordagens).set({ status, encerradaMotivo: motivo, atualizadaEm: new Date() }).where(eq(reabordagens.id, r.id));
  await auditar(db, ator, "reabordagem.encerrada", { entidade: "reabordagem", entidadeId: r.id, dados: { motivo } });
}

// ───────────── eventos e rotina ─────────────

/** Rotina (worker, de hora em hora no horário comercial). */
export async function rotinaReabordagem(db: Db) {
  const sistema: Ator = { tipo: "sistema" };
  let criadas = 0;

  if (await lerRegra(db, "reabordagem.automatica")) {
    const silencio = await lerRegra(db, "reabordagem.dias_silencio");
    // 1ª consulta: objeção, a clínica falou por último, paciente sumiu, sem sinal pago.
    const candidatas = await db.execute<{ id: string }>(sql`
      select c.id from ${conversas} c
      where c.classificacao = 'objecao' and not c.opt_out and c.status <> 'encerrada'
        and c.ultima_mensagem_em < now() - make_interval(days => ${silencio})
        and (c.ultima_entrada_em is null or c.ultima_entrada_em < c.ultima_mensagem_em)
        and not exists (select 1 from ${reabordagens} r where r.conversa_id = c.id and r.criada_em > now() - interval '60 days')
        and not exists (select 1 from cobrancas p where p.conversa_id = c.id and p.status = 'paga')
      limit 200`);
    for (const c of candidatas) {
      try {
        await criarReabordagem(db, sistema, { conversaId: c.id, origem: "primeira_consulta", automatica: true });
        criadas++;
      } catch {
        /* já em reabordagem ou opt-out */
      }
    }
    // Sinal expirado: a vaga voltou para a agenda; o contato entra na reabordagem.
    const expirados = await db.execute<{ id: string; conversa_id: string; expira_em: Date }>(sql`
      select p.id, p.conversa_id, p.expira_em from cobrancas p
      where p.status = 'expirada' and p.finalidade = 'sinal_consulta' and p.conversa_id is not null and p.expira_em > now() - interval '7 days'
        and not exists (select 1 from ${reabordagens} r where r.cobranca_id = p.id)
        and not exists (select 1 from cobrancas q where q.conversa_id = p.conversa_id and q.status = 'paga' and q.paga_em > p.expira_em)`);
    for (const p of expirados) {
      try {
        await criarReabordagem(db, sistema, { conversaId: p.conversa_id, origem: "sinal_expirado", automatica: true, cobrancaId: p.id, base: new Date(p.expira_em) });
        criadas++;
      } catch {
        /* idem */
      }
    }
  }

  // Voltou: pagou o sinal ou tem consulta marcada no MedX depois do início da reabordagem.
  const voltaram = await db.execute<{ id: string }>(sql`
    update ${reabordagens} r set status = 'voltou', encerrada_motivo = 'voltou', atualizada_em = now()
    where r.status in ('ativa','aguarda_aprovacao','respondeu')
      and (
        exists (select 1 from cobrancas p where p.conversa_id = r.conversa_id and p.status = 'paga' and p.paga_em > r.criada_em)
        or exists (select 1 from pacientes pa join agendamentos a on a.paciente_medx_id = pa.medx_id
                   where pa.id = r.paciente_id and a.status <> 0 and a.inicio > now() and a.sincronizado_em > r.criada_em
                     and coalesce(a.atualizado_em_medx, a.sincronizado_em) > r.criada_em)
      )
    returning r.id`);

  // Chegou a data: passo pronto para aprovar, ou fim da cadência sem resposta.
  const vencidas = await db
    .select()
    .from(reabordagens)
    .where(and(eq(reabordagens.status, "ativa"), sql`${reabordagens.proximoEnvioEm} <= now()`));
  let paraAprovar = 0;
  for (const r of vencidas) {
    const novo = aoVencer(r);
    await db
      .update(reabordagens)
      .set({ status: novo, ...(novo === "encerrada" ? { encerradaMotivo: "sem_resposta" } : {}), atualizadaEm: new Date() })
      .where(eq(reabordagens.id, r.id));
    if (novo === "aguarda_aprovacao") paraAprovar++;
  }
  return { criadas, voltaram: voltaram.length, paraAprovar };
}

