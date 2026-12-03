import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { agendamentos, cobrancas, contasPagar, conversas, excecoes, mensagens, objecoes, pacientes, rascunhos, reabordagens, sincronizacoes } from "../db/schema.js";
import { diaNaClinica, horaDoDia, inicioDoDia } from "../lib/datas.js";
import { lerRegra } from "./regras.js";

/**
 * S1 · Início: tudo o que pede ação hoje, numa fila única ordenada por prazo,
 * mais a agenda do dia lida do espelho do MedX.
 */

export type TipoItem =
  | "objecao"
  | "agendar"
  | "remarcacao"
  | "clinico"
  | "sinal"
  | "confirmacao"
  | "conversa"
  | "reabordagem"
  | "lote"
  | "aprovacao"
  | "conta"
  | "excecao";

export interface ItemFila {
  id: string;
  tipo: TipoItem;
  titulo: string;
  detalhe: string;
  prazo: string;
  atrasado: boolean;
  acao: { rotulo: string; destino: string };
}

// Status do MedX que ainda pedem confirmação: Agendado, Encaixe, Primeira vez, Retorno.
export const STATUS_A_CONFIRMAR = [1, 5, 6, 7];

export interface DadosFila {
  conversas: {
    id: string;
    nome: string;
    classificacao: string | null;
    fila: string;
    ultimaEntradaEm: Date | null;
    janelaAte: Date | null;
    ultimoTexto: string | null;
    rascunhoPronto: boolean;
    optOut?: boolean;
  }[];
  cobrancas: { id: string; nome: string; valor: string; status: string; expiraEm: Date | null }[];
  reabordagens: { id: string; nome: string; origem: string; passo: number; totalPassos: number; proximoEnvioEm: Date | null }[];
  confirmacoesAmanha: number;
  objecoesAguardando?: number;
  contas?: { id: string; fornecedor: string; valor: string | null; vencimento: string | null; centro: string; status: string }[];
  excecoes: { id: string; titulo: string; detalhe: string | null; tentativas: number; criadaEm: Date }[];
}

const TIPO_CONVERSA: Record<string, [TipoItem, string]> = {
  objecao: ["objecao", "Abrir"],
  agendamento: ["agendar", "Agendar"],
  contato_novo: ["agendar", "Responder"],
  remarcacao: ["remarcacao", "Ver horários"],
  caso_clinico: ["clinico", "Acompanhar"],
  pagamento: ["sinal", "Conferir"],
  confirmacao: ["confirmacao", "Abrir"],
};

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const reais = (v: string) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const corta = (t: string | null, n = 90) => (!t ? "" : t.length > n ? t.slice(0, n - 1) + "…" : t);

export function montarFila(d: DadosFila, agora: Date, prazoRespostaMin: number): ItemFila[] {
  const itens: Omit<ItemFila, "atrasado">[] = [];

  for (const c of d.conversas) {
    if (!c.ultimaEntradaEm) continue;
    const [tipo, rotulo] = TIPO_CONVERSA[c.classificacao ?? ""] ?? (["conversa", "Responder"] as const);
    const prazo = new Date(c.ultimaEntradaEm.getTime() + prazoRespostaMin * 60_000);
    // Depois da janela de 24 h só sai template: avisa quando faltam menos de 2 h.
    const janelaFechando = c.janelaAte && c.janelaAte.getTime() > agora.getTime() && c.janelaAte.getTime() - agora.getTime() < 2 * 3600_000;
    const extras = [
      tipo === "clinico" ? "encaminhada ao Dr. João" : null,
      c.rascunhoPronto ? "rascunho pronto" : null,
      c.optOut ? "pediu para não receber mensagens: só responder o que ele perguntar" : null,
      janelaFechando ? `janela de 24 h fecha às ${hora(c.janelaAte!)}` : null,
    ].filter(Boolean);
    itens.push({
      id: `conversa:${c.id}`,
      tipo,
      titulo: c.nome,
      detalhe: [`"${corta(c.ultimoTexto, 70)}"`, ...extras].join(" · "),
      prazo: prazo.toISOString(),
      acao: { rotulo, destino: `/conversas?c=${c.id}` },
    });
  }

  for (const s of d.cobrancas) {
    const expira = s.expiraEm ?? agora;
    const expirou = s.status === "expirada";
    itens.push({
      id: `sinal:${s.id}`,
      tipo: "sinal",
      titulo: s.nome,
      detalhe: expirou ? `Pix de ${reais(s.valor)} expirou às ${hora(expira)} · vaga devolvida, seguir para reabordagem` : `Pix de ${reais(s.valor)} · expira às ${hora(expira)}`,
      prazo: expira.toISOString(),
      acao: { rotulo: expirou ? "Reabordar" : "Ver sinal", destino: expirou ? "/reabordagem" : "/agenda" },
    });
  }

  for (const r of d.reabordagens) {
    const origem = { primeira_consulta: "1ª consulta", protocolo: "protocolo não fechado", sinal_expirado: "sinal expirado" }[r.origem] ?? r.origem;
    itens.push({
      id: `reabordagem:${r.id}`,
      tipo: "reabordagem",
      titulo: r.nome,
      detalhe: `Reabordagem (${origem}) · envio ${r.passo + 1} de ${r.totalPassos} aguardando aprovação`,
      prazo: (r.proximoEnvioEm ?? agora).toISOString(),
      acao: { rotulo: "Aprovar", destino: "/reabordagem" },
    });
  }

  if (d.confirmacoesAmanha > 0) {
    itens.push({
      id: "lote:confirmacoes",
      tipo: "lote",
      titulo: "Confirmações de amanhã",
      detalhe: `${d.confirmacoesAmanha} ${d.confirmacoesAmanha === 1 ? "consulta ainda sem confirmação" : "consultas ainda sem confirmação"}`,
      prazo: horaDoDia(agora, 17).toISOString(),
      acao: { rotulo: "Ver lote", destino: "/confirmacoes" },
    });
  }

  if (d.objecoesAguardando) {
    itens.push({
      id: "aprovacao:objecoes",
      tipo: "aprovacao",
      titulo: "Respostas de objeção para aprovar",
      detalhe: `${d.objecoesAguardando} ${d.objecoesAguardando === 1 ? "resposta aguardando" : "respostas aguardando"} o Dr. João`,
      prazo: horaDoDia(agora, 18).toISOString(),
      acao: { rotulo: "Revisar", destino: "/objecoes" },
    });
  }

  for (const c of d.contas ?? []) {
    const venc = c.vencimento ? new Date(`${c.vencimento}T18:00:00-03:00`) : agora;
    itens.push({
      id: `conta:${c.id}`,
      tipo: "conta",
      titulo: c.fornecedor,
      detalhe: `${c.valor != null ? reais(c.valor) : "valor a conferir"} · vence ${c.vencimento ? c.vencimento.split("-").reverse().slice(0, 2).join("/") : "—"}${c.centro === "socia" ? " · sócia" : ""}${c.status === "aprovada" ? " · pagamento aprovado" : ""}`,
      prazo: venc.toISOString(),
      acao: { rotulo: c.status === "aprovada" ? "Ver" : "Aprovar", destino: "/financeiro" },
    });
  }

  for (const e of d.excecoes) {
    itens.push({
      id: `excecao:${e.id}`,
      tipo: "excecao",
      titulo: e.titulo,
      detalhe: `${corta(e.detalhe, 80) || "falhou"} · ${e.tentativas} ${e.tentativas === 1 ? "tentativa" : "tentativas"}`,
      prazo: e.criadaEm.toISOString(),
      acao: { rotulo: "Resolver", destino: "/integracoes" },
    });
  }

  return itens
    .map((i) => ({ ...i, atrasado: new Date(i.prazo).getTime() < agora.getTime() }))
    .sort((a, b) => a.prazo.localeCompare(b.prazo));
}

export type SituacaoAgenda = "confirmada" | "aguardando_sinal" | "primeira" | "agendada" | "chegou" | "atendido" | "faltou" | "desmarcada";

export function situacaoNaAgenda(a: { status: number; confirmacao: string | null; tipoNome: string | null; sinal: string | null }): SituacaoAgenda {
  if (a.status === 0) return "desmarcada";
  if (a.status === 3) return "faltou";
  if (a.status === 11) return "atendido";
  if (a.status === 2 || a.status === 10) return "chegou";
  if (a.sinal === "paga" || (a.confirmacao && a.confirmacao.trim())) return "confirmada";
  if (a.sinal === "aguardando" || a.sinal === "criada") return "aguardando_sinal";
  if (a.status === 6 || /primeira|1[ªa]/i.test(a.tipoNome ?? "")) return "primeira";
  return "agendada";
}

/** Carrega tudo do banco para a S1. */
export async function carregarInicio(db: Db, opts: { aprovaObjecoes?: boolean; financeiro?: boolean } = {}, agora = new Date()) {
  const prazoMin = await lerRegra(db, "atendimento.prazo_resposta_minutos");
  const hoje = inicioDoDia(agora);
  const amanha = inicioDoDia(agora, 1);
  const depoisDeAmanha = inicioDoDia(agora, 2);

  const nomeConversa = sql<string>`coalesce(${pacientes.nomeSocial}, ${pacientes.nome}, ${conversas.nomeWhatsapp}, ${conversas.telefone})`;

  const [convs, cobs, reabs, confAmanha, excs, agendaHoje, sinc, resposta] = await Promise.all([
    db
      .select({
        id: conversas.id,
        nome: nomeConversa,
        classificacao: conversas.classificacao,
        fila: conversas.fila,
        ultimaEntradaEm: conversas.ultimaEntradaEm,
        janelaAte: conversas.janelaAte,
        optOut: conversas.optOut,
        ultimoTexto: sql<string | null>`(select ${mensagens.texto} from ${mensagens} where ${mensagens.conversaId} = ${conversas.id} and ${mensagens.direcao} = 'entrada' order by ${mensagens.em} desc limit 1)`,
        rascunhoPronto: sql<boolean>`exists(select 1 from ${rascunhos} where ${rascunhos.conversaId} = ${conversas.id} and ${rascunhos.status} = 'pendente')`,
      })
      .from(conversas)
      .leftJoin(pacientes, eq(pacientes.id, conversas.pacienteId))
      .where(and(eq(conversas.status, "aberta"), sql`${conversas.naoLidas} > 0`))
      .orderBy(asc(conversas.ultimaEntradaEm))
      .limit(200),
    db
      .select({
        id: cobrancas.id,
        nome: sql<string>`coalesce(${pacientes.nomeSocial}, ${pacientes.nome}, ${conversas.nomeWhatsapp}, 'Paciente')`,
        valor: cobrancas.valor,
        status: cobrancas.status,
        expiraEm: cobrancas.expiraEm,
      })
      .from(cobrancas)
      .leftJoin(pacientes, eq(pacientes.id, cobrancas.pacienteId))
      .leftJoin(conversas, eq(conversas.id, cobrancas.conversaId))
      .where(
        sql`${cobrancas.status} in ('criada','aguardando') or (${cobrancas.status} = 'expirada' and ${cobrancas.expiraEm} >= ${new Date(agora.getTime() - 86400_000).toISOString()}::timestamptz)`,
      ),
    db
      .select({
        id: reabordagens.id,
        nome: sql<string>`coalesce(${pacientes.nomeSocial}, ${pacientes.nome}, ${conversas.nomeWhatsapp}, 'Contato')`,
        origem: reabordagens.origem,
        passo: reabordagens.passo,
        totalPassos: reabordagens.totalPassos,
        proximoEnvioEm: reabordagens.proximoEnvioEm,
      })
      .from(reabordagens)
      .leftJoin(pacientes, eq(pacientes.id, reabordagens.pacienteId))
      .leftJoin(conversas, eq(conversas.id, reabordagens.conversaId))
      .where(and(eq(reabordagens.status, "aguarda_aprovacao"), lt(reabordagens.proximoEnvioEm, depoisDeAmanha))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(agendamentos)
      .where(
        and(
          gte(agendamentos.inicio, amanha),
          lt(agendamentos.inicio, depoisDeAmanha),
          inArray(agendamentos.status, STATUS_A_CONFIRMAR),
          sql`coalesce(trim(${agendamentos.confirmacao}), '') = ''`,
        ),
      ),
    db.select().from(excecoes).where(eq(excecoes.status, "aberta")).orderBy(desc(excecoes.criadaEm)).limit(20),
    db
      .select({
        medxId: agendamentos.medxId,
        inicio: agendamentos.inicio,
        fim: agendamentos.fim,
        pacienteNome: agendamentos.pacienteNome,
        profissional: agendamentos.profissional,
        tipoNome: agendamentos.tipoNome,
        status: agendamentos.status,
        statusNome: agendamentos.statusNome,
        confirmacao: agendamentos.confirmacao,
        // Nomes qualificados à mão: sem join, o drizzle escreve as colunas sem a tabela.
        sinal: sql<string | null>`(select c.status from cobrancas c where c.agendamento_medx_id = agendamentos.medx_id order by c.criada_em desc limit 1)`,
      })
      .from(agendamentos)
      .where(and(gte(agendamentos.inicio, hoje), lt(agendamentos.inicio, amanha)))
      .orderBy(asc(agendamentos.inicio)),
    db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "medx.agenda")),
    // Tempo de resposta de hoje: cada "vez" do paciente (entrada depois de uma saída) até a 1ª resposta.
    db.execute<{ total: number; respondidos: number; no_prazo: number; media_min: number | null }>(sql`
      with m as (
        select conversa_id, direcao, em, lag(direcao) over (partition by conversa_id order by em) as anterior
        from ${mensagens} where em >= ${new Date(hoje.getTime() - 86400_000).toISOString()}::timestamptz
      ), vezes as (
        select conversa_id, em from m where direcao = 'entrada' and (anterior is null or anterior = 'saida') and em >= ${hoje.toISOString()}::timestamptz
      )
      select count(*)::int as total,
             count(r.em)::int as respondidos,
             (count(*) filter (where r.em - v.em <= make_interval(mins => ${prazoMin})))::int as no_prazo,
             round((avg(extract(epoch from r.em - v.em)) / 60)::numeric, 1)::float as media_min
      from vezes v
      left join lateral (
        select s.em from ${mensagens} s
        where s.conversa_id = v.conversa_id and s.direcao = 'saida' and s.em > v.em and s.status is distinct from 'bloqueada'
        order by s.em limit 1
      ) r on true`),
  ]);

  const objecoesAguardando = opts.aprovaObjecoes
    ? ((await db.select({ n: sql<number>`count(*)::int` }).from(objecoes).where(eq(objecoes.status, "aguarda_aprovacao")))[0]?.n ?? 0)
    : 0;

  // Contas que vencem até depois de amanhã (ou já vencidas), para quem cuida do financeiro.
  const contas = opts.financeiro
    ? await db
        .select({ id: contasPagar.id, fornecedor: contasPagar.fornecedor, valor: contasPagar.valor, vencimento: contasPagar.vencimento, centro: contasPagar.centro, status: contasPagar.status })
        .from(contasPagar)
        .where(and(inArray(contasPagar.status, ["a_pagar", "aprovada"]), lt(contasPagar.vencimento, diaNaClinica(new Date(depoisDeAmanha.getTime() + 86400_000)))))
        .limit(50)
    : [];

  const fila = montarFila(
    {
      objecoesAguardando,
      contas,
      conversas: convs,
      cobrancas: cobs,
      reabordagens: reabs,
      confirmacoesAmanha: confAmanha[0]?.n ?? 0,
      excecoes: excs,
    },
    agora,
    prazoMin,
  );

  const pendentes = cobs.filter((c) => c.status !== "expirada");
  const proximaExpiracao = pendentes
    .map((c) => c.expiraEm)
    .filter((d): d is Date => !!d)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  const r = resposta[0];

  return {
    agora: agora.toISOString(),
    prazoRespostaMin: prazoMin,
    contagens: {
      conversasAguardando: convs.length,
      rascunhosProntos: convs.filter((c) => c.rascunhoPronto).length,
      sinaisPendentes: pendentes.length,
      sinalExpiraEmMin: proximaExpiracao ? Math.round((proximaExpiracao.getTime() - agora.getTime()) / 60_000) : null,
      confirmacoesAmanha: confAmanha[0]?.n ?? 0,
      excecoesAbertas: excs.length,
      atrasados: fila.filter((i) => i.atrasado).length,
    },
    resposta: {
      vezesHoje: r?.total ?? 0,
      respondidas: r?.respondidos ?? 0,
      noPrazo: r?.no_prazo ?? 0,
      mediaMin: r?.media_min ?? null,
    },
    fila,
    agenda: agendaHoje.map((a) => ({
      medxId: a.medxId,
      inicio: a.inicio.toISOString(),
      fim: a.fim.toISOString(),
      paciente: a.pacienteNome ?? (a.status === 8 || a.status === 9 ? "Reservado" : "Sem paciente"),
      profissional: a.profissional,
      tipo: a.tipoNome,
      situacao: situacaoNaAgenda(a),
    })),
    sincronizacaoAgenda: sinc[0] ? { em: sinc[0].executadaEm?.toISOString() ?? null, ok: sinc[0].ok, resumo: sinc[0].resumo } : null,
  };
}

export type Inicio = Awaited<ReturnType<typeof carregarInicio>>;
