import type { BlocoContexto, PacienteContexto } from "../medx/tipos.js";

/**
 * Ficha de contexto que a IA pode ver (D5): cadastro, agenda e financeiro.
 * O prontuário NUNCA vai para a IA — nem é pedido ao MedX.
 * Quais campos entram é decisão da clínica (regra "ia.ficha.campos").
 */
export const BLOCOS_PARA_IA: readonly BlocoContexto[] = ["cadastro", "agenda", "financeiro"];

export const CAMPOS_FICHA = {
  primeiro_nome: "Primeiro nome",
  ultima_consulta: "Data da última consulta",
  proxima_consulta: "Próxima consulta marcada",
  profissional: "Profissional da última/próxima consulta",
  pendencia_financeira: "Há valor em aberto (sim/não)",
  status_sinal: "Status do sinal da próxima consulta",
  paciente_da_casa: "Já é paciente (sim/não)",
} as const;
export type CampoFicha = keyof typeof CAMPOS_FICHA;

/** Campos que nunca podem ser ligados, mesmo por engano na regra. */
export const CAMPOS_BLOQUEADOS = ["cpf", "diagnostico", "resultado_exame", "prontuario", "medicamentos", "alergias"] as const;

export const CAMPOS_PADRAO: CampoFicha[] = [
  "primeiro_nome",
  "ultima_consulta",
  "proxima_consulta",
  "profissional",
  "status_sinal",
  "paciente_da_casa",
];

const dataBr = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }) : null;

export function montarFicha(
  ctx: PacienteContexto | null,
  extras: { nomeWhatsapp?: string | null; statusSinal?: string | null },
  campos: readonly string[],
): Record<string, string> {
  if (ctx && (ctx as unknown as Record<string, unknown>).prontuario && (ctx.prontuario?.dados ?? null) !== null) {
    throw new Error("Ficha da IA recebeu bloco de prontuário: bloqueado por regra (D5).");
  }
  const permitidos = new Set(campos.filter((c): c is CampoFicha => c in CAMPOS_FICHA));
  const f: Record<string, string> = {};
  const nome = ctx?.cadastro?.dados?.nomeSocial || ctx?.cadastro?.dados?.nome || extras.nomeWhatsapp || null;
  const ultimo = ctx?.agenda?.dados?.ultimo;
  const proximo = ctx?.agenda?.dados?.proximo;
  const valores: Record<CampoFicha, string | null> = {
    primeiro_nome: nome ? nome.trim().split(/\s+/)[0]! : null,
    ultima_consulta: dataBr(ultimo?.inicio),
    proxima_consulta: proximo ? new Date(proximo.inicio).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : null,
    profissional: proximo?.profissional ?? ultimo?.profissional ?? null,
    pendencia_financeira: ctx?.financeiro?.dados ? (ctx.financeiro.dados.vencidos > 0 ? "sim" : "não") : null,
    status_sinal: extras.statusSinal ?? null,
    paciente_da_casa: ctx ? (ultimo ? "sim" : "não") : "não (contato novo)",
  };
  for (const c of permitidos) {
    const v = valores[c];
    if (v) f[CAMPOS_FICHA[c]] = v;
  }
  return f;
}
