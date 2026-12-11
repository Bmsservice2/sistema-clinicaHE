import { and, desc, isNotNull, ne, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { contasPagar } from "../db/schema.js";

/**
 * Categorias das despesas (o "para onde vai o dinheiro" da clínica).
 * Cada categoria pode apontar para um subgrupo do plano de contas do MedX (regra financeiro.categorias_medx):
 * o lançamento da conta paga vai para esse subgrupo; sem ele, para o subgrupo padrão (financeiro.medx_subgrupo_id).
 */
export const CATEGORIAS = {
  pessoal: "Pessoal e pró-labore",
  aluguel: "Aluguel e condomínio",
  consumo: "Energia, água, internet e telefone",
  insumos: "Insumos, medicamentos e materiais",
  marketing: "Marketing e divulgação",
  impostos: "Impostos e taxas",
  servicos: "Contabilidade e serviços",
  manutencao: "Equipamentos e manutenção",
  sistemas: "Sistemas e assinaturas",
  tarifas: "Tarifas bancárias e juros",
  outros: "Outros",
} as const;
export type Categoria = keyof typeof CATEGORIAS;
export const CHAVES_CATEGORIA = Object.keys(CATEGORIAS) as Categoria[];
export const ehCategoria = (v: unknown): v is Categoria => typeof v === "string" && v in CATEGORIAS;

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Palavras que denunciam a categoria no fornecedor ou na descrição (a primeira que bater vale). */
const PISTAS: [Categoria, RegExp][] = [
  ["impostos", /\b(darf|das (do )?(simples|mei)|documento de arrecadacao|simples nacional|iss\b|issqn|iptu|ipva|inss|fgts|gps\b|receita federal|prefeitura|sefaz|tributo|imposto|taxa de (licen|fiscaliz|alvar)|vigilancia sanitaria|crm\b|cremesp|conselho regional)/],
  ["pessoal", /\b(salario|folha|pro[- ]?labore|ferias|13[oº]|decimo terceiro|rescis|vale[- ](transporte|refeicao|alimentacao)|beneficio|plano de saude (dos|de) (colaborador|funcionario)|adiantamento)/],
  ["aluguel", /\b(aluguel|locacao|condominio|imobiliaria|administradora de imoveis)/],
  ["consumo", /\b(energia|eletric|enel|light|cemig|copel|celesc|coelba|cpfl|elektro|neoenergia|equatorial|agua|saneamento|sabesp|cedae|copasa|sanepar|embasa|internet|fibra|telefon|vivo|claro|tim\b|oi\b|net\b|algar|gas\b|comgas)/],
  ["insumos", /\b(medicament|farmac|drogaria|insumo|material (medico|hospitalar|descartavel)|seringa|agulha|luva|soro|hormoni|implante|ampola|laboratorio|manipulac|distribuidora|dental|cirurgic|hospitalar)/],
  ["marketing", /\b(marketing|publicidade|propaganda|anuncio|google ads|meta ads|facebook|instagram|agencia|grafica|impressao|brindes|fotograf)/],
  ["servicos", /\b(contabil|contador|escritorio|advocacia|advogad|juridic|consultoria|limpeza|seguranca|vigilancia|portaria|lavanderia|motoboy|servico)/],
  ["manutencao", /\b(manutencao|conserto|reparo|assistencia tecnica|equipamento|ar[- ]condicionado|refrigerac|eletricista|encanador|reforma|calibrac)/],
  ["sistemas", /\b(medx|software|sistema|assinatura|licenca|microsoft|google workspace|adobe|canva|zoom|hospedagem|dominio|cloud|saas|whatsapp business)/],
  ["tarifas", /\b(tarifa|juros|iof|anuidade|cesta de servicos|mercado pago|maquininha|banco)/],
];

/** Categoria pelas palavras do fornecedor e da descrição (pura). null se nada bater. */
export function categoriaPorTexto(fornecedor: string, descricao?: string | null): Categoria | null {
  const t = sem(`${fornecedor} ${descricao ?? ""}`);
  for (const [c, re] of PISTAS) if (re.test(t)) return c;
  return null;
}

/** Categoria que a equipe já deu para o mesmo fornecedor (a última conta dele). */
export async function categoriaDoFornecedor(db: Db, fornecedor: string): Promise<Categoria | null> {
  const [c] = await db
    .select({ categoria: contasPagar.categoria })
    .from(contasPagar)
    .where(and(sql`lower(${contasPagar.fornecedor}) = lower(${fornecedor})`, isNotNull(contasPagar.categoria), ne(contasPagar.status, "cancelada")))
    .orderBy(desc(contasPagar.atualizadaEm))
    .limit(1);
  return ehCategoria(c?.categoria) ? c.categoria : null;
}

/** Vale a escolhida pela pessoa; senão a do histórico do fornecedor; senão as palavras; senão "outros". */
export async function classificar(db: Db, d: { fornecedor: string; descricao?: string | null; categoria?: string | null }): Promise<Categoria> {
  if (ehCategoria(d.categoria)) return d.categoria;
  return (await categoriaDoFornecedor(db, d.fornecedor)) ?? categoriaPorTexto(d.fornecedor, d.descricao) ?? "outros";
}

/** Sugere a categoria de um subgrupo do MedX pelo nome (para montar o de-para na primeira vez). */
export function categoriaDoSubgrupo(nome: string): Categoria | null {
  const t = sem(nome);
  const direto: [Categoria, RegExp][] = [
    ["pessoal", /pessoal|salari|folha|pro.?labore|funcionari|encargos/],
    ["aluguel", /aluguel|condominio|locac|imovel|ocupac/],
    ["consumo", /energia|agua|luz|telefon|internet|utilidade|consumo/],
    ["insumos", /insumo|medicament|material|estoque|mercadoria|produto|custo/],
    ["marketing", /marketing|publicidade|propaganda|divulgac/],
    ["impostos", /imposto|tributo|taxa|simples|\biss\b|federal/],
    ["servicos", /contab|servico|terceiro|consultor|honorari|juridic/],
    ["manutencao", /manutenc|equipamento|reparo|conserto/],
    ["sistemas", /sistema|software|assinatura|tecnologia|informatica/],
    ["tarifas", /tarifa|bancari|juros|financeir/],
  ];
  for (const [c, re] of direto) if (re.test(t)) return c;
  return categoriaPorTexto(nome);
}
