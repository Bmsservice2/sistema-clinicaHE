/**
 * Normaliza telefone brasileiro para E.164 sem "+" (formato do WhatsApp: 5521999998888).
 * Devolve null quando não dá para ter certeza do número.
 */
export function normalizarTelefone(bruto: string | null | undefined): string | null {
  if (!bruto) return null;
  let d = bruto.replace(/\D/g, "");
  if (!d) return null;
  d = d.replace(/^0+/, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return d;
  // DDD + número (fixo 8 dígitos ou celular 9 dígitos)
  if (d.length === 10 || d.length === 11) return "55" + d;
  return null;
}

/**
 * Variações do mesmo número para busca: o WhatsApp às vezes entrega celulares
 * sem o 9º dígito (5521 9999 8888 vs 5521 99999 8888).
 */
export function variacoesTelefone(e164: string): string[] {
  const out = new Set([e164]);
  if (e164.length === 13 && e164[4] === "9") out.add(e164.slice(0, 4) + e164.slice(5));
  if (e164.length === 12) out.add(e164.slice(0, 4) + "9" + e164.slice(4));
  return [...out];
}

/** Forma usada na busca do MedX (só DDD + número). */
export const telefoneLocal = (e164: string) => (e164.startsWith("55") ? e164.slice(2) : e164);

export function mascararTelefone(e164: string): string {
  return e164.length >= 8 ? `${e164.slice(0, 4)}•••••${e164.slice(-4)}` : "•••";
}
