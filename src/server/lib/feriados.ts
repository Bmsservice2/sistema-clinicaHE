/** Feriados e dias úteis (fuso da clínica). Puro. */

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const soma = (d: Date, dias: number) => new Date(d.getTime() + dias * 86400_000);

/** Feriados nacionais do ano (fixos + Carnaval, Sexta-feira Santa e Corpus Christi, que a clínica costuma não abrir). */
export function feriadosNacionais(ano: number): Set<string> {
  const p = pascoa(ano);
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"].map((md) => `${ano}-${md}`);
  return new Set([...fixos, iso(soma(p, -48)), iso(soma(p, -47)), iso(soma(p, -2)), iso(soma(p, 60))]);
}

/**
 * Dia útil para a clínica (puro): pula domingo, sábado (se não atende) e feriados — nacionais e os
 * da regra (`MM-DD` todo ano ou `AAAA-MM-DD` uma vez). Mantém o horário. `d` é um instante; o
 * dia é o do fuso da clínica (UTC−3).
 */
export function proximoDiaUtil(d: Date, o: { sabado: boolean; extras: string[] }) {
  let x = d;
  for (let n = 0; n < 15; n++) {
    const local = new Date(x.getTime() - 3 * 3600_000);
    const dia = iso(local);
    const semana = local.getUTCDay();
    const feriado = feriadosNacionais(local.getUTCFullYear()).has(dia) || o.extras.includes(dia) || o.extras.includes(dia.slice(5));
    if (semana !== 0 && (semana !== 6 || o.sabado) && !feriado) return { data: x, pulou: n };
    x = soma(x, 1);
  }
  return { data: x, pulou: 15 };
}
