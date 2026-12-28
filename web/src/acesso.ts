/**
 * Que endereço do painel o perfil pode abrir. Mesma regra das rotas do main.tsx: telas do perfil
 * (eu.telas) e as de configuração pela permissão; Roteiro e Perfil são de todos; Módulos só o admin.
 * Usado também para esconder links (sino, novidades, roteiro) que levariam a "sem acesso".
 */
const CONFIG: Record<string, string> = { regras: "regras:ler", usuarios: "usuarios:gerir", auditoria: "auditoria:ler" };
const LIVRES = new Set(["", "roteiro", "perfil"]);

export interface Acesso {
  perfil: string;
  telas: { chave: string }[];
  permissoes: string[];
}

export function rotaLiberada(eu: Acesso, rota: string): boolean {
  const chave = rota.replace(/^\//, "").split(/[/?#]/)[0] ?? "";
  if (LIVRES.has(chave)) return true;
  if (chave === "modulos") return eu.perfil === "admin";
  // Pedido do usuário (28/12): Configuração (Regras, Usuários, Auditoria) só para a conta admin BMS por enquanto.
  if (chave in CONFIG) return eu.perfil === "admin" && eu.permissoes.includes(CONFIG[chave]!);
  return eu.telas.some((t) => t.chave === chave);
}
