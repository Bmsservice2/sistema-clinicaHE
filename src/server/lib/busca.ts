/**
 * Busca que tolera erros de digitação: ignora acentos, maiúsculas e pontuação ("Natalia" acha
 * "Natália") e aceita pequenos erros de letra ("Natalai", "Natlia", "Fernado"), proporcionais ao
 * tamanho da palavra.
 */

/** Minúsculas e sem acentos (mantém a pontuação). */
export function semAcentos(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Minúsculas, sem acentos e sem pontuação, com um espaço entre as palavras. */
export function normalizar(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9@.]+/g, " ")
    .trim();
}

/** Distância de edição (inserir, apagar, trocar ou inverter duas letras vizinhas). */
export function distancia(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + custo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[m]![n]!;
}

/** Quantos erros aceitar numa palavra digitada com este tamanho. */
export function tolerancia(tamanho: number): number {
  if (tamanho <= 3) return 0;
  if (tamanho <= 6) return 1;
  return 2;
}

/**
 * Compara uma palavra digitada com uma palavra do texto. Aceita a palavra digitada como começo da
 * outra ("nat" acha "natalia"). Devolve o número de erros (0 = igual) ou null se não parece.
 */
function erroPalavra(digitada: string, palavra: string): number | null {
  if (palavra.startsWith(digitada)) return 0;
  const tol = tolerancia(digitada.length);
  if (!tol) return null;
  let melhor: number | null = null;
  // a palavra inteira ou o seu começo com o mesmo tamanho (±1) da digitada
  for (const alvo of new Set([palavra, palavra.slice(0, digitada.length), palavra.slice(0, digitada.length + 1), palavra.slice(0, Math.max(1, digitada.length - 1))])) {
    const e = distancia(digitada, alvo);
    if (e <= tol && (melhor == null || e < melhor)) melhor = e;
  }
  return melhor;
}

/**
 * Quanto o texto parece com o que foi digitado: null = não parece; 0 = achou sem erros (só acento
 * ou maiúscula diferente); 1, 2… = achou com essa quantidade de letras erradas.
 * Todas as palavras digitadas precisam aparecer no texto (em qualquer ordem).
 */
export function pontuar(digitado: string, texto: string | null | undefined): number | null {
  const ds = normalizar(digitado).split(" ").filter(Boolean);
  const ps = normalizar(texto).split(" ").filter(Boolean);
  if (!ds.length || !ps.length) return null;
  let total = 0;
  for (const d of ds) {
    let melhor: number | null = null;
    for (const p of ps) {
      const e = erroPalavra(d, p);
      if (e != null && (melhor == null || e < melhor)) melhor = e;
      if (melhor === 0) break;
    }
    if (melhor == null) return null;
    total += melhor;
  }
  return total;
}

/** A melhor pontuação entre vários textos (ex.: nome, nome social, nome no WhatsApp). */
export function pontuarVarios(digitado: string, textos: (string | null | undefined)[]): number | null {
  let melhor: number | null = null;
  for (const t of textos) {
    const p = pontuar(digitado, t);
    if (p != null && (melhor == null || p < melhor)) melhor = p;
  }
  return melhor;
}

/** Expressão SQL que tira acentos e põe em minúsculas (Postgres, sem extensão). */
export const SEM_ACENTO_DE = "áàâãäåéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ";
export const SEM_ACENTO_PARA = "aaaaaaeeeeiiiiooooouuuucnaaaaaaeeeeiiiiooooouuuucn";
