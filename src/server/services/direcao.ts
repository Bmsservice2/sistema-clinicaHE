import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { medicaoFaltas } from "./medicao.js";
import { painelPosvenda } from "./posvenda.js";
import { painelPrimeiroContato } from "./primeiroContato.js";
import { lerRegra } from "./regras.js";

/**
 * S11 · Painel da direção: a medição de cada etapa, com a base de cálculo aberta em cada número
 * (de onde vem, a fórmula e o período). Lê só o que o painel já guarda; não chama o MedX.
 *   Etapas da proposta: 1 Financeiro · 2 Aplicações e estoque · 3 Compras e painel da direção
 *   · 4 Atendimento e agenda · 5 Retorno e pós-venda.
 */

const DIA = 86400_000;

export interface Numero {
  rotulo: string;
  valor: number | null;
  formato: "inteiro" | "reais" | "pct" | "horas" | "min" | "usd" | "dias";
  base: string;
}
const n = (rotulo: string, valor: number | null, formato: Numero["formato"], base: string): Numero => ({ rotulo, valor, formato, base });

/** Minutos de trabalho manual que cada ação automática poupa (estimativa da BMS, ajustável). */
export const MINUTOS_POUPADOS = {
  lembrete: 3, // escrever e mandar o lembrete + conferir o Pix
  confirmacaoGravada: 1, // marcar a confirmação no MedX
  rascunhoAprovado: 2, // redigir a resposta
  contaLida: 4, // abrir o e-mail, ler o boleto, cadastrar
  conciliacao: 2, // conferir um movimento do Mercado Pago
  sessaoProgramada: 3, // marcar a sessão na agenda da enfermagem
} as const;

/** Horas liberadas (pura): soma das ações × minutos poupados por ação. */
export function horasLiberadas(acoes: Partial<Record<keyof typeof MINUTOS_POUPADOS, number>>) {
  const min = (Object.keys(MINUTOS_POUPADOS) as (keyof typeof MINUTOS_POUPADOS)[]).reduce((s, k) => s + (acoes[k] ?? 0) * MINUTOS_POUPADOS[k], 0);
  return Math.round((min / 60) * 10) / 10;
}

export async function painelDirecao(db: Db, dias = 30, agora = new Date()) {
  const desde = new Date(agora.getTime() - dias * DIA).toISOString();
  const periodo = `últimos ${dias} dias`;
  const [ticketRegra, valorConsulta] = await Promise.all([lerRegra(db, "medicao.ticket_medio"), lerRegra(db, "consulta.valor")]);
  const ticket = ticketRegra ?? valorConsulta;
  const baseTicket = ticketRegra != null ? "ticket médio da regra medicao.ticket_medio" : valorConsulta != null ? "valor da consulta (regra consulta.valor), enquanto não houver ticket médio" : "ticket ainda não definido nas Regras";

  const hoje = new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  const [[fin], [compras], [sessoes]] = await Promise.all([
    db.execute<{ lidas: number; conferidas: number; pagas: number; em_dia: number; atrasadas: number; mov: number; conciliados: number; divergentes: number; clinica_pagas: number; lancadas: number }>(sql`
      select (select count(*) from contas_pagar where origem = 'email' and criada_em >= ${desde}::timestamptz)::int as lidas,
             (select count(*) from contas_pagar where origem = 'email' and leitura = 'conferida' and criada_em >= ${desde}::timestamptz)::int as conferidas,
             (select count(*) from contas_pagar where status = 'paga' and paga_em >= ${desde}::date)::int as pagas,
             (select count(*) from contas_pagar where status = 'paga' and paga_em >= ${desde}::date and paga_em <= vencimento)::int as em_dia,
             (select count(*) from contas_pagar where status in ('a_pagar','aprovada') and vencimento < ${hoje}::date)::int as atrasadas,
             (select count(*) from mp_movimentos where data >= ${desde}::timestamptz)::int as mov,
             (select count(*) from mp_movimentos where data >= ${desde}::timestamptz and situacao = 'conciliado')::int as conciliados,
             (select count(*) from mp_movimentos where situacao = 'divergente')::int as divergentes,
             (select count(*) from contas_pagar where status = 'paga' and centro = 'clinica' and paga_em >= ${desde}::date)::int as clinica_pagas,
             (select count(*) from contas_pagar where status = 'paga' and centro = 'clinica' and medx_status = 'lancada' and paga_em >= ${desde}::date)::int as lancadas`),
    db.execute<{ aprovados: number; entregues: number; no_prazo: number; atrasados: number; aguardando: number; dias_entrega: number | null; comprado: number | null }>(sql`
      select (count(*) filter (where aprovado_em >= ${desde}::timestamptz))::int as aprovados,
             (count(*) filter (where status = 'entregue' and entregue_em >= ${desde}::timestamptz))::int as entregues,
             (count(*) filter (where status = 'entregue' and entregue_em >= ${desde}::timestamptz and (entregue_em at time zone 'America/Sao_Paulo')::date <= previsao_entrega))::int as no_prazo,
             (count(*) filter (where status in ('enviado','parcial') and previsao_entrega < ${hoje}::date))::int as atrasados,
             (count(*) filter (where status = 'aguarda_aprovacao'))::int as aguardando,
             round(avg(extract(epoch from entregue_em - enviado_em) / 86400) filter (where status = 'entregue' and entregue_em >= ${desde}::timestamptz)::numeric, 1)::float as dias_entrega,
             (select sum(i.recebido * i.custo_unitario) from pedido_itens i join pedidos_compra q on q.id = i.pedido_id where q.entregue_em >= ${desde}::timestamptz or (q.status = 'parcial' and q.atualizado_em >= ${desde}::timestamptz))::float as comprado
      from pedidos_compra`),
    db.execute<{ aplicadas: number; programadas: number }>(sql`
      select (count(*) filter (where a.status in (2,10,11) and a.inicio < now()))::int as aplicadas,
             (count(*) filter (where a.status not in (0,2,3,10,11) and a.inicio > now()))::int as programadas
      from agendamentos a
      where a.inicio >= ${desde}::timestamptz and exists (
        select 1 from protocolos pr where pr.ativo and (a.procedimento_id = pr.procedimento_id
          or (a.procedimento_id is null and lower(a.tipo_nome) in (select lower(t) from unnest(pr.tipos_agenda) t))))`),
  ]);
  const [[reat], faltas, posv, contato, [acoes], [ia], [resp], [est], [aplic]] = await Promise.all([
    db.execute<{ enviados: number; responderam: number; agendaram: number; base: number }>(sql`
      select (count(*) filter (where enviado_em >= ${desde}::timestamptz))::int as enviados,
             (count(*) filter (where respondeu_em >= ${desde}::timestamptz))::int as responderam,
             (count(*) filter (where agendou_em >= ${desde}::timestamptz))::int as agendaram,
             (count(*) filter (where situacao <> 'excluido'))::int as base
      from reativacao_contatos`),
    medicaoFaltas(db, dias, agora),
    painelPosvenda(db, dias, agora),
    painelPrimeiroContato(db, dias, agora),
    db.execute<{ lembretes: number; confirmacoes: number; rascunhos: number; contas: number; conciliados: number; sessoes: number; vagas: number; retornos_agendaram: number }>(sql`
      select (select count(*) from lembretes where enviado_em >= ${desde}::timestamptz)::int as lembretes,
             (select count(*) from lembretes where medx_situacao = 'confirmada' and atualizado_em >= ${desde}::timestamptz)::int
               + (select count(*) from cobrancas where medx_situacao = 'confirmada' and confirmada_em >= ${desde}::timestamptz)::int as confirmacoes,
             (select count(*) from rascunhos where status in ('aprovado','editado') and decidido_em >= ${desde}::timestamptz)::int as rascunhos,
             (select count(*) from contas_pagar where origem = 'email' and criada_em >= ${desde}::timestamptz)::int as contas,
             (select count(*) from mp_movimentos where situacao = 'conciliado' and importado_em >= ${desde}::timestamptz)::int as conciliados,
             (select count(*) from medx_operacoes where acao = 'criar_agendamento' and status = 'executada' and executada_em >= ${desde}::timestamptz)::int as sessoes,
             (select count(*) from vagas where situacao = 'preenchida' and preenchida_em >= ${desde}::timestamptz)::int as vagas,
             (select count(*) from retornos where situacao = 'agendou' and agendou_em >= ${desde}::timestamptz)::int as retornos_agendaram`),
    db.execute<{ chamadas: number; custo: number | null }>(sql`select count(*)::int as chamadas, sum(custo_usd)::float as custo from ia_chamadas where em >= ${desde}::timestamptz`),
    db.execute<{ total: number; no_prazo: number; media: number | null }>(sql`
      with m as (
        select conversa_id, direcao, em, lag(direcao) over (partition by conversa_id order by em) as anterior
        from mensagens where em >= ${desde}::timestamptz
      ), vezes as (select conversa_id, em from m where direcao = 'entrada' and (anterior is null or anterior = 'saida'))
      select count(*)::int as total,
             (count(*) filter (where r.em - v.em <= interval '15 minutes'))::int as no_prazo,
             round((percentile_cont(0.5) within group (order by extract(epoch from r.em - v.em)) / 60)::numeric, 1)::float as media
      from vezes v left join lateral (
        select s.em from mensagens s where s.conversa_id = v.conversa_id and s.direcao = 'saida' and s.em > v.em and s.status is distinct from 'bloqueada' order by s.em limit 1
      ) r on true`),
    db.execute<{ capital: number | null; com_custo: number; itens: number; parado: number | null; vencido: number | null; zerados: number; entregues: number }>(sql`
      with consumo as (
        select item_id, max(saldo) - min(saldo) as variacao from estoque_saldos where dia >= (now() - interval '30 days')::date group by item_id
      )
      select sum(i.saldo * i.custo_unitario)::float as capital,
             (count(*) filter (where i.custo_unitario is not null))::int as com_custo,
             count(*)::int as itens,
             sum(case when coalesce(c.variacao, 0) = 0 and i.saldo > 0 then i.saldo * i.custo_unitario end)::float as parado,
             (select sum(l.saldo * it.custo_unitario) from estoque_lotes l join estoque_itens it on it.item_id = l.item_id where l.vencido)::float as vencido,
             (count(*) filter (where i.saldo <= 0))::int as zerados,
             (select count(*) from pedidos_compra where status = 'entregue' and entregue_em >= ${desde}::timestamptz)::int as entregues
      from estoque_itens i left join consumo c on c.item_id = i.item_id
      where not i.oculto and i.lido_em is not null`),
    db.execute<{ em_andamento: number; sessoes_restantes: number; sem_baixa: number }>(sql`
      select (count(*) filter (where situacao = 'em_andamento'))::int as em_andamento,
             coalesce(sum(greatest(sessoes - sessoes_realizadas, 0)) filter (where situacao = 'em_andamento'), 0)::int as sessoes_restantes,
             (select count(*) from baixas_dose where situacao in ('pendente','falhou','bloqueada'))::int as sem_baixa
      from tratamentos`),
  ]);

  const horas = horasLiberadas({
    lembrete: acoes?.lembretes,
    confirmacaoGravada: acoes?.confirmacoes,
    rascunhoAprovado: acoes?.rascunhos,
    contaLida: acoes?.contas,
    conciliacao: acoes?.conciliados,
    sessaoProgramada: acoes?.sessoes,
  });
  const baseHoras = `ações automáticas no período × minutos poupados por ação: ${acoes?.lembretes ?? 0} lembretes × ${MINUTOS_POUPADOS.lembrete} min, ${acoes?.confirmacoes ?? 0} confirmações gravadas no MedX × ${MINUTOS_POUPADOS.confirmacaoGravada}, ${acoes?.rascunhos ?? 0} respostas com rascunho da IA × ${MINUTOS_POUPADOS.rascunhoAprovado}, ${acoes?.contas ?? 0} contas lidas do e-mail × ${MINUTOS_POUPADOS.contaLida}, ${acoes?.conciliados ?? 0} movimentos conciliados × ${MINUTOS_POUPADOS.conciliacao}, ${acoes?.sessoes ?? 0} sessões programadas × ${MINUTOS_POUPADOS.sessaoProgramada} (minutos por ação: estimativa da BMS, a validar com a equipe)`;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
  const retomadas = reat?.agendaram ?? 0;

  return {
    dias,
    desde,
    ticket,
    // Mesma ordem e nomes da proposta (Método E21 · investimento por etapa).
    etapas: [
      {
        codigo: "Etapa 1",
        titulo: "Financeiro",
        meta: "Contas lidas do e-mail, pagas no prazo, conciliadas e lançadas no MedX",
        destaque: n("Contas pagas em dia", pct(fin?.em_dia ?? 0, fin?.pagas ?? 0), "pct", `${fin?.em_dia ?? 0} de ${fin?.pagas ?? 0} contas pagas no período (${periodo}) até o vencimento`),
        numeros: [
          n("Contas lidas do e-mail", fin?.lidas ?? 0, "inteiro", `boletos e cobranças lidos sozinhos da caixa de cobranças · ${fin?.conferidas ?? 0} com valor e vencimento conferidos pela linha digitável`),
          n("Contas vencidas em aberto", fin?.atrasadas ?? 0, "inteiro", "contas a pagar ou aprovadas com vencimento anterior a hoje"),
          n("Movimentos do Mercado Pago conciliados", pct(fin?.conciliados ?? 0, fin?.mov ?? 0), "pct", `${fin?.conciliados ?? 0} de ${fin?.mov ?? 0} movimentos do relatório no período batidos com Pix de sinal, conta paga ou venda`),
          n("Divergências para conferir", fin?.divergentes ?? 0, "inteiro", "movimentos do Mercado Pago sem correspondência no painel"),
          n("Despesas lançadas no MedX", pct(fin?.lancadas ?? 0, fin?.clinica_pagas ?? 0), "pct", `${fin?.lancadas ?? 0} de ${fin?.clinica_pagas ?? 0} contas da clínica pagas no período já lançadas no MedX (contas da sócia não entram)`),
        ],
      },
      {
        codigo: "Etapa 2",
        titulo: "Aplicações e estoque",
        meta: "Sessões dos protocolos na agenda, baixa por dose e estoque sob controle",
        destaque: n("Sessões aplicadas", sessoes?.aplicadas ?? 0, "inteiro", `agendamentos dos protocolos (pelo procedimento ou pelo tipo da agenda) que compareceram no período (${periodo})`),
        numeros: [
          n("Tratamentos em andamento", aplic?.em_andamento ?? 0, "inteiro", `protocolos vendidos com sessões a fazer · ${aplic?.sessoes_restantes ?? 0} sessões restantes pela baixa do MedX`),
          n("Sessões programadas à frente", sessoes?.programadas ?? 0, "inteiro", "sessões dos protocolos já marcadas na agenda a partir de agora"),
          n("Sessões sem baixa de insumo", aplic?.sem_baixa ?? 0, "inteiro", "sessões aplicadas ainda sem a baixa dos insumos registrada (E4)"),
          n("Itens zerados agora", est?.zerados ?? 0, "inteiro", "itens acompanhados com saldo 0 no MedX"),
          n("Capital vencido", est?.vencido ?? null, "reais", "saldo dos lotes vencidos × custo unitário do item"),
        ],
      },
      {
        codigo: "Etapa 3",
        titulo: "Compras e painel da direção",
        meta: "Pedido sugerido pelo consumo, aprovado, entregue no prazo; capital em estoque",
        destaque: n("Entregas no prazo", pct(compras?.no_prazo ?? 0, compras?.entregues ?? 0), "pct", `${compras?.no_prazo ?? 0} de ${compras?.entregues ?? 0} pedidos entregues até a previsão (prazo do fornecedor) no período`),
        numeros: [
          n("Pedidos aprovados", compras?.aprovados ?? 0, "inteiro", `pedidos de compra aprovados pela direção no período · ${compras?.aguardando ?? 0} aguardando aprovação agora`),
          n("Entregas atrasadas agora", compras?.atrasados ?? 0, "inteiro", "pedidos enviados ao fornecedor com a previsão de entrega vencida"),
          n("Tempo médio de entrega", compras?.dias_entrega ?? null, "dias", "dias entre o envio do pedido ao fornecedor e o recebimento"),
          n("Valor recebido em compras", compras?.comprado ?? null, "reais", "quantidade recebida × custo unitário dos itens (só itens com custo cadastrado)"),
          n("Capital em estoque", est?.capital ?? null, "reais", `saldo × custo unitário dos ${est?.com_custo ?? 0} itens com custo cadastrado (de ${est?.itens ?? 0} acompanhados)`),
          n("Capital parado (30 dias sem saída)", est?.parado ?? null, "reais", "itens com saldo e sem variação de saldo nos últimos 30 dias × custo unitário"),
        ],
      },
      {
        codigo: "Etapa 4",
        titulo: "Atendimento e agenda",
        meta: "Resposta rápida, faltas evitadas e horas liberadas",
        destaque: n("Faltas evitadas em reais", faltas.valorEvitado, "reais", `${faltas.evitadas} faltas evitadas × ${baseTicket}`),
        numeros: [
          n("Respostas em até 15 min", pct(resp?.no_prazo ?? 0, resp?.total ?? 0), "pct", `${resp?.no_prazo ?? 0} de ${resp?.total ?? 0} vezes em que o paciente escreveu (${periodo})`),
          n("Tempo de 1ª resposta (mediana)", resp?.media ?? null, "min", "mediana entre a mensagem do paciente e a 1ª resposta da clínica"),
          n("Perda de horários", faltas.perdaPct, "pct", `(faltas ${faltas.agenda.faltas} + desmarcados ${faltas.agenda.desmarcados} − vagas reaproveitadas ${faltas.agenda.vagasPreenchidas}) ÷ ${faltas.agenda.agendados} agendamentos que já passaram (${periodo}); antes do painel: ${faltas.perdaBasePct}% (diagnóstico)`),
          n("Horas liberadas", horas, "horas", baseHoras),
          n("Primeiro contato → veio à consulta", pct(contato.funil.reduce((s, f) => s + f.veio, 0), contato.total), "pct", `${contato.total} contatos novos no período · ${contato.semOrigem} sem origem definida`),
          n("Custo da IA", ia?.custo ?? 0, "usd", `${ia?.chamadas ?? 0} chamadas à Claude no período (classificação, rascunho, leitura de contas, reativação)`),
        ],
      },
      {
        codigo: "Etapa 5",
        titulo: "Retorno e pós-venda",
        meta: "Pacientes que voltaram e protocolos fechados",
        destaque: n("Receita retomada", ticket != null ? retomadas * ticket : null, "reais", `${retomadas} consultas retomadas pela reativação × ${baseTicket}`),
        numeros: [
          n("Contatos reativados", reat?.enviados ?? 0, "inteiro", `mensagens de reativação enviadas no período (${periodo}), de uma base de ${reat?.base ?? 0} pacientes sem retorno · ${reat?.responderam ?? 0} responderam`),
          n("Retornos no ciclo que agendaram", acoes?.retornos_agendaram ?? 0, "inteiro", "pacientes em acompanhamento que receberam o lembrete de retorno e marcaram"),
          n("Vagas reaproveitadas", acoes?.vagas ?? 0, "inteiro", "horários desmarcados ou remarcados ocupados pela lista de espera"),
          n("Pós-venda: indicado → fechado", posv.totais.taxa, "pct", `${posv.totais.fechados} orçamentos fechados de ${posv.totais.indicados} registrados no MedX (${periodo}); ${posv.totais.fechadosNaSequencia} fecharam depois da sequência`),
          n("Pós-venda: valor fechado", posv.totais.valorFechado, "reais", `soma das faturas que vieram dos orçamentos (indicado: R$ ${posv.totais.valorIndicado.toLocaleString("pt-BR")})`),
        ],
      },
    ],
    minutosPoupados: MINUTOS_POUPADOS,
  };
}
