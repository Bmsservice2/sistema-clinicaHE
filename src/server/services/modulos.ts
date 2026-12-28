import { eq, sql } from "drizzle-orm";
import type { Tela } from "../auth/permissoes.js";
import type { Db } from "../db/client.js";
import { modulos, usuarios } from "../db/schema.js";

/**
 * Módulos do painel que o admin BMS liga e desliga (tela Módulos).
 * Desligado: continua no menu dos outros perfis, marcado "Em atualização" (a tela mostra esse aviso), a API dele recusa (403) quem não é admin,
 * as rotinas automáticas dele param e os itens dele saem da fila do Início.
 * A base (Início, Integrações, sincronização do MedX, webhooks, usuários e regras) fica sempre ligada.
 * Sem linha na tabela = ligado (assim o painel continua como estava).
 */
export const MODULOS = {
  financeiro: {
    titulo: "Financeiro",
    etapa: "Etapa 1",
    telas: ["financeiro"],
    api: ["/api/financeiro"],
    rotinas: ["Leitura do e-mail de cobranças", "Relatório do Mercado Pago", "Pix a fornecedor", "Lançamento no MedX", "Contas fixas do mês", "Resumo por e-mail para a direção", "Leitura das receitas e despesas do MedX (visão geral)"],
  },
  aplicacoes: {
    titulo: "Aplicações",
    etapa: "Etapa 2",
    telas: ["aplicacoes"],
    api: ["/api/aplicacoes"],
    rotinas: ["Leitura dos tratamentos no MedX", "Baixas por dose"],
  },
  estoque: {
    titulo: "Estoque e compras",
    etapa: "Etapas 2 e 3",
    telas: ["estoque"],
    api: ["/api/estoque", "/api/compras", "/api/fornecedores"],
    rotinas: ["Leitura do estoque no MedX"],
  },
  direcao: {
    titulo: "Painel da direção",
    etapa: "Etapa 3",
    telas: ["direcao"],
    api: ["/api/direcao"],
    rotinas: [],
  },
  conversas: {
    titulo: "Conversas (WhatsApp)",
    etapa: "Etapa 4",
    telas: ["conversas"],
    api: ["/api/conversas", "/api/rascunhos"],
    rotinas: ["Classificação das mensagens pela IA", "Rascunho da resposta pela IA"],
  },
  objecoes: {
    titulo: "Objeções",
    etapa: "Etapa 4",
    telas: ["objecoes"],
    api: ["/api/objecoes"],
    rotinas: [],
  },
  agenda: {
    titulo: "Agenda e sinal",
    etapa: "Etapa 4",
    telas: ["agenda"],
    api: ["/api/agenda", "/api/primeiro-contato"],
    rotinas: ["Conferência do sinal e confirmação no MedX"],
  },
  confirmacoes: {
    titulo: "Confirmações e vagas",
    etapa: "Etapa 4",
    telas: ["confirmacoes"],
    api: ["/api/confirmacoes", "/api/vagas", "/api/espera", "/api/retornos", "/api/medicao"],
    rotinas: ["Lote de lembretes", "Confirmações gravadas no MedX", "Vagas liberadas", "Lembretes de retorno"],
  },
  reabordagem: {
    titulo: "Reabordagem e pós-venda",
    etapa: "Etapa 5",
    telas: ["reabordagem"],
    api: ["/api/reabordagens", "/api/posvenda"],
    rotinas: ["Cadência da reabordagem", "Orçamentos e faturas do MedX (pós-venda)"],
  },
  reativacao: {
    titulo: "Reativação",
    etapa: "Etapa 5",
    telas: ["reativacao"],
    api: ["/api/reativacao"],
    rotinas: ["Montagem da base pelo MedX", "Rotina da reativação"],
  },
} as const satisfies Record<string, { titulo: string; etapa: string; telas: readonly Tela[]; api: readonly string[]; rotinas: readonly string[] }>;

export type Modulo = keyof typeof MODULOS;
export const CHAVES_MODULOS = Object.keys(MODULOS) as Modulo[];
export const ehModulo = (s: string): s is Modulo => s in MODULOS;

/** O módulo dono de uma tela (ou null: tela da base, sempre ligada). */
export function moduloDaTela(tela: string): Modulo | null {
  for (const k of CHAVES_MODULOS) if ((MODULOS[k].telas as readonly string[]).includes(tela)) return k;
  return null;
}

/** O módulo dono de um endereço da API (ou null: rota da base). */
export function moduloDaRota(url: string): Modulo | null {
  const caminho = url.split("?")[0]!;
  for (const k of CHAVES_MODULOS) for (const p of MODULOS[k].api) if (caminho === p || caminho.startsWith(`${p}/`)) return k;
  return null;
}

// Lido a cada poucos segundos, não a cada pedido: web e worker são processos separados.
const VALIDADE_MS = 5_000;
let cache: { em: number; desligados: Set<Modulo> } | null = null;

export function esquecerCacheModulos() {
  cache = null;
}

export async function modulosDesligados(db: Db): Promise<Set<Modulo>> {
  if (cache && Date.now() - cache.em < VALIDADE_MS) return cache.desligados;
  const linhas = await db.select({ chave: modulos.chave, ativo: modulos.ativo }).from(modulos);
  const desligados = new Set(linhas.filter((l) => !l.ativo && ehModulo(l.chave)).map((l) => l.chave as Modulo));
  cache = { em: Date.now(), desligados };
  return desligados;
}

export async function moduloLigado(db: Db, m: Modulo) {
  return !(await modulosDesligados(db)).has(m);
}

export async function listarModulos(db: Db) {
  const linhas = await db
    .select({ chave: modulos.chave, ativo: modulos.ativo, em: modulos.atualizadoEm, nome: usuarios.nome })
    .from(modulos)
    .leftJoin(usuarios, eq(usuarios.id, modulos.atualizadoPor));
  const porChave = new Map(linhas.map((l) => [l.chave, l]));
  return CHAVES_MODULOS.map((chave) => {
    const l = porChave.get(chave);
    const m = MODULOS[chave];
    return { chave, titulo: m.titulo, etapa: m.etapa, rotinas: m.rotinas, ativo: l ? l.ativo : true, alteradoEm: l?.em ?? null, alteradoPor: l?.nome ?? null };
  });
}

export async function gravarModulo(db: Db, chave: Modulo, ativo: boolean, usuarioId: string) {
  await db
    .insert(modulos)
    .values({ chave, ativo, atualizadoPor: usuarioId })
    .onConflictDoUpdate({ target: modulos.chave, set: { ativo, atualizadoPor: usuarioId, atualizadoEm: sql`now()` } });
  esquecerCacheModulos();
}
