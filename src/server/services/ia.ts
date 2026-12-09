import { and, asc, desc, eq, sql } from "drizzle-orm";
import { auditar } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { conversas, iaChamadas, mensagens, objecoes, pacientes, rascunhos } from "../db/schema.js";
import { IaRecusou, IaSemOrcamento, type Classificacao, type ClaudeCliente, type Turno, type UsoIa } from "../connectors/claude/cliente.js";
import { BLOCOS_PARA_IA, montarFicha } from "../connectors/claude/ficha.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import { FILAS, type Fila } from "../queue/fila.js";
import { condicaoEmUso, registrarOcorrencia } from "./objecoes.js";
import { lerRegra } from "./regras.js";

async function registrar(db: Db, finalidade: string, conversaId: string | null, u: UsoIa | null, extra: { camposFicha?: string[]; erro?: string } = {}) {
  await db.insert(iaChamadas).values({
    finalidade,
    conversaId,
    modelo: u?.modelo ?? "?",
    tokensEntrada: u?.tokensEntrada,
    tokensSaida: u?.tokensSaida,
    tokensCacheLidos: u?.tokensCacheLidos,
    tokensCacheGravados: u?.tokensCacheGravados,
    custoUsd: u ? String(u.custoUsd) : null,
    duracaoMs: u?.duracaoMs,
    stopReason: u?.stopReason,
    camposFicha: extra.camposFicha,
    erro: extra.erro,
  });
}

async function turnos(db: Db, conversaId: string): Promise<Turno[]> {
  const ms = await db
    .select({ direcao: mensagens.direcao, texto: mensagens.texto, tipo: mensagens.tipo })
    .from(mensagens)
    .where(eq(mensagens.conversaId, conversaId))
    .orderBy(desc(mensagens.em))
    .limit(20);
  return ms
    .reverse()
    .map((m) => ({ quem: m.direcao === "entrada" ? ("paciente" as const) : ("clinica" as const), texto: m.texto ?? `[${m.tipo}]` }));
}

/** Fila de destino pela classificação: caso clínico vai ao Dr. João; objeção ao comercial. */
const filaPara = (c: Classificacao) => (c.categoria === "caso_clinico" ? "clinico" : c.categoria === "objecao" ? "comercial" : null);

export async function classificarMensagem(db: Db, fila: Fila, claude: ClaudeCliente | null, mensagemId: string) {
  const [m] = await db.select().from(mensagens).where(eq(mensagens.id, mensagemId));
  if (!m) return;
  const [conv] = await db.select().from(conversas).where(eq(conversas.id, m.conversaId));
  if (!conv || !claude) return;
  try {
    const { resultado, uso } = await claude.classificar({ turnos: await turnos(db, conv.id) });
    await registrar(db, "classificar", conv.id, uso);
    const destino = filaPara(resultado);
    await db
      .update(conversas)
      .set({
        classificacao: resultado.categoria,
        classificacaoDetalhe: { objecao: resultado.objecao, urgente: resultado.urgente, resumo: resultado.resumo },
        classificadaEm: new Date(),
        ...(destino ? { fila: destino } : {}),
      })
      .where(eq(conversas.id, conv.id));
    // R3: a 1ª resposta a um lote de reativação ganha a categoria (agendar, objeção, dúvida, opt-out).
    const categoriaReativacao =
      { agendamento: "agendar", contato_novo: "agendar", remarcacao: "agendar", confirmacao: "agendar", objecao: "objecao", opt_out: "opt_out", caso_clinico: "clinico" }[
        resultado.categoria as string
      ] ?? "duvida";
    await db.execute(sql`
      update reativacao_contatos set resposta_categoria = ${categoriaReativacao}, atualizado_em = now()
      where conversa_id = ${conv.id} and respondeu_em is not null and resposta_categoria is null`);
    if (resultado.categoria === "objecao" && m.texto) {
      await registrarOcorrencia(db, { conversaId: conv.id, mensagemId: m.id, categoria: resultado.objecao ?? "outra", texto: m.texto });
    }
    await auditar(db, { tipo: "ia" }, "ia.classificou", { entidade: "conversa", entidadeId: conv.id, dados: { categoria: resultado.categoria, objecao: resultado.objecao } });
    if (resultado.categoria !== "opt_out" && resultado.categoria !== "outro") {
      await fila.send(FILAS.iaRascunhar, { conversaId: conv.id, mensagemId, classificacao: resultado });
    }
  } catch (e) {
    if (e instanceof IaSemOrcamento) return; // sem chamada, sem custo: a conversa segue sem classificação
    await registrar(db, "classificar", conv.id, e instanceof IaRecusou ? e.usoIa : null, { erro: String(e) });
    if (!(e instanceof IaRecusou)) throw e;
  }
}

/** Base estável da clínica (vai em cache no prompt): voz, regras de sinal e objeções aprovadas. */
export async function montarBase(db: Db) {
  const [voz, sinal, validade, valor] = await Promise.all([
    lerRegra(db, "voz.dr_joao"),
    lerRegra(db, "sinal.percentual"),
    lerRegra(db, "sinal.validade_horas"),
    lerRegra(db, "consulta.valor"),
  ]);
  const aprovadas = await db.select().from(objecoes).where(condicaoEmUso).orderBy(asc(objecoes.numero));
  return [
    `[voz] ${voz}`,
    `[regra:sinal] Para confirmar a consulta é cobrado um sinal de ${sinal}% pelo Pix, válido por ${validade} h. Sem o pagamento no prazo a vaga volta para a agenda.`,
    valor != null ? `[regra:valor] Valor da consulta: R$ ${valor.toFixed(2).replace(".", ",")}.` : `[regra:valor] Valor da consulta: a recepção informa (não citar valor).`,
    ...aprovadas.map((o) => `[objecao:${o.numero}] (${o.categoria}) Quando o paciente diz algo como "${o.gatilho}": ${o.resposta}`),
  ].join("\n");
}

export async function gerarRascunho(
  db: Db,
  medx: MedxCliente | null,
  claude: ClaudeCliente | null,
  args: { conversaId: string; mensagemId?: string | null; classificacao?: Classificacao | null; instrucao?: string | null },
) {
  if (!claude) return null;
  const [conv] = await db.select().from(conversas).where(eq(conversas.id, args.conversaId));
  if (!conv) return null;
  const [pac] = conv.pacienteId ? await db.select().from(pacientes).where(eq(pacientes.id, conv.pacienteId)) : [];
  const campos = await lerRegra(db, "ia.ficha.campos");
  let ctx = null;
  if (pac?.medxId != null && medx) {
    try {
      ctx = await medx.contexto(pac.medxId, [...BLOCOS_PARA_IA]);
    } catch (e) {
      console.warn("[ia] contexto do MedX indisponível; rascunho sem ficha", e);
    }
  }
  const ficha = montarFicha(ctx, { nomeWhatsapp: conv.nomeWhatsapp }, campos);
  try {
    const { resultado, uso } = await claude.rascunhar({
      base: await montarBase(db),
      ficha,
      turnos: await turnos(db, conv.id),
      classificacao: args.classificacao,
      instrucao: args.instrucao,
    });
    await registrar(db, "rascunhar", conv.id, uso, { camposFicha: Object.keys(ficha) });
    // Um rascunho pendente por conversa: o anterior vira "substituído".
    await db
      .update(rascunhos)
      .set({ status: "substituido" })
      .where(and(eq(rascunhos.conversaId, conv.id), eq(rascunhos.status, "pendente")));
    const [r] = await db
      .insert(rascunhos)
      .values({
        conversaId: conv.id,
        mensagemOrigemId: args.mensagemId ?? null,
        modelo: uso.modelo,
        textoIa: resultado.texto,
        instrucao: args.instrucao ?? null,
        baseUsada: { trechos: resultado.trechos_usados, encaminharDrJoao: resultado.encaminhar_dr_joao },
      })
      .returning();
    if (resultado.encaminhar_dr_joao) await db.update(conversas).set({ fila: "clinico" }).where(eq(conversas.id, conv.id));
    return r ?? null;
  } catch (e) {
    if (e instanceof IaSemOrcamento) return null;
    await registrar(db, "rascunhar", conv.id, e instanceof IaRecusou ? e.usoIa : null, { camposFicha: Object.keys(ficha), erro: String(e) });
    if (e instanceof IaRecusou) return null;
    throw e;
  }
}
