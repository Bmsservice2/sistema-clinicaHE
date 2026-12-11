import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { contasFixas, contasPagar, sincronizacoes } from "../db/schema.js";
import { diaNaClinica } from "../lib/datas.js";
import { CATEGORIAS, categoriaPorTexto, ehCategoria, type Categoria } from "./categorias.js";
import { lerRegra } from "./regras.js";

/**
 * Contas fixas do mês: aluguel, energia, internet, salários, contador… viram conta a pagar sozinhas,
 * N dias antes do vencimento (regra financeiro.fixas_antecedencia_dias), sem esperar o boleto.
 * Conta de valor variável (energia, água) entra com o valor estimado para "revisar"; quando o boleto
 * do mês chega pelo e-mail ou é enviado, ele completa essa mesma conta (não cria outra).
 */

export class ErroFixa extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

export interface DadosFixa {
  fornecedor: string;
  descricao?: string | null;
  valor?: number | null;
  valorVariavel?: boolean;
  diaVencimento: number;
  categoria?: string | null;
  centro?: "clinica" | "socia";
  ativa?: boolean;
}

/** Vencimento da fixa no mês AAAA-MM: dia 31 em fevereiro vira o último dia do mês (pura). */
export function vencimentoNoMes(competencia: string, dia: number) {
  const [a, m] = competencia.split("-").map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${competencia}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

/** AAAA-MM do mês seguinte (pura). */
export function mesSeguinte(competencia: string) {
  const [a, m] = competencia.split("-").map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

const somaDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/**
 * Quais meses da fixa já devem virar conta hoje (pura): o mês atual e o seguinte, quando o vencimento
 * está a até `antecedencia` dias — e nunca um vencimento anterior ao cadastro da fixa.
 */
export function mesesDevidos(hoje: string, dia: number, antecedencia: number, cadastradaEm: string) {
  const atual = hoje.slice(0, 7);
  const out: { competencia: string; vencimento: string }[] = [];
  for (const competencia of [atual, mesSeguinte(atual)]) {
    const vencimento = vencimentoNoMes(competencia, dia);
    if (vencimento < cadastradaEm) continue;
    if (somaDias(vencimento, -antecedencia) <= hoje) out.push({ competencia, vencimento });
  }
  return out;
}

const validar = (d: DadosFixa) => {
  if (!d.fornecedor?.trim()) throw new ErroFixa(400, "Informe o fornecedor.");
  if (!Number.isInteger(d.diaVencimento) || d.diaVencimento < 1 || d.diaVencimento > 31) throw new ErroFixa(400, "Dia de vencimento entre 1 e 31.");
  if (d.valor != null && (d.valor < 0 || d.valor > 10_000_000)) throw new ErroFixa(400, "Valor inválido.");
  if (!d.valorVariavel && (d.valor == null || d.valor <= 0)) throw new ErroFixa(400, "Informe o valor (ou marque como valor variável).");
  if (d.categoria != null && d.categoria !== "" && !ehCategoria(d.categoria)) throw new ErroFixa(400, "Categoria desconhecida.");
};

export async function listarFixas(db: Db, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const atual = hoje.slice(0, 7);
  const fixas = await db.select().from(contasFixas).orderBy(asc(contasFixas.diaVencimento), asc(contasFixas.fornecedor));
  const geradas = await db
    .select({ fixaId: contasPagar.fixaId, competencia: contasPagar.competencia, id: contasPagar.id, status: contasPagar.status, valor: contasPagar.valor })
    .from(contasPagar)
    .where(and(sql`${contasPagar.fixaId} is not null`, inArray(contasPagar.competencia, [atual, mesSeguinte(atual)])));
  const total = fixas.filter((f) => f.ativa).reduce((a, f) => a + Number(f.valor ?? 0), 0);
  return {
    antecedencia: await lerRegra(db, "financeiro.fixas_antecedencia_dias"),
    totalMensal: Math.round(total * 100) / 100,
    fixas: fixas.map((f) => {
      const doMes = geradas.find((g) => g.fixaId === f.id && g.competencia === atual);
      return {
        ...f,
        valor: f.valor != null ? Number(f.valor) : null,
        categoriaNome: ehCategoria(f.categoria) ? CATEGORIAS[f.categoria] : null,
        vencimentoDoMes: vencimentoNoMes(atual, f.diaVencimento),
        contaDoMes: doMes ? { id: doMes.id, status: doMes.status, valor: doMes.valor != null ? Number(doMes.valor) : null } : null,
      };
    }),
  };
}

export async function salvarFixa(db: Db, ator: Ator, d: DadosFixa, id?: string) {
  validar(d);
  const valores = {
    fornecedor: d.fornecedor.trim().slice(0, 120),
    descricao: d.descricao?.trim().slice(0, 300) || null,
    valor: d.valor != null ? d.valor.toFixed(2) : null,
    valorVariavel: !!d.valorVariavel,
    diaVencimento: d.diaVencimento,
    categoria: ehCategoria(d.categoria) ? d.categoria : (categoriaPorTexto(d.fornecedor, d.descricao) ?? "outros"),
    centro: d.centro === "socia" ? "socia" : "clinica",
    ativa: d.ativa ?? true,
    atualizadaEm: new Date(),
  };
  if (id) {
    const [f] = await db.update(contasFixas).set(valores).where(eq(contasFixas.id, id)).returning();
    if (!f) throw new ErroFixa(404, "Conta fixa não encontrada.");
    await auditar(db, ator, "financeiro.fixa_alterada", { entidade: "conta_fixa", entidadeId: id });
    return f;
  }
  const [f] = await db
    .insert(contasFixas)
    .values({ ...valores, criadaPor: ator.tipo === "usuario" ? ator.usuarioId : null })
    .returning();
  await auditar(db, ator, "financeiro.fixa_criada", { entidade: "conta_fixa", entidadeId: f!.id });
  return f!;
}

/** Gera as contas do mês que já estão na janela de antecedência. Idempotente (fixa + mês é único). */
export async function gerarContasFixas(db: Db, ator: Ator, agora = new Date()) {
  const hoje = diaNaClinica(agora);
  const antecedencia = await lerRegra(db, "financeiro.fixas_antecedencia_dias");
  const fixas = await db.select().from(contasFixas).where(eq(contasFixas.ativa, true));
  let geradas = 0;
  for (const f of fixas) {
    const cadastrada = diaNaClinica(f.criadaEm);
    for (const m of mesesDevidos(hoje, f.diaVencimento, antecedencia, cadastrada)) {
      const estimado = f.valorVariavel;
      const [c] = await db
        .insert(contasPagar)
        .values({
          origem: "fixa",
          fixaId: f.id,
          competencia: m.competencia,
          fornecedor: f.fornecedor,
          descricao: f.descricao ?? `Conta fixa de ${m.competencia.split("-").reverse().join("/")}`,
          valor: f.valor,
          vencimento: m.vencimento,
          categoria: f.categoria,
          centro: f.centro,
          leitura: estimado ? "revisar" : "manual",
          leituraDetalhe: estimado ? { avisos: ["valor estimado da conta fixa: confira quando o boleto do mês chegar"] } : {},
          status: "a_pagar",
        })
        .onConflictDoNothing()
        .returning({ id: contasPagar.id });
      if (c) {
        geradas++;
        await auditar(db, ator, "financeiro.fixa_gerada", { entidade: "conta", entidadeId: c.id, dados: { fixaId: f.id, competencia: m.competencia } });
      }
    }
  }
  const resumo = `${fixas.length} contas fixas ativas · ${geradas} novas contas a pagar`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "financeiro.fixas", executadaEm: new Date(), ok: true, resumo })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo } });
  return { ativas: fixas.length, geradas };
}

/**
 * O boleto do mês chegou (e-mail ou arquivo): se há conta fixa aberta do mesmo fornecedor, sem boleto
 * nem Pix, com vencimento perto, devolve o id dela para ser completada em vez de criar outra.
 */
export async function contaFixaParaCompletar(db: Db, fornecedor: string, vencimento: string | null): Promise<string | null> {
  const nome = fornecedor.trim().toLowerCase();
  if (nome.length < 3) return null;
  const abertas = await db
    .select({ id: contasPagar.id, fornecedor: contasPagar.fornecedor, vencimento: contasPagar.vencimento })
    .from(contasPagar)
    .where(
      and(
        eq(contasPagar.origem, "fixa"),
        inArray(contasPagar.status, ["a_pagar", "aprovada"]),
        isNull(contasPagar.linhaDigitavel),
        isNull(contasPagar.pixCopiaECola),
        isNull(contasPagar.emailId),
      ),
    )
    .orderBy(asc(contasPagar.vencimento));
  const perto = (v: string | null) => !vencimento || !v || Math.abs(Date.parse(v) - Date.parse(vencimento)) <= 20 * 86400_000;
  const mesmo = (outro: string) => {
    const o = outro.trim().toLowerCase();
    return o.length >= 3 && (o === nome || nome.includes(o) || o.includes(nome));
  };
  return abertas.find((c) => mesmo(c.fornecedor) && perto(c.vencimento))?.id ?? null;
}

export type { Categoria };
