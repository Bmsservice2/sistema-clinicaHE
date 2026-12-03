/**
 * Linha digitável de boleto (FEBRABAN). Confere os dígitos verificadores e extrai valor
 * e vencimento direto do código, para conferir o que a IA leu do e-mail (C1).
 *
 * - Bancário: 47 dígitos; vencimento pelo "fator" (dias desde 07/10/1997, que reiniciou
 *   em 1000 em 22/02/2025) e valor nos 10 últimos dígitos.
 * - Arrecadação (concessionárias, tributos): 48 dígitos começando com 8; traz o valor
 *   quando o 3º dígito é 6 ou 8, e normalmente não traz vencimento.
 */

export interface LeituraBoleto {
  tipo: "bancario" | "arrecadacao";
  valido: boolean;
  valor: number | null;
  vencimento: string | null; // yyyy-MM-dd
  codigoBarras: string;
  erro?: string;
}

const DIA = 86400_000;
const BASE_ANTIGA = Date.UTC(1997, 9, 7);
const BASE_NOVA = Date.UTC(2025, 1, 22); // fator 1000

export function mod10(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    let p = Number(numero[i]) * peso;
    if (p > 9) p = Math.floor(p / 10) + (p % 10);
    soma += p;
    peso = peso === 2 ? 1 : 2;
  }
  const r = soma % 10;
  return r === 0 ? 0 : 10 - r;
}

/** Módulo 11 do código de barras bancário (pesos 2–9; resultado 0, 10 ou 11 vira 1). */
export function mod11Bancario(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    soma += Number(numero[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const dv = 11 - (soma % 11);
  return dv === 0 || dv === 10 || dv === 11 ? 1 : dv;
}

/** Módulo 11 da arrecadação (resto 0 ou 1 vira 0; resto 10 vira 1). */
function mod11Arrecadacao(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    soma += Number(numero[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const r = soma % 11;
  if (r === 0 || r === 1) return 0;
  if (r === 10) return 1;
  return 11 - r;
}

/** Fator de vencimento → data, escolhendo o ciclo mais próximo da data de referência. */
export function dataDoFator(fator: number, referencia = new Date()): string | null {
  if (!fator) return null;
  const candidatas = [BASE_ANTIGA + fator * DIA, BASE_NOVA + (fator - 1000) * DIA];
  const melhor = candidatas.reduce((a, b) => (Math.abs(b - referencia.getTime()) < Math.abs(a - referencia.getTime()) ? b : a));
  return new Date(melhor).toISOString().slice(0, 10);
}

export function lerLinhaDigitavel(entrada: string, referencia = new Date()): LeituraBoleto | null {
  const d = entrada.replace(/\D/g, "");
  if (d.length === 47) return bancario(d, referencia);
  if (d.length === 48 && d.startsWith("8")) return arrecadacao(d);
  if (d.length === 44) {
    // Código de barras colado no lugar da linha.
    if (d.startsWith("8")) return { tipo: "arrecadacao", valido: true, valor: valorArrecadacao(d), vencimento: null, codigoBarras: d };
    return { tipo: "bancario", valido: Number(d[4]) === mod11Bancario(d.slice(0, 4) + d.slice(5)), valor: valorBancario(d.slice(9, 19)), vencimento: dataDoFator(Number(d.slice(5, 9)), referencia), codigoBarras: d };
  }
  return null;
}

const valorBancario = (dez: string) => (Number(dez) > 0 ? Number(dez) / 100 : null);

function bancario(d: string, referencia: Date): LeituraBoleto {
  const c1 = d.slice(0, 9);
  const c2 = d.slice(10, 20);
  const c3 = d.slice(21, 31);
  const dvsOk = mod10(c1) === Number(d[9]) && mod10(c2) === Number(d[20]) && mod10(c3) === Number(d[31]);
  const fatorValor = d.slice(33, 47);
  const codigoBarras = d.slice(0, 4) + d[32] + fatorValor + d.slice(4, 9) + c2 + c3;
  const dvGeralOk = Number(codigoBarras[4]) === mod11Bancario(codigoBarras.slice(0, 4) + codigoBarras.slice(5));
  const valido = dvsOk && dvGeralOk;
  return {
    tipo: "bancario",
    valido,
    valor: valorBancario(fatorValor.slice(4)),
    vencimento: dataDoFator(Number(fatorValor.slice(0, 4)), referencia),
    codigoBarras,
    ...(valido ? {} : { erro: "dígito verificador não confere" }),
  };
}

function valorArrecadacao(barras: string): number | null {
  if (barras[2] !== "6" && barras[2] !== "8") return null; // 7/9 = valor de referência, não em reais
  const v = Number(barras.slice(4, 15));
  return v > 0 ? v / 100 : null;
}

function arrecadacao(d: string): LeituraBoleto {
  const blocos = [0, 1, 2, 3].map((i) => d.slice(i * 12, i * 12 + 12));
  const barras = blocos.map((b) => b.slice(0, 11)).join("");
  const usaMod10 = barras[2] === "6" || barras[2] === "7";
  const dvBloco = (b: string) => (usaMod10 ? mod10(b) : mod11Arrecadacao(b));
  const valido = blocos.every((b) => dvBloco(b.slice(0, 11)) === Number(b[11]));
  return {
    tipo: "arrecadacao",
    valido,
    valor: valorArrecadacao(barras),
    vencimento: null,
    codigoBarras: barras,
    ...(valido ? {} : { erro: "dígito verificador não confere" }),
  };
}
