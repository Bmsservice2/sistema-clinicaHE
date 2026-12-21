import { and, arrayOverlaps, eq, inArray, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { consentimentos, conversas, mensagens, pacientes, rascunhos, reabordagens, templatesWhatsapp, webhookEventos } from "../db/schema.js";
import type { Env } from "../env.js";
import { lerWebhookMeta, type EcoDoCelular } from "../connectors/whatsapp/cliente.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import { normalizarTelefone, telefoneLocal, variacoesTelefone } from "../lib/telefone.js";
import { FILAS, type Fila } from "../queue/fila.js";
import { respostaAoLembrete } from "./lembretes.js";
import { respostaAoRetorno } from "./retornos.js";
import { respostaAVaga } from "./vagas.js";
import { registrarPrimeiroContato } from "./primeiroContato.js";
import { renderizarTemplate, templatePronto } from "./templates.js";

const JANELA_MS = 24 * 3600_000;

/** Pedido de saída encerra os envios na hora, antes de qualquer IA. */
export function pedidoDeSaida(texto: string | null): boolean {
  if (!texto) return false;
  const t = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
  return (
    /^(parar|pare|sair|stop|cancelar inscricao|descadastrar)[.! ]*$/.test(t) ||
    /nao (quero|desejo) (mais )?receber/.test(t) ||
    /(me )?(tire|remova|retire) (da|desta|dessa) lista/.test(t)
  );
}

/** Acha o paciente pelo telefone: primeiro no espelho local, depois na busca de contatos do MedX. */
export async function vincularPaciente(db: Db, medx: MedxCliente | null, telefone: string) {
  const vars = variacoesTelefone(telefone);
  const [local] = await db.select().from(pacientes).where(arrayOverlaps(pacientes.telefones, vars)).limit(1);
  if (local) return local;
  if (!medx) return null;
  const pagina = await medx.primeiraPaginaContatos({ busca: telefoneLocal(telefone), limit: 5 });
  const achado = pagina.items.find((c) =>
    [c.celular, c.telefoneResidencial, c.telefoneResidencialAlternativo].some((t) => {
      const n = normalizarTelefone(t);
      return n != null && vars.includes(n);
    }),
  );
  if (!achado) return null;
  const tels = [achado.celular, achado.telefoneResidencial, achado.telefoneResidencialAlternativo]
    .map(normalizarTelefone)
    .filter((t): t is string => !!t);
  const [p] = await db
    .insert(pacientes)
    .values({
      medxId: achado.id,
      nome: achado.nome ?? "Sem nome",
      nomeSocial: achado.nomeSocial,
      numeroFicha: achado.numeroFicha,
      telefones: [...new Set(tels)],
      email: achado.email,
      origem: "medx",
      sincronizadoEm: new Date(),
    })
    .onConflictDoUpdate({
      target: pacientes.medxId,
      set: { telefones: [...new Set(tels)], nome: achado.nome ?? "Sem nome", sincronizadoEm: new Date(), atualizadoEm: new Date() },
    })
    .returning();
  return p ?? null;
}

/** Processa um evento da Meta já gravado (webhook grava e responde; o worker processa). */
export async function processarWebhookMeta(db: Db, fila: Fila, medx: MedxCliente | null, eventoId: string) {
  const [ev] = await db.select().from(webhookEventos).where(eq(webhookEventos.id, eventoId));
  if (!ev || ev.processadoEm) return;
  const { mensagens: recebidas, status, ecos } = lerWebhookMeta(ev.payload);

  for (const m of recebidas) {
    const telefone = normalizarTelefone(m.de) ?? m.de;
    let [conv] = await db.select().from(conversas).where(eq(conversas.telefone, telefone));
    const novaConversa = !conv;
    if (!conv) {
      let pacienteId: string | null = null;
      try {
        pacienteId = (await vincularPaciente(db, medx, telefone))?.id ?? null;
      } catch (e) {
        console.warn("[atendimento] vínculo com o MedX falhou; segue sem paciente", e);
      }
      [conv] = await db
        .insert(conversas)
        .values({ telefone, nomeWhatsapp: m.nomePerfil, pacienteId })
        .onConflictDoNothing()
        .returning();
      conv ??= (await db.select().from(conversas).where(eq(conversas.telefone, telefone)))[0];
    }
    if (!conv) continue;

    const [nova] = await db
      .insert(mensagens)
      .values({
        conversaId: conv.id,
        direcao: "entrada",
        waMessageId: m.waMessageId,
        tipo: m.tipo,
        texto: m.texto,
        payload: m.bruto as object,
        status: "recebida",
        em: m.em,
      })
      .onConflictDoNothing({ target: mensagens.waMessageId })
      .returning();
    if (!nova) continue; // reentrega da Meta
    await registrarPrimeiroContato(db, conv, m, novaConversa);

    const saida = pedidoDeSaida(m.texto);
    await db
      .update(conversas)
      .set({
        nomeWhatsapp: m.nomePerfil ?? conv.nomeWhatsapp,
        ultimaEntradaEm: m.em,
        ultimaMensagemEm: m.em,
        janelaAte: new Date(m.em.getTime() + JANELA_MS),
        naoLidas: sql`${conversas.naoLidas} + 1`,
        status: "aberta",
        ...(saida ? { optOut: true } : {}),
      })
      .where(eq(conversas.id, conv.id));

    if (saida) {
      await registrarOptOut(db, { tipo: "webhook" }, telefone, conv.pacienteId, "mensagem do paciente");
      continue;
    }
    // Respondeu ao lembrete da consulta (A3): "sim" confirma, "remarcar" fica para a atendente.
    await respostaAoLembrete(db, conv.id, m.texto);
    // Respondeu à oferta de vaga (A4) ou ao lembrete de retorno (A5).
    await respostaAVaga(db, conv.id, m.texto);
    await respostaAoRetorno(db, conv.id);
    // Respondeu a um lote de reativação (R3).
    await db.execute(sql`
      update reativacao_contatos set situacao = 'respondeu', respondeu_em = now(), atualizado_em = now()
      where conversa_id = ${conv.id} and situacao = 'enviado'`);
    // Paciente respondeu: a cadência de reabordagem para e a conversa volta para a atendente.
    await db
      .update(reabordagens)
      .set({ status: "respondeu", atualizadaEm: new Date() })
      .where(and(eq(reabordagens.conversaId, conv.id), inArray(reabordagens.status, ["ativa", "aguarda_aprovacao"])));
    await fila.send(FILAS.iaClassificar, { mensagemId: nova.id }, { singletonKey: `cls:${conv.id}`, singletonSeconds: 5 });
  }

  // Coexistência: o que a recepção mandou pelo celular entra na conversa como resposta da clínica.
  for (const e of ecos) await registrarEcoDoCelular(db, medx, e);

  for (const s of status) {
    await db
      .update(mensagens)
      .set({ status: s.status === "failed" ? "falhou" : traduzStatus(s.status), ...(s.erro ? { erro: s.erro } : {}) })
      .where(eq(mensagens.waMessageId, s.waMessageId));
  }

  await db.update(webhookEventos).set({ processadoEm: new Date() }).where(eq(webhookEventos.id, ev.id));
}

/**
 * Mensagem enviada pelo app WhatsApp Business do celular (coexistência): grava como saída "pelo celular",
 * zera as não lidas (a conversa já foi respondida) e descarta o rascunho da IA que ficou sem sentido.
 * Reentrega da Meta não duplica (waMessageId único).
 */
export async function registrarEcoDoCelular(db: Db, medx: MedxCliente | null, e: EcoDoCelular) {
  const telefone = normalizarTelefone(e.para) ?? e.para;
  let [conv] = await db.select().from(conversas).where(eq(conversas.telefone, telefone));
  if (!conv) {
    let pacienteId: string | null = null;
    try {
      pacienteId = (await vincularPaciente(db, medx, telefone))?.id ?? null;
    } catch (err) {
      console.warn("[atendimento] vínculo com o MedX falhou; segue sem paciente", err);
    }
    [conv] = await db.insert(conversas).values({ telefone, pacienteId }).onConflictDoNothing().returning();
    conv ??= (await db.select().from(conversas).where(eq(conversas.telefone, telefone)))[0];
  }
  if (!conv) return null;
  const [nova] = await db
    .insert(mensagens)
    .values({
      conversaId: conv.id,
      direcao: "saida",
      waMessageId: e.waMessageId,
      tipo: e.tipo,
      texto: e.texto,
      payload: { ...(e.bruto as object), origem: "celular" },
      status: "enviada",
      em: e.em,
    })
    .onConflictDoNothing({ target: mensagens.waMessageId })
    .returning();
  if (!nova) return null;
  await db
    .update(conversas)
    .set({ ultimaMensagemEm: e.em, naoLidas: 0, status: "aguardando_paciente" })
    .where(and(eq(conversas.id, conv.id), sql`coalesce(${conversas.ultimaEntradaEm}, 'epoch'::timestamptz) <= ${e.em.toISOString()}::timestamptz`));
  await db
    .update(rascunhos)
    .set({ status: "substituido" })
    .where(and(eq(rascunhos.conversaId, conv.id), eq(rascunhos.status, "pendente"), sql`${rascunhos.criadoEm} <= ${e.em.toISOString()}::timestamptz`));
  return nova;
}

const traduzStatus = (s: string) => ({ sent: "enviada", delivered: "entregue", read: "lida" })[s] ?? s;

export async function registrarOptOut(db: Db, ator: Ator, telefone: string, pacienteId: string | null, origem: string) {
  for (const finalidade of ["reativacao", "marketing", "lembretes"]) {
    await db.insert(consentimentos).values({
      telefone,
      pacienteId,
      finalidade,
      situacao: "opt_out",
      origem,
      registradoPor: ator.tipo === "usuario" ? ator.usuarioId : null,
    });
  }
  await db.execute(sql`
    update ${reabordagens} set status = 'opt_out', encerrada_motivo = 'opt_out', atualizada_em = now()
    where status in ('ativa','aguarda_aprovacao','respondeu')
      and conversa_id in (select id from ${conversas} where telefone = ${telefone})`);
  await db.execute(sql`
    update reativacao_contatos set situacao = 'opt_out', atualizado_em = now()
    where situacao in ('elegivel','no_lote','enviado','respondeu') and telefone in ${variacoesTelefone(telefone)}`);
  await auditar(db, ator, "lgpd.opt_out", { entidade: "telefone", entidadeId: telefone.slice(-4), dados: { origem } });
}

// ───────────── envio ─────────────

export class EnvioBloqueado extends Error {
  /** modo = trava do ambiente · opt_out = contato pediu para sair · template · janela */
  constructor(
    motivo: string,
    public codigo: "modo" | "opt_out" | "template" | "janela" = "modo",
  ) {
    super(motivo);
    this.name = "EnvioBloqueado";
  }
}

export function conferirModoEnvio(env: Pick<Env, "WA_ENVIO" | "WA_NUMEROS_TESTE">, telefone: string) {
  if (env.WA_ENVIO === "desligado") throw new EnvioBloqueado("Envio pelo WhatsApp desligado neste ambiente (WA_ENVIO=desligado).");
  if (env.WA_ENVIO === "somente_teste" && !variacoesTelefone(telefone).some((t) => env.WA_NUMEROS_TESTE.includes(t))) {
    throw new EnvioBloqueado("Só números de teste recebem mensagens agora (WA_NUMEROS_TESTE).");
  }
}

/**
 * Enfileira uma resposta aprovada pela atendente. Texto livre só dentro da janela de 24 h;
 * fora dela, só template. Opt-out bloqueia qualquer envio que não seja resposta a pedido do paciente.
 */
export async function enviarTexto(
  db: Db,
  fila: Fila,
  env: Env,
  args: { conversaId: string; texto: string; usuarioId: string; rascunhoId?: string | null; ip?: string },
) {
  const [conv] = await db.select().from(conversas).where(eq(conversas.id, args.conversaId));
  if (!conv) throw new Error("Conversa não encontrada.");
  if (!conv.janelaAte || conv.janelaAte.getTime() < Date.now()) {
    throw new EnvioBloqueado("Fora da janela de 24 h: só é possível enviar um template aprovado.", "janela");
  }
  conferirModoEnvio(env, conv.telefone);
  const [msg] = await db
    .insert(mensagens)
    .values({
      conversaId: conv.id,
      direcao: "saida",
      tipo: "text",
      texto: args.texto,
      status: "enviando",
      enviadaPor: args.usuarioId,
      rascunhoId: args.rascunhoId ?? null,
    })
    .returning();
  await db
    .update(conversas)
    .set({ ultimaMensagemEm: new Date(), naoLidas: 0, status: "aguardando_paciente" })
    .where(and(eq(conversas.id, conv.id)));
  await fila.send(FILAS.waEnviar, { mensagemId: msg!.id });
  await auditar(db, { tipo: "usuario", usuarioId: args.usuarioId, ip: args.ip }, "conversa.enviar", {
    entidade: "conversa",
    entidadeId: conv.id,
    dados: { rascunhoId: args.rascunhoId ?? null },
  });
  return msg!;
}

/** Última decisão do contato para a finalidade (opt-out vale até novo consentimento). */
export async function optOutPara(db: Db, telefone: string, finalidade: string): Promise<boolean> {
  const [c] = await db
    .select({ situacao: consentimentos.situacao })
    .from(consentimentos)
    .where(and(eq(consentimentos.telefone, telefone), eq(consentimentos.finalidade, finalidade)))
    .orderBy(sql`${consentimentos.em} desc`)
    .limit(1);
  return c?.situacao === "opt_out";
}

/**
 * Enfileira um template aprovado (fora da janela de 24 h). Bloqueia quem pediu para sair
 * da finalidade e respeita a trava de envio do ambiente.
 */
export async function enviarTemplate(
  db: Db,
  fila: Fila,
  env: Env,
  args: { conversaId: string; template: string; parametros: string[]; finalidade: "marketing" | "lembretes" | "reativacao"; usuarioId: string; ip?: string },
) {
  const [conv] = await db.select().from(conversas).where(eq(conversas.id, args.conversaId));
  if (!conv) throw new Error("Conversa não encontrada.");
  if (conv.optOut || (await optOutPara(db, conv.telefone, args.finalidade))) {
    throw new EnvioBloqueado("Este contato pediu para não receber esse tipo de mensagem.", "opt_out");
  }
  const [t] = await db.select().from(templatesWhatsapp).where(eq(templatesWhatsapp.nome, args.template));
  if (!t) throw new EnvioBloqueado("Modelo de mensagem não encontrado.", "template");
  if (!templatePronto(t)) throw new EnvioBloqueado("O modelo precisa estar aprovado pela Meta e pelo Dr. João antes do envio.", "template");
  conferirModoEnvio(env, conv.telefone);
  const [msg] = await db
    .insert(mensagens)
    .values({
      conversaId: conv.id,
      direcao: "saida",
      tipo: "template",
      texto: renderizarTemplate(t.corpo, args.parametros),
      payload: { template: t.nome, idioma: t.idioma, parametros: args.parametros },
      status: "enviando",
      enviadaPor: args.usuarioId,
    })
    .returning();
  await db.update(conversas).set({ ultimaMensagemEm: new Date(), status: "aguardando_paciente" }).where(eq(conversas.id, conv.id));
  await fila.send(FILAS.waEnviar, { mensagemId: msg!.id });
  await auditar(db, { tipo: "usuario", usuarioId: args.usuarioId, ip: args.ip }, "conversa.enviar_template", {
    entidade: "conversa",
    entidadeId: conv.id,
    dados: { template: t.nome, finalidade: args.finalidade },
  });
  return msg!;
}
