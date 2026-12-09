import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { agendamentos, pacientes, sincronizacoes } from "../db/schema.js";
import { normalizarTelefone } from "../lib/telefone.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import { STATUS_AGENDA, type AgendaDetalhe } from "../connectors/medx/tipos.js";

const DIA = 86400_000;

/** ISO 8601 com o offset de Brasília (a clínica não tem horário de verão desde 2019). */
export const isoBrasilia = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().replace(/\.\d{3}Z$/, "-03:00");

/**
 * B6 · Sincronização da agenda. Sem webhooks na MedX: o worker relê a janela
 * (ontem → +30 dias, dentro do limite de 31) e grava o espelho; `versao` e
 * `atualizadoEm` mostram o que mudou desde a última leitura.
 */
export async function sincronizarAgenda(db: Db, medx: MedxCliente, opts: { diasAntes?: number; diasDepois?: number } = {}) {
  const inicio = new Date(Date.now() - (opts.diasAntes ?? 1) * DIA);
  const fim = new Date(Date.now() + (opts.diasDepois ?? 30) * DIA);
  let lidos = 0;
  let alterados = 0;
  for await (const a of medx.agendaDetalhada({ inicio: isoBrasilia(inicio), fim: isoBrasilia(fim), limit: 100 })) {
    lidos++;
    const r = await gravarAgendamento(db, a);
    if (r.length) alterados++;
  }
  const resumo = `${lidos} agendamentos lidos, ${alterados} novos ou alterados`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "medx.agenda", executadaEm: new Date(), ok: true, resumo, valor: { inicio, fim, lidos, alterados } })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo, valor: { inicio, fim, lidos, alterados } } });
  return { lidos, alterados };
}

/** Grava um agendamento lido do MedX no espelho (só reescreve se a versão mudou). */
export async function gravarAgendamento(db: Db, a: AgendaDetalhe) {
  const status = a.status?.id ?? 1;
  return db
    .insert(agendamentos)
    .values({
      medxId: a.id,
      pacienteMedxId: a.paciente?.id ?? null,
      pacienteNome: a.paciente?.nome ?? null,
      profissionalId: a.profissional?.id ?? null,
      profissional: a.profissional?.nome ?? null,
      setorId: a.setor?.id ?? null,
      tipoId: a.tipo?.id ?? null,
      tipoNome: a.tipo?.nome ?? null,
      procedimentoId: a.procedimentoId ?? null,
      inicio: new Date(a.inicio),
      fim: new Date(a.fim),
      status,
      statusNome: a.status?.nome ?? STATUS_AGENDA[status as keyof typeof STATUS_AGENDA] ?? null,
      confirmacao: a.confirmacao ?? null,
      descricao: a.descricao ?? null,
      versao: a.versao ?? null,
      atualizadoEmMedx: a.atualizadoEm ? new Date(a.atualizadoEm) : null,
    })
    .onConflictDoUpdate({
      target: agendamentos.medxId,
      set: {
        pacienteMedxId: sql`excluded.paciente_medx_id`,
        pacienteNome: sql`excluded.paciente_nome`,
        tipoId: sql`excluded.tipo_id`,
        tipoNome: sql`excluded.tipo_nome`,
        profissionalId: sql`excluded.profissional_id`,
        profissional: sql`excluded.profissional`,
        procedimentoId: sql`excluded.procedimento_id`,
        inicio: sql`excluded.inicio`,
        fim: sql`excluded.fim`,
        status: sql`excluded.status`,
        statusNome: sql`excluded.status_nome`,
        confirmacao: sql`excluded.confirmacao`,
        descricao: sql`excluded.descricao`,
        versao: sql`excluded.versao`,
        atualizadoEmMedx: sql`excluded.atualizado_em_medx`,
        sincronizadoEm: sql`now()`,
      },
      setWhere: sql`${agendamentos.versao} is distinct from excluded.versao or ${agendamentos.pacienteNome} is null`,
    })
    .returning({ id: agendamentos.medxId });
}

/**
 * B6 · Carga (e recarga noturna) dos contatos do MedX no espelho local: nome, ficha, telefones
 * normalizados, e-mail e nascimento — o que o atendimento, os lembretes e a reativação usam
 * para achar o paciente pelo telefone. Não guarda CPF nem dados de saúde (LGPD: o mínimo).
 * Só reescreve quem mudou.
 */
export async function sincronizarContatos(db: Db, medx: MedxCliente, progresso?: (lidos: number) => Promise<unknown>) {
  let lidos = 0;
  let gravados = 0;
  let comCelular = 0;
  for await (const c of medx.buscarContatos({ limit: 100 })) {
    lidos++;
    const tels = [...new Set([c.celular, c.telefoneResidencial, c.telefoneResidencialAlternativo].map(normalizarTelefone).filter((t): t is string => !!t))];
    if (c.celular && normalizarTelefone(c.celular)) comCelular++;
    const valores = {
      nome: c.nome?.trim() || "Sem nome",
      nomeSocial: c.nomeSocial?.trim() || null,
      numeroFicha: c.numeroFicha ?? null,
      telefones: tels,
      email: c.email?.trim() || null,
      nascimento: c.nascimento ? c.nascimento.slice(0, 10) : null,
    };
    const r = await db
      .insert(pacientes)
      .values({ medxId: c.id, ...valores, origem: "medx", sincronizadoEm: new Date() })
      .onConflictDoUpdate({
        target: pacientes.medxId,
        set: { ...valores, sincronizadoEm: new Date(), atualizadoEm: new Date() },
        setWhere: sql`${pacientes.anonimizadoEm} is null and (${pacientes.nome} is distinct from excluded.nome or ${pacientes.telefones} is distinct from excluded.telefones
          or ${pacientes.email} is distinct from excluded.email or ${pacientes.nomeSocial} is distinct from excluded.nome_social
          or ${pacientes.numeroFicha} is distinct from excluded.numero_ficha or ${pacientes.nascimento} is distinct from excluded.nascimento)`,
      })
      .returning({ id: pacientes.id });
    if (r.length) gravados++;
    if (lidos % 500 === 0) await progresso?.(lidos);
  }
  const resumo = `${lidos} contatos lidos (${comCelular} com celular), ${gravados} novos ou alterados`;
  await db
    .insert(sincronizacoes)
    .values({ chave: "medx.contatos", executadaEm: new Date(), ok: true, resumo, valor: { lidos, gravados, comCelular } })
    .onConflictDoUpdate({ target: sincronizacoes.chave, set: { executadaEm: new Date(), ok: true, resumo, valor: { lidos, gravados, comCelular } } });
  return { lidos, gravados, comCelular };
}
