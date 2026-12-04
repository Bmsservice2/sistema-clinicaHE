import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { lerRegra } from "./regras.js";

/**
 * A6 · Medição: faltas evitadas × ticket (T5). Perda de horário = faltou + desmarcado que não
 * foi reaproveitado (vaga preenchida). Compara com a perda antes do painel (regra
 * medicao.perda_base_pct, do diagnóstico) e converte em consultas e em reais pelo ticket médio.
 * Conta só consultas que já passaram, lidas do espelho da agenda do MedX.
 */

const DIA = 86400_000;

/** Conta pura (testável). */
export function calcularMedicao(n: { agendados: number; faltas: number; desmarcados: number; vagasPreenchidas: number }, perdaBasePct: number, ticket: number | null) {
  const perdidos = Math.max(0, n.faltas + n.desmarcados - n.vagasPreenchidas);
  const perdaPct = n.agendados ? (perdidos / n.agendados) * 100 : null;
  const evitadas = perdaPct == null ? 0 : Math.max(0, Math.round(((perdaBasePct - perdaPct) / 100) * n.agendados));
  return {
    perdidos,
    perdaPct: perdaPct == null ? null : Math.round(perdaPct * 10) / 10,
    perdaBasePct,
    evitadas,
    valorEvitado: ticket == null ? null : evitadas * ticket,
  };
}

export async function medicaoFaltas(db: Db, dias = 30, agora = new Date()) {
  const desde = new Date(agora.getTime() - dias * DIA).toISOString();
  const ate = agora.toISOString();
  const [[n], [lemb], [sinal], [inicio], base, ticketRegra, valorConsulta] = await Promise.all([
    db.execute<{ agendados: number; faltas: number; desmarcados: number; compareceram: number; vagas: number }>(sql`
      select count(*)::int as agendados,
             (count(*) filter (where status = 3))::int as faltas,
             (count(*) filter (where status = 0))::int as desmarcados,
             (count(*) filter (where status in (2,10,11)))::int as compareceram,
             (select count(*)::int from vagas v where v.situacao = 'preenchida' and v.inicio >= ${desde}::timestamptz and v.inicio < ${ate}::timestamptz) as vagas
      from agendamentos where inicio >= ${desde}::timestamptz and inicio < ${ate}::timestamptz`),
    // Entre quem recebeu lembrete: confirmou × veio.
    db.execute<{ enviados: number; confirmaram: number; vieram: number; faltaram: number; remarcaram: number }>(sql`
      select count(*)::int as enviados,
             (count(*) filter (where l.situacao in ('confirmou','pagou')))::int as confirmaram,
             (count(*) filter (where a.status in (2,10,11)))::int as vieram,
             (count(*) filter (where a.status = 3))::int as faltaram,
             (count(*) filter (where l.situacao = 'remarcado'))::int as remarcaram
      from lembretes l left join agendamentos a on a.medx_id = l.agendamento_medx_id
      where l.enviado_em is not null and l.inicio >= ${desde}::timestamptz and l.inicio < ${ate}::timestamptz`),
    // Sinal pago antes da consulta: quantos faltaram mesmo assim.
    db.execute<{ pagos: number; faltaram: number }>(sql`
      select count(*)::int as pagos, (count(*) filter (where a.status = 3))::int as faltaram
      from cobrancas c join agendamentos a on a.medx_id = c.agendamento_medx_id
      where c.status = 'paga' and a.inicio >= ${desde}::timestamptz and a.inicio < ${ate}::timestamptz`),
    db.execute<{ primeiro: string | null }>(sql`select min(inicio) as primeiro from agendamentos`),
    lerRegra(db, "medicao.perda_base_pct"),
    lerRegra(db, "medicao.ticket_medio"),
    lerRegra(db, "consulta.valor"),
  ]);
  const ticket = ticketRegra ?? valorConsulta;
  const conta = calcularMedicao({ agendados: n?.agendados ?? 0, faltas: n?.faltas ?? 0, desmarcados: n?.desmarcados ?? 0, vagasPreenchidas: n?.vagas ?? 0 }, base, ticket);
  return {
    dias,
    desde,
    dadosDesde: inicio?.primeiro ?? null,
    ticket,
    agenda: { agendados: n?.agendados ?? 0, compareceram: n?.compareceram ?? 0, faltas: n?.faltas ?? 0, desmarcados: n?.desmarcados ?? 0, vagasPreenchidas: n?.vagas ?? 0 },
    ...conta,
    lembretes: lemb ?? { enviados: 0, confirmaram: 0, vieram: 0, faltaram: 0, remarcaram: 0 },
    sinal: sinal ?? { pagos: 0, faltaram: 0 },
  };
}
