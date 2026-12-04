import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { consentimentos, retornos, type Usuario } from "../db/schema.js";
import type { Env } from "../env.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import { diaNaClinica } from "../lib/datas.js";
import type { Fila } from "../queue/fila.js";
import { EnvioBloqueado, enviarTemplate, optOutPara } from "./atendimento.js";
import { ErroAgenda } from "./agenda.js";
import { conversaDoTelefone, melhorTelefone, pacienteComTelefone } from "./pacientes.js";
import { primeiroNome } from "./reabordagem.js";
import { lerRegra } from "./regras.js";
import { quantosParametros, renderizarTemplate, templatesProntos } from "./templates.js";

/**
 * A5 · Lembrete de retorno no ciclo do paciente. Quem está em acompanhamento volta a cada
 * N dias (regra retorno.ciclo_dias). A leitura da agenda do MedX (a mesma da base de
 * reativação, toda madrugada) põe na lista quem está a X dias de vencer o retorno e não tem
 * consulta marcada. A atendente aprova o envio do modelo de uso "retorno"; quem marca
 * consulta sai da lista sozinho. Passou de 30 dias do vencimento sem voltar: é reativação.
 */

const DIA = 86400_000;

/** Retorno vence em ultimaConsulta + ciclo. Entra na lista entre (vencimento − antecedência) e (vencimento + 30 dias). Pura. */
export function situacaoDoCiclo(ultimaConsulta: Date, agora: Date, ciclo: number, antecedencia: number): { devidoEm: Date; naJanela: boolean } {
  const devidoEm = new Date(ultimaConsulta.getTime() + ciclo * DIA);
  const naJanela = agora.getTime() >= devidoEm.getTime() - antecedencia * DIA && agora.getTime() <= devidoEm.getTime() + 30 * DIA;
  return { devidoEm, naJanela };
}

/** Chamado na montagem da base de reativação: cria os retornos devidos e fecha os de quem marcou. */
export async function atualizarRetornos(
  db: Db,
  medx: MedxCliente | null,
  candidatos: { pacienteMedxId: number; nome: string; ultimaConsultaEm: Date | null }[],
  comConsultaFutura: Set<number>,
  agora = new Date(),
) {
  const [ciclo, antecedencia] = await Promise.all([lerRegra(db, "retorno.ciclo_dias"), lerRegra(db, "retorno.antecedencia_dias")]);
  let novos = 0;
  for (const c of candidatos) {
    if (!c.ultimaConsultaEm || comConsultaFutura.has(c.pacienteMedxId)) continue;
    const { devidoEm, naJanela } = situacaoDoCiclo(c.ultimaConsultaEm, agora, ciclo, antecedencia);
    if (!naJanela) continue;
    const [ja] = await db
      .select({ id: retornos.id })
      .from(retornos)
      .where(and(eq(retornos.pacienteMedxId, c.pacienteMedxId), eq(retornos.ultimaConsultaEm, c.ultimaConsultaEm)));
    if (ja) continue;
    let pac: Awaited<ReturnType<typeof pacienteComTelefone>> = null;
    try {
      pac = await pacienteComTelefone(db, medx, c.pacienteMedxId, c.nome);
    } catch {
      /* sem ficha: fica sem telefone */
    }
    const telefone = pac ? melhorTelefone(pac.telefones) : null;
    const optOut = telefone ? await optOutPara(db, telefone, "lembretes") : false;
    await db
      .insert(retornos)
      .values({
        pacienteMedxId: c.pacienteMedxId,
        ultimaConsultaEm: c.ultimaConsultaEm,
        pacienteId: pac?.id ?? null,
        nome: pac?.nomeSocial ?? pac?.nome ?? c.nome,
        telefone,
        devidoEm: diaNaClinica(devidoEm),
        situacao: !telefone ? "sem_telefone" : optOut ? "opt_out" : "devido",
        motivo: !telefone ? "sem celular no MedX" : optOut ? "pediu para não receber lembretes" : null,
      })
      .onConflictDoNothing();
    novos++;
  }
  // Quem está no ciclo de retorno não recebe também a reativação.
  await db.execute(sql`
    update reativacao_contatos rc set situacao = 'excluido', motivo_exclusao = 'retorno_no_ciclo', atualizado_em = now()
    from retornos r where r.paciente_medx_id = rc.paciente_medx_id and r.situacao in ('devido','enviado','respondeu','adiado')
      and rc.situacao = 'elegivel'`);
  const agendaram = await marcarQuemAgendou(db, comConsultaFutura);
  return { novos, agendaram };
}

/** Quem tem consulta marcada sai da lista (com o MedX lido agora ou pelo espelho da agenda). */
export async function marcarQuemAgendou(db: Db, comConsultaFutura?: Set<number>) {
  const ids = comConsultaFutura ? [...comConsultaFutura] : [];
  const r = await db.execute<{ id: string }>(sql`
    update retornos r set situacao = case when r.situacao in ('enviado','respondeu') then 'agendou' else 'retirado' end,
      motivo = case when r.situacao in ('enviado','respondeu') then r.motivo else 'marcou consulta' end,
      agendou_em = case when r.situacao in ('enviado','respondeu') then now() else r.agendou_em end, atualizado_em = now()
    where r.situacao in ('devido','enviado','respondeu','adiado')
      and (r.paciente_medx_id in ${ids.length ? ids : [-1]}
        or exists (select 1 from agendamentos a where a.paciente_medx_id = r.paciente_medx_id and a.status <> 0 and a.inicio > now()))
    returning r.id`);
  return r.length;
}

/** Rotina leve (a cada hora): adiados que venceram voltam; quem marcou sai. */
export async function rotinaRetornos(db: Db) {
  await db.execute(sql`update retornos set situacao = 'devido', adiado_ate = null, atualizado_em = now() where situacao = 'adiado' and adiado_ate <= current_date`);
  return { agendaram: await marcarQuemAgendou(db) };
}

export async function alterarRetorno(db: Db, u: Usuario, id: string, acao: "retirar" | "incluir" | "adiar", dias = 15) {
  const [r] = await db.select().from(retornos).where(eq(retornos.id, id));
  if (!r) throw new ErroAgenda(404, "Retorno não encontrado.");
  if (acao === "retirar") await db.update(retornos).set({ situacao: "retirado", motivo: `retirado por ${u.nome}`, atualizadoEm: new Date() }).where(eq(retornos.id, id));
  if (acao === "incluir") {
    if (!r.telefone) throw new ErroAgenda(409, "Sem celular.");
    await db.update(retornos).set({ situacao: "devido", motivo: null, adiadoAte: null, atualizadoEm: new Date() }).where(eq(retornos.id, id));
  }
  if (acao === "adiar")
    await db
      .update(retornos)
      .set({ situacao: "adiado", adiadoAte: diaNaClinica(new Date(Date.now() + dias * DIA)), motivo: `adiado por ${u.nome}`, atualizadoEm: new Date() })
      .where(eq(retornos.id, id));
}

/** Envia o modelo de retorno aos selecionados (ou a todos os devidos). */
export async function enviarRetornos(db: Db, ctx: { env: Env; fila: Fila }, u: Usuario, template: string, ids: string[] | null, ip?: string) {
  const modelo = (await templatesProntos(db, "retorno")).find((m) => m.nome === template);
  if (!modelo) throw new ErroAgenda(409, "Escolha um modelo de uso \"retorno\" aprovado pela Meta e pelo Dr. João.");
  const n = quantosParametros(modelo.corpo);
  const itens = await db
    .select()
    .from(retornos)
    .where(and(eq(retornos.situacao, "devido"), ids ? inArray(retornos.id, ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]) : undefined))
    .orderBy(asc(retornos.devidoEm));
  let enviados = 0;
  let naoSairam = 0;
  for (const r of itens) {
    try {
      const conv = await conversaDoTelefone(db, { telefone: r.telefone!, nome: r.nome, pacienteId: r.pacienteId, fila: "recepcao" });
      const quando = new Date(`${r.devidoEm}T12:00:00-03:00`);
      const mes = quando.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "long" });
      const parametros = [primeiroNome(r.nome) || "tudo bem", `o seu retorno está previsto para ${mes}`].slice(0, Math.max(1, n));
      const msg = await enviarTemplate(db, ctx.fila, ctx.env, { conversaId: conv.id, template, parametros, finalidade: "lembretes", usuarioId: u.id, ip });
      await db.insert(consentimentos).values({ telefone: conv.telefone, pacienteId: r.pacienteId, finalidade: "lembretes", situacao: "permitido", baseLegal: "execucao_contrato", origem: "lembrete de retorno do acompanhamento", registradoPor: u.id });
      await db.update(retornos).set({ situacao: "enviado", motivo: null, conversaId: conv.id, mensagemId: msg.id, enviadoEm: new Date(), atualizadoEm: new Date() }).where(eq(retornos.id, r.id));
      enviados++;
    } catch (e) {
      if (!(e instanceof EnvioBloqueado)) throw e;
      await db
        .update(retornos)
        .set({ ...(e.codigo === "opt_out" ? { situacao: "opt_out" } : {}), motivo: e.message.slice(0, 300), atualizadoEm: new Date() })
        .where(eq(retornos.id, r.id));
      naoSairam++;
    }
  }
  await auditar(db, { tipo: "usuario", usuarioId: u.id, ip }, "retornos.enviados", { entidade: "retornos", dados: { template, enviados, naoSairam } });
  return { enviados, naoSairam, exemplo: renderizarTemplate(modelo.corpo, ["Maria", "o seu retorno está previsto para janeiro"]) };
}

/** Paciente respondeu ao lembrete de retorno: vai para a atendente marcar. */
export async function respostaAoRetorno(db: Db, conversaId: string) {
  await db
    .update(retornos)
    .set({ situacao: "respondeu", respondeuEm: new Date(), atualizadoEm: new Date() })
    .where(and(eq(retornos.conversaId, conversaId), eq(retornos.situacao, "enviado")));
}

export async function telaRetornos(db: Db) {
  const [lista, modelos, ciclo, antecedencia] = await Promise.all([
    db
      .select()
      .from(retornos)
      .where(
        sql`${retornos.situacao} in ('devido','enviado','respondeu','adiado','sem_telefone') or (${retornos.atualizadoEm} > now() - interval '30 days')`,
      )
      .orderBy(asc(retornos.devidoEm))
      .limit(500),
    templatesProntos(db, "retorno"),
    lerRegra(db, "retorno.ciclo_dias"),
    lerRegra(db, "retorno.antecedencia_dias"),
  ]);
  const conta = (s: string[]) => lista.filter((r) => s.includes(r.situacao)).length;
  const enviados30 = lista.filter((r) => r.enviadoEm && r.enviadoEm.getTime() > Date.now() - 30 * DIA);
  return {
    regra: { ciclo, antecedencia },
    modelos: modelos.map((m) => ({ nome: m.nome, corpo: m.corpo })),
    resumo: {
      devidos: conta(["devido"]),
      enviados: conta(["enviado"]),
      responderam: conta(["respondeu"]),
      agendaram30: enviados30.filter((r) => r.situacao === "agendou").length,
      enviados30: enviados30.length,
    },
    itens: lista.map((r) => ({ ...r, telefoneFinal: r.telefone?.slice(-4) ?? null, telefone: undefined })),
  };
}

