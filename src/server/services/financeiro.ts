import { and, asc, desc, eq, gte, inArray, lte, ne, or, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { cobrancas, contasPagar, emailsLidos, iaChamadas, mpMovimentos, sincronizacoes } from "../db/schema.js";
import { IaSemOrcamento, type ClaudeCliente, type ContaExtraida, type UsoIa } from "../connectors/claude/cliente.js";
import type { EmailCobranca } from "../connectors/gmail/cliente.js";
import { escolherCaixa, type CaixaCobrancas } from "../connectors/email/caixa.js";
import type { Conectores } from "./conectores.js";
import { EscritaBloqueada, type EscritaMedx } from "../connectors/medx/escrita.js";
import type { MercadoPagoCliente } from "../connectors/mercadopago/cliente.js";
import { lerLinhaDigitavel } from "../lib/boleto.js";
import { lerCobrancaDoTexto } from "../lib/cobrancaTexto.js";
import { diaNaClinica } from "../lib/datas.js";
import { lerRegra } from "./regras.js";
import { CATEGORIAS, classificar, ehCategoria, type Categoria } from "./categorias.js";
import { contaFixaParaCompletar } from "./contasFixas.js";

/**
 * Financeiro (T8).
 * C1 · contas lidas do e-mail de cobranças (IA extrai; a linha digitável confere valor e vencimento).
 * C2 · fila de contas e calendário de vencimentos, clínica × sócia.
 * C3 · conciliação com o relatório do Mercado Pago (Pix de sinal, Point, contas pagas).
 * C4 · lançamento no MedX só depois de pago, já com a data de pagamento (só centro "clínica").
 * C5 · aprovação do pagamento pela Dra. Renata (o Pix pela API Payouts liga quando a conta PJ liberar).
 */

export class ErroFinanceiro extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

const DIA = 86400_000;
const dinheiro = (v: number | string | null | undefined) => (v == null ? null : Math.round(Number(v) * 100) / 100);

async function registrarIa(db: Db, finalidade: string, u: UsoIa | null, erro?: string) {
  await db.insert(iaChamadas).values({
    finalidade,
    modelo: u?.modelo ?? "?",
    tokensEntrada: u?.tokensEntrada,
    tokensSaida: u?.tokensSaida,
    tokensCacheLidos: u?.tokensCacheLidos,
    tokensCacheGravados: u?.tokensCacheGravados,
    custoUsd: u ? String(u.custoUsd) : null,
    duracaoMs: u?.duracaoMs,
    stopReason: u?.stopReason,
    erro,
  });
}

// ───────────── C1 · entrada de contas ─────────────

export interface DadosConta {
  fornecedor: string;
  /** Avisos da leitura que a equipe precisa ver (ex.: PDF com senha). */
  avisosLeitura?: string[];
  descricao?: string | null;
  valor?: number | null;
  vencimento?: string | null;
  linhaDigitavel?: string | null;
  pixCopiaECola?: string | null;
  centro?: "clinica" | "socia" | null;
  tipoDocumento?: string | null;
  numeroDocumento?: string | null;
  parcela?: string | null;
  categoria?: string | null;
}

/** Confere a linha digitável contra o que foi lido (IA ou pessoa). Puro. */
export function conferirLeitura(d: DadosConta, agora = new Date()) {
  const linha = d.linhaDigitavel ? lerLinhaDigitavel(d.linhaDigitavel, agora) : null;
  let valor = dinheiro(d.valor);
  let vencimento = d.vencimento && /^\d{4}-\d{2}-\d{2}$/.test(d.vencimento) ? d.vencimento : null;
  const avisos: string[] = [];
  if (d.linhaDigitavel && !linha) avisos.push("linha digitável com tamanho inválido");
  if (linha && !linha.valido) avisos.push("dígito verificador da linha não confere");
  if (linha?.valido) {
    if (linha.valor != null && valor != null && Math.abs(linha.valor - valor) > 0.009) avisos.push(`valor lido ${valor.toFixed(2)} ≠ valor do boleto ${linha.valor.toFixed(2)}`);
    if (linha.vencimento && vencimento && linha.vencimento !== vencimento) avisos.push(`vencimento lido ${vencimento} ≠ vencimento do boleto ${linha.vencimento}`);
    valor ??= linha.valor;
    vencimento ??= linha.vencimento;
  }
  if (valor == null) avisos.push("sem valor");
  if (!vencimento) avisos.push("sem vencimento");
  const conferida = !!linha?.valido && avisos.length === 0;
  return { valor, vencimento, leitura: conferida ? "conferida" : "revisar", detalhe: { avisos, linha: linha ? { valido: linha.valido, valor: linha.valor, vencimento: linha.vencimento, tipo: linha.tipo } : null } };
}

/** Palavras do nome que não identificam o fornecedor (tipo de empresa, preposições). */
const GENERICAS = new Set(["ltda", "sa", "s", "a", "me", "epp", "eireli", "cia", "de", "da", "do", "das", "dos", "e", "the", "inc", "brasil", "banco", "grupo", "clinica", "laboratorio", "farmacia", "distribuidora", "comercio", "industria", "servicos"]);
function palavrasFornecedor(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((p) => p && !GENERICAS.has(p));
}

/**
 * O mesmo fornecedor escrito de jeitos diferentes pela IA ("Tecnoponto" × "Tecnoponto Tecnologia",
 * "Raro Fibra" × "Provedor do Brasil (Raro Fibra)", "Vivo" × "Vivo (Telefônica Brasil)"). Puro.
 */
export function fornecedorParecido(a: string, b: string) {
  const x = palavrasFornecedor(a);
  const y = palavrasFornecedor(b);
  if (!x.length || !y.length) return a.trim().toLowerCase() === b.trim().toLowerCase();
  if (x[0] === y[0]) return true;
  const [menor, maior] = x.length <= y.length ? [x, y] : [y, x];
  return ` ${maior.join(" ")} `.includes(` ${menor.join(" ")} `);
}

async function duplicada(db: Db, d: { linhaDigitavel: string | null; fornecedor: string; valor: number | null; vencimento: string | null; numeroDocumento?: string | null; parcela?: string | null }) {
  // 2ª via da mesma nota/parcela do mesmo fornecedor (nome escrito igual ou parecido).
  if (d.numeroDocumento) {
    const xs = await db
      .select({ id: contasPagar.id, fornecedor: contasPagar.fornecedor })
      .from(contasPagar)
      .where(and(eq(contasPagar.numeroDocumento, d.numeroDocumento), sql`${contasPagar.parcela} is not distinct from ${d.parcela ?? null}`, ne(contasPagar.status, "cancelada")))
      .limit(50);
    const x = xs.find((c) => fornecedorParecido(c.fornecedor, d.fornecedor));
    if (x) return x.id;
  }
  if (d.linhaDigitavel) {
    const [x] = await db
      .select({ id: contasPagar.id })
      .from(contasPagar)
      .where(and(eq(contasPagar.linhaDigitavel, d.linhaDigitavel), ne(contasPagar.status, "cancelada")))
      .limit(1);
    if (x) return x.id;
  }
  // Mesmo valor e mesmo vencimento de um fornecedor com nome igual ou parecido.
  if (d.valor != null && d.vencimento) {
    const xs = await db
      .select({ id: contasPagar.id, fornecedor: contasPagar.fornecedor })
      .from(contasPagar)
      .where(and(eq(contasPagar.valor, d.valor.toFixed(2)), eq(contasPagar.vencimento, d.vencimento), ne(contasPagar.status, "cancelada")))
      .limit(50);
    const x = xs.find((c) => fornecedorParecido(c.fornecedor, d.fornecedor));
    if (x) return x.id;
  }
  return null;
}

/** Centro da última conta do mesmo fornecedor (memória da decisão clínica × sócia). */
async function centroDoFornecedor(db: Db, fornecedor: string): Promise<"clinica" | "socia" | null> {
  const [c] = await db
    .select({ centro: contasPagar.centro })
    .from(contasPagar)
    .where(and(sql`lower(${contasPagar.fornecedor}) = lower(${fornecedor})`, ne(contasPagar.status, "cancelada")))
    .orderBy(desc(contasPagar.atualizadaEm))
    .limit(1);
  return (c?.centro as "clinica" | "socia" | undefined) ?? null;
}

export async function registrarConta(
  db: Db,
  ator: Ator,
  d: DadosConta & {
    origem: "email" | "upload" | "manual";
    email?: Pick<EmailCobranca, "id" | "assunto" | "remetente" | "recebidoEm">;
    arquivo?: { nome: string; tipo: string; base64: string } | null;
  },
) {
  const linha = d.linhaDigitavel?.replace(/\D/g, "") || null;
  const c = conferirLeitura({ ...d, linhaDigitavel: linha });
  if (d.avisosLeitura?.length) {
    c.detalhe.avisos.unshift(...d.avisosLeitura);
    c.leitura = "revisar";
  }
  const fornecedor = d.fornecedor.trim().slice(0, 120) || "Fornecedor";
  // Clínica × sócia: vale o que a equipe já decidiu para o mesmo fornecedor (a última conta dele);
  // a sugestão da IA só vale para fornecedor novo. Cadastro manual mantém o que a pessoa escolheu.
  const centro = d.origem === "manual" ? (d.centro ?? "clinica") : ((await centroDoFornecedor(db, fornecedor)) ?? d.centro ?? "clinica");
  // O boleto do mês de uma conta fixa (aluguel, energia…) completa a conta que já está na fila.
  if (d.origem !== "manual") {
    const fixa = await contaFixaParaCompletar(db, fornecedor, c.vencimento);
    if (fixa) return completarContaFixa(db, ator, fixa, { ...d, linhaDigitavel: linha }, c);
  }
  const categoria = await classificar(db, { fornecedor, descricao: d.descricao, categoria: d.categoria });
  const dup = await duplicada(db, { linhaDigitavel: linha, fornecedor, valor: c.valor, vencimento: c.vencimento, numeroDocumento: d.numeroDocumento, parcela: d.parcela });
  const [conta] = await db
    .insert(contasPagar)
    .values({
      origem: d.origem,
      emailId: d.email?.id ?? null,
      remetente: d.email?.remetente ?? null,
      assunto: d.email?.assunto ?? null,
      recebidoEm: d.email?.recebidoEm ?? null,
      fornecedor,
      descricao: d.descricao?.slice(0, 300) ?? null,
      valor: c.valor != null ? c.valor.toFixed(2) : null,
      vencimento: c.vencimento,
      linhaDigitavel: linha,
      pixCopiaECola: d.pixCopiaECola ?? null,
      tipoDocumento: d.tipoDocumento ?? null,
      numeroDocumento: d.numeroDocumento ?? null,
      parcela: d.parcela ?? null,
      categoria,
      centro,
      leitura: d.origem === "manual" && c.leitura !== "conferida" ? "manual" : c.leitura,
      leituraDetalhe: { ...c.detalhe, ...(dup ? { duplicadaDe: dup } : {}) },
      arquivoNome: d.arquivo?.nome ?? null,
      arquivoTipo: d.arquivo?.tipo ?? null,
      arquivo: d.arquivo?.base64 ?? null,
      status: dup ? "duplicada" : "a_pagar",
      criadaPor: ator.tipo === "usuario" ? ator.usuarioId : null,
    })
    .onConflictDoNothing({ target: contasPagar.emailId })
    .returning();
  if (conta) await auditar(db, ator, "financeiro.conta_registrada", { entidade: "conta", entidadeId: conta.id, dados: { origem: d.origem, leitura: conta.leitura, duplicada: !!dup } });
  return conta ?? null;
}

/** O boleto do mês preenche a conta gerada pela conta fixa (mantém categoria e centro; aprovação vale só se o valor não mudou). */
async function completarContaFixa(
  db: Db,
  ator: Ator,
  id: string,
  d: DadosConta & { origem: string; email?: Pick<EmailCobranca, "id" | "assunto" | "remetente" | "recebidoEm">; arquivo?: { nome: string; tipo: string; base64: string } | null },
  c: ReturnType<typeof conferirLeitura>,
) {
  const atual = await carregar(db, id);
  const valor = c.valor != null ? c.valor.toFixed(2) : atual.valor;
  const mudouValor = valor != null && atual.valor != null && Number(valor).toFixed(2) !== Number(atual.valor).toFixed(2);
  const [conta] = await db
    .update(contasPagar)
    .set({
      emailId: d.email?.id ?? null,
      remetente: d.email?.remetente ?? null,
      assunto: d.email?.assunto ?? null,
      recebidoEm: d.email?.recebidoEm ?? null,
      valor,
      vencimento: c.vencimento ?? atual.vencimento,
      linhaDigitavel: d.linhaDigitavel ?? null,
      pixCopiaECola: d.pixCopiaECola ?? null,
      tipoDocumento: d.tipoDocumento ?? atual.tipoDocumento,
      numeroDocumento: d.numeroDocumento ?? atual.numeroDocumento,
      parcela: d.parcela ?? atual.parcela,
      leitura: c.leitura,
      leituraDetalhe: { ...c.detalhe, completouFixa: true },
      ...(d.arquivo ? { arquivoNome: d.arquivo.nome, arquivoTipo: d.arquivo.tipo, arquivo: d.arquivo.base64 } : {}),
      ...(atual.status === "aprovada" && mudouValor ? { status: "a_pagar", aprovadaPor: null, aprovadaEm: null } : {}),
      atualizadaEm: new Date(),
    })
    .where(eq(contasPagar.id, id))
    .returning();
  await auditar(db, ator, "financeiro.fixa_completada", { entidade: "conta", entidadeId: id, dados: { origem: d.origem, valorMudou: mudouValor } });
  return conta ?? null;
}

const paraDados = (r: ContaExtraida): DadosConta => ({
  fornecedor: r.fornecedor ?? "Fornecedor",
  descricao: r.descricao,
  valor: r.valor,
  vencimento: r.vencimento,
  linhaDigitavel: r.linha_digitavel,
  pixCopiaECola: r.pix_copia_e_cola,
  centro: r.centro_sugerido,
  tipoDocumento: r.tipo_documento,
  numeroDocumento: r.numero_documento?.slice(0, 40) ?? null,
  parcela: r.parcela && /^\d{1,3}\/\d{1,3}$/.test(r.parcela.trim()) ? r.parcela.trim() : null,
});

/** Dados da conta lidos de um e-mail: pela IA quando houver (e couber no limite do dia), senão pelo texto. */
/** PDF protegido por senha (ex.: fatura da Light, aberta com o CPF/CNPJ): ninguém lê sem a senha. Puro. */
export function pdfComSenha(base64: string) {
  return /\/Encrypt\b/.test(Buffer.from(base64, "base64").toString("latin1"));
}

async function lerEmail(db: Db, claude: ClaudeCliente | null, e: EmailCobranca): Promise<{ ehCobranca: boolean; comprovante: boolean; dados: DadosConta; leitura: "ia" | "texto" }> {
  // PDF com senha não vai para a IA (ela recusa e o e-mail ficava com erro): lê o texto do e-mail e avisa.
  const comSenha = e.anexos.filter((a) => a.tipo === "application/pdf" && pdfComSenha(a.base64));
  const avisosLeitura = comSenha.length ? [`PDF com senha (${comSenha.map((a) => a.nome).join(", ")}): abra o arquivo com a senha do fornecedor e confira valor e vencimento`] : [];
  if (claude) {
    try {
      const { resultado, uso } = await claude.extrairConta({ ...e, anexos: e.anexos.filter((a) => !comSenha.includes(a)) });
      await registrarIa(db, "extrair_conta", uso);
      const comprovante = resultado.tipo_documento === "comprovante";
      return { ehCobranca: resultado.eh_cobranca && !comprovante, comprovante, dados: { ...paraDados(resultado), avisosLeitura }, leitura: "ia" };
    } catch (err) {
      if (!(err instanceof IaSemOrcamento)) throw err; // limite do dia: segue pelo texto
    }
  }
  const t = lerCobrancaDoTexto(e);
  return {
    ehCobranca: t.pareceCobranca,
    comprovante: t.comprovante,
    dados: {
      avisosLeitura,
      fornecedor: t.fornecedor,
      descricao: e.assunto.slice(0, 300) || null,
      valor: t.valor,
      vencimento: t.vencimento,
      linhaDigitavel: t.linhaDigitavel,
      pixCopiaECola: t.pixCopiaECola,
      tipoDocumento: t.linhaDigitavel ? "boleto" : t.numeroDocumento ? "nota_fiscal" : null,
      numeroDocumento: t.numeroDocumento,
      parcela: t.parcela,
    },
    leitura: "texto",
  };
}

const cabecalho = (e: EmailCobranca) => ({ assunto: e.assunto.slice(0, 200), remetente: e.remetente.slice(0, 200), recebidoEm: e.recebidoEm });

/**
 * C1 · Job: lê a caixa de cobranças. Todo e-mail da busca fica registrado (aparece na lista do
 * Financeiro); o que for cobrança vira conta. Sem a Claude API, lê pelo texto do e-mail.
 */
/** A caixa da regra financeiro.email_caixa, com o provedor que tiver credencial (Microsoft 365 ou Gmail). */
export async function caixaDeCobrancas(db: Db, c: Pick<Conectores, "gmail" | "microsoft">): Promise<CaixaCobrancas> {
  const endereco = await lerRegra(db, "financeiro.email_caixa");
  const caixa = escolherCaixa(c, endereco);
  if (!caixa) throw new ErroFinanceiro(503, `Sem acesso configurado para ler ${endereco}: Microsoft 365 (MS_*) ou Gmail (GMAIL_*) no Coolify.`);
  return caixa;
}

export async function lerCaixaDeCobrancas(db: Db, caixa: CaixaCobrancas, claude: ClaudeCliente | null) {
  const [palavras, dias] = await Promise.all([lerRegra(db, "financeiro.email_palavras"), lerRegra(db, "financeiro.email_dias")]);
  await caixa.perfil(); // confere o acesso à caixa (e, no Gmail, que é a conta da regra) antes de ler
  const ids = await caixa.buscar(palavras, dias, 50);
  let lidos = 0;
  let contas = 0;
  for (const id of ids) {
    const [ja] = await db.select({ id: emailsLidos.emailId }).from(emailsLidos).where(eq(emailsLidos.emailId, id));
    if (ja) continue;
    lidos++;
    let e: EmailCobranca | null = null;
    try {
      e = await caixa.ler(id);
      const r = await lerEmail(db, claude, e);
      let contaId: string | null = null;
      if (r.ehCobranca) {
        const c = await registrarConta(db, { tipo: "sistema" }, { ...r.dados, origem: "email", email: e, arquivo: e.anexos[0] ?? null });
        contaId = c?.id ?? null;
        if (c) contas++;
      }
      await db.insert(emailsLidos).values({ emailId: id, ...cabecalho(e), ehCobranca: r.ehCobranca, contaId, situacao: r.ehCobranca ? "conta" : r.comprovante ? "comprovante" : "nao_cobranca", leitura: r.leitura });
    } catch (err) {
      await db
        .insert(emailsLidos)
        .values({ emailId: id, ...(e ? cabecalho(e) : {}), situacao: "erro", erro: String(err).slice(0, 300) })
        .onConflictDoNothing();
    }
  }
  const resumo = `${caixa.endereco} · ${ids.length} e-mails de cobrança · ${lidos} novos · ${contas} contas${claude ? "" : " · leitura pelo texto (sem IA)"}`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "financeiro.email", executadaEm: new Date(), ok: true, resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo } });
  return { encontrados: ids.length, lidos, contas };
}

/** Caixa de cobranças: os e-mails lidos nos últimos N dias, com a conta que geraram. */
export async function listarEmails(db: Db, dias = 60) {
  const desde = new Date(Date.now() - dias * DIA);
  const linhas = await db
    .select({
      emailId: emailsLidos.emailId,
      assunto: emailsLidos.assunto,
      remetente: emailsLidos.remetente,
      recebidoEm: emailsLidos.recebidoEm,
      lidoEm: emailsLidos.lidoEm,
      situacao: emailsLidos.situacao,
      leitura: emailsLidos.leitura,
      erro: emailsLidos.erro,
      contaId: emailsLidos.contaId,
      fornecedor: contasPagar.fornecedor,
      valor: contasPagar.valor,
      vencimento: contasPagar.vencimento,
      statusConta: contasPagar.status,
    })
    .from(emailsLidos)
    .leftJoin(contasPagar, eq(contasPagar.id, emailsLidos.contaId))
    .where(gte(emailsLidos.lidoEm, desde))
    .orderBy(desc(sql`coalesce(${emailsLidos.recebidoEm}, ${emailsLidos.lidoEm})`))
    .limit(300);
  const conta = (s: string) => linhas.filter((l) => (l.situacao ?? "nao_cobranca") === s).length;
  return { emails: linhas, resumo: { total: linhas.length, contas: conta("conta"), naoCobranca: conta("nao_cobranca"), erros: conta("erro"), ignorados: conta("ignorado") } };
}

/** E-mail que a leitura achou que não era cobrança (ou deu erro) vira conta: relê e registra para revisar. */
export async function emailParaConta(db: Db, caixa: CaixaCobrancas, claude: ClaudeCliente | null, ator: Ator, emailId: string) {
  const [l] = await db.select().from(emailsLidos).where(eq(emailsLidos.emailId, emailId));
  if (!l) throw new ErroFinanceiro(404, "E-mail não encontrado.");
  if (l.contaId) throw new ErroFinanceiro(409, "Este e-mail já virou conta.");
  const e = await caixa.ler(emailId);
  const r = await lerEmail(db, claude, e);
  const c = await registrarConta(db, ator, { ...r.dados, origem: "email", email: e, arquivo: e.anexos[0] ?? null });
  if (!c) throw new ErroFinanceiro(409, "Já existe conta deste e-mail.");
  await db.update(emailsLidos).set({ ...cabecalho(e), contaId: c.id, ehCobranca: true, situacao: "conta", leitura: r.leitura, erro: null }).where(eq(emailsLidos.emailId, emailId));
  return c;
}

export async function ignorarEmail(db: Db, ator: Ator, emailId: string) {
  const [l] = await db.select().from(emailsLidos).where(eq(emailsLidos.emailId, emailId));
  if (!l) throw new ErroFinanceiro(404, "E-mail não encontrado.");
  if (l.contaId) throw new ErroFinanceiro(409, "Este e-mail já virou conta: cancele a conta se for o caso.");
  await db.update(emailsLidos).set({ situacao: "ignorado" }).where(eq(emailsLidos.emailId, emailId));
  await auditar(db, ator, "financeiro.email_ignorado", { entidade: "email", entidadeId: emailId });
}

/** C1 · Upload de um boleto/fatura (PDF ou foto): a IA lê; sem IA, a pessoa preenche. */
export async function contaDeArquivo(db: Db, claude: ClaudeCliente | null, ator: Ator, arquivo: { nome: string; tipo: string; base64: string }) {
  if (!claude) return null;
  const { resultado, uso } = await claude.extrairConta({ assunto: arquivo.nome, remetente: "upload", texto: "", anexos: [arquivo] });
  await registrarIa(db, "extrair_conta", uso);
  if (!resultado.eh_cobranca) throw new ErroFinanceiro(422, "O arquivo não parece ser uma conta a pagar. Cadastre à mão se for.");
  return registrarConta(db, ator, { ...paraDados(resultado), origem: "upload", arquivo });
}

// ───────────── C2 · fila, edição e decisões ─────────────

async function carregar(db: Db, id: string) {
  const [c] = await db.select().from(contasPagar).where(eq(contasPagar.id, id));
  if (!c) throw new ErroFinanceiro(404, "Conta não encontrada.");
  return c;
}

export async function editarConta(db: Db, ator: Ator, id: string, d: Partial<DadosConta>) {
  const atual = await carregar(db, id);
  // A categoria pode ser corrigida a qualquer momento (relatórios e fechamento do mês); o resto não muda depois de paga.
  if (d.categoria !== undefined && ehCategoria(d.categoria) && d.categoria !== atual.categoria) {
    await db.update(contasPagar).set({ categoria: d.categoria, atualizadaEm: new Date() }).where(eq(contasPagar.id, id));
    await auditar(db, ator, "financeiro.categoria_alterada", { entidade: "conta", entidadeId: id, dados: { categoria: d.categoria } });
  }
  const soCategoria = Object.keys(d).every((k) => k === "categoria");
  if (soCategoria) return;
  if (atual.status === "paga") throw new ErroFinanceiro(409, "Conta já paga não é editada.");
  const mesclado = {
    fornecedor: d.fornecedor ?? atual.fornecedor,
    descricao: d.descricao !== undefined ? d.descricao : atual.descricao,
    valor: d.valor !== undefined ? d.valor : dinheiro(atual.valor),
    vencimento: d.vencimento !== undefined ? d.vencimento : atual.vencimento,
    linhaDigitavel: d.linhaDigitavel !== undefined ? d.linhaDigitavel?.replace(/\D/g, "") || null : atual.linhaDigitavel,
    pixCopiaECola: d.pixCopiaECola !== undefined ? d.pixCopiaECola : atual.pixCopiaECola,
    numeroDocumento: d.numeroDocumento !== undefined ? d.numeroDocumento : atual.numeroDocumento,
    parcela: d.parcela !== undefined ? d.parcela : atual.parcela,
    centro: d.centro ?? (atual.centro as "clinica" | "socia"),
  };
  const c = conferirLeitura(mesclado);
  if (["enviado", "processando"].includes(atual.payoutStatus ?? "")) throw new ErroFinanceiro(409, "Pix em andamento: a conta não muda.");
  // Mudou o que se paga (valor, boleto, Pix)? A aprovação dada valia para os dados antigos: volta para aprovar.
  const mudouPagamento =
    (c.valor != null ? c.valor.toFixed(2) : null) !== (atual.valor != null ? Number(atual.valor).toFixed(2) : null) ||
    mesclado.linhaDigitavel !== atual.linhaDigitavel ||
    (mesclado.pixCopiaECola ?? null) !== (atual.pixCopiaECola ?? null);
  const perdeAprovacao = atual.status === "aprovada" && mudouPagamento;
  await db
    .update(contasPagar)
    .set({
      ...mesclado,
      ...(perdeAprovacao ? { aprovadaPor: null, aprovadaEm: null } : {}),
      valor: c.valor != null ? c.valor.toFixed(2) : null,
      vencimento: c.vencimento,
      // Conferida pela pessoa: o que ela salvou passa a valer.
      leitura: c.leitura === "conferida" ? "conferida" : "manual",
      leituraDetalhe: c.detalhe,
      status: atual.status === "duplicada" || perdeAprovacao ? "a_pagar" : atual.status,
      atualizadaEm: new Date(),
    })
    .where(eq(contasPagar.id, id));
  await auditar(db, ator, "financeiro.conta_editada", { entidade: "conta", entidadeId: id, dados: perdeAprovacao ? { aprovacaoDesfeita: true } : undefined });
}

/** C5 · A Dra. Renata aprova o pagamento (pagamento no app do Mercado Pago ou, depois, via Payouts). */
export async function aprovarPagamento(db: Db, ator: Ator & { tipo: "usuario" }, id: string) {
  const c = await carregar(db, id);
  if (c.status !== "a_pagar") throw new ErroFinanceiro(409, "Só contas a pagar podem ser aprovadas.");
  if (c.valor == null || !c.vencimento) throw new ErroFinanceiro(400, "Confira valor e vencimento antes de aprovar.");
  await db.update(contasPagar).set({ status: "aprovada", aprovadaPor: ator.usuarioId, aprovadaEm: new Date(), atualizadaEm: new Date() }).where(eq(contasPagar.id, id));
  await auditar(db, ator, "financeiro.pagamento_aprovado", { entidade: "conta", entidadeId: id, dados: { valor: c.valor } });
}

export async function marcarPaga(db: Db, ator: Ator, id: string, pagaEm: string, como: "manual" | "conciliacao_mp" | "payout", movimentoId?: string | null) {
  const c = await carregar(db, id);
  if (c.status === "paga") return c;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pagaEm)) throw new ErroFinanceiro(400, "Data de pagamento inválida.");
  const [nova] = await db
    .update(contasPagar)
    .set({ status: "paga", pagaEm, pagaComo: como, movimentoId: movimentoId ?? null, medxStatus: c.centro === "clinica" ? "pendente" : "nao_aplica", atualizadaEm: new Date() })
    .where(eq(contasPagar.id, id))
    .returning();
  await auditar(db, ator, "financeiro.conta_paga", { entidade: "conta", entidadeId: id, dados: { como, pagaEm } });
  return nova!;
}

export async function cancelarConta(db: Db, ator: Ator, id: string) {
  const c = await carregar(db, id);
  if (c.status === "paga") throw new ErroFinanceiro(409, "Conta paga não pode ser cancelada.");
  await db.update(contasPagar).set({ status: "cancelada", atualizadaEm: new Date() }).where(eq(contasPagar.id, id));
  await auditar(db, ator, "financeiro.conta_cancelada", { entidade: "conta", entidadeId: id });
}

// ───────────── C4 · lançamento no MedX ─────────────

/** Lança a despesa paga no MedX (financas/operacoes · criar_lancamento) com a data de pagamento. */
export async function lancarNoMedx(db: Db, escrita: EscritaMedx | null, ator: Ator, id: string) {
  const c = await carregar(db, id);
  if (c.status !== "paga" || c.centro !== "clinica" || c.medxStatus === "lancada") return c.medxStatus;
  if (!escrita) {
    await db.update(contasPagar).set({ medxStatus: "bloqueada", medxErro: "MedX não configurado." }).where(eq(contasPagar.id, id));
    return "bloqueada";
  }
  const [padrao, contaId, porCategoria] = await Promise.all([
    lerRegra(db, "financeiro.medx_subgrupo_id"),
    lerRegra(db, "financeiro.medx_conta_id"),
    lerRegra(db, "financeiro.categorias_medx"),
  ]);
  const subgrupoId = (ehCategoria(c.categoria) ? porCategoria[c.categoria] : null) ?? padrao;
  const pedido = {
    acao: "criar_lancamento",
    lancamento: {
      vencimento: `${c.vencimento ?? c.pagaEm}T00:00`,
      pagamento: `${c.pagaEm}T00:00`,
      descricao: `${c.fornecedor}${c.descricao ? ` · ${c.descricao}` : ""}`.slice(0, 150),
      documento: (c.numeroDocumento ? `NF ${c.numeroDocumento}${c.parcela ? ` ${c.parcela}` : ""}` : c.linhaDigitavel)?.slice(0, 50) ?? undefined,
      ...(ehCategoria(c.categoria) ? { observacao: `Categoria no painel: ${CATEGORIAS[c.categoria]}` } : {}),
      credito: 0,
      debito: Number(c.valor),
      ...(subgrupoId != null ? { subgrupoId } : {}),
      ...(contaId != null ? { contaId } : {}),
      numeroControle: `PAINEL-${c.id.slice(0, 8)}`,
      repetirMeses: 0,
    },
  };
  try {
    const { operacao } = await escrita.preparar({ area: "financas/operacoes", pedido, ator, motivo: `conta paga ${c.id}` });
    await escrita.executar(operacao.id, ator);
    await db.update(contasPagar).set({ medxStatus: "lancada", medxOperacaoId: operacao.id, medxErro: null }).where(eq(contasPagar.id, id));
    return "lancada";
  } catch (e) {
    const bloqueada = e instanceof EscritaBloqueada;
    await db
      .update(contasPagar)
      .set({ medxStatus: bloqueada ? "bloqueada" : "falhou", medxErro: e instanceof Error ? e.message.slice(0, 300) : String(e) })
      .where(eq(contasPagar.id, id));
    if (!bloqueada) throw e;
    return "bloqueada";
  }
}

// ───────────── C3 · conciliação Mercado Pago ─────────────

export interface Movimento {
  chave: string;
  data: Date;
  tipo: "pix_recebido" | "point" | "conta_paga" | "tarifa" | "saque" | "outro";
  descricao: string;
  referencia: string | null;
  valor: number;
  meio: string | null;
}

const ALIASES: Record<string, string[]> = {
  data: ["date", "data", "fecha", "release_date", "data de liberação", "data da operação"],
  id: ["source_id", "id da operação", "id de operação", "operation_id", "id"],
  referencia: ["external_reference", "referência externa", "referencia externa"],
  tipo: ["record_type", "transaction_type", "tipo de operação", "tipo"],
  descricao: ["description", "descrição", "descricao", "detalhe"],
  credito: ["net_credit_amount", "crédito", "credito", "entrada"],
  debito: ["net_debit_amount", "débito", "debito", "saída", "saida"],
  valor: ["amount", "valor", "net_amount", "gross_amount"],
  meio: ["payment_method_type", "payment_method", "meio de pagamento", "forma de pagamento"],
};

function numeroBr(v: string | undefined): number {
  if (!v) return 0;
  const s = v.replace(/[R$\s]/g, "");
  // 1.234,56 → 1234.56 ; 1234.56 fica
  const n = /,\d{1,2}$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  return Number(n) || 0;
}

function dataBr(v: string): Date | null {
  const t = v.trim();
  const br = t.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2}))?/);
  if (br) return new Date(`${br[3]}-${br[2]}-${br[1]}T${br[4] ?? "12"}:${br[5] ?? "00"}:00-03:00`);
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Interpreta o CSV do relatório de liberações (ou o extrato exportado do app). Puro. */
export function lerRelatorioMp(csv: string): Movimento[] {
  const linhas = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) return [];
  const sep = (linhas[0]!.match(/;/g)?.length ?? 0) > (linhas[0]!.match(/,/g)?.length ?? 0) ? ";" : ",";
  const dividir = (l: string) => {
    const out: string[] = [];
    let cur = "";
    let aspas = false;
    for (const ch of l) {
      if (ch === '"') aspas = !aspas;
      else if (ch === sep && !aspas) {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
    out.push(cur);
    return out.map((x) => x.trim());
  };
  const cab = dividir(linhas[0]!).map((c) => c.toLowerCase());
  const col = (campo: string) => cab.findIndex((c) => ALIASES[campo]!.includes(c));
  const ix = Object.fromEntries(Object.keys(ALIASES).map((k) => [k, col(k)])) as Record<string, number>;
  const out: Movimento[] = [];
  linhas.slice(1).forEach((l, i) => {
    const v = dividir(l);
    const pega = (k: string) => (ix[k]! >= 0 ? v[ix[k]!] : undefined);
    const data = dataBr(pega("data") ?? "");
    if (!data) return;
    const valor = ix.credito! >= 0 || ix.debito! >= 0 ? numeroBr(pega("credito")) - numeroBr(pega("debito")) : numeroBr(pega("valor"));
    if (!valor) return;
    const descricao = [pega("tipo"), pega("descricao")].filter(Boolean).join(" · ");
    const meio = pega("meio")?.toLowerCase() || null;
    const d = descricao.toLowerCase();
    const tipo: Movimento["tipo"] = /tarifa|fee|comiss/.test(d)
      ? "tarifa"
      : /saque|withdraw|payout|transfer[eê]ncia enviada|retirada/.test(d)
        ? "saque"
        : valor > 0 && (/point|maquininha/.test(d) || /credit_card|debit_card|cart[aã]o/.test(meio ?? ""))
          ? "point"
          : valor > 0 && (/pix|bank_transfer/.test(meio ?? "") || /pix/.test(d))
            ? "pix_recebido"
            : valor < 0 && /boleto|pagamento de conta|pago de servicio|bill|conta|payment/.test(d)
              ? "conta_paga"
              : "outro";
    const id = pega("id") || `linha${i}-${data.toISOString()}-${valor}`;
    out.push({ chave: `${id}:${valor > 0 ? "c" : "d"}:${tipo}`, data, tipo, descricao: descricao.slice(0, 200), referencia: pega("referencia") || null, valor, meio });
  });
  return out;
}

/** Importa os movimentos e concilia o que der. */
export async function importarMovimentos(db: Db, ator: Ator, movs: Movimento[], aoPagar?: (contaId: string) => unknown) {
  let novos = 0;
  for (const m of movs) {
    const r = await db
      .insert(mpMovimentos)
      .values({ chave: m.chave, data: m.data, tipo: m.tipo, descricao: m.descricao, referencia: m.referencia, valor: m.valor.toFixed(2), meio: m.meio, situacao: m.tipo === "tarifa" || m.tipo === "saque" ? "ignorado" : "divergente" })
      .onConflictDoNothing({ target: mpMovimentos.chave })
      .returning({ id: mpMovimentos.id });
    if (r.length) novos++;
  }
  const conc = await conciliar(db, ator);
  if (aoPagar && (await lerRegra(db, "financeiro.lancar_medx_automatico"))) for (const id of conc.contasPagas) await aoPagar(id);
  await auditar(db, ator, "financeiro.relatorio_importado", { dados: { linhas: movs.length, novos, ...conc } });
  return { linhas: movs.length, novos, ...conc };
}

export async function conciliar(db: Db, ator: Ator) {
  const pend = await db.select().from(mpMovimentos).where(eq(mpMovimentos.situacao, "divergente"));
  let conciliados = 0;
  const pagas: string[] = [];
  for (const m of pend) {
    const valor = Number(m.valor);
    // Pix de sinal: a order foi criada com external_reference = id da cobrança.
    if (valor > 0 && m.referencia && /^[0-9a-f-]{36}$/i.test(m.referencia)) {
      const [cob] = await db.select().from(cobrancas).where(eq(cobrancas.id, m.referencia));
      if (cob) {
        if (cob.status !== "paga") await db.update(cobrancas).set({ status: "paga", pagaEm: m.data }).where(eq(cobrancas.id, cob.id));
        await db.update(mpMovimentos).set({ situacao: "conciliado", cobrancaId: cob.id }).where(eq(mpMovimentos.id, m.id));
        conciliados++;
        continue;
      }
    }
    if (m.tipo === "point") {
      await db.update(mpMovimentos).set({ situacao: "conciliado" }).where(eq(mpMovimentos.id, m.id));
      conciliados++;
      continue;
    }
    // Conta paga: mesmo valor, vencimento até 10 dias depois ou 5 antes do pagamento.
    if (valor < 0) {
      const dia = diaNaClinica(m.data);
      const [conta] = await db
        .select()
        .from(contasPagar)
        .where(
          and(
            inArray(contasPagar.status, ["a_pagar", "aprovada"]),
            eq(contasPagar.valor, Math.abs(valor).toFixed(2)),
            sql`${contasPagar.vencimento} between (${dia}::date - interval '5 days') and (${dia}::date + interval '10 days')`,
          ),
        )
        .orderBy(asc(contasPagar.vencimento))
        .limit(1);
      if (conta) {
        await marcarPaga(db, ator, conta.id, dia, "conciliacao_mp", m.id);
        await db.update(mpMovimentos).set({ situacao: "conciliado", contaId: conta.id, tipo: "conta_paga" }).where(eq(mpMovimentos.id, m.id));
        pagas.push(conta.id);
        conciliados++;
        continue;
      }
      // Pix já pago pelo painel (C5): a saída do relatório só confirma.
      const [viaPix] = await db
        .select()
        .from(contasPagar)
        .where(
          and(
            eq(contasPagar.status, "paga"),
            eq(contasPagar.pagaComo, "payout"),
            sql`${contasPagar.movimentoId} is null`,
            eq(contasPagar.valor, Math.abs(valor).toFixed(2)),
            sql`${contasPagar.pagaEm} between (${dia}::date - interval '5 days') and (${dia}::date + interval '2 days')`,
          ),
        )
        .limit(1);
      if (viaPix) {
        await db.update(contasPagar).set({ movimentoId: m.id }).where(eq(contasPagar.id, viaPix.id));
        await db.update(mpMovimentos).set({ situacao: "conciliado", contaId: viaPix.id, tipo: "conta_paga" }).where(eq(mpMovimentos.id, m.id));
        conciliados++;
      }
    }
  }
  return { conciliados, contasPagas: pagas };
}

/** C3 · Job: pede o relatório dos últimos dias e importa os arquivos prontos ainda não lidos. */
export async function sincronizarRelatorioMp(db: Db, mp: MercadoPagoCliente, aoPagar?: (contaId: string) => unknown) {
  const [s] = await db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "mp.relatorios"));
  const lidos = new Set<string>(((s?.valor as { lidos?: string[] } | null)?.lidos ?? []).slice(-200));
  const lista = await mp.listarRelatorios();
  const prontos = lista.filter((r) => r.file_name?.endsWith(".csv") && !lidos.has(r.file_name));
  let importados = 0;
  for (const r of prontos.slice(0, 5)) {
    const csv = await mp.baixarRelatorio(r.file_name);
    importados += (await importarMovimentos(db, { tipo: "sistema" }, lerRelatorioMp(csv), aoPagar)).novos;
    lidos.add(r.file_name);
  }
  const fim = new Date();
  await mp.pedirRelatorio(new Date(fim.getTime() - 3 * DIA), fim).catch(() => null);
  const resumo = `${prontos.length} relatórios novos · ${importados} movimentos`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "mp.relatorios", executadaEm: new Date(), ok: true, resumo, valor: { lidos: [...lidos] } })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo, valor: { lidos: [...lidos] } } });
  return { relatorios: prontos.length, importados };
}

// ───────────── painel (S10) ─────────────

/** Filtros dos cartões de Contas a pagar: a lista filtrada mostra exatamente as contas que o cartão conta. */
export const FILTROS_CONTAS = ["vencem7", "vencidas", "revisar", "semMedx"] as const;
export type FiltroContas = (typeof FILTROS_CONTAS)[number];
export interface ContaParaKpi {
  status: string;
  vencimento: string | null;
  leitura: string;
  centro: string;
  medxStatus: string | null;
  valor: number | null;
}
const ABERTA = (s: string) => s === "a_pagar" || s === "aprovada";
/** A conta entra no cartão/filtro? (pura; a mesma regra para o número do cartão e para a lista). */
export function contaNoFiltro(c: ContaParaKpi, filtro: FiltroContas, hoje: string, em7: string) {
  switch (filtro) {
    case "vencem7":
      return ABERTA(c.status) && !!c.vencimento && c.vencimento >= hoje && c.vencimento <= em7;
    case "vencidas":
      return ABERTA(c.status) && !!c.vencimento && c.vencimento < hoje;
    case "revisar":
      return (ABERTA(c.status) || c.status === "duplicada") && (c.leitura === "revisar" || c.status === "duplicada");
    case "semMedx":
      return c.status === "paga" && c.centro === "clinica" && (c.medxStatus ?? "pendente") !== "lancada";
  }
}
/** Números dos cartões de Contas a pagar (pura), já com o filtro Clínica/Sócia/Tudo aplicado às contas. */
export function kpisDasContas(contas: ContaParaKpi[], hoje: string, em7: string) {
  const conta = (f: FiltroContas) => contas.filter((c) => contaNoFiltro(c, f, hoje, em7));
  const v7 = conta("vencem7");
  return {
    vencem7: v7.length,
    valor7: Math.round(v7.reduce((s, c) => s + (c.valor ?? 0), 0) * 100) / 100,
    vencidas: conta("vencidas").length,
    revisar: conta("revisar").length,
    pagasSemBaixa: conta("semMedx").length,
    aprovar: contas.filter((c) => c.status === "a_pagar").length,
  };
}

/** Contas abertas que vencem num dia (a mesma regra do calendário "Próximos 30 dias": clínica e sócia juntas) (pura). */
export function contaVenceNoDia(c: { status: string; vencimento: string | null }, dia: string) {
  return ABERTA(c.status) && c.vencimento === dia;
}

export async function painelFinanceiro(db: Db, f: { status?: string; centro?: string; filtro?: string; dia?: string }, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const em7 = diaNaClinica(new Date(agora.getTime() + 7 * DIA));
  const em30 = diaNaClinica(new Date(agora.getTime() + 30 * DIA));
  const inicioMes = new Date(`${hoje.slice(0, 8)}01T00:00:00-03:00`);
  // Um dia do calendário: as contas abertas que vencem nele, de todos os centros (como as barras do calendário).
  const dia = f.dia && /^\d{4}-\d{2}-\d{2}$/.test(f.dia) ? f.dia : null;
  const filtroCentro = f.centro === "clinica" || f.centro === "socia" ? eq(contasPagar.centro, f.centro) : undefined;
  const filtroCartao = (FILTROS_CONTAS as readonly string[]).includes(f.filtro ?? "") ? (f.filtro as FiltroContas) : null;
  // Os cartões contam as contas do centro escolhido; com um cartão clicado, a lista traz só as contas dele.
  const leves = await db
    .select({ id: contasPagar.id, status: contasPagar.status, vencimento: contasPagar.vencimento, leitura: contasPagar.leitura, centro: contasPagar.centro, medxStatus: contasPagar.medxStatus, valor: contasPagar.valor })
    .from(contasPagar)
    // Pagas só entram no cartão "pagas sem lançamento no MedX": as já lançadas (a maioria) ficam no banco.
    .where(
      and(
        inArray(contasPagar.status, ["a_pagar", "aprovada", "duplicada", "paga"]),
        or(ne(contasPagar.status, "paga"), and(eq(contasPagar.centro, "clinica"), sql`coalesce(${contasPagar.medxStatus}, 'pendente') <> 'lancada'`)),
        filtroCentro,
      ),
    );
  const levesN = leves.map((c) => ({ ...c, vencimento: c.vencimento ? String(c.vencimento) : null, valor: c.valor != null ? Number(c.valor) : null }));
  const doDia = dia
    ? (await db.select({ id: contasPagar.id, status: contasPagar.status, vencimento: contasPagar.vencimento }).from(contasPagar).where(eq(contasPagar.vencimento, dia)))
        .filter((c) => contaVenceNoDia({ status: c.status, vencimento: c.vencimento ? String(c.vencimento) : null }, dia))
        .map((c) => c.id)
    : null;
  const idsDoCartao = doDia
    ? doDia
    : filtroCartao
      ? levesN.filter((c) => contaNoFiltro(c, filtroCartao, hoje, em7)).map((c) => c.id)
      : null;
  const filtroStatus =
    filtroCartao || dia ? undefined : f.status === "pagas" ? eq(contasPagar.status, "paga") : f.status === "todas" ? undefined : inArray(contasPagar.status, ["a_pagar", "aprovada", "duplicada"]);
  // O calendário soma clínica e sócia: com um dia escolhido, a lista também traz as duas (os cartões continuam no centro escolhido).
  const filtros = [filtroStatus, dia ? undefined : filtroCentro, idsDoCartao ? (idsDoCartao.length ? inArray(contasPagar.id, idsDoCartao) : sql`false`) : undefined].filter(Boolean);
  const ordem = filtroCartao === "semMedx" || (!filtroCartao && f.status === "pagas") ? desc(contasPagar.pagaEm) : asc(contasPagar.vencimento);

  const [contas, calendario, conc, sincEmail, sincMp] = await Promise.all([
    db
      .select({
        id: contasPagar.id,
        origem: contasPagar.origem,
        fornecedor: contasPagar.fornecedor,
        descricao: contasPagar.descricao,
        valor: contasPagar.valor,
        vencimento: contasPagar.vencimento,
        linhaDigitavel: contasPagar.linhaDigitavel,
        pixCopiaECola: contasPagar.pixCopiaECola,
        tipoDocumento: contasPagar.tipoDocumento,
        numeroDocumento: contasPagar.numeroDocumento,
        parcela: contasPagar.parcela,
        categoria: contasPagar.categoria,
        competencia: contasPagar.competencia,
        centro: contasPagar.centro,
        leitura: contasPagar.leitura,
        leituraDetalhe: contasPagar.leituraDetalhe,
        status: contasPagar.status,
        aprovadaEm: contasPagar.aprovadaEm,
        pagaEm: contasPagar.pagaEm,
        pagaComo: contasPagar.pagaComo,
        medxStatus: contasPagar.medxStatus,
        medxErro: contasPagar.medxErro,
        assunto: contasPagar.assunto,
        remetente: contasPagar.remetente,
        temArquivo: sql<boolean>`${contasPagar.arquivo} is not null`,
        temComprovante: sql<boolean>`${contasPagar.comprovante} is not null`,
        pixChaveTipo: contasPagar.pixChaveTipo,
        pixChave: contasPagar.pixChave,
        payoutStatus: contasPagar.payoutStatus,
        payoutDetalhe: contasPagar.payoutDetalhe,
        payoutEnviadoEm: contasPagar.payoutEnviadoEm,
        // Sugestão: a última chave Pix usada para o mesmo fornecedor.
        chaveSugerida: sql<string | null>`(select x.pix_chave from contas_pagar x where lower(x.fornecedor) = lower(${contasPagar.fornecedor}) and x.pix_chave is not null order by x.atualizada_em desc limit 1)`,
      })
      .from(contasPagar)
      .where(filtros.length ? and(...filtros) : undefined)
      .orderBy(ordem)
      .limit(300),
    db
      .select({ dia: contasPagar.vencimento, centro: contasPagar.centro, total: sql<string>`sum(${contasPagar.valor})`, n: sql<number>`count(*)::int` })
      .from(contasPagar)
      .where(and(inArray(contasPagar.status, ["a_pagar", "aprovada"]), gte(contasPagar.vencimento, hoje), lte(contasPagar.vencimento, em30)))
      .groupBy(contasPagar.vencimento, contasPagar.centro)
      .orderBy(asc(contasPagar.vencimento)),
    db
      .select({ tipo: mpMovimentos.tipo, situacao: mpMovimentos.situacao, n: sql<number>`count(*)::int`, total: sql<string>`sum(${mpMovimentos.valor})` })
      .from(mpMovimentos)
      .where(gte(mpMovimentos.data, inicioMes))
      .groupBy(mpMovimentos.tipo, mpMovimentos.situacao),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "financeiro.email")),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "mp.relatorios")),
  ]);
  const divergencias = await db
    .select({ id: mpMovimentos.id, data: mpMovimentos.data, tipo: mpMovimentos.tipo, descricao: mpMovimentos.descricao, valor: mpMovimentos.valor })
    .from(mpMovimentos)
    .where(eq(mpMovimentos.situacao, "divergente"))
    .orderBy(desc(mpMovimentos.data))
    .limit(30);
  const totalMes = conc.filter((c) => c.situacao !== "ignorado").reduce((a, c) => a + c.n, 0);
  const conciliadosMes = conc.filter((c) => c.situacao === "conciliado").reduce((a, c) => a + c.n, 0);
  const k = kpisDasContas(levesN, hoje, em7);
  return {
    hoje,
    filtro: dia ? null : filtroCartao,
    dia,
    kpis: { ...k, divergencias: divergencias.length, conciliadoMesPct: totalMes ? Math.round((conciliadosMes / totalMes) * 100) : null },
    contas: contas.map((c) => ({ ...c, valor: c.valor != null ? Number(c.valor) : null })),
    calendario: calendario.map((c) => ({ ...c, total: Number(c.total) })),
    conciliacao: conc.map((c) => ({ ...c, total: Number(c.total) })),
    divergencias: divergencias.map((d) => ({ ...d, valor: Number(d.valor) })),
    sincronizacao: {
      email: sincEmail[0] ? { em: sincEmail[0].executadaEm, resumo: sincEmail[0].resumo } : null,
      mercadoPago: sincMp[0] ? { em: sincMp[0].executadaEm, resumo: sincMp[0].resumo } : null,
    },
  };
}

/** Gastos do mês por categoria: pagas no mês (pagaEm) e em aberto com vencimento no mês. */
export async function gastosPorCategoria(db: Db, mes: string) {
  const ini = `${mes}-01`;
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const fim = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  const linhas = await db
    .select({
      categoria: contasPagar.categoria,
      centro: contasPagar.centro,
      pago: sql<string>`coalesce(sum(${contasPagar.valor}) filter (where ${contasPagar.status} = 'paga' and ${contasPagar.pagaEm} between ${ini}::date and ${fim}::date), 0)`,
      aberto: sql<string>`coalesce(sum(${contasPagar.valor}) filter (where ${contasPagar.status} in ('a_pagar','aprovada') and ${contasPagar.vencimento} between ${ini}::date and ${fim}::date), 0)`,
    })
    .from(contasPagar)
    .where(inArray(contasPagar.status, ["paga", "a_pagar", "aprovada"]))
    .groupBy(contasPagar.categoria, contasPagar.centro);
  const porCat = new Map<string, { categoria: string; nome: string; pago: number; aberto: number; socia: number }>();
  for (const l of linhas) {
    const k = ehCategoria(l.categoria) ? l.categoria : "outros";
    const x = porCat.get(k) ?? { categoria: k, nome: CATEGORIAS[k as Categoria], pago: 0, aberto: 0, socia: 0 };
    const pago = Number(l.pago);
    const aberto = Number(l.aberto);
    if (l.centro === "socia") x.socia += pago + aberto;
    else {
      x.pago += pago;
      x.aberto += aberto;
    }
    porCat.set(k, x);
  }
  const itens = [...porCat.values()].filter((x) => x.pago + x.aberto + x.socia > 0).sort((x, y) => y.pago + y.aberto - (x.pago + x.aberto));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return {
    mes,
    itens: itens.map((x) => ({ ...x, pago: r2(x.pago), aberto: r2(x.aberto), socia: r2(x.socia) })),
    total: { pago: r2(itens.reduce((s, x) => s + x.pago, 0)), aberto: r2(itens.reduce((s, x) => s + x.aberto, 0)), socia: r2(itens.reduce((s, x) => s + x.socia, 0)) },
  };
}

/** Em que coluna de "Para onde vai o dinheiro" a conta entra no mês (pura; a mesma regra de gastosPorCategoria). */
export function colunaDoMes(c: { status: string; centro: string; pagaEm: string | null; vencimento: string | null }, ini: string, fim: string): "pago" | "aberto" | "socia" | null {
  const pagoNoMes = c.status === "paga" && !!c.pagaEm && c.pagaEm >= ini && c.pagaEm <= fim;
  const abertoNoMes = (c.status === "a_pagar" || c.status === "aprovada") && !!c.vencimento && c.vencimento >= ini && c.vencimento <= fim;
  if (!pagoNoMes && !abertoNoMes) return null;
  if (c.centro === "socia") return "socia";
  return pagoNoMes ? "pago" : "aberto";
}

/** As contas por trás de um número de "Para onde vai o dinheiro" (categoria e/ou coluna; sem os dois, todas do mês). */
export async function contasDaCategoria(db: Db, mes: string, categoria: string | null, coluna: "pago" | "aberto" | "socia" | null, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const ini = `${mes}-01`;
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const fim = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  const linhas = await db
    .select({
      id: contasPagar.id,
      fornecedor: contasPagar.fornecedor,
      descricao: contasPagar.descricao,
      numeroDocumento: contasPagar.numeroDocumento,
      categoria: contasPagar.categoria,
      centro: contasPagar.centro,
      status: contasPagar.status,
      vencimento: contasPagar.vencimento,
      pagaEm: contasPagar.pagaEm,
      valor: contasPagar.valor,
    })
    .from(contasPagar)
    .where(
      and(
        inArray(contasPagar.status, ["paga", "a_pagar", "aprovada"]),
        sql`(${contasPagar.pagaEm} between ${ini}::date and ${fim}::date or ${contasPagar.vencimento} between ${ini}::date and ${fim}::date)`,
      ),
    );
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const itens = linhas
    .map((l) => {
      const c = { ...l, vencimento: l.vencimento ? String(l.vencimento) : null, pagaEm: l.pagaEm ? String(l.pagaEm) : null, valor: Number(l.valor ?? 0) };
      return { ...c, categoria: ehCategoria(c.categoria) ? c.categoria : "outros", coluna: colunaDoMes(c, ini, fim), vencida: c.status !== "paga" && !!c.vencimento && c.vencimento < hoje };
    })
    .filter((c) => c.coluna && (!categoria || c.categoria === categoria) && (!coluna || c.coluna === coluna))
    .sort((x, y) => (y.pagaEm ?? y.vencimento ?? "").localeCompare(x.pagaEm ?? x.vencimento ?? ""));
  const soma = (k: string) => r2(itens.filter((i) => i.coluna === k).reduce((s, i) => s + i.valor, 0));
  return { mes, categoria, coluna, itens, total: { pago: soma("pago"), aberto: soma("aberto"), socia: soma("socia"), geral: r2(itens.reduce((s, i) => s + i.valor, 0)) } };
}

/** Comprovante do pagamento anexado à conta (vai no fechamento do contador). */
export async function anexarComprovante(db: Db, ator: Ator, id: string, a: { nome: string; tipo: string; base64: string }) {
  await carregar(db, id);
  await db.update(contasPagar).set({ comprovanteNome: a.nome.slice(0, 200), comprovanteTipo: a.tipo, comprovante: a.base64, atualizadaEm: new Date() }).where(eq(contasPagar.id, id));
  await auditar(db, ator, "financeiro.comprovante_anexado", { entidade: "conta", entidadeId: id });
}

export async function comprovanteDaConta(db: Db, id: string) {
  const c = await carregar(db, id);
  if (!c.comprovante) throw new ErroFinanceiro(404, "Sem comprovante.");
  return { nome: c.comprovanteNome ?? "comprovante.pdf", tipo: c.comprovanteTipo ?? "application/pdf", conteudo: Buffer.from(c.comprovante, "base64") };
}

export async function arquivoDaConta(db: Db, id: string) {
  const c = await carregar(db, id);
  if (!c.arquivo) throw new ErroFinanceiro(404, "Sem arquivo.");
  return { nome: c.arquivoNome ?? "conta.pdf", tipo: c.arquivoTipo ?? "application/pdf", conteudo: Buffer.from(c.arquivo, "base64") };
}

export async function ignorarMovimento(db: Db, ator: Ator, id: string) {
  await db.update(mpMovimentos).set({ situacao: "ignorado" }).where(eq(mpMovimentos.id, id));
  await auditar(db, ator, "financeiro.movimento_ignorado", { entidade: "movimento", entidadeId: id });
}


/** Tipos de movimento do Mercado Pago (os mesmos da Conciliação). */
export const TIPOS_MOVIMENTO = ["pix_recebido", "point", "conta_paga", "tarifa", "saque", "outro"] as const;

/**
 * Os movimentos do Mercado Pago do mês de um tipo (a lista por trás da linha da Conciliação). Mesma regra do número:
 * desde o dia 1 do mês, todas as situações (conciliado, divergente e ignorado).
 */
export async function movimentosDoMes(db: Db, tipo: string, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const inicioMes = new Date(`${hoje.slice(0, 8)}01T00:00:00-03:00`);
  const linhas = await db
    .select({ id: mpMovimentos.id, data: mpMovimentos.data, descricao: mpMovimentos.descricao, referencia: mpMovimentos.referencia, meio: mpMovimentos.meio, valor: mpMovimentos.valor, situacao: mpMovimentos.situacao, contaId: mpMovimentos.contaId })
    .from(mpMovimentos)
    .where(and(gte(mpMovimentos.data, inicioMes), eq(mpMovimentos.tipo, tipo)))
    .orderBy(desc(mpMovimentos.data));
  const movimentos = linhas.map((m) => ({ ...m, valor: Number(m.valor) }));
  return { tipo, mes: hoje.slice(0, 7), movimentos, total: Math.round(movimentos.reduce((s, m) => s + m.valor, 0) * 100) / 100 };
}
