import type { FastifyInstance, FastifyReply } from "fastify";
import { eq } from "drizzle-orm";
import { sincronizacoes } from "../../db/schema.js";
import { z } from "zod";
import { enviarAnexo, TIPO_ANEXO } from "../../lib/arquivos.js";
import { IaRecusou, IaSemOrcamento } from "../../connectors/claude/cliente.js";
import { lerLinhaDigitavel } from "../../lib/boleto.js";
import { FILAS } from "../../queue/fila.js";
import {
  aprovarPagamento,
  arquivoDaConta,
  anexarComprovante,
  comprovanteDaConta,
  gastosPorCategoria,
  contasDaCategoria,
  cancelarConta,
  contaDeArquivo,
  caixaDeCobrancas,
  emailParaConta,
  ignorarEmail,
  listarEmails,
  editarConta,
  ErroFinanceiro,
  ignorarMovimento,
  importarMovimentos,
  lerRelatorioMp,
  marcarPaga,
  movimentosDoMes,
  painelFinanceiro,
  TIPOS_MOVIMENTO,
  registrarConta,
  naoEDuplicada,
  reconferirDuplicadas,
  relerPdfsComSenha,
} from "../../services/financeiro.js";
import { definirChavePix, pagarViaPix } from "../../services/payout.js";
import { gravarRegra, lerRegra } from "../../services/regras.js";
import { CATEGORIAS, CHAVES_CATEGORIA } from "../../services/categorias.js";
import { ErroFixa, gerarContasFixas, listarFixas, salvarFixa } from "../../services/contasFixas.js";
import { fechamentoDoMes } from "../../services/fechamento.js";
import { configuracaoMedx } from "../../services/medxFinanceiro.js";
import { detalheCaixa, previsaoCaixa } from "../../services/previsaoCaixa.js";
import { aReceber, detalheFinanceiro, lerConferenciaMedx, TIPOS_DETALHE, visaoFinanceira } from "../../services/visaoFinanceira.js";
import { destinatarios, enviarResumo, montarResumo } from "../../services/resumoFinanceiro.js";
import { auditar } from "../../auditoria.js";
import { diaNaClinica } from "../../lib/datas.js";
import { atorDe, exigir, type Contexto } from "../contexto.js";

const Dados = z.object({
  fornecedor: z.string().min(1).max(120),
  descricao: z.string().max(300).nullish(),
  valor: z.number().min(0).max(10_000_000).nullish(),
  vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  linhaDigitavel: z.string().max(80).nullish(),
  pixCopiaECola: z.string().max(600).nullish(),
  centro: z.enum(["clinica", "socia"]).nullish(),
  numeroDocumento: z.string().max(40).nullish(),
  parcela: z.string().regex(/^\d{1,3}\/\d{1,3}$/, "Parcela no formato 1/3").nullish(),
  categoria: z.enum(CHAVES_CATEGORIA as [string, ...string[]]).nullish(),
});

const DadosFixa = z.object({
  fornecedor: z.string().trim().min(1).max(120),
  descricao: z.string().max(300).nullish(),
  valor: z.number().min(0).max(10_000_000).nullish(),
  valorVariavel: z.boolean().optional(),
  diaVencimento: z.number().int().min(1).max(31),
  categoria: z.enum(CHAVES_CATEGORIA as [string, ...string[]]).nullish(),
  centro: z.enum(["clinica", "socia"]).optional(),
  ativa: z.boolean().optional(),
});
const Mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const ARQUIVO_MAX = 8 * 1024 * 1024;

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroFinanceiro || e instanceof ErroFixa) return reply.code(e.status).send({ erro: e.message });
  if (e instanceof z.ZodError) return reply.code(400).send({ erro: "Dados inválidos." });
  throw e;
}

export function rotasFinanceiro(app: FastifyInstance, ctx: Contexto) {
  const { db, fila, conectores } = ctx;
  const ler = { preHandler: exigir("financeiro:ler") };
  const aprova = { preHandler: exigir("financeiro:aprovar") };
  const id = (req: { params: unknown }) => (req.params as { id: string }).id;
  const lancarSeAutomatico = async (contaId: string) => {
    if (await lerRegra(db, "financeiro.lancar_medx_automatico")) await fila.send(FILAS.financeiroMedx, { contaId });
  };

  app.get("/api/financeiro", ler, async (req) => {
    const q = z.object({ status: z.string().optional(), centro: z.string().optional(), filtro: z.string().optional(), dia: z.string().optional() }).parse(req.query);
    return {
      ...(await painelFinanceiro(db, q)),
      conectores: { email: !!(conectores.gmail || conectores.microsoft), ia: !!conectores.claude, mercadoPago: !!conectores.mercadopago, medx: !!conectores.medx },
      modoPayout: ctx.env.MP_PAYOUT,
    };
  });

  /** Confere uma linha digitável (para preencher o formulário). */
  app.post("/api/financeiro/linha", ler, async (req) => {
    const { linha } = z.object({ linha: z.string().max(80) }).parse(req.body);
    return lerLinhaDigitavel(linha) ?? { valido: false, erro: "tamanho inválido" };
  });

  app.post("/api/financeiro/contas", ler, async (req, reply) => {
    try {
      const d = Dados.parse(req.body);
      const c = await registrarConta(db, atorDe(req), { ...d, origem: "manual" });
      return { id: c?.id, status: c?.status, leitura: c?.leitura };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  /** Boleto/fatura em PDF ou foto: a IA lê; sem IA, a conta entra para ser preenchida. */
  app.post("/api/financeiro/contas/arquivo", { ...ler, bodyLimit: 12 * 1024 * 1024 }, async (req, reply) => {
    const c = z
      .object({ nome: z.string().max(200), tipo: z.string().regex(TIPO_ANEXO), base64: z.string().max(Math.ceil(ARQUIVO_MAX * 1.37)) })
      .safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Envie um PDF, PNG ou JPG de até 8 MB." });
    try {
      const conta = conectores.claude
        ? await contaDeArquivo(db, conectores.claude, atorDe(req), c.data)
        : await registrarConta(db, atorDe(req), { fornecedor: c.data.nome.replace(/\.[a-z]+$/i, "").slice(0, 80), origem: "upload", arquivo: c.data });
      return { id: conta?.id, leitura: conta?.leitura, lidoPorIa: !!conectores.claude };
    } catch (e) {
      if (e instanceof IaRecusou) return reply.code(422).send({ erro: "A IA não conseguiu ler o arquivo. Cadastre à mão." });
      if (e instanceof IaSemOrcamento) return reply.code(429).send({ erro: `${e.message} Cadastre à mão.` });
      return tratar(reply, e);
    }
  });

  app.patch("/api/financeiro/contas/:id", ler, async (req, reply) => {
    try {
      await editarConta(db, atorDe(req), id(req), Dados.partial().parse(req.body) as Parameters<typeof editarConta>[3]);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/financeiro/contas/:id/aprovar", aprova, async (req, reply) => {
    try {
      await aprovarPagamento(db, atorDe(req), id(req));
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // C5 · chave Pix do fornecedor e envio do Pix pelo painel (API Payouts).
  app.post("/api/financeiro/contas/:id/chave-pix", aprova, async (req, reply) => {
    try {
      const { chave } = z.object({ chave: z.string().min(3).max(120) }).parse(req.body);
      return await definirChavePix(db, atorDe(req), id(req), chave);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/financeiro/contas/:id/pagar-pix", aprova, async (req, reply) => {
    try {
      const r = await pagarViaPix(db, { env: ctx.env, mp: conectores.mercadopago }, req.usuario!, id(req), req.ip);
      await fila.send(FILAS.financeiroPayouts, {}, { startAfter: 20, singletonKey: "payouts", singletonSeconds: 20 });
      return r;
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/financeiro/contas/:id/paga", aprova, async (req, reply) => {
    try {
      const { pagaEm } = z.object({ pagaEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(req.body);
      const c = await marcarPaga(db, atorDe(req), id(req), pagaEm, "manual");
      if (c.centro === "clinica") await lancarSeAutomatico(c.id);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/financeiro/contas/:id/cancelar", aprova, async (req, reply) => {
    try {
      await cancelarConta(db, atorDe(req), id(req));
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  /** A pessoa conferiu: a conta marcada como duplicada não é repetida e volta para a fila. */
  app.post("/api/financeiro/contas/:id/nao-duplicada", aprova, async (req, reply) => {
    try {
      await naoEDuplicada(db, atorDe(req), id(req));
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  /** Só admin: aplica a regra atual de duplicadas às contas em aberto (?simular=1 só mostra o que mudaria). */
  app.post("/api/financeiro/reconferir-duplicadas", aprova, async (req, reply) => {
    if (req.usuario!.perfil !== "admin") return reply.code(403).send({ erro: "Só a conta admin reconfere as duplicadas." });
    const { simular } = z.object({ simular: z.enum(["1", "0", "true", "false"]).optional() }).parse(req.query);
    return reconferirDuplicadas(db, atorDe(req), simular === "1" || simular === "true");
  });

  /** Só admin (30/12): relê as contas com o aviso de PDF com senha, com as senhas de FINANCEIRO_PDF_SENHAS (?simular=1 só diz quais abrem). */
  app.post("/api/financeiro/reler-pdfs-senha", aprova, async (req, reply) => {
    if (req.usuario!.perfil !== "admin") return reply.code(403).send({ erro: "Só a conta admin relê os PDFs com senha." });
    const { simular } = z.object({ simular: z.enum(["1", "0", "true", "false"]).optional() }).parse(req.query);
    try {
      // Sem a caixa de cobranças, relê só os PDFs guardados nas contas.
      const caixa = await caixaDeCobrancas(db, conectores).catch(() => null);
      return await relerPdfsComSenha(db, conectores.claude, caixa, atorDe(req), simular === "1" || simular === "true");
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/financeiro/contas/:id/lancar-medx", aprova, async (req) => {
    await fila.send(FILAS.financeiroMedx, { contaId: id(req) });
    return { ok: true };
  });

  app.get("/api/financeiro/contas/:id/arquivo", ler, async (req, reply) => {
    try {
      const a = await arquivoDaConta(db, id(req));
      return enviarAnexo(reply, a);
    } catch (e) {
      return tratar(reply, e);
    }
  });

  // ───────────── conciliação ─────────────

  app.post("/api/financeiro/relatorio", { ...aprova, bodyLimit: ARQUIVO_MAX }, async (req, reply) => {
    const c = z.object({ csv: z.string().min(10).max(ARQUIVO_MAX) }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Envie o CSV do relatório do Mercado Pago." });
    const movs = lerRelatorioMp(c.data.csv);
    if (!movs.length) return reply.code(422).send({ erro: "Não reconheci movimentos neste arquivo. Use o relatório de liberações (CSV) do Mercado Pago." });
    return importarMovimentos(db, atorDe(req), movs, lancarSeAutomatico);
  });

  /** Os movimentos do Mercado Pago do mês de um tipo (a lista por trás da linha da Conciliação). */
  app.get("/api/financeiro/movimentos", ler, async (req, reply) => {
    const q = z.object({ tipo: z.enum(TIPOS_MOVIMENTO) }).safeParse(req.query);
    if (!q.success) return reply.code(400).send({ erro: "Pedido inválido." });
    return movimentosDoMes(db, q.data.tipo);
  });

  app.post("/api/financeiro/movimentos/:id/ignorar", ler, async (req) => {
    await ignorarMovimento(db, atorDe(req), id(req));
    return { ok: true };
  });

  app.post("/api/financeiro/ler-email", ler, async (_req, reply) => {
    if (!conectores.gmail && !conectores.microsoft) return reply.code(503).send({ erro: "Configure o acesso à caixa de cobranças (Microsoft 365 ou Gmail)." });
    await fila.send(FILAS.financeiroEmail, {}, { singletonKey: "email", singletonSeconds: 120 });
    return { ok: true };
  });

  /** Caixa de cobranças: todos os e-mails lidos (viraram conta, não eram cobrança, erro, ignorados). */
  app.get("/api/financeiro/emails", ler, async () => ({
    ...(await listarEmails(db)),
    conectado: !!(conectores.gmail || conectores.microsoft),
    caixa: await lerRegra(db, "financeiro.email_caixa"),
  }));

  app.post("/api/financeiro/emails/:id/conta", ler, async (req, reply) => {
    try {
      const c = await emailParaConta(db, await caixaDeCobrancas(db, conectores), conectores.claude, atorDe(req), id(req));
      return { id: c.id };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/financeiro/emails/:id/ignorar", ler, async (req, reply) => {
    try {
      await ignorarEmail(db, atorDe(req), id(req));
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/financeiro/sincronizar-mp", ler, async (_req, reply) => {
    if (!conectores.mercadopago) return reply.code(503).send({ erro: "Configure o token do Mercado Pago." });
    await fila.send(FILAS.financeiroRelatorioMp, {}, { singletonKey: "mp", singletonSeconds: 120 });
    return { ok: true };
  });

  // ───────────── categorias, MedX, contas fixas, previsão, fechamento e resumo ─────────────

  const mesAtual = () => diaNaClinica().slice(0, 7);

  /** Gastos do mês por categoria (pagas no mês + em aberto com vencimento no mês). */
  app.get("/api/financeiro/categorias", ler, async (req) => {
    const { mes } = z.object({ mes: Mes.optional() }).parse(req.query);
    return { categorias: CHAVES_CATEGORIA.map((c) => ({ chave: c, nome: CATEGORIAS[c] })), ...(await gastosPorCategoria(db, mes ?? mesAtual())) };
  });

  /** As contas por trás de um número de "Para onde vai o dinheiro" (categoria e/ou coluna Pago/Em aberto/Sócia). */
  app.get("/api/financeiro/categorias/contas", ler, async (req, reply) => {
    const q = z
      .object({ mes: Mes.optional(), categoria: z.enum(CHAVES_CATEGORIA as [string, ...string[]]).optional(), coluna: z.enum(["pago", "aberto", "socia"]).optional() })
      .safeParse(req.query);
    if (!q.success) return reply.code(400).send({ erro: "Pedido inválido." });
    return contasDaCategoria(db, q.data.mes ?? mesAtual(), q.data.categoria ?? null, q.data.coluna ?? null);
  });

  /** C4 · Onde a conta paga entra no MedX: listas do MedX, configuração atual e sugestão. */
  app.get("/api/financeiro/medx", ler, async (req, reply) => {
    const { recarregar } = z.object({ recarregar: z.string().optional() }).parse(req.query);
    try {
      return await configuracaoMedx(db, conectores.medx, recarregar === "1");
    } catch (e) {
      return reply.code(502).send({ erro: `MedX: ${e instanceof Error ? e.message : String(e)}` });
    }
  });

  app.put("/api/financeiro/medx", { preHandler: exigir("regras:editar") }, async (req, reply) => {
    const c = z
      .object({
        subgrupoId: z.number().int().nullable(),
        contaId: z.number().int().nullable(),
        categorias: z.partialRecord(z.enum(CHAVES_CATEGORIA as [string, ...string[]]), z.number().int().nullable()),
      })
      .safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Dados inválidos." });
    const uid = req.usuario!.id;
    await gravarRegra(db, "financeiro.medx_subgrupo_id", c.data.subgrupoId, uid);
    await gravarRegra(db, "financeiro.medx_conta_id", c.data.contaId, uid);
    await gravarRegra(db, "financeiro.categorias_medx", Object.fromEntries(Object.entries(c.data.categorias).filter(([, v]) => v != null)), uid);
    await auditar(db, atorDe(req), "regra.alterada", { entidade: "regra", entidadeId: "financeiro.medx", dados: c.data });
    return { ok: true };
  });

  app.get("/api/financeiro/fixas", ler, async () => listarFixas(db));

  app.post("/api/financeiro/fixas", aprova, async (req, reply) => {
    try {
      const f = await salvarFixa(db, atorDe(req), DadosFixa.parse(req.body));
      const r = await gerarContasFixas(db, atorDe(req));
      return { id: f.id, geradas: r.geradas };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.patch("/api/financeiro/fixas/:id", aprova, async (req, reply) => {
    try {
      await salvarFixa(db, atorDe(req), DadosFixa.parse(req.body), id(req));
      const r = await gerarContasFixas(db, atorDe(req));
      return { ok: true, geradas: r.geradas };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.post("/api/financeiro/fixas/gerar", aprova, async (req) => gerarContasFixas(db, atorDe(req)));

  // ───────────── visão geral e a receber (para o dono da clínica) ─────────────
  app.get("/api/financeiro/visao", ler, async (req, reply) => {
    const q = z.object({ centro: z.enum(["clinica", "socia", "tudo"]).optional() }).safeParse(req.query);
    if (!q.success) return reply.code(400).send({ erro: "Escolha clínica, sócia ou tudo." });
    return visaoFinanceira(db, q.data.centro ?? "clinica");
  });
  app.get("/api/financeiro/a-receber", ler, async () => aReceber(db));
  /** Conferência do a receber com os totais do próprio MedX (feita a cada leitura da foto). */
  app.get("/api/financeiro/conferencia-medx", ler, async () => ({ conferencia: await lerConferenciaMedx(db) }));
  /** A lista por trás de um número da Visão geral ou da aba A receber (o total bate com o número clicado). */
  app.get("/api/financeiro/detalhe", ler, async (req, reply) => {
    const q = z
      .object({
        tipo: z.enum(TIPOS_DETALHE),
        centro: z.enum(["clinica", "socia", "tudo"]).optional(),
        mes: Mes.optional(),
        ateDia: z.coerce.number().int().min(1).max(31).optional(),
        chave: z.string().max(300).optional(),
      })
      .safeParse(req.query);
    if (!q.success) return reply.code(400).send({ erro: "Pedido inválido." });
    return detalheFinanceiro(db, { ...q.data, centro: q.data.centro ?? "clinica" });
  });
  app.post("/api/financeiro/visao/atualizar", ler, async (_req, reply) => {
    if (!conectores.medx) return reply.code(503).send({ erro: "O MedX não está configurado: a visão geral lê as receitas e despesas dele." });
    await fila.send(FILAS.financeiroVisao, {}, { singletonKey: "visao", singletonSeconds: 120 });
    return { ok: true };
  });

  app.get("/api/financeiro/previsao", ler, async (req) => {
    const { dias } = z.object({ dias: z.coerce.number().int().min(7).max(90).optional() }).parse(req.query);
    return previsaoCaixa(db, conectores.medx, new Date(), dias ?? 60);
  });

  /** O que entra e sai num dia ou numa semana da previsão (os mesmos lançamentos da curva e da tabela). */
  app.get("/api/financeiro/previsao/detalhe", ler, async (req, reply) => {
    const Dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
    const q = z.object({ de: Dia, ate: Dia }).safeParse(req.query);
    if (!q.success || q.data.de > q.data.ate) return reply.code(400).send({ erro: "Informe o período (de e até, AAAA-MM-DD)." });
    return detalheCaixa(db, conectores.medx, q.data);
  });

  app.put("/api/financeiro/saldo", aprova, async (req, reply) => {
    const c = z.object({ valor: z.number().min(-10_000_000).max(100_000_000), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Informe o saldo em reais." });
    await gravarRegra(db, "financeiro.saldo_atual", { valor: c.data.valor, data: c.data.data ?? diaNaClinica() }, req.usuario!.id);
    await auditar(db, atorDe(req), "financeiro.saldo_informado", { dados: { valor: c.data.valor } });
    return { ok: true };
  });

  /** Fechamento do mês para o contador: ZIP com a planilha e os documentos das contas pagas. */
  app.get("/api/financeiro/fechamento", ler, async (req, reply) => {
    const q = z.object({ mes: Mes }).safeParse(req.query);
    if (!q.success) return reply.code(400).send({ erro: "Informe o mês (AAAA-MM)." });
    const f = await fechamentoDoMes(db, q.data.mes);
    await auditar(db, atorDe(req), "financeiro.fechamento_baixado", { dados: { mes: q.data.mes, pagas: f.pagas } });
    return enviarAnexo(reply, { nome: f.nome, tipo: "application/zip", conteudo: f.conteudo });
  });

  app.post("/api/financeiro/contas/:id/comprovante", { ...ler, bodyLimit: 12 * 1024 * 1024 }, async (req, reply) => {
    const c = z
      .object({ nome: z.string().max(200), tipo: z.string().regex(TIPO_ANEXO), base64: z.string().max(Math.ceil(ARQUIVO_MAX * 1.37)) })
      .safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Envie um PDF, PNG ou JPG de até 8 MB." });
    try {
      await anexarComprovante(db, atorDe(req), id(req), c.data);
      return { ok: true };
    } catch (e) {
      return tratar(reply, e);
    }
  });

  app.get("/api/financeiro/contas/:id/comprovante", ler, async (req, reply) => {
    try {
      return enviarAnexo(reply, await comprovanteDaConta(db, id(req)));
    } catch (e) {
      return tratar(reply, e);
    }
  });

  /** Prévia do resumo da direção (o mesmo conteúdo do e-mail). */
  app.get("/api/financeiro/resumo", ler, async () => {
    const [r, para, sinc] = await Promise.all([
      montarResumo(db, conectores.medx),
      destinatarios(db),
      db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "financeiro.resumo")),
    ]);
    return { ...r, destinatarios: para, podeEnviar: !!(conectores.gmail || conectores.microsoft), ultimoEnvio: sinc[0] ? { em: sinc[0].executadaEm, ok: sinc[0].ok, resumo: sinc[0].resumo } : null };
  });

  app.post("/api/financeiro/resumo/enviar", aprova, async (req, reply) => {
    try {
      const r = await enviarResumo(db, conectores, atorDe(req), true);
      if (!r.enviado) return reply.code(409).send({ erro: r.motivo });
      return r;
    } catch (e) {
      return reply.code(502).send({ erro: e instanceof Error ? e.message : String(e) });
    }
  });
}
