import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Remarcar, type AlvoRemarcar } from "./Vagas";
import { api, dataHora } from "../api";
import { Ajuda } from "../ajuda/Ajuda";
import { BotaoExcel } from "./BotaoExcel";
import { MenuLista, clicavel, rolarAte, useMenu, type Coluna } from "./MenuQuadrado";

/** S8 · Aplicações (T6): fila da enfermagem, tratamentos e protocolos. */

interface Tratamento {
  id: string;
  pacienteNome: string | null;
  procedimento: string;
  data: string;
  sessoes: number;
  sessoesRealizadas: number;
  intervaloDias: number | null;
  restantes: number;
  programadas: number;
  aProgramar: number;
  ultimaAplicacao: string | null;
  proximaAgendada: string | null;
  proximaEsperada: string | null;
  atrasado: boolean;
  semBaixa: number;
  fim: boolean;
  fimAvisadoEm: string | null;
  conversaId: string | null;
  feitas: number;
  faltouEm: string | null;
  ambiguo: boolean;
  sessoesFuturas: { medxId: number | null; inicio: string; profissionalId: number | null }[];
}
interface Protocolo {
  procedimentoId: number;
  nome: string;
  sessoesPadrao: number | null;
  intervaloDias: number;
  duracaoMinutos: number;
  tiposAgenda: string[];
  ativo: boolean;
}
interface Fila {
  regra: { profissionalId: number | null; avisoFim: number };
  leitura: { em: string; resumo: string } | null;
  protocolos: Protocolo[];
  hoje: { agendamentoMedxId: number; inicio: string; pacienteNome: string | null; procedimento: string; status: number; statusNome: string | null; sessao: number | null; sessoes: number | null; semBaixa: number }[];
  resumo: { hoje: number; atrasados: number; faltas: number; ambiguos: number; aProgramar: number; semBaixa: number; fim: number; emAndamento: number };
  tratamentos: Tratamento[];
  conectores: { medx: boolean };
  modos: { medxEscrita: string };
}

const fuso = { timeZone: "America/Sao_Paulo" } as const;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit" });
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit" }) : "—");
/** dd/mm/aaaa: na planilha do "Excel" vira data. */
const diaAno = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit", year: "numeric" }) : "—");
const amanhaIso = () => new Date(Date.now() - 3 * 3600_000 + 86400_000).toISOString().slice(0, 10);
const STATUS_HOJE: Record<number, [string, string]> = { 2: ["Chegou", "p-azul"], 10: ["Em aplicação", "p-azul"], 11: ["Aplicada", "p-verde"], 3: ["Faltou", "p-vermelho"] };

type Aba = "hoje" | "tratamentos" | "baixas" | "protocolos";

export function Aplicacoes({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba | null) ?? "hoje";
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const q = useQuery({ queryKey: ["aplicacoes"], queryFn: () => api<Fila>("/api/aplicacoes"), refetchInterval: 60_000 });
  const menu = useMenu<KpiAplic>();
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["aplicacoes"] });
    qc.invalidateQueries({ queryKey: ["menu"] });
  };
  const acao = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo?: unknown; ok: string }) => api(rota, { corpo: corpo ?? {} }),
    onSuccess: (_r, v) => {
      setMsg({ tipo: "ok", texto: v.ok });
      recarregar();
      if (v.rota.endsWith("/ler")) setTimeout(recarregar, 8000);
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const d = q.data;
  const r = d.resumo;

  return (
    <>
      <div className="topo">
        <div>
          <h1>
            S8 · <span className="sem-quebra">Aplicações <Ajuda id="estoque.aplic" /></span>
          </h1>
          <div className="sub">Sessões dos protocolos na agenda da enfermagem. A baixa de cada sessão é no Controle de Sessões do MedX; o painel lê o andamento.</div>
        </div>
        <div className="acoes">
          {(
            [
              ["hoje", "Hoje"],
              ["tratamentos", "Tratamentos"],
              ["baixas", "Baixa por dose"],
              ["protocolos", "Protocolos"],
            ] as const
          ).map(([k, t]) => (
            <button key={k} className={`chip ${aba === k ? "ativo" : ""}`} onClick={() => setParams(k === "hoje" ? {} : { aba: k })}>
              {t}
            </button>
          ))}
          <Ajuda id="estoque.aplic.abas" />
        </div>
      </div>
      <div className="regra-sinal">
        <span>
          <b>Tratamentos</b> = itens de fatura dos protocolos cadastrados (sessões vendidas × realizadas no MedX). {d.leitura ? `Lido ${dataHora(d.leitura.em)} · ${d.leitura.resumo}.` : "Ainda não leu o MedX."}
        </span>
        {d.conectores.medx && (
          <>
            <button className="link" onClick={() => acao.mutate({ rota: "/api/aplicacoes/ler", ok: "Leitura do MedX pedida: atualiza em instantes." })}>
              ler agora
            </button>
            <Ajuda id="estoque.aplic.ler" />
          </>
        )}
      </div>
      {d.protocolos.length === 0 && (
        <div className="aviso info" style={{ marginBottom: 12 }}>
          Cadastre os protocolos e o intervalo de cada um (Dr. João, 10/12) na aba <button className="link" onClick={() => setParams({ aba: "protocolos" })}>Protocolos</button>.
        </div>
      )}
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}

      <div className="kpis" style={{ marginBottom: 14 }}>
        {KPIS_APLIC.map((k) => (
          <div
            key={k.id}
            className={`kpi ${k.destaque && r[k.id] ? "destaque" : ""} ${menu.aberto?.item === k.id ? "kpi-ativo" : ""}`}
            {...clicavel((el) => menu.abrir(el, k.id), `Abrir a lista: ${k.rotulo}`, menu.aberto?.item === k.id)}
          >
            <span>
              {k.rotulo} <Ajuda id={`estoque.aplic.kpi.${k.id}`} />
            </span>
            <b>{r[k.id]}</b>
          </div>
        ))}
      </div>
      {menu.aberto && <MenuAplic k={menu.aberto.item} ancora={menu.aberto.ancora} d={d} fechar={menu.fechar} ir={(aba, t) => setParams(t ? { aba, t } : aba === "hoje" ? {} : { aba })} />}

      {aba === "hoje" && <Hoje d={d} />}
      {aba === "tratamentos" && <Tratamentos d={d} pode={pode} acao={(rota, corpo, ok) => acao.mutate({ rota, corpo, ok })} />}
      {aba === "baixas" && <Baixas pode={pode} />}
      {aba === "protocolos" && <Protocolos d={d} pode={pode} />}
    </>
  );
}

// ───────────── Quadrados do topo: menu com a lista do que forma o número ─────────────

type KpiAplic = "hoje" | "atrasados" | "faltas" | "aProgramar" | "semBaixa" | "fim";
const KPIS_APLIC: { id: KpiAplic; rotulo: string; destaque?: boolean }[] = [
  { id: "hoje", rotulo: "sessões hoje" },
  { id: "atrasados", rotulo: "tratamentos atrasados", destaque: true },
  { id: "faltas", rotulo: "faltaram e não remarcaram", destaque: true },
  { id: "aProgramar", rotulo: "com sessões a programar" },
  { id: "semBaixa", rotulo: "sessões sem baixa no MedX", destaque: true },
  { id: "fim", rotulo: "fim de tratamento a avisar" },
];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function MenuAplic({ k, ancora, d, fechar, ir }: { k: KpiAplic; ancora: HTMLElement; d: Fila; fechar: () => void; ir: (aba: Aba, tratamentoId?: string) => void }) {
  const ajuda = `estoque.aplic.kpi.${k}` as const;
  if (k === "hoje") {
    const cols: Coluna<Fila["hoje"][number]>[] = [
      { t: "Hora", v: (h) => <b>{hora(h.inicio)}</b> },
      { t: "Paciente", v: (h) => <><b>{h.pacienteNome ?? "Paciente"}</b><div className="mudo" style={{ fontSize: 12 }}>{h.procedimento}{h.sessao && h.sessoes ? ` · sessão ${h.sessao} de ${h.sessoes}` : ""}</div></> },
      { t: "Situação", v: (h) => { const [rot, cor] = STATUS_HOJE[h.status] ?? ["Agendada", "p-amarelo"]; return <span className={`pilula ${cor}`}>{rot}</span>; } },
    ];
    return <MenuLista ancora={ancora} titulo="Sessões de hoje" sub="Sessões de protocolo na agenda de hoje." ajuda={ajuda} fechar={fechar} linhas={d.hoje} colunas={cols} chave={(h) => h.agendamentoMedxId} rotuloTotal={(n) => plural(n, "sessão", "sessões")} vazio="Nenhuma aplicação na agenda hoje." verTudo={{ rotulo: "Ver na aba Hoje", fazer: () => ir("hoje") }} />;
  }
  const filtros: Record<Exclude<KpiAplic, "hoje">, (t: Tratamento) => boolean> = {
    atrasados: (t) => t.atrasado,
    faltas: (t) => !!t.faltouEm,
    aProgramar: (t) => t.aProgramar > 0,
    semBaixa: (t) => t.semBaixa > 0,
    fim: (t) => t.fim && !t.fimAvisadoEm,
  };
  const titulos: Record<Exclude<KpiAplic, "hoje">, [string, string]> = {
    atrasados: ["Tratamentos atrasados", "Sem sessão marcada e já passou da data de voltar (última sessão + intervalo)."],
    faltas: ["Faltaram e não remarcaram", "Faltaram na última sessão marcada e não têm outra na agenda."],
    aProgramar: ["Com sessões a programar", "Sessões compradas que ainda não estão na agenda."],
    semBaixa: ["Sessões sem baixa no MedX", "O paciente veio, mas a sessão não foi baixada no Controle de Sessões do MedX."],
    fim: ["Fim de tratamento a avisar", "Na última sessão (ou quase) e ainda sem o aviso de fim de tratamento."],
  };
  const linhas = d.tratamentos.filter(filtros[k]);
  const situacao: Record<Exclude<KpiAplic, "hoje">, (t: Tratamento) => ReactNode> = {
    atrasados: (t) => (t.proximaEsperada ? `esperada ${dia(t.proximaEsperada)}` : "—"),
    faltas: (t) => <span className="pilula p-vermelho">Faltou {dia(t.faltouEm)}</span>,
    aProgramar: (t) => <span className="pilula p-amarelo">{t.aProgramar} a programar</span>,
    semBaixa: (t) => <span className="pilula p-laranja">{plural(t.semBaixa, "sessão", "sessões")} sem baixa</span>,
    fim: (t) => `${plural(t.restantes, "sessão restante", "sessões restantes")}`,
  };
  const cols: Coluna<Tratamento>[] = [
    { t: "Paciente", v: (t) => <><b>{t.pacienteNome ?? "—"}</b><div className="mudo" style={{ fontSize: 12 }}>{t.procedimento}</div></> },
    { t: "Sessões", num: true, v: (t) => `${t.feitas}/${t.sessoes}` },
    { t: "Última", v: (t) => dia(t.ultimaAplicacao) },
    { t: "Situação", v: situacao[k] },
  ];
  const [titulo, sub] = titulos[k];
  const total = k === "semBaixa" ? linhas.reduce((s, t) => s + t.semBaixa, 0) : undefined;
  return (
    <MenuLista
      ancora={ancora}
      titulo={titulo}
      sub={sub}
      ajuda={ajuda}
      fechar={fechar}
      linhas={linhas}
      colunas={cols}
      chave={(t) => t.id}
      total={total}
      rotuloTotal={(n) => (k === "semBaixa" ? `${plural(n, "sessão", "sessões")} em ${plural(linhas.length, "tratamento", "tratamentos")}` : plural(n, "tratamento", "tratamentos"))}
      abrir={(t) => {
        ir("tratamentos", t.id);
        rolarAte(`trat-${t.id}`);
      }}
      verTudo={{ rotulo: "Ver na aba Tratamentos", fazer: () => ir("tratamentos") }}
    />
  );
}

function Hoje({ d }: { d: Fila }) {
  return (
    <div className="cartao">
      <h3>
        Sessões de hoje <Ajuda id="estoque.aplic.hoje" />
      </h3>
      {d.hoje.length === 0 ? (
        <div className="vazio">Nenhuma aplicação na agenda hoje.</div>
      ) : (
        <ul className="lista-simples fila-tablet">
          {d.hoje.map((h) => {
            const [rot, cor] = STATUS_HOJE[h.status] ?? ["Agendada", "p-amarelo"];
            return (
              <li key={h.agendamentoMedxId}>
                <div style={{ display: "flex", gap: 14, alignItems: "center", minWidth: 0 }}>
                  <b style={{ fontSize: 20, fontFamily: "var(--fonte-titulo)" }}>{hora(h.inicio)}</b>
                  <div style={{ minWidth: 0 }}>
                    <b>{h.pacienteNome ?? "Paciente"}</b>
                    <div className="mudo" style={{ fontSize: 13 }}>
                      {h.procedimento}
                      {h.sessao && h.sessoes ? ` · sessão ${h.sessao} de ${h.sessoes}` : ""}
                    </div>
                    {h.semBaixa > 0 && <div className="texto-vermelho" style={{ fontSize: 12 }}>{h.semBaixa} sessão(ões) anterior(es) sem baixa no MedX</div>}
                  </div>
                </div>
                <span className={`pilula ${cor}`}>{rot}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mudo" style={{ fontSize: 12, marginTop: 10 }}>
        Depois de aplicar, dê a baixa no <b>Controle de Sessões do MedX</b> (lote, validade, local e biometria): é ela que conta a sessão e o estoque.
      </div>
    </div>
  );
}

function Tratamentos({ d, pode, acao }: { d: Fila; pode: (p: string) => boolean; acao: (rota: string, corpo: unknown, ok: string) => void }) {
  const [filtro, setFiltro] = useState<"acao" | "todos" | "fim">("acao");
  const [prog, setProg] = useState<Tratamento | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [remarcar, setRemarcar] = useState<AlvoRemarcar | null>(null);
  const navegar = useNavigate();
  // Vindo do menu de um quadrado (?t=id): mostra todos e abre a linha do tratamento.
  const [params] = useSearchParams();
  const alvo = params.get("t");
  useEffect(() => {
    if (alvo) {
      setFiltro("todos");
      setAberto(alvo);
    }
  }, [alvo]);
  const lista = d.tratamentos.filter((t) => (filtro === "todos" ? true : filtro === "fim" ? t.fim : t.atrasado || t.aProgramar > 0 || t.semBaixa > 0 || !!t.faltouEm || t.ambiguo));
  const avisoFalta = async (t: Tratamento) => {
    try {
      const r = await api<{ conversaId: string }>(`/api/aplicacoes/tratamentos/${t.id}/aviso-falta`, { corpo: {} });
      navegar(`/conversas?c=${r.conversaId}`);
    } catch (e) {
      alert((e as Error).message);
    }
  };
  return (
    <>
      {prog && <Programar t={prog} d={d} fechar={() => setProg(null)} feito={(ok) => { setProg(null); acao("/api/aplicacoes/ler", {}, ok); }} />}
      {remarcar && <Remarcar alvo={remarcar} fechar={() => setRemarcar(null)} feito={(ok) => { setRemarcar(null); acao("/api/aplicacoes/ler", {}, ok); }} />}
      <div className="cartao">
        <div className="barra-lote">
          <div style={{ display: "flex", gap: 6 }}>
            {(
              [
                ["acao", "Pedem ação"],
                ["fim", "Fim de tratamento"],
                ["todos", "Todos em andamento"],
              ] as const
            ).map(([k, t]) => (
              <button key={k} className={`chip ${filtro === k ? "ativo" : ""}`} onClick={() => setFiltro(k)}>
                {t}
              </button>
            ))}
            <Ajuda id="estoque.aplic.tratamentos.filtros" />
          </div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span className="mudo" style={{ fontSize: 12 }}>{d.resumo.emAndamento} tratamentos em andamento</span>
            <BotaoExcel
              titulo={`Tratamentos ${filtro === "acao" ? "que pedem ação" : filtro === "fim" ? "no fim" : "em andamento"}`}
              ajuda="estoque.aplic.tratamentos.excel"
              montar={() => ({
                colunas: [{ t: "Paciente" }, { t: "Vendido em" }, { t: "Última aplicação" }, { t: "Protocolo" }, { t: "Intervalo (dias)", num: true }, { t: "Sessões feitas", num: true }, { t: "Sessões no total", num: true }, { t: "Próxima" }, { t: "Na agenda", num: true }, { t: "Situação" }],
                linhas: lista.map((t) => [
                  t.pacienteNome ?? "—",
                  diaAno(t.data),
                  diaAno(t.ultimaAplicacao),
                  t.procedimento,
                  t.intervaloDias ?? null,
                  t.feitas,
                  t.sessoes,
                  t.proximaAgendada ? `${dia(t.proximaAgendada)} ${hora(t.proximaAgendada)}` : t.proximaEsperada ? `esperada ${dia(t.proximaEsperada)}` : "—",
                  t.programadas,
                  [
                    t.atrasado && "Atrasado",
                    t.aProgramar > 0 && `${t.aProgramar} a programar`,
                    t.semBaixa > 0 && `${t.semBaixa} sem baixa`,
                    t.fim && (t.fimAvisadoEm ? "fim avisado" : "fim do tratamento"),
                    t.faltouEm && `Faltou ${dia(t.faltouEm)}`,
                    t.ambiguo && "conferir divisão",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                ]),
              })}
            />
          </span>
        </div>
        {lista.length === 0 ? (
          <div className="vazio">Nada por aqui.</div>
        ) : (
          // Lista longa (pedido do diretor, 29/12): caixa com altura máxima, barra de rolagem e títulos das colunas fixos.
          <div className="rolagem rolagem-lista">
          <table className="tabela">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Protocolo</th>
                <th className="num">Sessões</th>
                <th>Próxima</th>
                <th>
                  Situação <Ajuda id="estoque.aplic.tratamentos.situacao" />
                </th>
                <th>
                  <Ajuda id="estoque.aplic.tratamentos.botoes" />
                </th>
              </tr>
            </thead>
            <tbody>
              {lista.map((t) => (
                <Fragment key={t.id}>
                <tr id={`trat-${t.id}`} onClick={() => setAberto(aberto === t.id ? null : t.id)} style={{ cursor: "pointer" }} className={aberto === t.id ? "selecionada" : ""}>
                  <td>
                    <b>{t.pacienteNome ?? "—"}</b>
                    <div className="mudo" style={{ fontSize: 12 }}>vendido {dia(t.data)}{t.ultimaAplicacao ? ` · última ${dia(t.ultimaAplicacao)}` : ""}</div>
                  </td>
                  <td style={{ fontSize: 13 }}>
                    {t.procedimento}
                    {t.intervaloDias && <div className="mudo" style={{ fontSize: 12 }}>a cada {t.intervaloDias} dias</div>}
                  </td>
                  <td className="num">
                    <b>
                      {t.feitas}/{t.sessoes}
                    </b>
                    <div className="barra-pct" style={{ marginTop: 4 }}>
                      <i style={{ width: `${Math.round((t.feitas / t.sessoes) * 100)}%` }} />
                    </div>
                  </td>
                  <td style={{ fontSize: 13 }}>
                    {t.proximaAgendada ? `${dia(t.proximaAgendada)} ${hora(t.proximaAgendada)}` : t.proximaEsperada ? `esperada ${dia(t.proximaEsperada)}` : "—"}
                    {t.programadas > 0 && <div className="mudo" style={{ fontSize: 12 }}>{t.programadas} na agenda</div>}
                  </td>
                  <td>
                    {t.atrasado && <span className="pilula p-vermelho">Atrasado</span>} {t.aProgramar > 0 && <span className="pilula p-amarelo">{t.aProgramar} a programar</span>}{" "}
                    {t.semBaixa > 0 && <span className="pilula p-laranja">{t.semBaixa} sem baixa</span>} {t.fim && <span className="pilula p-azul">{t.fimAvisadoEm ? "fim avisado" : "fim do tratamento"}</span>}{" "}
                    {t.faltouEm && <span className="pilula p-vermelho">Faltou {dia(t.faltouEm)}</span>}{" "}
                    {t.ambiguo && (
                      <span className="pilula p-cinza" title="O paciente tem mais de um protocolo que usa o mesmo tipo de agenda: as sessões foram divididas pelo tratamento mais antigo. Confira.">
                        conferir divisão
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="acoes-linha">
                      {t.faltouEm && pode("conversas:responder") && (
                        <button className="botao primario" onClick={(e) => { e.stopPropagation(); avisoFalta(t); }}>
                          Mensagem de falta
                        </button>
                      )}
                      {t.aProgramar > 0 && (
                        <button className={`botao ${t.faltouEm ? "" : "primario"}`} onClick={(e) => { e.stopPropagation(); setProg(t); }}>
                          Programar
                        </button>
                      )}
                      {t.fim && !t.fimAvisadoEm && pode("conversas:responder") && (
                        <button className="botao" onClick={() => confirm(`Enviar o aviso de fim de tratamento para ${t.pacienteNome}?`) && acao(`/api/aplicacoes/tratamentos/${t.id}/avisar-fim`, {}, "Aviso de fim de tratamento enviado.")}>
                          Avisar fim
                        </button>
                      )}
                      {t.conversaId && pode("conversas:ler") && (
                        <Link className="botao" to={`/conversas?c=${t.conversaId}`}>
                          Conversa
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
                {aberto === t.id && (
                  <tr>
                    <td colSpan={6}>
                      <div className="rotulo-pequeno">
                        Sessões marcadas <Ajuda id="estoque.aplic.sessoesMarcadas" />
                      </div>
                      {t.sessoesFuturas.length === 0 ? (
                        <div className="mudo">Nenhuma sessão marcada à frente.</div>
                      ) : (
                        <ul className="lista-simples">
                          {t.sessoesFuturas.map((f, k) => (
                            <li key={f.medxId ?? k}>
                              <span>
                                <b>{dia(f.inicio)}</b> às {hora(f.inicio)} · sessão {t.feitas + k + 1} de {t.sessoes}
                              </span>
                              {f.medxId != null && pode("agenda:gravar") && (
                                <button className="botao" onClick={() => setRemarcar({ agendamentoMedxId: f.medxId!, profissionalId: f.profissionalId, nome: t.pacienteNome ?? "Paciente", inicio: f.inicio, conversaId: t.conversaId })}>
                                  Remarcar
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </>
  );
}

function Programar({ t, d, fechar, feito }: { t: Tratamento; d: Fila; fechar: () => void; feito: (ok: string) => void }) {
  const [data, setData] = useState(t.proximaEsperada && new Date(t.proximaEsperada) > new Date() ? new Date(new Date(t.proximaEsperada).getTime() - 3 * 3600_000).toISOString().slice(0, 10) : amanhaIso());
  const [horaIni, setHora] = useState("09:00");
  const [qtd, setQtd] = useState(t.aProgramar);
  const [intervalo, setIntervalo] = useState(t.intervaloDias ?? 7);
  const [prof, setProf] = useState<number | null>(d.regra.profissionalId);
  const [erro, setErro] = useState<string | null>(null);
  const cat = useQuery({ queryKey: ["aplic-procs"], queryFn: () => api<{ profissionais: { id: number; nome: string }[] }>("/api/aplicacoes/procedimentos"), enabled: d.conectores.medx });
  type Sug = { numero: number; desejado: string; pulouDias: number; situacao: "livre" | "ocupado" | "sem_conferencia"; sugerido: string | null };
  const [sug, setSug] = useState<Sug[] | null>(null);
  const [usarPedido, setUsarPedido] = useState<Record<number, boolean>>({});
  const primeira = `${data}T${horaIni}:00-03:00`;
  const conferir = useMutation({
    mutationFn: () => api<{ sessoes: Sug[] }>(`/api/aplicacoes/tratamentos/${t.id}/sugerir`, { corpo: { primeira, profissionalId: prof, quantidade: qtd, intervaloDias: intervalo } }),
    onSuccess: (r) => {
      setSug(r.sessoes);
      setUsarPedido({});
      setErro(null);
    },
    onError: (e) => setErro((e as Error).message),
  });
  const escolhida = (x: Sug) => (x.situacao === "ocupado" && !usarPedido[x.numero] && x.sugerido ? x.sugerido : x.desejado);
  const semHorario = sug?.some((x) => x.situacao === "ocupado" && !x.sugerido && !usarPedido[x.numero]);
  const ir = useMutation({
    mutationFn: () =>
      api<{ criadas: unknown[] }>(`/api/aplicacoes/tratamentos/${t.id}/programar`, {
        corpo: { primeira, profissionalId: prof, quantidade: qtd, intervaloDias: intervalo, datas: sug ? sug.map(escolhida) : null },
      }),
    onSuccess: (r) => feito(`${r.criadas.length} sessões de ${t.pacienteNome} programadas na agenda do MedX.`),
    onError: (e) => setErro((e as Error).message),
  });
  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <h2>
        Programar sessões · {t.pacienteNome}
        <Ajuda id="estoque.aplic.programar" />
        <button className="botao" style={{ marginLeft: "auto" }} onClick={fechar} aria-label="Fechar">
          ✕
        </button>
      </h2>
      <div className="mudo" style={{ marginBottom: 8 }}>
        {t.procedimento} · {t.feitas} de {t.sessoes} feitas{t.semBaixa ? ` (${t.semBaixa} sem baixa no MedX)` : ""} · {t.programadas} já na agenda
      </div>
      {d.modos.medxEscrita !== "liberado" && <div className="aviso atencao" style={{ marginBottom: 8 }}>Gravação no MedX: <b>{d.modos.medxEscrita}</b>. Fora dos pacientes de teste a programação fica bloqueada.</div>}
      <div className="form-conta form-programar">
        <div className="campo">
          <label htmlFor="pg-prof">
            Agenda da enfermagem <Ajuda id="estoque.aplic.programar.agenda" />
          </label>
          <select id="pg-prof" value={prof ?? ""} onChange={(e) => setProf(e.target.value ? Number(e.target.value) : null)}>
            <option value="">— escolha —</option>
            {cat.data?.profissionais.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="pg-data">1ª sessão</label>
          <input id="pg-data" type="date" value={data} onChange={(e) => { setData(e.target.value); setSug(null); }} />
        </div>
        <div className="campo">
          <label htmlFor="pg-hora">Horário</label>
          <input id="pg-hora" type="time" value={horaIni} onChange={(e) => { setHora(e.target.value); setSug(null); }} />
        </div>
        <div className="campo">
          <label htmlFor="pg-int">
            Intervalo (dias) <Ajuda id="estoque.aplic.programar.intervalo" />
          </label>
          <input id="pg-int" type="number" min={1} max={180} value={intervalo} onChange={(e) => { setIntervalo(Number(e.target.value) || 1); setSug(null); }} />
        </div>
        <div className="campo">
          <label htmlFor="pg-qtd">
            Sessões <Ajuda id="estoque.aplic.programar.qtd" />
          </label>
          <input id="pg-qtd" type="number" min={1} max={t.aProgramar} value={qtd} onChange={(e) => { setQtd(Math.min(t.aProgramar, Math.max(1, Number(e.target.value) || 1))); setSug(null); }} />
        </div>
      </div>
      <div className="acoes-linha" style={{ margin: "6px 0 10px" }}>
        <button className="botao" disabled={!prof || conferir.isPending} onClick={() => conferir.mutate()}>
          {conferir.isPending ? "Conferindo na agenda…" : sug ? "Conferir de novo" : "Conferir na agenda"}
        </button>
        <Ajuda id="estoque.aplic.programar.conferir" />
        <span className="mudo" style={{ fontSize: 12 }}>Pula fim de semana e feriados (Regras) e confere o horário livre na agenda da enfermagem.</span>
      </div>
      {sug && (
        <ul className="lista-simples" style={{ marginBottom: 10 }}>
          {sug.map((x) => {
            const fmt = (iso: string) => `${new Date(iso).toLocaleDateString("pt-BR", { ...fuso, weekday: "short", day: "2-digit", month: "2-digit" })} ${hora(iso)}`;
            return (
              <li key={x.numero}>
                <span>
                  <b>Sessão {x.numero}</b> · {fmt(escolhida(x))}
                  {x.pulouDias > 0 && <span className="mudo" style={{ fontSize: 12 }}> · adiada {x.pulouDias} dia(s) por folga</span>}
                  {x.situacao === "ocupado" && (
                    <span className="mudo" style={{ fontSize: 12 }}>
                      {" "}
                      · {fmt(x.desejado)} ocupado{x.sugerido ? "" : ", sem horário livre na semana"}
                    </span>
                  )}
                </span>
                <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span className={`pilula ${x.situacao === "livre" ? "p-verde" : x.situacao === "ocupado" ? "p-laranja" : "p-cinza"}`}>
                    {x.situacao === "livre" ? "livre" : x.situacao === "ocupado" ? (usarPedido[x.numero] ? "encaixe" : "horário sugerido") : "sem conferência"}
                  </span>
                  {x.situacao === "ocupado" && (
                    <label style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}>
                      <input type="checkbox" checked={!!usarPedido[x.numero]} onChange={(e) => setUsarPedido({ ...usarPedido, [x.numero]: e.target.checked })} /> manter como encaixe
                    </label>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {erro && <div className="aviso erro" style={{ marginBottom: 8 }}>{erro}</div>}
      <button className="botao primario" disabled={!prof || ir.isPending || !sug || !!semHorario} title={!sug ? "Confira na agenda antes" : ""} onClick={() => ir.mutate()}>
        {ir.isPending ? "Gravando no MedX…" : `Criar ${qtd} sessões no MedX`}
      </button>
      <Ajuda id="estoque.aplic.programar.criar" />
    </div>
  );
}

function Protocolos({ d, pode }: { d: Fila; pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const editar = pode("regras:editar");
  const cat = useQuery({ queryKey: ["aplic-procs"], queryFn: () => api<{ procedimentos: { id: number; nome: string; sessoes: number | null; sugestao: { sessoes: number; intervaloDias: number; duracaoMinutos: number; tipoAgenda: string | null } | null }[]; profissionais: { id: number; nome: string }[]; tipos: string[] }>("/api/aplicacoes/procedimentos"), enabled: d.conectores.medx && editar });
  // Cadastro em lote: as sugestões dos procedimentos que ainda não são protocolo, para revisar e salvar de uma vez.
  type Linha = { marcado: boolean; procedimentoId: number; nome: string; sessoes: string; intervalo: string; duracao: string; tipo: string };
  const [lote, setLote] = useState<Linha[] | null>(null);
  const sugeridos = (cat.data?.procedimentos ?? []).filter((p) => p.sugestao && !d.protocolos.some((x) => x.procedimentoId === p.id));
  const abrirLote = () =>
    setLote(
      sugeridos.map((p) => ({
        marcado: true,
        procedimentoId: p.id,
        nome: p.nome,
        sessoes: String(p.sugestao!.sessoes),
        intervalo: String(p.sugestao!.intervaloDias),
        duracao: String(p.sugestao!.duracaoMinutos),
        tipo: p.sugestao!.tipoAgenda && cat.data?.tipos.includes(p.sugestao!.tipoAgenda) ? p.sugestao!.tipoAgenda : "",
      })),
    );
  const mudarLinha = (i: number, m: Partial<Linha>) => setLote((l) => l && l.map((x, j) => (j === i ? { ...x, ...m } : x)));
  const salvarLote = useMutation({
    mutationFn: (linhas: Linha[]) =>
      api<{ salvos: number }>("/api/aplicacoes/protocolos/lote", {
        corpo: {
          protocolos: linhas.map((l) => ({
            procedimentoId: l.procedimentoId,
            nome: l.nome,
            sessoesPadrao: Number(l.sessoes) || null,
            intervaloDias: Number(l.intervalo) || 7,
            duracaoMinutos: Number(l.duracao) || 30,
            ativo: true,
            tiposAgenda: l.tipo ? [l.tipo] : [],
          })),
        },
      }),
    onSuccess: () => {
      setErro(null);
      setLote(null);
      qc.invalidateQueries({ queryKey: ["aplicacoes"] });
    },
    onError: (e) => setErro((e as Error).message),
  });
  const marcados = lote?.filter((l) => l.marcado) ?? [];
  const [novo, setNovo] = useState({ procedimentoId: "", sessoes: "", intervalo: "7", duracao: "30" });
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useMutation({
    mutationFn: (p: { procedimentoId: number; nome: string; sessoesPadrao: number | null; intervaloDias: number; duracaoMinutos: number; ativo: boolean; tiposAgenda?: string[] }) => api("/api/aplicacoes/protocolos", { corpo: p }),
    onSuccess: () => {
      setErro(null);
      setNovo({ procedimentoId: "", sessoes: "", intervalo: "7", duracao: "30" });
      qc.invalidateQueries({ queryKey: ["aplicacoes"] });
    },
    onError: (e) => setErro((e as Error).message),
  });
  const proc = cat.data?.procedimentos.find((p) => String(p.id) === novo.procedimentoId);
  return (
    <div className="cartao">
      <h3>
        Protocolos de aplicação <Ajuda id="estoque.aplic.protocolos" />
      </h3>
      <div className="mudo" style={{ fontSize: 13, marginBottom: 10 }}>
        Quais procedimentos do MedX são protocolo, quantas sessões e o intervalo entre elas (definido pelo Dr. João). Hoje o MedX registra 1 sessão por protocolo e não liga o procedimento ao agendamento: o número de sessões daqui vale quando for maior, e os <b>tipos da agenda</b> (ex.: Soroterapia, Injetável) dizem quais agendamentos são sessão do protocolo.
      </div>
      {erro && <div className="aviso erro" style={{ marginBottom: 8 }}>{erro}</div>}
      {editar && d.conectores.medx && (
        <div className="form-conta form-protocolo" style={{ alignItems: "end", marginBottom: 12 }}>
          <div className="campo">
            <label htmlFor="pt-proc">
              Procedimento do MedX <Ajuda id="estoque.aplic.protocolos.procedimento" />
            </label>
            <select
              id="pt-proc"
              value={novo.procedimentoId}
              onChange={(e) => {
                // Preenche com a sugestão do levantamento (intervalos citados pela clínica); a equipe ajusta.
                const sug = cat.data?.procedimentos.find((p) => String(p.id) === e.target.value)?.sugestao;
                setNovo(sug ? { procedimentoId: e.target.value, sessoes: String(sug.sessoes), intervalo: String(sug.intervaloDias), duracao: String(sug.duracaoMinutos) } : { ...novo, procedimentoId: e.target.value });
              }}
            >
              <option value="">— escolha —</option>
              {cat.data?.procedimentos
                .filter((p) => !d.protocolos.some((x) => x.procedimentoId === p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="pt-ses">
              Sessões <Ajuda id="estoque.aplic.protocolos.sessoes" />
            </label>
            <input id="pt-ses" type="number" min={1} value={novo.sessoes} placeholder={proc?.sessoes ? String(proc.sessoes) : ""} onChange={(e) => setNovo({ ...novo, sessoes: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="pt-int">
              Intervalo (dias) <Ajuda id="estoque.aplic.protocolos.intervalo" />
            </label>
            <input id="pt-int" type="number" min={1} value={novo.intervalo} onChange={(e) => setNovo({ ...novo, intervalo: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="pt-dur">
              Duração (min) <Ajuda id="estoque.aplic.protocolos.duracao" />
            </label>
            <input id="pt-dur" type="number" min={5} value={novo.duracao} onChange={(e) => setNovo({ ...novo, duracao: e.target.value })} />
          </div>
          <button
            className="botao primario"
            disabled={!proc || salvar.isPending}
            onClick={() =>
              proc && salvar.mutate({ procedimentoId: proc.id, nome: proc.nome, sessoesPadrao: novo.sessoes ? Number(novo.sessoes) : null, intervaloDias: Number(novo.intervalo) || 7, duracaoMinutos: Number(novo.duracao) || 30, ativo: true })
            }
          >
            Incluir
          </button>
        </div>
      )}
      {editar && d.conectores.medx && !lote && sugeridos.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12, fontSize: 13 }}>
          <span className="mudo">
            {sugeridos.length} {sugeridos.length === 1 ? "procedimento do MedX tem" : "procedimentos do MedX têm"} sugestão de protocolo.
          </span>
          <button className="botao" onClick={abrirLote}>
            Cadastrar sugeridos
          </button>
          <Ajuda id="estoque.aplic.protocolos.lote" />
        </div>
      )}
      {lote && (
        <div className="cartao" style={{ marginBottom: 12 }}>
          <h3>
            Cadastrar os protocolos sugeridos <Ajuda id="estoque.aplic.protocolos.lote.lista" />
          </h3>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 10 }}>
            Confira cada linha com o Dr. João. Desmarque o que não é protocolo e ajuste os números antes de salvar.
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="tabela">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Marcar ou desmarcar todos"
                      checked={marcados.length === lote.length}
                      onChange={(e) => setLote(lote.map((l) => ({ ...l, marcado: e.target.checked })))}
                    />
                  </th>
                  <th>Procedimento do MedX</th>
                  <th className="num">Sessões</th>
                  <th className="num">Intervalo (dias)</th>
                  <th className="num">Duração (min)</th>
                  <th>Tipo da agenda</th>
                </tr>
              </thead>
              <tbody>
                {lote.map((l, i) => (
                  <tr key={l.procedimentoId} style={{ opacity: l.marcado ? 1 : 0.55 }}>
                    <td>
                      <input type="checkbox" aria-label={`Cadastrar ${l.nome}`} checked={l.marcado} onChange={(e) => mudarLinha(i, { marcado: e.target.checked })} />
                    </td>
                    <td>{l.nome}</td>
                    <td className="num">
                      <input aria-label={`Sessões de ${l.nome}`} type="number" min={1} value={l.sessoes} style={{ width: 64, textAlign: "right" }} onChange={(e) => mudarLinha(i, { sessoes: e.target.value })} />
                    </td>
                    <td className="num">
                      <input aria-label={`Intervalo de ${l.nome}`} type="number" min={1} value={l.intervalo} style={{ width: 64, textAlign: "right" }} onChange={(e) => mudarLinha(i, { intervalo: e.target.value })} />
                    </td>
                    <td className="num">
                      <input aria-label={`Duração de ${l.nome}`} type="number" min={5} value={l.duracao} style={{ width: 64, textAlign: "right" }} onChange={(e) => mudarLinha(i, { duracao: e.target.value })} />
                    </td>
                    <td>
                      <select aria-label={`Tipo da agenda de ${l.nome}`} value={l.tipo} style={{ width: "auto" }} onChange={(e) => mudarLinha(i, { tipo: e.target.value })}>
                        <option value="">— nenhum —</option>
                        {cat.data?.tipos.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button className="botao primario" disabled={!marcados.length || salvarLote.isPending} onClick={() => salvarLote.mutate(marcados)}>
              {salvarLote.isPending ? "Salvando…" : `Salvar ${marcados.length} ${marcados.length === 1 ? "protocolo" : "protocolos"}`}
            </button>
            <button className="botao" onClick={() => setLote(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {d.protocolos.length === 0 ? (
        <div className="vazio">Nenhum protocolo cadastrado.</div>
      ) : (
        <table className="tabela">
          <thead>
            <tr>
              <th>Protocolo</th>
              <th className="num">Sessões</th>
              <th className="num">Intervalo</th>
              <th className="num">Duração</th>
              <th>
                Tipos da agenda <Ajuda id="estoque.aplic.protocolos.tipos" />
              </th>
              <th>{editar && <Ajuda id="estoque.aplic.protocolos.ativar" />}</th>
            </tr>
          </thead>
          <tbody>
            {d.protocolos.map((p) => (
              <tr key={p.procedimentoId} style={{ opacity: p.ativo ? 1 : 0.55 }}>
                <td>
                  <b>{p.nome}</b>
                </td>
                <td className="num">{p.sessoesPadrao ?? "do MedX"}</td>
                <td className="num">
                  {editar ? (
                    <input
                      aria-label={`Intervalo de ${p.nome}`}
                      type="number"
                      min={1}
                      defaultValue={p.intervaloDias}
                      style={{ width: 70, textAlign: "right" }}
                      onBlur={(e) => Number(e.target.value) !== p.intervaloDias && salvar.mutate({ ...p, intervaloDias: Number(e.target.value) || p.intervaloDias })}
                    />
                  ) : (
                    `${p.intervaloDias} dias`
                  )}
                </td>
                <td className="num">{p.duracaoMinutos} min</td>
                <td style={{ fontSize: 12 }}>
                  {p.tiposAgenda.map((t) => (
                    <span key={t} className="pilula p-cinza" style={{ marginRight: 4 }}>
                      {t}
                      {editar && (
                        <button className="link" aria-label={`Tirar o tipo ${t}`} style={{ marginLeft: 4 }} onClick={() => salvar.mutate({ ...p, tiposAgenda: p.tiposAgenda.filter((x) => x !== t) })}>
                          ✕
                        </button>
                      )}
                    </span>
                  ))}
                  {editar && cat.data && (
                    <select
                      aria-label={`Tipo de agenda de ${p.nome}`}
                      value=""
                      style={{ width: "auto", padding: "2px 6px", fontSize: 12 }}
                      onChange={(e) => e.target.value && salvar.mutate({ ...p, tiposAgenda: [...p.tiposAgenda, e.target.value] })}
                    >
                      <option value="">+ tipo da agenda</option>
                      {cat.data.tipos.filter((t) => !p.tiposAgenda.includes(t)).map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  )}
                  {!editar && p.tiposAgenda.length === 0 && <span className="mudo">—</span>}
                </td>
                <td>
                  {editar && (
                    <button className="link" onClick={() => salvar.mutate({ ...p, ativo: !p.ativo })}>
                      {p.ativo ? "desativar" : "ativar"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {d.protocolos.length > 0 && (
              <tr>
                <td colSpan={6}>
                  <Insumos protocolos={d.protocolos} editar={editar} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ───────────── E4 · baixa por dose ─────────────

interface ItemBaixa {
  itemId: number;
  nome: string;
  quantidade: number;
  lote: string | null;
  validade: string | null;
}
interface Baixas {
  regra: { baixaPeloPainel: boolean; dias: number };
  insumos: { id: string; procedimentoId: number; itemId: number; nome: string; quantidade: number }[];
  pendentes: { id: string; agendamentoMedxId: number; pacienteNome: string | null; procedimentoId: number; inicio: string; situacao: string; erro: string | null; sugestao: ItemBaixa[] }[];
  recentes: { id: string; pacienteNome: string | null; inicio: string; situacao: string; registradaEm: string | null }[];
  divergencias: { itemId: number; nome: string; esperado: number; observado: number | null; diasComLeitura: number; diferenca: number | null; situacao: "ok" | "sem_baixa" | "saida_a_mais" | "sem_historico" }[];
  modos: { medxEscrita: string };
}
const DIV: Record<Baixas["divergencias"][number]["situacao"], [string, string]> = {
  ok: ["Bate", "p-verde"],
  sem_baixa: ["Faltou baixa no MedX", "p-vermelho"],
  saida_a_mais: ["Saiu mais que o previsto", "p-laranja"],
  sem_historico: ["Aguardando 7 dias de leitura", "p-cinza"],
};
const FEITO: Record<string, string> = { baixada: "baixada pelo painel", no_medx: "baixada no MedX", nao_usou: "não usou insumo" };

function Baixas({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [edit, setEdit] = useState<Record<string, ItemBaixa[]>>({});
  const q = useQuery({ queryKey: ["baixas"], queryFn: () => api<Baixas>("/api/aplicacoes/baixas"), refetchInterval: 60_000 });
  const reg = useMutation({
    mutationFn: ({ id, acao, itens }: { id: string; acao: "gravar" | "no_medx" | "nao_usou"; itens: ItemBaixa[] | null }) => api(`/api/aplicacoes/baixas/${id}`, { corpo: { acao, itens } }),
    onSuccess: (_r, v) => {
      setMsg({ tipo: "ok", texto: v.acao === "gravar" ? "Saída gravada no estoque do MedX." : "Registrado." });
      qc.invalidateQueries({ queryKey: ["baixas"] });
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const d = q.data;
  return (
    <>
      <div className={`aviso ${d.regra.baixaPeloPainel ? "info" : "atencao"}`} style={{ marginBottom: 12 }}>
        {d.regra.baixaPeloPainel ? (
          <>
            <b>Baixa pelo painel ligada (D8):</b> a saída dos insumos de cada sessão é gravada no estoque do MedX, com o lote que vence primeiro. Gravação no MedX: <b>{d.modos.medxEscrita}</b>.
          </>
        ) : (
          <>
            <b>Baixa no MedX (D8 ainda não decidida):</b> a enfermagem baixa os insumos no MedX e marca aqui; o painel confere pela queda do saldo. Para o painel gravar a saída, ligue a regra {pode("regras:ler") ? <Link to="/regras">estoque.baixa_pelo_painel</Link> : <b>estoque.baixa_pelo_painel</b>} — só se a baixa
            da sessão no MedX não tirar os insumos do estoque (evita baixa dupla).
          </>
        )}{" "}
        <Ajuda id="estoque.aplic.baixas.regra" />
      </div>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      {d.insumos.length === 0 && <div className="aviso info" style={{ marginBottom: 12 }}>Cadastre os insumos (dose) de cada protocolo na aba Protocolos.</div>}

      <div className="g-larga">
        <div className="cartao">
          <h3>
            Sessões aplicadas aguardando baixa <Ajuda id="estoque.aplic.baixas.pendentes" />
          </h3>
          {d.pendentes.length === 0 ? (
            <div className="vazio">Nenhuma sessão pendente.</div>
          ) : (
            <ul className="lista-simples fila-tablet">
              {d.pendentes.map((b) => {
                const itens = edit[b.id] ?? b.sugestao;
                const mudar = (k: number, campo: keyof ItemBaixa, v: string) =>
                  setEdit({ ...edit, [b.id]: itens.map((x, j) => (j === k ? { ...x, [campo]: campo === "quantidade" ? Number(v.replace(",", ".")) || 0 : v || null } : x)) });
                return (
                  <li key={b.id} style={{ display: "block" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <div>
                        <b>{b.pacienteNome ?? "Paciente"}</b>
                        <div className="mudo" style={{ fontSize: 12 }}>
                          {dataHora(b.inicio)} · {d.insumos.find((i) => i.procedimentoId === b.procedimentoId) ? "" : "sem insumos cadastrados"}
                        </div>
                      </div>
                      {b.situacao !== "pendente" && <span className="pilula p-vermelho">{b.situacao === "bloqueada" ? "travada" : "falhou"}</span>}
                    </div>
                    {b.erro && <div className="texto-vermelho" style={{ fontSize: 12 }}>{b.erro}</div>}
                    <table className="tabela" style={{ marginTop: 4 }}>
                      <tbody>
                        {itens.map((i, k) => (
                          <tr key={i.itemId}>
                            <td style={{ fontSize: 13 }}>{i.nome}</td>
                            <td className="num">
                              <input aria-label={`Quantidade de ${i.nome}`} style={{ width: 70, textAlign: "right" }} value={String(i.quantidade)} onChange={(e) => mudar(k, "quantidade", e.target.value)} />
                            </td>
                            <td>
                              <input aria-label={`Lote de ${i.nome}`} placeholder="lote" style={{ width: 110 }} value={i.lote ?? ""} onChange={(e) => mudar(k, "lote", e.target.value)} />
                            </td>
                            <td>
                              <input aria-label={`Validade de ${i.nome}`} placeholder="validade" style={{ width: 90 }} value={i.validade ?? ""} onChange={(e) => mudar(k, "validade", e.target.value)} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="acoes-linha" style={{ marginTop: 6 }}>
                      {d.regra.baixaPeloPainel && (
                        <button className="botao primario" disabled={reg.isPending} onClick={() => reg.mutate({ id: b.id, acao: "gravar", itens })}>
                          Dar baixa no MedX
                        </button>
                      )}
                      <button className={`botao ${d.regra.baixaPeloPainel ? "" : "primario"}`} onClick={() => reg.mutate({ id: b.id, acao: "no_medx", itens })}>
                        Já baixei no MedX
                      </button>
                      <button className="botao" onClick={() => confirm("Marcar que essa sessão não usou insumo?") && reg.mutate({ id: b.id, acao: "nao_usou", itens: null })}>
                        Não usou
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {d.recentes.length > 0 && (
            <>
              <div className="rotulo-pequeno" style={{ marginTop: 12 }}>
                Resolvidas <Ajuda id="estoque.aplic.baixas.resolvidas" />
              </div>
              <ul className="lista-simples">
                {d.recentes.slice(0, 10).map((r) => (
                  <li key={r.id}>
                    <span>
                      <b>{r.pacienteNome}</b> <span className="mudo" style={{ fontSize: 12 }}>{dataHora(r.inicio)}</span>
                    </span>
                    <span className="mudo" style={{ fontSize: 12 }}>{FEITO[r.situacao] ?? r.situacao}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="cartao">
          <h3>
            Divergência de saldo ({d.regra.dias} dias) <Ajuda id="estoque.aplic.baixas.divergencia" />
          </h3>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
            Esperado = sessões aplicadas × dose do protocolo. No MedX = queda do saldo lida pelo painel.
          </div>
          {d.divergencias.length === 0 ? (
            <div className="mudo">Sem insumos cadastrados.</div>
          ) : (
            <ul className="lista-simples">
              {d.divergencias.map((v) => (
                <li key={v.itemId} style={{ display: "block" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <b style={{ fontSize: 13 }}>{v.nome}</b>
                    <span className={`pilula ${DIV[v.situacao][1]}`}>{DIV[v.situacao][0]}</span>
                  </div>
                  <div className="mudo" style={{ fontSize: 12 }}>
                    esperado {v.esperado.toLocaleString("pt-BR")} · no MedX {v.observado == null ? "—" : v.observado.toLocaleString("pt-BR")}
                    {v.diferenca != null && v.diferenca !== 0 ? ` · diferença ${v.diferenca > 0 ? "+" : ""}${v.diferenca.toLocaleString("pt-BR")}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

/** Dose de cada protocolo: itens do estoque gastos por sessão. */
function Insumos({ protocolos, editar }: { protocolos: Protocolo[]; editar: boolean }) {
  const qc = useQueryClient();
  const b = useQuery({ queryKey: ["baixas"], queryFn: () => api<Baixas>("/api/aplicacoes/baixas") });
  const est = useQuery({ queryKey: ["estoque"], queryFn: () => api<{ itens: { itemId: number; nome: string; apresentacao: string | null }[] }>("/api/estoque"), enabled: editar });
  const [novo, setNovo] = useState<Record<number, { itemId: string; qtd: string }>>({});
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useMutation({
    mutationFn: (x: { procedimentoId: number; itemId: number; quantidade: number }) => api("/api/aplicacoes/insumos", { corpo: x }),
    onSuccess: () => {
      setErro(null);
      setNovo({});
      qc.invalidateQueries({ queryKey: ["baixas"] });
    },
    onError: (e) => setErro((e as Error).message),
  });
  return (
    <div>
      <div className="rotulo-pequeno">
        Dose por sessão (insumos do estoque) <Ajuda id="estoque.aplic.dose" />
      </div>
      {erro && <div className="aviso erro">{erro}</div>}
      {protocolos.filter((p) => p.ativo).map((p) => {
        const ins = b.data?.insumos.filter((i) => i.procedimentoId === p.procedimentoId) ?? [];
        const n = novo[p.procedimentoId] ?? { itemId: "", qtd: "1" };
        return (
          <div key={p.procedimentoId} style={{ marginBottom: 8 }}>
            <b style={{ fontSize: 13 }}>{p.nome}:</b>{" "}
            {ins.length === 0 ? <span className="mudo" style={{ fontSize: 13 }}>nenhum insumo</span> : null}
            {ins.map((i) => (
              <span key={i.id} className="pilula p-cinza" style={{ marginRight: 4 }}>
                {i.quantidade.toLocaleString("pt-BR")} × {i.nome}
                {editar && (
                  <button className="link" aria-label={`Tirar ${i.nome}`} style={{ marginLeft: 4 }} onClick={() => salvar.mutate({ procedimentoId: p.procedimentoId, itemId: i.itemId, quantidade: 0 })}>
                    ✕
                  </button>
                )}
              </span>
            ))}
            {editar && (
              <span style={{ display: "inline-flex", gap: 4, marginLeft: 6 }}>
                <select aria-label={`Insumo de ${p.nome}`} value={n.itemId} onChange={(e) => setNovo({ ...novo, [p.procedimentoId]: { ...n, itemId: e.target.value } })} style={{ maxWidth: 220 }}>
                  <option value="">+ item do estoque…</option>
                  {est.data?.itens.map((i) => (
                    <option key={i.itemId} value={i.itemId}>
                      {i.nome}
                    </option>
                  ))}
                </select>
                <input aria-label="Quantidade por sessão" style={{ width: 60 }} value={n.qtd} onChange={(e) => setNovo({ ...novo, [p.procedimentoId]: { ...n, qtd: e.target.value } })} />
                <button className="botao" disabled={!n.itemId} onClick={() => salvar.mutate({ procedimentoId: p.procedimentoId, itemId: Number(n.itemId), quantidade: Number(n.qtd.replace(",", ".")) || 0 })}>
                  Incluir
                </button>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
