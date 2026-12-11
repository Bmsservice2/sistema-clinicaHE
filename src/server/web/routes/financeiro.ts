import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { enviarAnexo, TIPO_ANEXO } from "../../lib/arquivos.js";
import { IaRecusou, IaSemOrcamento } from "../../connectors/claude/cliente.js";
import { lerLinhaDigitavel } from "../../lib/boleto.js";
import { FILAS } from "../../queue/fila.js";
import {
  aprovarPagamento,
  arquivoDaConta,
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
  painelFinanceiro,
  registrarConta,
} from "../../services/financeiro.js";
import { definirChavePix, pagarViaPix } from "../../services/payout.js";
import { lerRegra } from "../../services/regras.js";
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
});

const ARQUIVO_MAX = 8 * 1024 * 1024;

function tratar(reply: FastifyReply, e: unknown) {
  if (e instanceof ErroFinanceiro) return reply.code(e.status).send({ erro: e.message });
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
    const q = z.object({ status: z.string().optional(), centro: z.string().optional() }).parse(req.query);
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
}
