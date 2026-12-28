import { enviarAnexo, TIPO_ANEXO } from "../../lib/arquivos.js";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { MedxErro } from "../../connectors/medx/cliente.js";
import { EscritaBloqueada } from "../../connectors/medx/escrita.js";
import { FILAS } from "../../queue/fila.js";
import { ErroAgenda } from "../../services/agenda.js";
import { carregarConversa } from "../../services/conversas.js";
import { alterarItem, aprovarLote, montarLote, telaConfirmacoes } from "../../services/lembretes.js";
import { ErroPosvenda, iniciarSequencia, marcarPerdido, painelPosvenda } from "../../services/posvenda.js";
import { definirOrigem, ORIGENS, painelPrimeiroContato, type Origem } from "../../services/primeiroContato.js";
import { pode } from "../../auth/permissoes.js";
import { painelDirecao } from "../../services/direcao.js";
import { painelBaixas, registrarBaixa, salvarInsumo } from "../../services/baixaDose.js";
import { avisarFim, avisoDeFalta, ErroAplicacao, filaEnfermagem, procedimentosDoMedx, programarSessoes, salvarProtocolo, sugerirSessoes, sugestaoDeProtocolo } from "../../services/aplicacao.js";
import {
  alterarPedido,
  apagarOcorrencia,
  bloquearFornecedor,
  excluirFornecedor,
  configurarItem,
  editarItens,
  gerarSugeridos,
  listarOcorrencias,
  moverItem,
  mudarStatus,
  novoPedido,
  painelCompras,
  receber,
  receitaDoPedido,
  registrarOcorrencia,
  salvarFornecedor,
} from "../../services/compras.js";
import { CANAIS_PEDIDO, TIPOS_OCORRENCIA } from "../../services/fornecedorRegras.js";
import { acompanhar, ajustarItem, buscarNoMedx, deixarDeAcompanhar, ErroEstoque, painelEstoque } from "../../services/estoque.js";
import { medicaoFaltas } from "../../services/medicao.js";
import { alterarRetorno, enviarRetornos, telaRetornos } from "../../services/retornos.js";
import { descartarVaga, entrarNaEspera, oferecerVaga, preencherVaga, remarcar, sairDaEspera, telaVagas } from "../../services/vagas.js";
import { exigir, type Contexto } from "../contexto.js";

/** Etapa 2 · agenda e recorrência: A1 primeiro contato, A3–A6 (S4: lembretes, vagas, retorno, medição) e P4 pós-venda. */

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroAgenda || e instanceof ErroPosvenda || e instanceof ErroEstoque || e instanceof ErroAplicacao) return reply.code(e.status).send({ erro: e.message });
  if (e instanceof EscritaBloqueada) return reply.code(409).send({ erro: e.message, codigo: "escrita_bloqueada" });
  if (e instanceof MedxErro) return reply.code(502).send({ erro: `MedX: ${e.problema?.detail ?? e.problema?.title ?? `HTTP ${e.status}`}` });
  if (e instanceof z.ZodError) return reply.code(400).send({ erro: "Dados inválidos." });
  throw e;
}

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export function rotasEtapa2(app: FastifyInstance, ctx: Contexto) {
  const { db, env, fila, conectores: c } = ctx;

  // ───────────── A1 · primeiro contato ─────────────

  app.get("/api/primeiro-contato", { preHandler: exigir("agenda:ler") }, async (req) => {
    const { dias } = z.object({ dias: z.coerce.number().int().min(1).max(180).default(30) }).parse(req.query);
    return painelPrimeiroContato(db, dias);
  });

  app.post("/api/conversas/:id/origem", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    try {
      const id = (req.params as { id: string }).id;
      const d = z.object({ origem: z.enum(Object.keys(ORIGENS) as [Origem, ...Origem[]]), indicadoPor: z.string().max(120).nullish() }).parse(req.body);
      await carregarConversa(db, req.usuario!, id);
      await definirOrigem(db, { tipo: "usuario", usuarioId: req.usuario!.id, ip: req.ip }, id, d.origem, d.indicadoPor);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── A3 · lembretes e confirmações (S4) ─────────────

  app.get("/api/confirmacoes", { preHandler: exigir("agenda:ler") }, async (req) => {
    const q = z.object({ dia: dia.optional() }).parse(req.query);
    return {
      ...(await telaConfirmacoes(db, q.dia)),
      conectores: { medx: !!c.medx, mercadoPago: !!c.mercadopago },
      modos: { medxEscrita: env.MEDX_ESCRITA, cobranca: env.MP_COBRANCA, whatsapp: env.WA_ENVIO },
    };
  });

  app.post("/api/confirmacoes/montar", { preHandler: exigir("agenda:gravar") }, async (req, reply) => {
    try {
      const d = z.object({ dia: dia.optional() }).parse(req.body ?? {});
      return await montarLote(db, c.medx, d.dia);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/confirmacoes/itens/:id", { preHandler: exigir("cobranca:criar") }, async (req, reply) => {
    try {
      const d = z.object({ incluir: z.boolean().optional(), comSinal: z.boolean().optional() }).parse(req.body);
      await alterarItem(db, req.usuario!, (req.params as { id: string }).id, d);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/confirmacoes/aprovar", { preHandler: exigir("cobranca:criar") }, async (req, reply) => {
    try {
      const d = z.object({ dia, template: z.string().min(1).max(512) }).parse(req.body);
      const r = await aprovarLote(db, { env, fila, mp: c.mercadopago }, req.usuario!, d.dia, d.template, req.ip);
      return { enviados: r.enviados, bloqueados: r.bloqueados, optOut: r.optOut };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── A4 · remarcação, vagas e lista de espera ─────────────

  app.get("/api/vagas", { preHandler: exigir("agenda:ler") }, async () => telaVagas(db));

  app.post("/api/agenda/remarcar", { preHandler: exigir("agenda:gravar") }, async (req, reply) => {
    try {
      const d = z
        .object({ agendamentoMedxId: z.number().int(), inicio: z.string().min(16).max(40), profissionalId: z.number().int().nullish(), conversaId: z.string().uuid().nullish() })
        .parse(req.body);
      return await remarcar(db, { escrita: c.medxEscrita }, req.usuario!, d, req.ip);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/espera", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    try {
      const d = z
        .object({
          conversaId: z.string().uuid().nullish(),
          agendamentoMedxId: z.number().int().nullish(),
          nome: z.string().max(120).nullish(),
          profissionalId: z.number().int().nullish(),
          profissionalNome: z.string().max(120).nullish(),
          preferencia: z.string().max(300).nullish(),
        })
        .refine((x) => x.conversaId || x.agendamentoMedxId, "conversa ou agendamento")
        .parse(req.body);
      if (d.conversaId) await carregarConversa(db, req.usuario!, d.conversaId);
      return { id: (await entrarNaEspera(db, req.usuario!, d, req.ip)).id };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/espera/:id/sair", { preHandler: exigir("agenda:gravar") }, async (req, reply) => {
    try {
      const d = z.object({ motivo: z.string().min(2).max(200) }).parse(req.body);
      await sairDaEspera(db, req.usuario!, (req.params as { id: string }).id, d.motivo);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/vagas/:id/oferecer", { preHandler: exigir("agenda:gravar") }, async (req, reply) => {
    try {
      const d = z.object({ esperaId: z.string().uuid() }).parse(req.body);
      await oferecerVaga(db, { env, fila }, req.usuario!, (req.params as { id: string }).id, d.esperaId, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/vagas/:id/marcar", { preHandler: exigir("agenda:gravar") }, async (req, reply) => {
    try {
      const d = z.object({ esperaId: z.string().uuid() }).parse(req.body);
      await preencherVaga(db, { escrita: c.medxEscrita }, req.usuario!, (req.params as { id: string }).id, d.esperaId, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/vagas/:id/descartar", { preHandler: exigir("agenda:gravar") }, async (req, reply) => {
    try {
      await descartarVaga(db, req.usuario!, (req.params as { id: string }).id);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── A5 · retorno · A6 · medição ─────────────

  app.get("/api/retornos", { preHandler: exigir("agenda:ler") }, async () => telaRetornos(db));

  app.post("/api/retornos/:id/:acao", { preHandler: exigir("agenda:gravar") }, async (req, reply) => {
    try {
      const p = z.object({ id: z.string().uuid(), acao: z.enum(["retirar", "incluir", "adiar"]) }).parse(req.params);
      const d = z.object({ dias: z.number().int().min(1).max(120).default(15) }).parse(req.body ?? {});
      await alterarRetorno(db, req.usuario!, p.id, p.acao, d.dias);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/retornos/enviar", { preHandler: exigir("cobranca:criar") }, async (req, reply) => {
    try {
      const d = z.object({ template: z.string().min(1).max(512), ids: z.array(z.string().uuid()).max(500).nullish() }).parse(req.body);
      const r = await enviarRetornos(db, { env, fila }, req.usuario!, d.template, d.ids ?? null, req.ip);
      return { enviados: r.enviados, naoSairam: r.naoSairam };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.get("/api/medicao/faltas", { preHandler: exigir("agenda:ler") }, async (req) => {
    const { dias } = z.object({ dias: z.coerce.number().int().min(7).max(365).default(30) }).parse(req.query);
    return medicaoFaltas(db, dias);
  });

  // ───────────── E1 · estoque × mínimo × consumo ─────────────

  app.get("/api/estoque", { preHandler: exigir("estoque:ler") }, async () => ({ ...(await painelEstoque(db)), conectores: { medx: !!c.medx } }));

  app.post("/api/estoque/ler", { preHandler: exigir("estoque:ler") }, async (_req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX: o estoque vem de lá." });
    await fila.send(FILAS.estoqueSinc, {}, { singletonKey: "estoque", singletonSeconds: 30 });
    return { ok: true };
  });

  app.get("/api/estoque/buscar", { preHandler: exigir("estoque:ler") }, async (req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX." });
    try {
      const { q } = z.object({ q: z.string().max(100) }).parse(req.query);
      return await buscarNoMedx(db, c.medx, q);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/estoque/acompanhar", { preHandler: exigir("estoque:ler") }, async (req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX." });
    try {
      const d = z.object({ itens: z.array(z.object({ itemId: z.number().int(), nome: z.string().min(2).max(200) })).min(1).max(50) }).parse(req.body);
      return await acompanhar(db, c.medx, req.usuario!, d.itens);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/estoque/itens/:id/deixar", { preHandler: exigir("estoque:aprovar_pedido") }, async (req, reply) => {
    try {
      await deixarDeAcompanhar(db, req.usuario!, z.coerce.number().int().parse((req.params as { id: string }).id));
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/estoque/itens/:id", { preHandler: exigir("estoque:aprovar_pedido") }, async (req, reply) => {
    try {
      const id = z.coerce.number().int().parse((req.params as { id: string }).id);
      const d = z.object({ prazoEntregaDias: z.number().int().min(1).max(120).nullish(), observacao: z.string().max(300).nullish() }).parse(req.body);
      await ajustarItem(db, req.usuario!, id, d);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── E2–E3 · compras ─────────────

  const lerEstoque = { preHandler: exigir("estoque:ler") };
  const podeAprovar = (req: { usuario?: { perfil: Parameters<typeof pode>[0] } }) => pode(req.usuario!.perfil, "estoque:aprovar_pedido");

  app.get("/api/compras", lerEstoque, async (req) => ({ ...(await painelCompras(db)), podeAprovar: podeAprovar(req) }));

  app.post("/api/compras/sugerir", lerEstoque, async (req, reply) => {
    try {
      return await gerarSugeridos(db, req.usuario!);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/compras", lerEstoque, async (req, reply) => {
    try {
      const d = z.object({ fornecedorId: z.string().uuid().nullish() }).parse(req.body ?? {});
      return { id: (await novoPedido(db, req.usuario!, d.fornecedorId ?? null)).id };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/compras/:id/itens", lerEstoque, async (req, reply) => {
    try {
      const d = z.object({ itens: z.array(z.object({ itemId: z.number().int(), quantidade: z.number().min(0).max(1_000_000) })).min(1).max(200) }).parse(req.body);
      await editarItens(db, req.usuario!, (req.params as { id: string }).id, d.itens);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/compras/:id/dados", lerEstoque, async (req, reply) => {
    try {
      const d = z
        .object({
          fornecedorId: z.string().uuid().nullish(),
          observacao: z.string().max(500).nullish(),
          receita: z.object({ nome: z.string().min(1).max(200), tipo: z.string().regex(TIPO_ANEXO, "Envie a receita em PDF, PNG ou JPG."), base64: z.string().min(10).max(8_000_000) }).nullish(),
        })
        .parse(req.body);
      await alterarPedido(db, req.usuario!, (req.params as { id: string }).id, d);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.get("/api/compras/:id/receita", { preHandler: exigir("estoque:aprovar_pedido") }, async (req, reply) => {
    try {
      const r = await receitaDoPedido(db, (req.params as { id: string }).id);
      return enviarAnexo(reply, { nome: r.nome, tipo: r.tipo, conteudo: r.arquivo });
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // Exceções por fornecedor: troca o item de fornecedor (promoção, falta, fornecedor bloqueado).
  app.post("/api/compras/:id/mover", lerEstoque, async (req, reply) => {
    try {
      const id = z.string().uuid().parse((req.params as { id: string }).id);
      const d = z.object({ itemId: z.number().int(), fornecedorId: z.string().uuid() }).parse(req.body);
      return await moverItem(db, req.usuario!, id, d.itemId, d.fornecedorId, podeAprovar(req));
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/compras/:id/:acao", lerEstoque, async (req, reply) => {
    try {
      const p = z.object({ id: z.string().uuid(), acao: z.enum(["pedir_aprovacao", "aprovar", "devolver", "enviado", "cancelar", "receber"]) }).parse(req.params);
      // Aprovar e devolver são da direção: recusa antes de abrir o pedido.
      if ((p.acao === "aprovar" || p.acao === "devolver") && !podeAprovar(req)) return reply.code(403).send({ erro: "Só a direção aprova ou devolve pedido de compra." });
      if (p.acao === "receber") {
        const d = z.object({ itens: z.array(z.object({ itemId: z.number().int(), quantidade: z.number().min(0) })).min(1) }).parse(req.body);
        return await receber(db, req.usuario!, p.id, d.itens);
      }
      const d = z.object({ motivo: z.string().max(300).nullish(), como: z.enum(["whatsapp", "email", "telefone", "outro"]).nullish() }).parse(req.body ?? {});
      await mudarStatus(db, req.usuario!, p.id, p.acao, { ...d, podeAprovar: podeAprovar(req) });
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/fornecedores", { preHandler: exigir("estoque:aprovar_pedido") }, async (req, reply) => {
    try {
      const d = z
        .object({
          id: z.string().uuid().nullish(),
          nome: z.string().min(2).max(120),
          contato: z.string().max(120).nullish(),
          telefone: z.string().max(30).nullish(),
          email: z.string().email().nullish().or(z.literal("")),
          prazoEntregaDias: z.number().int().min(1).max(120).nullish(),
          observacao: z.string().max(300).nullish(),
          ativo: z.boolean().optional(),
          canalPedido: z.enum(CANAIS_PEDIDO).nullish(),
          receitaNoPedido: z.boolean().optional(),
          pedidoMinimo: z.number().min(0).max(1_000_000).nullish(),
          diasEntrega: z.array(z.number().int().min(0).max(6)).max(7).nullish(),
        })
        .parse(req.body);
      return { id: (await salvarFornecedor(db, req.usuario!, d)).id };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/fornecedores/:id/bloqueio", { preHandler: exigir("estoque:aprovar_pedido") }, async (req, reply) => {
    try {
      const id = z.string().uuid().parse((req.params as { id: string }).id);
      const d = z.object({ bloqueado: z.boolean(), motivo: z.string().max(300).nullish() }).parse(req.body);
      await bloquearFornecedor(db, req.usuario!, id, d);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.delete("/api/fornecedores/:id", { preHandler: exigir("estoque:aprovar_pedido") }, async (req, reply) => {
    try {
      return { ok: true, ...(await excluirFornecedor(db, req.usuario!, z.string().uuid().parse((req.params as { id: string }).id))) };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // Ocorrências: a enfermagem registra o problema na entrega (estoque:ler); apagar a manual é da direção.
  app.get("/api/fornecedores/:id/ocorrencias", lerEstoque, async (req, reply) => {
    try {
      return await listarOcorrencias(db, z.string().uuid().parse((req.params as { id: string }).id));
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/fornecedores/:id/ocorrencias", lerEstoque, async (req, reply) => {
    try {
      const id = z.string().uuid().parse((req.params as { id: string }).id);
      const d = z.object({ tipo: z.enum(TIPOS_OCORRENCIA), descricao: z.string().max(500).nullish(), pedidoId: z.string().uuid().nullish() }).parse(req.body);
      return { id: (await registrarOcorrencia(db, req.usuario!, id, d)).id };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.delete("/api/fornecedores/:id/ocorrencias/:ocorrenciaId", { preHandler: exigir("estoque:aprovar_pedido") }, async (req, reply) => {
    try {
      const p = z.object({ id: z.string().uuid(), ocorrenciaId: z.string().uuid() }).parse(req.params);
      await apagarOcorrencia(db, req.usuario!, p.id, p.ocorrenciaId);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/estoque/itens/:id/compra", { preHandler: exigir("estoque:aprovar_pedido") }, async (req, reply) => {
    try {
      const id = z.coerce.number().int().parse((req.params as { id: string }).id);
      const d = z
        .object({ fornecedorId: z.string().uuid().nullish(), fornecedorAlternativoId: z.string().uuid().nullish(), controlado: z.boolean().optional(), custoUnitario: z.number().min(0).nullish() })
        .parse(req.body);
      await configurarItem(db, req.usuario!, id, d);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── P1–P3 · aplicação ─────────────

  const lerAplic = { preHandler: exigir("aplicacoes:registrar") };
  app.get("/api/aplicacoes", lerAplic, async () => ({ ...(await filaEnfermagem(db)), conectores: { medx: !!c.medx }, modos: { medxEscrita: env.MEDX_ESCRITA } }));

  app.post("/api/aplicacoes/ler", lerAplic, async (_req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX." });
    await fila.send(FILAS.aplicacaoSinc, {}, { singletonKey: "aplicacao", singletonSeconds: 30 });
    return { ok: true };
  });

  app.get("/api/aplicacoes/procedimentos", lerAplic, async (_req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX." });
    try {
      const [procs, profs] = await Promise.all([procedimentosDoMedx(c.medx), c.medx.catalogosAgenda()]);
      return {
        procedimentos: procs.map((p) => ({ ...p, sugestao: sugestaoDeProtocolo(p.nome) })),
        profissionais: (profs.profissionais ?? []).map((p) => ({ id: p.id, nome: p.nome ?? `#${p.id}` })),
        tipos: (profs.tipos ?? []).map((t) => t.nome).filter((t): t is string => !!t),
      };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  const esquemaProtocolo = z.object({
    procedimentoId: z.number().int(),
    nome: z.string().min(2).max(200),
    sessoesPadrao: z.number().int().min(1).max(100).nullish(),
    intervaloDias: z.number().int().min(1).max(180),
    duracaoMinutos: z.number().int().min(5).max(240).optional(),
    ativo: z.boolean().optional(),
    tiposAgenda: z.array(z.string().max(80)).max(10).optional(),
  });

  app.post("/api/aplicacoes/protocolos", { preHandler: exigir("regras:editar") }, async (req, reply) => {
    try {
      await salvarProtocolo(db, req.usuario!, esquemaProtocolo.parse(req.body));
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // Cadastro em lote (as sugestões revisadas): tudo ou nada.
  app.post("/api/aplicacoes/protocolos/lote", { preHandler: exigir("regras:editar") }, async (req, reply) => {
    try {
      const { protocolos } = z.object({ protocolos: z.array(esquemaProtocolo).min(1).max(150) }).parse(req.body);
      if (new Set(protocolos.map((p) => p.procedimentoId)).size !== protocolos.length) return reply.code(400).send({ erro: "Procedimento repetido na lista." });
      await db.transaction(async (tx) => {
        for (const p of protocolos) await salvarProtocolo(tx as unknown as typeof db, req.usuario!, p);
      });
      return { ok: true, salvos: protocolos.length };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/aplicacoes/tratamentos/:id/programar", lerAplic, async (req, reply) => {
    try {
      const d = z
        .object({
          primeira: z.string().min(16).max(40),
          profissionalId: z.number().int().nullish(),
          quantidade: z.number().int().min(1).max(50).nullish(),
          intervaloDias: z.number().int().min(1).max(180).nullish(),
          datas: z.array(z.string().min(16).max(40)).max(50).nullish(),
        })
        .parse(req.body);
      return await programarSessoes(db, { escrita: c.medxEscrita }, req.usuario!, (req.params as { id: string }).id, d, req.ip);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/aplicacoes/tratamentos/:id/sugerir", lerAplic, async (req, reply) => {
    try {
      const d = z
        .object({ primeira: z.string().min(16).max(40), profissionalId: z.number().int().nullish(), quantidade: z.number().int().min(1).max(50).nullish(), intervaloDias: z.number().int().min(1).max(180).nullish() })
        .parse(req.body);
      return await sugerirSessoes(db, c.medx, z.string().uuid().parse((req.params as { id: string }).id), d);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/aplicacoes/tratamentos/:id/aviso-falta", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    try {
      return await avisoDeFalta(db, c.medx, req.usuario!, z.string().uuid().parse((req.params as { id: string }).id));
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/aplicacoes/tratamentos/:id/avisar-fim", { preHandler: exigir("conversas:responder") }, async (req, reply) => {
    try {
      await avisarFim(db, { env, fila, medx: c.medx }, req.usuario!, (req.params as { id: string }).id, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── E4 · baixa por dose ─────────────

  app.get("/api/aplicacoes/baixas", lerAplic, async (req) => {
    const { dias } = z.object({ dias: z.coerce.number().int().min(7).max(120).default(30) }).parse(req.query);
    return { ...(await painelBaixas(db, dias)), modos: { medxEscrita: env.MEDX_ESCRITA } };
  });

  app.post("/api/aplicacoes/insumos", { preHandler: exigir("regras:editar") }, async (req, reply) => {
    try {
      const d = z.object({ procedimentoId: z.number().int(), itemId: z.number().int(), quantidade: z.number().min(0).max(10_000) }).parse(req.body);
      await salvarInsumo(db, req.usuario!, d);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/aplicacoes/baixas/:id", lerAplic, async (req, reply) => {
    try {
      const d = z
        .object({
          acao: z.enum(["gravar", "no_medx", "nao_usou"]),
          itens: z
            .array(z.object({ itemId: z.number().int(), nome: z.string().max(200), quantidade: z.number().min(0).max(10_000), lote: z.string().max(60).nullable(), validade: z.string().max(30).nullable() }))
            .max(50)
            .nullish(),
        })
        .parse(req.body);
      const id = z.string().uuid().parse((req.params as { id: string }).id);
      return await registrarBaixa(db, { escrita: c.medxEscrita }, req.usuario!, id, d.acao, d.itens ?? null, req.ip);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── S11 · painel da direção ─────────────

  app.get("/api/direcao", { preHandler: exigir("direcao:ler") }, async (req) => {
    const { dias } = z.object({ dias: z.coerce.number().int().min(7).max(365).default(30) }).parse(req.query);
    return painelDirecao(db, dias);
  });

  // ───────────── P4 · pós-venda de protocolo ─────────────

  app.get("/api/posvenda", { preHandler: exigir("reabordagem:aprovar") }, async (req) => {
    const { dias } = z.object({ dias: z.coerce.number().int().min(7).max(365).default(90) }).parse(req.query);
    return { ...(await painelPosvenda(db, dias)), conectores: { medx: !!c.medx } };
  });

  app.post("/api/posvenda/ler", { preHandler: exigir("reabordagem:aprovar") }, async (_req, reply) => {
    if (!c.medx) return reply.code(503).send({ erro: "Configure o MedX: orçamentos e faturas vêm de lá." });
    await fila.send(FILAS.posvendaRotina, {}, { singletonKey: "posvenda", singletonSeconds: 30 });
    return { ok: true };
  });

  app.post("/api/posvenda/:id/sequencia", { preHandler: exigir("reabordagem:aprovar") }, async (req, reply) => {
    try {
      const r = await iniciarSequencia(db, c.medx, { tipo: "usuario", usuarioId: req.usuario!.id, ip: req.ip }, (req.params as { id: string }).id);
      return { reabordagemId: r.id };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/posvenda/:id/perdido", { preHandler: exigir("reabordagem:aprovar") }, async (req, reply) => {
    try {
      const d = z.object({ motivo: z.string().min(2).max(300) }).parse(req.body);
      await marcarPerdido(db, req.usuario!, (req.params as { id: string }).id, d.motivo, req.ip);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });
}
