import { eq, lt } from "drizzle-orm";
import { limparSessoesVencidas } from "../auth/sessoes.js";
import { conversas, excecoes, mensagens, webhookEventos } from "../db/schema.js";
import { WhatsappErro } from "../connectors/whatsapp/cliente.js";
import { FILAS, type NomeFila } from "../queue/fila.js";
import { conferirModoEnvio, EnvioBloqueado, processarWebhookMeta } from "../services/atendimento.js";
import { verificarConectores } from "../services/conectores.js";
import { classificarMensagem, gerarRascunho } from "../services/ia.js";
import { processarWebhookMp } from "../services/pagamentos.js";
import { rotinaSinal } from "../services/agenda.js";
import { montarLote, rotinaLembretes } from "../services/lembretes.js";
import { rotinaPosvenda } from "../services/posvenda.js";
import { sincronizarEstoque } from "../services/estoque.js";
import { conferirPayouts } from "../services/payout.js";
import { lerRegra } from "../services/regras.js";
import { sincronizarTratamentos } from "../services/aplicacao.js";
import { rotinaBaixas } from "../services/baixaDose.js";
import { rotinaRetornos } from "../services/retornos.js";
import { rotinaVagas } from "../services/vagas.js";
import { rotinaReabordagem } from "../services/reabordagem.js";
import { montarBaseReativacao, rotinaReativacao } from "../services/reativacao.js";
import { gerarContasFixas } from "../services/contasFixas.js";
import { enviarResumo } from "../services/resumoFinanceiro.js";
import { atualizarFotoMedx } from "../services/visaoFinanceira.js";
import { lancarNoMedx, caixaDeCobrancas, lerCaixaDeCobrancas, sincronizarRelatorioMp } from "../services/financeiro.js";
import { sincronizarAgenda, sincronizarContatos } from "../services/sincronizacao.js";
import { moduloLigado, type Modulo } from "../services/modulos.js";
import { excecaoDaFalha, resolverExcecoesDaTarefa } from "../services/excecoes.js";
import type { Contexto } from "../web/contexto.js";

const TITULOS: Partial<Record<NomeFila, string>> = {
  [FILAS.waEnviar]: "WhatsApp · envio de mensagem",
  [FILAS.waProcessar]: "WhatsApp · mensagem recebida",
  [FILAS.mpProcessar]: "Mercado Pago · notificação de pagamento",
  [FILAS.iaClassificar]: "Claude · classificação",
  [FILAS.iaRascunhar]: "Claude · rascunho",
  [FILAS.medxSincAgenda]: "MedX · sincronização da agenda",
  [FILAS.medxSincContatos]: "MedX · carga dos contatos",
  [FILAS.reativacaoBase]: "Reativação · montagem da base pelo MedX",
  [FILAS.agendaSinal]: "Agenda · conferência do sinal e confirmação no MedX",
  [FILAS.lembretesLote]: "Lembretes · montagem do lote do dia",
  [FILAS.posvendaRotina]: "Pós-venda · orçamentos e faturas do MedX",
  [FILAS.estoqueSinc]: "MedX · leitura do estoque",
  [FILAS.aplicacaoSinc]: "MedX · tratamentos (sessões vendidas × realizadas)",
  [FILAS.financeiroEmail]: "Financeiro · leitura do e-mail de cobranças",
  [FILAS.financeiroMedx]: "Financeiro · lançamento da conta paga no MedX",
  [FILAS.financeiroRelatorioMp]: "Financeiro · relatório do Mercado Pago",
  [FILAS.financeiroPayouts]: "Financeiro · conferência do Pix a fornecedor",
  [FILAS.financeiroFixas]: "Financeiro · contas fixas do mês",
  [FILAS.financeiroResumo]: "Financeiro · resumo por e-mail para a direção",
  [FILAS.financeiroVisao]: "Financeiro · receitas e despesas do MedX (visão geral)",
};

export async function iniciarWorker(ctx: Contexto) {
  const { db, fila, env, conectores: c } = ctx;
  // Módulo desligado na tela Módulos: as rotinas dele não rodam (a fila segue agendada e só pula).
  const ligado = (m: Modulo) => moduloLigado(db, m);

  /** Registra o handler; na última tentativa que falhar, abre uma exceção no S12. */
  async function trabalhar<D extends object>(nome: NomeFila, fn: (dados: D) => Promise<void>, simultaneos = 1) {
    await fila.work<D>(nome, { batchSize: 1, localConcurrency: simultaneos, includeMetadata: true }, async ([job]) => {
      if (!job) return;
      try {
        await fn(job.data);
        // Funcionou: as exceções abertas desta mesma tarefa se resolvem sozinhas.
        await resolverExcecoesDaTarefa(db, nome, job.data).catch((e) => console.error("[excecoes]", e));
      } catch (e) {
        if (job.retryCount >= (job as unknown as { retryLimit: number }).retryLimit) {
          await db.insert(excecoes).values({
            origem: nome.split(".")[0]!,
            titulo: TITULOS[nome] ?? nome,
            detalhe: e instanceof Error ? e.message : String(e),
            fila: nome,
            dadosJob: job.data as object,
            tentativas: job.retryCount + 1,
          });
        }
        throw e;
      }
    });
  }

  await trabalhar<{ eventoId: string }>(FILAS.waProcessar, (d) => processarWebhookMeta(db, fila, c.medx, d.eventoId), 4);
  await trabalhar<{ eventoId: string }>(
    FILAS.mpProcessar,
    async (d) => {
      const r = await processarWebhookMp(db, c.mercadopago, d.eventoId);
      // Pago: confirma no MedX já, sem esperar a rotina.
      if (r?.status === "paga") await fila.send(FILAS.agendaSinal, {}, { singletonKey: "sinal", singletonSeconds: 5 });
    },
    2,
  );
  await trabalhar(FILAS.agendaSinal, async () => {
    if (await ligado("agenda")) {
      const r = await rotinaSinal(db, { medx: c.medx, escrita: c.medxEscrita, mp: c.mercadopago });
      if (r.confirmadas || r.expiradas) console.log("[sinal]", r);
    }
    if (await ligado("confirmacoes")) {
      const l = await rotinaLembretes(db, { medx: c.medx, escrita: c.medxEscrita });
      if (l.gravadas) console.log("[lembretes] confirmações gravadas no MedX", l.gravadas);
      const v = await rotinaVagas(db);
      if (v.novas) console.log("[vagas]", v);
      await rotinaRetornos(db);
    }
    if (await ligado("aplicacoes")) await rotinaBaixas(db);
  });
  await trabalhar(FILAS.lembretesLote, async () => {
    if (!(await ligado("confirmacoes"))) return;
    // Relê a agenda antes de montar, para pegar o que foi marcado ou desmarcado agora.
    if (c.medx) await sincronizarAgenda(db, c.medx);
    console.log("[lembretes] lote", await montarLote(db, c.medx));
  });
  await trabalhar(FILAS.estoqueSinc, async () => {
    if (c.medx && (await ligado("estoque"))) console.log("[estoque]", await sincronizarEstoque(db, c.medx));
  });
  await trabalhar(FILAS.aplicacaoSinc, async () => {
    if (c.medx && (await ligado("aplicacoes"))) console.log("[aplicacao]", await sincronizarTratamentos(db, c.medx));
  });
  await trabalhar(FILAS.posvendaRotina, async () => {
    if (!c.medx || !(await ligado("reabordagem"))) return;
    console.log("[posvenda]", await rotinaPosvenda(db, c.medx));
  });
  await trabalhar<{ mensagemId: string }>(
    FILAS.iaClassificar,
    async (d) => {
      if (await ligado("conversas")) await classificarMensagem(db, fila, c.claude, d.mensagemId);
    },
    4,
  );
  await trabalhar<{ conversaId: string; mensagemId?: string; classificacao?: never; instrucao?: string }>(
    FILAS.iaRascunhar,
    async (d) => {
      if (await ligado("conversas")) await gerarRascunho(db, c.medx, c.claude, d);
    },
    4,
  );

  await trabalhar<{ mensagemId: string }>(
    FILAS.waEnviar,
    async ({ mensagemId }) => {
      const [m] = await db.select().from(mensagens).where(eq(mensagens.id, mensagemId));
      if (!m || m.waMessageId || m.status !== "enviando") return;
      const [conv] = await db.select().from(conversas).where(eq(conversas.id, m.conversaId));
      if (!conv) return;
      try {
        if (!c.whatsapp) throw new EnvioBloqueado("WhatsApp não configurado.");
        conferirModoEnvio(env, conv.telefone);
        const p = m.payload as { template?: string; idioma?: string; parametros?: string[] } | null;
        const r =
          m.tipo === "template" && p?.template
            ? await c.whatsapp.enviar({ tipo: "template", para: conv.telefone, nome: p.template, idioma: p.idioma, parametros: p.parametros })
            : await c.whatsapp.enviar({ tipo: "texto", para: conv.telefone, texto: m.texto ?? "" });
        await db.update(mensagens).set({ waMessageId: r.waMessageId, status: "enviada", erro: null }).where(eq(mensagens.id, m.id));
      } catch (e) {
        if (e instanceof EnvioBloqueado || (e instanceof WhatsappErro && e.definitivo)) {
          await db.update(mensagens).set({ status: e instanceof EnvioBloqueado ? "bloqueada" : "falhou", erro: e.message }).where(eq(mensagens.id, m.id));
          return; // não adianta repetir
        }
        throw e;
      }
    },
    2,
  );

  await trabalhar(FILAS.medxSincAgenda, async () => {
    if (c.medx) await sincronizarAgenda(db, c.medx);
  });
  await trabalhar(FILAS.medxSincContatos, async () => {
    if (!c.medx) return;
    console.log("[contatos]", await sincronizarContatos(db, c.medx));
  });
  await trabalhar(FILAS.saudeConectores, () => verificarConectores(db, env, c));
  await trabalhar(FILAS.reativacaoBase, async () => {
    if (!(await ligado("reativacao"))) return;
    if (!c.medx) throw new Error("MedX não configurado: a base de reativação vem da agenda do MedX.");
    console.log("[reativacao] base", await montarBaseReativacao(db, c.medx));
  });
  await trabalhar(FILAS.financeiroEmail, async () => {
    if ((!c.gmail && !c.microsoft) || !(await ligado("financeiro"))) return;
    console.log("[financeiro] e-mail", await lerCaixaDeCobrancas(db, await caixaDeCobrancas(db, c), c.claude));
  });
  await trabalhar<{ contaId: string }>(FILAS.financeiroMedx, async ({ contaId }) => {
    if (!(await ligado("financeiro"))) return;
    await lancarNoMedx(db, c.medxEscrita, { tipo: "sistema" }, contaId);
  });
  await trabalhar(FILAS.financeiroRelatorioMp, async () => {
    if (!c.mercadopago || !(await ligado("financeiro"))) return;
    console.log("[financeiro] mercado pago", await sincronizarRelatorioMp(db, c.mercadopago, (id) => fila.send(FILAS.financeiroMedx, { contaId: id })));
  });
  await trabalhar(FILAS.financeiroPayouts, async () => {
    if (!c.mercadopago || !(await ligado("financeiro"))) return;
    const r = await conferirPayouts(db, c.mercadopago, async (id) => {
      if (await lerRegra(db, "financeiro.lancar_medx_automatico")) await fila.send(FILAS.financeiroMedx, { contaId: id });
    });
    if (r.pagas) console.log("[financeiro] Pix a fornecedor pagos", r.pagas);
  });
  await trabalhar(FILAS.financeiroFixas, async () => {
    if (!(await ligado("financeiro"))) return;
    console.log("[financeiro] contas fixas", await gerarContasFixas(db, { tipo: "sistema" }));
  });
  await trabalhar(FILAS.financeiroResumo, async () => {
    if (!(await ligado("financeiro"))) return;
    console.log("[financeiro] resumo", await enviarResumo(db, c, { tipo: "sistema" }));
  });
  await trabalhar(FILAS.financeiroVisao, async () => {
    if (!c.medx || !(await ligado("financeiro"))) return;
    const f = await atualizarFotoMedx(db, c.medx);
    console.log("[financeiro] visão geral", f.avisos.length ? f.avisos : "ok");
  });
  await trabalhar(FILAS.reativacaoRotina, async () => {
    if (!(await ligado("reativacao"))) return;
    const r = await rotinaReativacao(db);
    if (r.agendaram) console.log("[reativacao]", r);
  });
  await trabalhar(FILAS.reabordagemRotina, async () => {
    if (!(await ligado("reabordagem"))) return;
    const r = await rotinaReabordagem(db);
    if (r.criadas || r.voltaram || r.paraAprovar) console.log("[reabordagem]", r);
  });
  await trabalhar(FILAS.limpeza, async () => {
    await limparSessoesVencidas(db);
    // Corpo cru dos webhooks guardado por 90 dias.
    await db.delete(webhookEventos).where(lt(webhookEventos.recebidoEm, new Date(Date.now() - 90 * 86400_000)));
  });
  // Tarefas mortas: o erro da rotina já virou exceção acima; a que passou do tempo máximo vira aqui.
  await fila.work(FILAS.falhas, { batchSize: 1, includeMetadata: true }, async ([job]) => {
    const ex = job && excecaoDaFalha(job, TITULOS);
    if (ex) await db.insert(excecoes).values(ex);
  });

  // Rotinas (fuso da clínica).
  const tz = env.TZ_CLINICA;
  await fila.schedule(FILAS.saudeConectores, "*/5 * * * *", {}, { tz });
  await fila.schedule(FILAS.medxSincAgenda, "*/10 6-21 * * *", {}, { tz });
  await fila.schedule(FILAS.limpeza, "30 3 * * *", {}, { tz });
  await fila.schedule(FILAS.reabordagemRotina, "5 7-20 * * *", {}, { tz });
  await fila.schedule(FILAS.agendaSinal, "*/5 * * * *", {}, { tz });
  await fila.schedule(FILAS.lembretesLote, "30 7,12 * * *", {}, { tz });
  if (c.medx) await fila.schedule(FILAS.posvendaRotina, "15 6,18 * * *", {}, { tz });
  // Estoque: ao longo do dia e às 23h50 (saldo de fim de dia, base do consumo).
  // Tratamentos: sessões realizadas mudam quando a enfermagem dá a baixa no MedX.
  if (c.medx) await fila.schedule(FILAS.aplicacaoSinc, "40 6,12,18 * * *", {}, { tz });
  if (c.medx) await fila.schedule(FILAS.estoqueSinc, "50 7-21/2,23 * * *", {}, { tz });
  await fila.schedule(FILAS.reativacaoRotina, "20 7-21 * * *", {}, { tz });
  if (c.medx) await fila.schedule(FILAS.reativacaoBase, "30 2 * * *", {}, { tz });
  // Contatos: recarga toda madrugada (6 mil contatos ≈ 1–2 min no ritmo do MedX).
  if (c.medx) await fila.schedule(FILAS.medxSincContatos, "40 1 * * *", {}, { tz });
  if (c.gmail || c.microsoft) await fila.schedule(FILAS.financeiroEmail, "*/30 7-20 * * *", {}, { tz });
  if (c.mercadopago) await fila.schedule(FILAS.financeiroPayouts, "*/10 * * * *", {}, { tz });
  if (c.mercadopago) await fila.schedule(FILAS.financeiroRelatorioMp, "0 7,13,19 * * *", {}, { tz });
  // Contas fixas do mês (aluguel, energia…) e o resumo da direção (dias úteis ou segunda, pela regra).
  await fila.schedule(FILAS.financeiroFixas, "20 6 * * *", {}, { tz });
  await fila.schedule(FILAS.financeiroResumo, "10 7 * * *", {}, { tz });
  // Visão geral do Financeiro: receitas, despesas e contas a receber do MedX, a cada 3 horas.
  if (c.medx) {
    await fila.schedule(FILAS.financeiroVisao, "25 6-21/3 * * *", {}, { tz });
    await fila.send(FILAS.financeiroVisao, {}, { singletonKey: "visao", singletonSeconds: 300 });
  }
  await fila.send(FILAS.financeiroFixas, {}, { singletonKey: "fixas", singletonSeconds: 300 });
  await fila.send(FILAS.saudeConectores, {}, { singletonKey: "saude", singletonSeconds: 30 });

  console.log("[worker] filas e rotinas ativas");
}
