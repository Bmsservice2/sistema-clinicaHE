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
import { abrirPdfComSenha, lerSenhasPdf, pdfComSenha, qpdfDisponivel, senhasPara } from "../lib/pdfSenha.js";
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

/** Palavras que não identificam ninguém (tipo de empresa, preposições). */
const VAZIAS = new Set(["ltda", "sa", "s", "a", "me", "epp", "eireli", "cia", "de", "da", "do", "das", "dos", "e", "the", "inc", "em", "para"]);
/**
 * Palavras que dizem o ramo, não quem é: sozinhas não provam que é o mesmo fornecedor
 * ("Provedor da Barra" × "Provedor do Brasil", "Aluguel – X" × "Aluguel – Y").
 */
const GENERICAS = new Set([
  "brasil", "banco", "grupo", "clinica", "laboratorio", "farmacia", "distribuidora", "distribuicao", "comercio", "industria", "servicos", "servico",
  "provedor", "aluguel", "imobiliaria", "condominio", "tecnologia", "informatica", "produtos", "sistemas", "solucoes", "consultoria", "contabilidade",
  "cobrancas", "cobranca", "empresariais", "empresarial", "telecom", "internet", "fibra", "energia", "fatura", "boleto", "nota", "fiscal", "comercial",
  "medicamentos", "medica", "medicos", "hospitalar", "saude", "equipamentos", "materiais", "papelaria", "seguros", "seguradora", "assessoria", "gestao",
]);
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function palavrasFornecedor(nome: string) {
  return semAcento(nome)
    .replace(/\b([a-z0-9])\.(?=[a-z0-9]\b)/g, "$1") // "R.M" → "rm"
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((p) => p && !VAZIAS.has(p));
}
/** "Provedor do Brasil (Raro Fibra)" → o nome todo, o de fora e o de dentro dos parênteses. */
function nomesDoFornecedor(nome: string) {
  const dentro = [...nome.matchAll(/\(([^)]+)\)/g)].map((m) => m[1]!);
  const fora = nome.replace(/\([^)]*\)/g, " ");
  return [nome, ...(dentro.length ? [fora, ...dentro] : [])].map(palavrasFornecedor).filter((x) => x.length);
}
function mesmoNome(x: string[], y: string[]) {
  const sx = x.filter((p) => !GENERICAS.has(p));
  const sy = y.filter((p) => !GENERICAS.has(p));
  // Só palavras de ramo dos dois lados: precisa ser o mesmo nome por inteiro.
  if (!sx.length || !sy.length) return !sx.length && !sy.length && x.join(" ") === y.join(" ");
  const [menor, maior] = sx.length <= sy.length ? [sx, sy] : [sy, sx];
  return menor.every((p) => maior.includes(p));
}

/**
 * O mesmo fornecedor escrito de jeitos diferentes pela IA ("Tecnoponto" × "Tecnoponto Tecnologia",
 * "Raro Fibra" × "Provedor do Brasil (Raro Fibra)", "Vivo" × "Vivo (Telefônica Brasil)"), sem casar só
 * por uma palavra de ramo ("Provedor", "Aluguel", "Distribuidora"…). Puro.
 */
export function fornecedorParecido(a: string, b: string) {
  const xs = nomesDoFornecedor(a);
  const ys = nomesDoFornecedor(b);
  if (!xs.length || !ys.length) return a.trim().toLowerCase() === b.trim().toLowerCase();
  return xs.some((x) => ys.some((y) => mesmoNome(x, y)));
}

/** Número da nota/documento comparável: só letras e dígitos, sem "NF"/"nº" e sem zeros à esquerda ("0457594" = "457594"). Puro. */
export function normalizarNumero(n: string | null | undefined) {
  if (!n) return null;
  let t = semAcento(n).toUpperCase().replace(/[^A-Z0-9]/g, "");
  t = t.replace(/^(NFSE|NFE|NFS|NF|NUMERO|NUM|NO|N)(?=\d)/, "");
  t = t.replace(/^0+(?=.)/, "");
  return t && t !== "0" ? t : null;
}

/** Como a conta foi reconhecida como repetida (fica em leituraDetalhe.duplicadaCriterio). */
export type CriterioDuplicada = "linha" | "numero_valor" | "valor_vencimento" | "nota_fiscal";
export const CRITERIOS_DUPLICADA: Record<CriterioDuplicada, string> = {
  linha: "mesma linha digitável do boleto",
  numero_valor: "mesmo número de nota/documento e mesmo valor",
  valor_vencimento: "mesmo fornecedor, mesmo valor e mesmo vencimento",
  nota_fiscal: "nota fiscal da mesma cobrança (mesmo fornecedor e valor, sem boleto nem vencimento)",
};

/** O que a regra de duplicada olha numa conta. */
export interface ContaComparavel {
  id: string;
  fornecedor: string;
  valor: number | null;
  vencimento: string | null;
  linhaDigitavel: string | null;
  pixCopiaECola?: string | null;
  numeroDocumento?: string | null;
  parcela?: string | null;
  tipoDocumento?: string | null;
  /** Situação da conta (só nas candidatas a original): uma paga antiga não serve de original de uma nota nova. */
  status?: string | null;
}

/** Datas a até `dias` uma da outra; se faltar uma das duas, não dá para dizer que são de meses diferentes. */
const perto = (a: string | null | undefined, b: string | null | undefined, dias: number) =>
  !a || !b || Math.abs(new Date(`${a}T12:00:00Z`).getTime() - new Date(`${b}T12:00:00Z`).getTime()) <= dias * 86400_000;
const hojeIso = () => new Date().toISOString().slice(0, 10);

const mesmoValor = (a: number | null, b: number | null) => a != null && b != null && Math.abs(a - b) < 0.009;
/** Só a nota fiscal (sem boleto, sem Pix e sem vencimento): o documento fiscal de uma cobrança que chega por outro e-mail. */
export const soNotaFiscal = (c: ContaComparavel) =>
  !c.linhaDigitavel && !c.pixCopiaECola && !c.vencimento && c.valor != null && (c.tipoDocumento === "nota_fiscal" || c.tipoDocumento == null);

/**
 * A conta `nova` repete alguma das `existentes`? Devolve a original e o critério (puro).
 * 1 · linha digitável idêntica; 2 · mesmo número (normalizado) e parcela, com o mesmo valor (ou, sem valor,
 * o mesmo vencimento), do mesmo fornecedor — ou de nome diferente se valor e vencimento também batem;
 * 3 · mesmo fornecedor, valor e vencimento, desde que não sejam documentos de números ou boletos diferentes;
 * 4 · nota fiscal sem boleto/Pix/vencimento do mesmo fornecedor e valor de uma conta com boleto ou vencimento.
 */
export function acharDuplicada(nova: ContaComparavel, existentes: ContaComparavel[]): { id: string; criterio: CriterioDuplicada } | null {
  const outras = existentes.filter((c) => c.id !== nova.id);
  const linha = nova.linhaDigitavel?.replace(/\D/g, "") || null;
  if (linha) {
    const x = outras.find((c) => (c.linhaDigitavel?.replace(/\D/g, "") || null) === linha);
    if (x) return { id: x.id, criterio: "linha" };
  }
  const num = normalizarNumero(nova.numeroDocumento);
  if (num) {
    const x = outras.find((c) => {
      if (normalizarNumero(c.numeroDocumento) !== num) return false;
      if (nova.parcela && c.parcela && nova.parcela !== c.parcela) return false;
      const valorOk = nova.valor != null && c.valor != null ? mesmoValor(nova.valor, c.valor) : !!nova.vencimento && nova.vencimento === c.vencimento;
      if (!valorOk) return false;
      // Mesmo número e valor em meses diferentes = fatura do mês seguinte (o número lido pode ser o da conta/instalação).
      if (!perto(nova.vencimento, c.vencimento, 15)) return false;
      return fornecedorParecido(c.fornecedor, nova.fornecedor) || (mesmoValor(nova.valor, c.valor) && !!nova.vencimento && nova.vencimento === c.vencimento);
    });
    if (x) return { id: x.id, criterio: "numero_valor" };
  }
  if (nova.valor != null && nova.vencimento) {
    const x = outras.find((c) => {
      if (!mesmoValor(nova.valor, c.valor) || c.vencimento !== nova.vencimento) return false;
      // Documentos diferentes de verdade (ex.: as faturas de cada instalação da Light): não é repetida.
      const numC = normalizarNumero(c.numeroDocumento);
      if (num && numC && num !== numC) return false;
      const linhaC = c.linhaDigitavel?.replace(/\D/g, "") || null;
      if (linha && linhaC && linha !== linhaC) return false;
      if (nova.parcela && c.parcela && nova.parcela !== c.parcela) return false;
      return fornecedorParecido(c.fornecedor, nova.fornecedor);
    });
    if (x) return { id: x.id, criterio: "valor_vencimento" };
  }
  if (soNotaFiscal(nova)) {
    const x = outras
      // A original tem de ser a cobrança desta nota: em aberto, ou com vencimento perto de hoje (não o boleto pago do mês passado).
      .filter((c) => !soNotaFiscal(c) && mesmoValor(nova.valor, c.valor) && fornecedorParecido(c.fornecedor, nova.fornecedor))
      .filter((c) => (c.status ? c.status !== "paga" : true) && perto(c.vencimento, hojeIso(), 45))
      .sort((a, b) => Number(!!b.linhaDigitavel) - Number(!!a.linhaDigitavel))[0];
    if (x) return { id: x.id, criterio: "nota_fiscal" };
  }
  return null;
}

const comparavel = (c: { id: string; fornecedor: string; valor: string | number | null; vencimento: string | null; linhaDigitavel: string | null; pixCopiaECola: string | null; numeroDocumento: string | null; parcela: string | null; tipoDocumento: string | null }): ContaComparavel => ({
  ...c,
  valor: c.valor != null ? Number(c.valor) : null,
  vencimento: c.vencimento ? String(c.vencimento) : null,
});
const camposComparaveis = {
  id: contasPagar.id,
  fornecedor: contasPagar.fornecedor,
  valor: contasPagar.valor,
  vencimento: contasPagar.vencimento,
  linhaDigitavel: contasPagar.linhaDigitavel,
  pixCopiaECola: contasPagar.pixCopiaECola,
  numeroDocumento: contasPagar.numeroDocumento,
  parcela: contasPagar.parcela,
  tipoDocumento: contasPagar.tipoDocumento,
};

/** Contas que podem ser a original de uma repetida: não canceladas, não duplicadas, do último ano. */
async function candidatasOriginais(db: Db) {
  const desde = new Date(Date.now() - 400 * DIA);
  const xs = await db
    .select({ ...camposComparaveis, status: contasPagar.status, criadaEm: contasPagar.criadaEm })
    .from(contasPagar)
    .where(and(inArray(contasPagar.status, ["a_pagar", "aprovada", "paga"]), gte(contasPagar.criadaEm, desde)))
    .orderBy(asc(contasPagar.criadaEm));
  // Paga antiga (vencimento a mais de 60 dias) não é original de nada que chega agora.
  return xs.map(comparavel).filter((c) => c.status !== "paga" || perto(c.vencimento, hojeIso(), 60));
}

async function duplicada(db: Db, d: Omit<ContaComparavel, "id">) {
  return acharDuplicada({ ...d, id: "" }, await candidatasOriginais(db));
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
  const nova = { linhaDigitavel: linha, fornecedor, valor: c.valor, vencimento: c.vencimento, pixCopiaECola: d.pixCopiaECola ?? null, numeroDocumento: d.numeroDocumento ?? null, parcela: d.parcela ?? null, tipoDocumento: d.tipoDocumento ?? null };
  const achada = await duplicada(db, nova);
  const dup = achada?.id ?? null;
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
      leituraDetalhe: { ...c.detalhe, ...(achada ? { duplicadaDe: achada.id, duplicadaCriterio: achada.criterio } : {}) },
      arquivoNome: d.arquivo?.nome ?? null,
      arquivoTipo: d.arquivo?.tipo ?? null,
      arquivo: d.arquivo?.base64 ?? null,
      status: dup ? "duplicada" : "a_pagar",
      criadaPor: ator.tipo === "usuario" ? ator.usuarioId : null,
    })
    .onConflictDoNothing({ target: contasPagar.emailId })
    .returning();
  if (conta) await auditar(db, ator, "financeiro.conta_registrada", { entidade: "conta", entidadeId: conta.id, dados: { origem: d.origem, leitura: conta.leitura, duplicada: !!dup, ...(achada ? { criterio: achada.criterio } : {}) } });
  // O boleto chegou depois da nota fiscal da mesma cobrança: a nota (ainda a pagar) vira a repetida do boleto.
  if (conta && !dup && !soNotaFiscal({ ...nova, id: conta.id })) await notasDaMesmaCobranca(db, ator, { ...nova, id: conta.id });
  return conta ?? null;
}

/** Notas fiscais só com o valor (sem boleto/Pix/vencimento), a pagar, do mesmo fornecedor e valor do boleto novo: viram duplicadas dele. */
async function notasDaMesmaCobranca(db: Db, ator: Ator, boleto: ContaComparavel) {
  if (boleto.valor == null) return;
  const notas = await db
    .select({ ...camposComparaveis, leituraDetalhe: contasPagar.leituraDetalhe })
    .from(contasPagar)
    .where(and(eq(contasPagar.status, "a_pagar"), eq(contasPagar.valor, boleto.valor.toFixed(2)), sql`${contasPagar.linhaDigitavel} is null`, sql`${contasPagar.vencimento} is null`));
  for (const n of notas) {
    if (!soNotaFiscal(comparavel(n)) || !fornecedorParecido(n.fornecedor, boleto.fornecedor)) continue;
    const detalhe = { ...((n.leituraDetalhe as Record<string, unknown> | null) ?? {}), duplicadaDe: boleto.id, duplicadaCriterio: "nota_fiscal" };
    await db.update(contasPagar).set({ status: "duplicada", leituraDetalhe: detalhe, atualizadaEm: new Date() }).where(and(eq(contasPagar.id, n.id), eq(contasPagar.status, "a_pagar")));
    await auditar(db, ator, "financeiro.duplicada_marcada", { entidade: "conta", entidadeId: n.id, dados: { duplicadaDe: boleto.id, criterio: "nota_fiscal" } });
  }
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
export { pdfComSenha };

/** Começo do aviso de PDF com senha que nenhuma senha configurada abriu (a ação "reler" procura por ele). */
export const AVISO_PDF_SENHA = "PDF com senha";
const avisoPdfSenha = (nomes: string[]) =>
  `${AVISO_PDF_SENHA} (${nomes.join(", ")}): abra o arquivo com a senha do fornecedor e confira valor e vencimento (ou peça ao suporte para cadastrar a senha deste remetente)`;

/**
 * Abre os PDFs com senha dos anexos com as senhas de FINANCEIRO_PDF_SENHAS para o remetente (30/12).
 * Os abertos entram no lugar dos originais (vão para a IA e ficam guardados abertos na conta); os que
 * nenhuma senha abriu continuam trancados e voltam em `trancados`.
 */
export async function abrirAnexosComSenha<A extends { nome: string; tipo: string; base64: string }>(anexos: A[], remetente: string | null | undefined) {
  const senhas = senhasPara(remetente, lerSenhasPdf(process.env.FINANCEIRO_PDF_SENHAS));
  const trancados: A[] = [];
  let abertos = 0;
  const out: A[] = [];
  for (const a of anexos) {
    if (a.tipo !== "application/pdf" || !pdfComSenha(a.base64)) {
      out.push(a);
      continue;
    }
    const aberto = await abrirPdfComSenha(a.base64, senhas).catch(() => null);
    if (aberto) {
      abertos++;
      out.push({ ...a, base64: aberto });
    } else {
      trancados.push(a);
      out.push(a);
    }
  }
  return { anexos: out, trancados, abertos };
}

async function lerEmail(db: Db, claude: ClaudeCliente | null, e0: EmailCobranca): Promise<{ ehCobranca: boolean; comprovante: boolean; dados: DadosConta; leitura: "ia" | "texto"; anexos: EmailCobranca["anexos"] }> {
  // PDF com senha: abre com a senha do remetente (FINANCEIRO_PDF_SENHAS) e manda aberto para a IA.
  // O que nenhuma senha abriu não vai para a IA (ela recusa e o e-mail ficava com erro): lê o texto do e-mail e avisa.
  const { anexos, trancados: comSenha } = await abrirAnexosComSenha(e0.anexos, e0.remetente);
  const e = { ...e0, anexos };
  const avisosLeitura = comSenha.length ? [avisoPdfSenha(comSenha.map((a) => a.nome))] : [];
  if (claude) {
    try {
      const { resultado, uso } = await claude.extrairConta({ ...e, anexos: e.anexos.filter((a) => !comSenha.includes(a)) });
      await registrarIa(db, "extrair_conta", uso);
      const comprovante = resultado.tipo_documento === "comprovante";
      return { ehCobranca: resultado.eh_cobranca && !comprovante, comprovante, dados: { ...paraDados(resultado), avisosLeitura }, leitura: "ia", anexos };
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
    anexos,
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
        const c = await registrarConta(db, { tipo: "sistema" }, { ...r.dados, origem: "email", email: e, arquivo: r.anexos[0] ?? null });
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
  const c = await registrarConta(db, ator, { ...r.dados, origem: "email", email: e, arquivo: r.anexos[0] ?? null });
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
export async function contaDeArquivo(db: Db, claude: ClaudeCliente | null, ator: Ator, arquivo0: { nome: string; tipo: string; base64: string }) {
  if (!claude) return null;
  // PDF com senha enviado à mão: só a senha "*" de FINANCEIRO_PDF_SENHAS vale (não há remetente).
  const { anexos, trancados } = await abrirAnexosComSenha([arquivo0], null);
  if (trancados.length)
    throw new ErroFinanceiro(
      422,
      (await qpdfDisponivel())
        ? "O PDF tem senha e não abriu com as senhas cadastradas pelo suporte. Cadastre à mão com os dados da fatura."
        : "O PDF tem senha e o programa que abre PDFs com senha não está instalado no servidor. Cadastre à mão com os dados da fatura.",
    );
  const arquivo = anexos[0]!;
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
      // A duplicada continua duplicada (só "Não é duplicada" tira): guarda a original e o critério.
      leituraDetalhe: { ...c.detalhe, ...vinculoDuplicada(atual.leituraDetalhe) },
      status: perdeAprovacao ? "a_pagar" : atual.status,
      atualizadaEm: new Date(),
    })
    .where(eq(contasPagar.id, id));
  await auditar(db, ator, "financeiro.conta_editada", { entidade: "conta", entidadeId: id, dados: perdeAprovacao ? { aprovacaoDesfeita: true } : undefined });
}

/** A original e o critério de uma duplicada e os pares "não é duplicada" (o que precisa sobreviver a uma edição). */
function vinculoDuplicada(detalhe: unknown) {
  const d = (detalhe as { duplicadaDe?: string; duplicadaCriterio?: string; naoDuplicadaDe?: string[] } | null) ?? {};
  return {
    ...(d.duplicadaDe ? { duplicadaDe: d.duplicadaDe } : {}),
    ...(d.duplicadaCriterio ? { duplicadaCriterio: d.duplicadaCriterio } : {}),
    ...(d.naoDuplicadaDe?.length ? { naoDuplicadaDe: d.naoDuplicadaDe } : {}),
  };
}

const BLOQUEIO_DUPLICADA = "Esta conta está marcada como duplicada (a mesma cobrança de outra conta da lista). Pague ou aprove a original. Se não for repetida, clique em \"Não é duplicada\" antes.";

/** "Não é duplicada": a pessoa conferiu e a conta volta para a fila como a pagar (registrado na auditoria). */
export async function naoEDuplicada(db: Db, ator: Ator, id: string) {
  const c = await carregar(db, id);
  if (c.status !== "duplicada") throw new ErroFinanceiro(409, "Esta conta não está marcada como duplicada.");
  const detalhe = { ...((c.leituraDetalhe as Record<string, unknown> | null) ?? {}) };
  const { duplicadaDe, duplicadaCriterio } = detalhe as { duplicadaDe?: string; duplicadaCriterio?: string };
  delete detalhe.duplicadaDe;
  delete detalhe.duplicadaCriterio;
  // Guarda o par descartado: a reconferência não marca de novo a mesma dupla.
  const naoE = new Set([...(((detalhe.naoDuplicadaDe as string[] | undefined) ?? [])), ...(duplicadaDe ? [duplicadaDe] : [])]);
  detalhe.naoDuplicadaDe = [...naoE];
  await db.update(contasPagar).set({ status: "a_pagar", leituraDetalhe: detalhe, atualizadaEm: new Date() }).where(eq(contasPagar.id, id));
  await auditar(db, ator, "financeiro.nao_duplicada", { entidade: "conta", entidadeId: id, dados: { duplicadaDe: duplicadaDe ?? null, criterio: duplicadaCriterio ?? null } });
}

/** C5 · A Dra. Renata aprova o pagamento (pagamento no app do Mercado Pago ou, depois, via Payouts). */
export async function aprovarPagamento(db: Db, ator: Ator & { tipo: "usuario" }, id: string) {
  const c = await carregar(db, id);
  if (c.status === "duplicada") throw new ErroFinanceiro(409, BLOQUEIO_DUPLICADA);
  if (c.status !== "a_pagar") throw new ErroFinanceiro(409, "Só contas a pagar podem ser aprovadas.");
  if (c.valor == null || !c.vencimento) throw new ErroFinanceiro(400, "Confira valor e vencimento antes de aprovar.");
  await db.update(contasPagar).set({ status: "aprovada", aprovadaPor: ator.usuarioId, aprovadaEm: new Date(), atualizadaEm: new Date() }).where(eq(contasPagar.id, id));
  await auditar(db, ator, "financeiro.pagamento_aprovado", { entidade: "conta", entidadeId: id, dados: { valor: c.valor } });
}

export async function marcarPaga(db: Db, ator: Ator, id: string, pagaEm: string, como: "manual" | "conciliacao_mp" | "payout", movimentoId?: string | null) {
  const c = await carregar(db, id);
  if (c.status === "paga") return c;
  if (c.status === "duplicada") throw new ErroFinanceiro(409, BLOQUEIO_DUPLICADA);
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
  // As repetidas desta conta não ficam escondidas: a mais antiga volta para a fila, para revisar,
  // e as outras passam a ser repetidas dela (não aparecem duas vezes).
  const repetidas = await db
    .select({ id: contasPagar.id, leituraDetalhe: contasPagar.leituraDetalhe })
    .from(contasPagar)
    .where(and(eq(contasPagar.status, "duplicada"), sql`${contasPagar.leituraDetalhe}->>'duplicadaDe' = ${id}`))
    .orderBy(asc(contasPagar.criadaEm));
  const [primeira, ...outras] = repetidas;
  for (const r of outras) {
    const detalhe = { ...((r.leituraDetalhe as Record<string, unknown> | null) ?? {}), duplicadaDe: primeira!.id };
    await db.update(contasPagar).set({ leituraDetalhe: detalhe, atualizadaEm: new Date() }).where(eq(contasPagar.id, r.id));
  }
  for (const r of primeira ? [primeira] : []) {
    const detalhe = { ...((r.leituraDetalhe as Record<string, unknown> | null) ?? {}) };
    delete detalhe.duplicadaDe;
    delete detalhe.duplicadaCriterio;
    detalhe.avisos = ["a conta original foi cancelada: confira se esta deve ser paga", ...((detalhe.avisos as string[] | undefined) ?? [])];
    await db.update(contasPagar).set({ status: "a_pagar", leitura: "revisar", leituraDetalhe: detalhe, atualizadaEm: new Date() }).where(eq(contasPagar.id, r.id));
    await auditar(db, ator, "financeiro.duplicada_reaberta", { entidade: "conta", entidadeId: r.id, dados: { originalCancelada: id } });
  }
  return { reabertas: primeira ? 1 : 0, repetidasDaReaberta: outras.length };
}

/** Uma conta como a reconferência das duplicadas a vê. */
export interface ContaParaReconferir extends ContaComparavel {
  status: string;
  criadaEm: Date | string;
  duplicadaDe?: string | null;
  duplicadaCriterio?: string | null;
  /** Pares que a equipe já disse que não são repetidos ("Não é duplicada"). */
  naoDuplicadaDe?: string[];
}
export interface MudancaDuplicada {
  id: string;
  /** marcar · trocar_original · devolver (não é repetida) · criterio (mesma original, só anota o critério). */
  acao: "marcar" | "trocar_original" | "devolver" | "criterio";
  duplicadaDe?: string;
  criterio?: CriterioDuplicada;
}

/**
 * Reconferência das duplicadas com a regra atual (pura): decide, conta por conta, qual é a original e
 * quais são as repetidas. Pagas e aprovadas nunca mudam (são as originais preferidas); depois as a pagar
 * antes das já duplicadas, o boleto antes da nota fiscal sem vencimento e a que chegou primeiro.
 */
export function planejarDuplicadas(contas: ContaParaReconferir[]): { mudancas: MudancaDuplicada[]; avisos: string[] } {
  // A original atual (a pagar) vem antes das que já estão como duplicadas: muda o mínimo possível.
  const peso = (c: ContaParaReconferir) => (c.status === "paga" ? 0 : c.status === "aprovada" ? 1 : c.status === "duplicada" ? 3 : 2);
  const ordem = [...contas].sort(
    (a, b) => peso(a) - peso(b) || Number(soNotaFiscal(a)) - Number(soNotaFiscal(b)) || new Date(a.criadaEm).getTime() - new Date(b.criadaEm).getTime(),
  );
  const originais: ContaParaReconferir[] = [];
  const mudancas: MudancaDuplicada[] = [];
  const avisos: string[] = [];
  for (const c of ordem) {
    const permitidas = originais.filter((o) => !(c.naoDuplicadaDe ?? []).includes(o.id) && !(o.naoDuplicadaDe ?? []).includes(c.id));
    const achada = acharDuplicada(c, permitidas);
    if (c.status === "paga" || c.status === "aprovada") {
      if (achada && c.status === "aprovada") avisos.push(`${c.fornecedor} (${c.valor ?? "—"}, venc. ${c.vencimento ?? "—"}) já aprovada parece repetida de outra conta paga ou aprovada: confira.`);
      originais.push(c);
      continue;
    }
    if (achada) {
      if (c.status !== "duplicada") mudancas.push({ id: c.id, acao: "marcar", duplicadaDe: achada.id, criterio: achada.criterio });
      else if (c.duplicadaDe !== achada.id) mudancas.push({ id: c.id, acao: "trocar_original", duplicadaDe: achada.id, criterio: achada.criterio });
      else if (c.duplicadaCriterio !== achada.criterio) mudancas.push({ id: c.id, acao: "criterio", duplicadaDe: achada.id, criterio: achada.criterio });
    } else {
      originais.push(c);
      if (c.status === "duplicada") mudancas.push({ id: c.id, acao: "devolver" });
    }
  }
  return { mudancas, avisos };
}

/**
 * C · Reconferir duplicadas (só admin): aplica a regra atual às contas em aberto. Marca as novas repetidas,
 * devolve para a fila as que não são, não apaga nada e não mexe em contas pagas. Com `simular`, só diz o que faria.
 */
export async function reconferirDuplicadas(db: Db, ator: Ator, simular = false) {
  const desde = new Date(Date.now() - 400 * DIA);
  const linhas = await db
    .select({ ...camposComparaveis, status: contasPagar.status, criadaEm: contasPagar.criadaEm, leituraDetalhe: contasPagar.leituraDetalhe, leitura: contasPagar.leitura })
    .from(contasPagar)
    .where(and(inArray(contasPagar.status, ["a_pagar", "aprovada", "duplicada", "paga"]), gte(contasPagar.criadaEm, desde)));
  const porId = new Map(linhas.map((l) => [l.id, l]));
  const contas: ContaParaReconferir[] = linhas.map((l) => {
    const d = (l.leituraDetalhe as { duplicadaDe?: string; duplicadaCriterio?: string; naoDuplicadaDe?: string[] } | null) ?? {};
    return { ...comparavel(l), status: l.status, criadaEm: l.criadaEm, duplicadaDe: d.duplicadaDe ?? null, duplicadaCriterio: d.duplicadaCriterio ?? null, naoDuplicadaDe: d.naoDuplicadaDe ?? [] };
  });
  const { mudancas, avisos } = planejarDuplicadas(contas);
  const desc = (id: string | undefined) => {
    const c = id ? porId.get(id) : undefined;
    return c ? `${c.fornecedor} · ${c.valor != null ? Number(c.valor).toFixed(2) : "—"} · ${c.vencimento ?? "sem vencimento"}` : "—";
  };
  const hoje = diaNaClinica().split("-").reverse().join("/");
  if (!simular) {
    for (const m of mudancas) {
      const l = porId.get(m.id)!;
      const detalhe = { ...((l.leituraDetalhe as Record<string, unknown> | null) ?? {}) };
      if (m.acao === "devolver") {
        delete detalhe.duplicadaDe;
        delete detalhe.duplicadaCriterio;
        detalhe.avisos = [`deixou de ser duplicada na reconferência de ${hoje}: confira`, ...((detalhe.avisos as string[] | undefined) ?? [])];
        await db.update(contasPagar).set({ status: "a_pagar", leitura: "revisar", leituraDetalhe: detalhe, atualizadaEm: new Date() }).where(and(eq(contasPagar.id, m.id), eq(contasPagar.status, "duplicada")));
      } else {
        detalhe.duplicadaDe = m.duplicadaDe;
        detalhe.duplicadaCriterio = m.criterio;
        await db.update(contasPagar).set({ status: "duplicada", leituraDetalhe: detalhe, atualizadaEm: new Date() }).where(and(eq(contasPagar.id, m.id), inArray(contasPagar.status, ["a_pagar", "duplicada"])));
      }
    }
    await auditar(db, ator, "financeiro.duplicadas_reconferidas", {
      dados: { conferidas: contas.length, marcadas: mudancas.filter((m) => m.acao === "marcar").length, devolvidas: mudancas.filter((m) => m.acao === "devolver").length, trocadas: mudancas.filter((m) => m.acao === "trocar_original").length, ids: mudancas.map((m) => m.id) },
    });
  }
  const texto = (m: MudancaDuplicada) =>
    m.acao === "devolver"
      ? `${desc(m.id)}: não é repetida, volta para a fila (a revisar)`
      : `${desc(m.id)}: ${m.acao === "marcar" ? "repetida de" : m.acao === "trocar_original" ? "agora repetida de" : "continua repetida de"} ${desc(m.duplicadaDe)} (${CRITERIOS_DUPLICADA[m.criterio!]})`;
  return {
    simulado: simular,
    conferidas: contas.length,
    marcadas: mudancas.filter((m) => m.acao === "marcar").length,
    devolvidas: mudancas.filter((m) => m.acao === "devolver").length,
    trocadas: mudancas.filter((m) => m.acao === "trocar_original").length,
    criterioAnotado: mudancas.filter((m) => m.acao === "criterio").length,
    mudancas: mudancas.map((m) => ({ ...m, texto: texto(m) })),
    avisos,
  };
}

// ───────────── PDF com senha: reler as contas que ficaram em "revisar" (30/12) ─────────────

export interface ResultadoReleitura {
  id: string;
  fornecedor: string;
  /** atualizada = abriu, a IA leu e o boleto confere · revisar = abriu, mas a leitura não confere · trancado = nenhuma senha abriu · sem_arquivo · erro */
  resultado: "atualizada" | "revisar" | "trancado" | "sem_arquivo" | "abre" | "erro";
  texto: string;
}

/**
 * Só admin: as contas a pagar (ou duplicadas) com o aviso de PDF com senha são relidas com as senhas de
 * FINANCEIRO_PDF_SENHAS. O PDF vem do arquivo guardado na conta ou, sem ele, do e-mail na caixa de cobranças.
 * Abriu e a linha digitável confere valor e vencimento: atualiza a conta e ela sai de "revisar". Abriu e não
 * confere: guarda o PDF aberto, mantém os dados e continua em "revisar" com o motivo. `simular` só diz quais
 * abrem (não chama a IA nem muda nada). Tudo vai para a auditoria.
 */
export async function relerPdfsComSenha(db: Db, claude: ClaudeCliente | null, caixa: CaixaCobrancas | null, ator: Ator, simular = false) {
  if (!simular && !claude) throw new ErroFinanceiro(503, "Reler os PDFs precisa da leitura pela IA (Claude API), que não está configurada.");
  const contas = await db
    .select()
    .from(contasPagar)
    .where(and(inArray(contasPagar.status, ["a_pagar", "duplicada"]), sql`${contasPagar.leituraDetalhe}->>'avisos' like ${`%${AVISO_PDF_SENHA} (%`}`))
    .orderBy(asc(contasPagar.criadaEm));
  const out: ResultadoReleitura[] = [];
  for (const c of contas) {
    const r = (resultado: ResultadoReleitura["resultado"], texto: string) => out.push({ id: c.id, fornecedor: c.fornecedor, resultado, texto });
    try {
      // O PDF trancado: o guardado na conta ou, se não houver, os anexos do e-mail.
      let anexos: { nome: string; tipo: string; base64: string }[] = [];
      if (c.arquivo && c.arquivoTipo === "application/pdf" && pdfComSenha(c.arquivo)) anexos = [{ nome: c.arquivoNome ?? "fatura.pdf", tipo: "application/pdf", base64: c.arquivo }];
      else if (c.emailId && caixa) anexos = (await caixa.ler(c.emailId)).anexos.filter((a) => a.tipo === "application/pdf" && pdfComSenha(a.base64));
      if (!anexos.length) {
        r("sem_arquivo", "sem o PDF guardado na conta nem no e-mail: confira à mão");
        continue;
      }
      const { anexos: abertos, trancados } = await abrirAnexosComSenha(anexos, c.remetente);
      const pdf = abertos.find((a) => !trancados.includes(a));
      if (!pdf) {
        r("trancado", `nenhuma senha configurada abriu o PDF (remetente ${c.remetente ?? "—"})`);
        continue;
      }
      if (simular) {
        r("abre", "o PDF abre com a senha configurada");
        continue;
      }
      let lido: ContaExtraida;
      try {
        const { resultado, uso } = await claude!.extrairConta({ assunto: c.assunto ?? pdf.nome, remetente: c.remetente ?? "", texto: "", anexos: [pdf] });
        await registrarIa(db, "extrair_conta", uso);
        lido = resultado;
      } catch (err) {
        if (err instanceof IaSemOrcamento) {
          r("erro", "limite do dia da IA atingido: tente amanhã");
          break;
        }
        throw err;
      }
      const d = paraDados(lido);
      const conf = conferirLeitura({ ...d, linhaDigitavel: d.linhaDigitavel?.replace(/\D/g, "") || null });
      const detalheAtual = (c.leituraDetalhe as Record<string, unknown> | null) ?? {};
      const semAvisoSenha = ((detalheAtual.avisos as string[] | undefined) ?? []).filter((a) => !a.startsWith(AVISO_PDF_SENHA));
      const arquivo = { arquivoNome: pdf.nome, arquivoTipo: "application/pdf", arquivo: pdf.base64 };
      if (conf.leitura === "conferida") {
        const linha = d.linhaDigitavel?.replace(/\D/g, "") || null;
        const valorMudou = (conf.valor != null ? conf.valor.toFixed(2) : null) !== (c.valor != null ? Number(c.valor).toFixed(2) : null);
        await db
          .update(contasPagar)
          .set({
            ...arquivo,
            valor: conf.valor != null ? conf.valor.toFixed(2) : null,
            vencimento: conf.vencimento,
            linhaDigitavel: linha,
            ...(d.numeroDocumento ? { numeroDocumento: d.numeroDocumento } : {}),
            ...(d.pixCopiaECola ? { pixCopiaECola: d.pixCopiaECola } : {}),
            ...(d.tipoDocumento ? { tipoDocumento: d.tipoDocumento } : {}),
            leitura: "conferida",
            leituraDetalhe: { ...conf.detalhe, ...vinculoDuplicada(detalheAtual), pdfAbertoComSenha: true },
            atualizadaEm: new Date(),
          })
          .where(and(eq(contasPagar.id, c.id), inArray(contasPagar.status, ["a_pagar", "duplicada"])));
        await auditar(db, ator, "financeiro.pdf_senha_relido", { entidade: "conta", entidadeId: c.id, dados: { resultado: "atualizada", valorMudou, valor: conf.valor, vencimento: conf.vencimento } });
        r("atualizada", `aberto e conferido pela linha digitável: ${conf.valor?.toFixed(2) ?? "—"} · vence ${conf.vencimento ?? "—"}`);
      } else {
        const motivo = `PDF aberto com a senha, mas a leitura não confere (${conf.detalhe.avisos.join("; ") || "sem linha digitável"}): a IA leu valor ${conf.valor?.toFixed(2) ?? "—"} e vencimento ${conf.vencimento ?? "—"}. Confira e salve.`;
        await db
          .update(contasPagar)
          .set({ ...arquivo, leitura: "revisar", leituraDetalhe: { ...detalheAtual, avisos: [motivo, ...semAvisoSenha], pdfAbertoComSenha: true }, atualizadaEm: new Date() })
          .where(and(eq(contasPagar.id, c.id), inArray(contasPagar.status, ["a_pagar", "duplicada"])));
        await auditar(db, ator, "financeiro.pdf_senha_relido", { entidade: "conta", entidadeId: c.id, dados: { resultado: "revisar", avisos: conf.detalhe.avisos } });
        r("revisar", motivo);
      }
    } catch (err) {
      r("erro", String(err instanceof Error ? err.message : err).slice(0, 200));
    }
  }
  const conta = (x: ResultadoReleitura["resultado"]) => out.filter((o) => o.resultado === x).length;
  if (!simular) await auditar(db, ator, "financeiro.pdfs_senha_relidos", { dados: { contas: contas.length, atualizadas: conta("atualizada"), revisar: conta("revisar"), trancados: conta("trancado"), semArquivo: conta("sem_arquivo"), erros: conta("erro") } });
  return { simulado: simular, contas: contas.length, atualizadas: conta("atualizada"), revisar: conta("revisar"), trancados: conta("trancado"), abrem: conta("abre"), semArquivo: conta("sem_arquivo"), erros: conta("erro"), resultados: out };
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
  // Duplicada: a conta original (fornecedor, valor, vencimento) e o critério em palavras, para a tela mostrar.
  const idsOriginais = [...new Set(contas.map((c) => (c.leituraDetalhe as { duplicadaDe?: string } | null)?.duplicadaDe).filter((x): x is string => !!x && /^[0-9a-f-]{36}$/i.test(x)))];
  const originais = idsOriginais.length
    ? await db.select({ id: contasPagar.id, fornecedor: contasPagar.fornecedor, valor: contasPagar.valor, vencimento: contasPagar.vencimento, status: contasPagar.status, centro: contasPagar.centro }).from(contasPagar).where(inArray(contasPagar.id, idsOriginais))
    : [];
  const original = new Map(originais.map((o) => [o.id, { ...o, valor: o.valor != null ? Number(o.valor) : null }]));
  const totalMes = conc.filter((c) => c.situacao !== "ignorado").reduce((a, c) => a + c.n, 0);
  const conciliadosMes = conc.filter((c) => c.situacao === "conciliado").reduce((a, c) => a + c.n, 0);
  const k = kpisDasContas(levesN, hoje, em7);
  return {
    hoje,
    filtro: dia ? null : filtroCartao,
    dia,
    kpis: { ...k, divergencias: divergencias.length, conciliadoMesPct: totalMes ? Math.round((conciliadosMes / totalMes) * 100) : null },
    contas: contas.map((c) => {
      const d = c.leituraDetalhe as { duplicadaDe?: string; duplicadaCriterio?: CriterioDuplicada } | null;
      const dup = c.status === "duplicada" && d?.duplicadaDe ? { original: original.get(d.duplicadaDe) ?? null, criterio: d.duplicadaCriterio ? CRITERIOS_DUPLICADA[d.duplicadaCriterio] : null } : null;
      return { ...c, valor: c.valor != null ? Number(c.valor) : null, duplicada: dup };
    }),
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
