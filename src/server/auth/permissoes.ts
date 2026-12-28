import type { Perfil } from "../db/schema.js";

/**
 * B3 · Perfis e permissões por tela.
 * Telas S1–S12 do dashboard da Solução E21; cada perfil só vê o que usa.
 */
export const TELAS = {
  inicio: { codigo: "S1", titulo: "Início" },
  conversas: { codigo: "S2", titulo: "Conversas" },
  agenda: { codigo: "S3", titulo: "Agenda e sinal" },
  confirmacoes: { codigo: "S4", titulo: "Confirmações e vagas" },
  objecoes: { codigo: "S5", titulo: "Objeções" },
  reabordagem: { codigo: "S6", titulo: "Reabordagem" },
  reativacao: { codigo: "S7", titulo: "Reativação" },
  aplicacoes: { codigo: "S8", titulo: "Aplicações" },
  estoque: { codigo: "S9", titulo: "Estoque e compras" },
  financeiro: { codigo: "S10", titulo: "Financeiro" },
  direcao: { codigo: "S11", titulo: "Painel da direção" },
  integracoes: { codigo: "S12", titulo: "Integrações e LGPD" },
} as const;
export type Tela = keyof typeof TELAS;

export const PERMISSOES = [
  "conversas:ler",
  "conversas:responder",
  "conversas:clinico",
  "objecoes:ler",
  "objecoes:editar",
  "objecoes:aprovar",
  "reabordagem:aprovar",
  "reativacao:aprovar_lote",
  "agenda:ler",
  "agenda:gravar",
  "cobranca:criar",
  "estoque:ler",
  "estoque:aprovar_pedido",
  "aplicacoes:registrar",
  "financeiro:ler",
  "financeiro:aprovar",
  "direcao:ler",
  "regras:ler",
  "regras:editar",
  "integracoes:ler",
  "integracoes:gerir",
  "auditoria:ler",
  "usuarios:gerir",
  /** LGPD: localizar, exportar e anonimizar os dados de um titular no painel. */
  "lgpd:titular",
] as const;
export type Permissao = (typeof PERMISSOES)[number];

const MATRIZ: Record<Perfil, { telas: Tela[]; permissoes: Permissao[] }> = {
  admin: {
    telas: Object.keys(TELAS) as Tela[],
    // A BMS faz a curadoria; quem aprova a resposta de objeção é o Dr. João (direção).
    permissoes: PERMISSOES.filter((p) => p !== "objecoes:aprovar"),
  },
  direcao: {
    telas: ["inicio", "conversas", "agenda", "confirmacoes", "objecoes", "reabordagem", "reativacao", "aplicacoes", "estoque", "financeiro", "direcao", "integracoes"],
    permissoes: [
      "conversas:ler", "conversas:responder", "conversas:clinico",
      "objecoes:ler", "objecoes:editar", "objecoes:aprovar",
      "reabordagem:aprovar", "reativacao:aprovar_lote",
      "agenda:ler", "agenda:gravar", "cobranca:criar",
      "estoque:ler", "estoque:aprovar_pedido", "aplicacoes:registrar",
      "financeiro:ler", "financeiro:aprovar", "direcao:ler",
      "regras:ler", "regras:editar", "integracoes:ler", "auditoria:ler", "usuarios:gerir", "lgpd:titular",
    ],
  },
  recepcao: {
    telas: ["inicio", "conversas", "agenda", "confirmacoes", "objecoes", "reabordagem"],
    permissoes: [
      "conversas:ler", "conversas:responder", "objecoes:ler", "reabordagem:aprovar",
      "agenda:ler", "agenda:gravar", "cobranca:criar", "regras:ler",
    ],
  },
  comercial: {
    telas: ["inicio", "conversas", "confirmacoes", "objecoes", "reabordagem", "reativacao"],
    permissoes: [
      "conversas:ler", "conversas:responder", "objecoes:ler", "reabordagem:aprovar",
      "reativacao:aprovar_lote", "agenda:ler", "cobranca:criar", "regras:ler",
    ],
  },
  // Enfermagem (reunião de fechamento 25/11, HE-01/02/04): só Aplicações e Estoque. No estoque confere,
  // monta e manda o pedido para aprovação e registra a entrega; aprovar, receita, fornecedor e cadastro do
  // item ficam com a direção (estoque:aprovar_pedido). Sem agenda:ler: ela abria a agenda do sinal (Pix),
  // as confirmações, as vagas e os retornos pela API, e Aplicações não usa nenhuma dessas rotas.
  enfermagem: {
    telas: ["aplicacoes", "estoque"],
    permissoes: ["aplicacoes:registrar", "estoque:ler"],
  },
};

/**
 * Pedido do usuário (28/12): por enquanto, quem não é a conta admin BMS só vê Financeiro, Aplicações e Estoque
 * (dentro do que o perfil já tinha). Para voltar ao normal, esvazie esta trava.
 */
export const TELAS_LIBERADAS_FORA_DO_ADMIN: Tela[] | null = ["financeiro", "aplicacoes", "estoque"];
export const telasDoPerfil = (p: Perfil): Tela[] =>
  p === "admin" || !TELAS_LIBERADAS_FORA_DO_ADMIN ? MATRIZ[p].telas : MATRIZ[p].telas.filter((t) => TELAS_LIBERADAS_FORA_DO_ADMIN.includes(t));
export const permissoesDoPerfil = (p: Perfil) => MATRIZ[p].permissoes;
export const pode = (p: Perfil, perm: Permissao) => MATRIZ[p].permissoes.includes(perm);
/** Contadores do menu e do sino: só os das telas que o perfil abre (ex.: comercial lê a agenda, mas não tem a tela). */
export const contadoresDoPerfil = (p: Perfil, contadores: Record<string, number>) =>
  Object.fromEntries(Object.entries(contadores).filter(([tela]) => (telasDoPerfil(p) as string[]).includes(tela)));
