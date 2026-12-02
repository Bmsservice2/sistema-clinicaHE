/** Datas no fuso da clínica (Rio de Janeiro, UTC−3, sem horário de verão desde 2019). */
const OFFSET_MS = 3 * 3600_000;

/** "2026-12-03" do dia na clínica. */
export const diaNaClinica = (d: Date = new Date()) => new Date(d.getTime() - OFFSET_MS).toISOString().slice(0, 10);

/** Início (00:00) do dia da clínica, deslocado em `dias`. */
export function inicioDoDia(d: Date = new Date(), dias = 0): Date {
  const base = new Date(`${diaNaClinica(d)}T00:00:00-03:00`);
  return new Date(base.getTime() + dias * 86400_000);
}

/** Horário do dia da clínica, ex.: horaDoDia(agora, 17) = hoje às 17:00. */
export const horaDoDia = (d: Date, hora: number, dias = 0) => new Date(inicioDoDia(d, dias).getTime() + hora * 3600_000);
