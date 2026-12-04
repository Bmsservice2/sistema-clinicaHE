import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, dataHora } from "../api";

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
}
interface Protocolo {
  procedimentoId: number;
  nome: string;
  sessoesPadrao: number | null;
  intervaloDias: number;
  duracaoMinutos: number;
  ativo: boolean;
}
interface Fila {
  regra: { profissionalId: number | null; avisoFim: number };
  leitura: { em: string; resumo: string } | null;
  protocolos: Protocolo[];
  hoje: { agendamentoMedxId: number; inicio: string; pacienteNome: string | null; procedimento: string; status: number; statusNome: string | null; sessao: number | null; sessoes: number | null; semBaixa: number }[];
  resumo: { hoje: number; atrasados: number; aProgramar: number; semBaixa: number; fim: number; emAndamento: number };
  tratamentos: Tratamento[];
  conectores: { medx: boolean };
  modos: { medxEscrita: string };
}

const fuso = { timeZone: "America/Sao_Paulo" } as const;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit" });
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit" }) : "—");
const amanhaIso = () => new Date(Date.now() - 3 * 3600_000 + 86400_000).toISOString().slice(0, 10);
const STATUS_HOJE: Record<number, [string, string]> = { 2: ["Chegou", "p-azul"], 10: ["Em aplicação", "p-azul"], 11: ["Aplicada", "p-verde"], 3: ["Faltou", "p-vermelho"] };

type Aba = "hoje" | "tratamentos" | "protocolos";

export function Aplicacoes({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba | null) ?? "hoje";
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const q = useQuery({ queryKey: ["aplicacoes"], queryFn: () => api<Fila>("/api/aplicacoes"), refetchInterval: 60_000 });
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
          <h1>S8 · Aplicações</h1>
          <div className="sub">Sessões dos protocolos na agenda da enfermagem. A baixa de cada sessão é no Controle de Sessões do MedX; o painel lê o andamento.</div>
        </div>
        <div className="acoes">
          {(
            [
              ["hoje", "Hoje"],
              ["tratamentos", "Tratamentos"],
              ["protocolos", "Protocolos"],
            ] as const
          ).map(([k, t]) => (
            <button key={k} className={`chip ${aba === k ? "ativo" : ""}`} onClick={() => setParams(k === "hoje" ? {} : { aba: k })}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="regra-sinal">
        <span>
          <b>Tratamentos</b> = itens de fatura dos protocolos cadastrados (sessões vendidas × realizadas no MedX). {d.leitura ? `Lido ${dataHora(d.leitura.em)} · ${d.leitura.resumo}.` : "Ainda não leu o MedX."}
        </span>
        {d.conectores.medx && (
          <button className="link" onClick={() => acao.mutate({ rota: "/api/aplicacoes/ler", ok: "Leitura do MedX pedida: atualiza em instantes." })}>
            ler agora
          </button>
        )}
      </div>
      {d.protocolos.length === 0 && (
        <div className="aviso info" style={{ marginBottom: 12 }}>
          Cadastre os protocolos e o intervalo de cada um (Dr. João, 10/12) na aba <button className="link" onClick={() => setParams({ aba: "protocolos" })}>Protocolos</button>.
        </div>
      )}
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}

      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <span>sessões hoje</span>
          <b>{r.hoje}</b>
        </div>
        <div className={`kpi ${r.atrasados ? "destaque" : ""}`}>
          <span>tratamentos atrasados</span>
          <b>{r.atrasados}</b>
        </div>
        <div className="kpi">
          <span>com sessões a programar</span>
          <b>{r.aProgramar}</b>
        </div>
        <div className={`kpi ${r.semBaixa ? "destaque" : ""}`}>
          <span>sessões sem baixa no MedX</span>
          <b>{r.semBaixa}</b>
        </div>
        <div className="kpi">
          <span>fim de tratamento a avisar</span>
          <b>{r.fim}</b>
        </div>
      </div>

      {aba === "hoje" && <Hoje d={d} />}
      {aba === "tratamentos" && <Tratamentos d={d} pode={pode} acao={(rota, corpo, ok) => acao.mutate({ rota, corpo, ok })} />}
      {aba === "protocolos" && <Protocolos d={d} pode={pode} />}
    </>
  );
}

function Hoje({ d }: { d: Fila }) {
  return (
    <div className="cartao">
      <h3>Sessões de hoje</h3>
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
  const lista = d.tratamentos.filter((t) => (filtro === "todos" ? true : filtro === "fim" ? t.fim : t.atrasado || t.aProgramar > 0 || t.semBaixa > 0));
  return (
    <>
      {prog && <Programar t={prog} d={d} fechar={() => setProg(null)} feito={(ok) => { setProg(null); acao("/api/aplicacoes/ler", {}, ok); }} />}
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
          </div>
          <span className="mudo" style={{ fontSize: 12 }}>{d.resumo.emAndamento} tratamentos em andamento</span>
        </div>
        {lista.length === 0 ? (
          <div className="vazio">Nada por aqui.</div>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Protocolo</th>
                <th className="num">Sessões</th>
                <th>Próxima</th>
                <th>Situação</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lista.map((t) => (
                <tr key={t.id}>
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
                      {t.sessoesRealizadas}/{t.sessoes}
                    </b>
                    <div className="barra-pct" style={{ marginTop: 4 }}>
                      <i style={{ width: `${Math.round((t.sessoesRealizadas / t.sessoes) * 100)}%` }} />
                    </div>
                  </td>
                  <td style={{ fontSize: 13 }}>
                    {t.proximaAgendada ? `${dia(t.proximaAgendada)} ${hora(t.proximaAgendada)}` : t.proximaEsperada ? `esperada ${dia(t.proximaEsperada)}` : "—"}
                    {t.programadas > 0 && <div className="mudo" style={{ fontSize: 12 }}>{t.programadas} na agenda</div>}
                  </td>
                  <td>
                    {t.atrasado && <span className="pilula p-vermelho">Atrasado</span>} {t.aProgramar > 0 && <span className="pilula p-amarelo">{t.aProgramar} a programar</span>}{" "}
                    {t.semBaixa > 0 && <span className="pilula p-laranja">{t.semBaixa} sem baixa</span>} {t.fim && <span className="pilula p-azul">{t.fimAvisadoEm ? "fim avisado" : "fim do tratamento"}</span>}
                  </td>
                  <td>
                    <div className="acoes-linha">
                      {t.aProgramar > 0 && (
                        <button className="botao primario" onClick={() => setProg(t)}>
                          Programar
                        </button>
                      )}
                      {t.fim && !t.fimAvisadoEm && pode("conversas:responder") && (
                        <button className="botao" onClick={() => confirm(`Enviar o aviso de fim de tratamento para ${t.pacienteNome}?`) && acao(`/api/aplicacoes/tratamentos/${t.id}/avisar-fim`, {}, "Aviso de fim de tratamento enviado.")}>
                          Avisar fim
                        </button>
                      )}
                      {t.conversaId && (
                        <Link className="botao" to={`/conversas?c=${t.conversaId}`}>
                          Conversa
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
  const datas = Array.from({ length: qtd }, (_, i) => new Date(new Date(`${data}T${horaIni}:00-03:00`).getTime() + i * intervalo * 86400_000));
  const ir = useMutation({
    mutationFn: () => api<{ criadas: unknown[] }>(`/api/aplicacoes/tratamentos/${t.id}/programar`, { corpo: { primeira: `${data}T${horaIni}:00-03:00`, profissionalId: prof, quantidade: qtd, intervaloDias: intervalo } }),
    onSuccess: (r) => feito(`${r.criadas.length} sessões de ${t.pacienteNome} programadas na agenda do MedX.`),
    onError: (e) => setErro((e as Error).message),
  });
  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <h2>
        Programar sessões · {t.pacienteNome}
        <button className="botao" style={{ marginLeft: "auto" }} onClick={fechar} aria-label="Fechar">
          ✕
        </button>
      </h2>
      <div className="mudo" style={{ marginBottom: 8 }}>
        {t.procedimento} · {t.sessoesRealizadas} de {t.sessoes} feitas · {t.programadas} já na agenda
      </div>
      {d.modos.medxEscrita !== "liberado" && <div className="aviso atencao" style={{ marginBottom: 8 }}>Gravação no MedX: <b>{d.modos.medxEscrita}</b>. Fora dos pacientes de teste a programação fica bloqueada.</div>}
      <div className="form-conta" style={{ gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}>
        <div className="campo">
          <label htmlFor="pg-prof">Agenda da enfermagem</label>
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
          <input id="pg-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="pg-hora">Horário</label>
          <input id="pg-hora" type="time" value={horaIni} onChange={(e) => setHora(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="pg-int">Intervalo (dias)</label>
          <input id="pg-int" type="number" min={1} max={180} value={intervalo} onChange={(e) => setIntervalo(Number(e.target.value) || 1)} />
        </div>
        <div className="campo">
          <label htmlFor="pg-qtd">Sessões</label>
          <input id="pg-qtd" type="number" min={1} max={t.aProgramar} value={qtd} onChange={(e) => setQtd(Math.min(t.aProgramar, Math.max(1, Number(e.target.value) || 1)))} />
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "6px 0 10px" }}>
        {datas.map((x, i) => (
          <span key={i} className="pilula p-cinza">
            {x.toLocaleDateString("pt-BR", { ...fuso, weekday: "short", day: "2-digit", month: "2-digit" })} {horaIni}
          </span>
        ))}
      </div>
      {erro && <div className="aviso erro" style={{ marginBottom: 8 }}>{erro}</div>}
      <button className="botao primario" disabled={!prof || ir.isPending} onClick={() => ir.mutate()}>
        {ir.isPending ? "Gravando no MedX…" : `Criar ${qtd} sessões no MedX`}
      </button>
    </div>
  );
}

function Protocolos({ d, pode }: { d: Fila; pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const editar = pode("regras:editar");
  const cat = useQuery({ queryKey: ["aplic-procs"], queryFn: () => api<{ procedimentos: { id: number; nome: string; sessoes: number | null }[]; profissionais: { id: number; nome: string }[] }>("/api/aplicacoes/procedimentos"), enabled: d.conectores.medx && editar });
  const [novo, setNovo] = useState({ procedimentoId: "", sessoes: "", intervalo: "7", duracao: "30" });
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useMutation({
    mutationFn: (p: { procedimentoId: number; nome: string; sessoesPadrao: number | null; intervaloDias: number; duracaoMinutos: number; ativo: boolean }) => api("/api/aplicacoes/protocolos", { corpo: p }),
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
      <h3>Protocolos de aplicação</h3>
      <div className="mudo" style={{ fontSize: 13, marginBottom: 10 }}>
        Quais procedimentos do MedX são protocolo, quantas sessões e o intervalo entre elas (definido pelo Dr. João). Hoje o MedX registra 1 sessão por protocolo: o número aqui vale quando for maior.
      </div>
      {erro && <div className="aviso erro" style={{ marginBottom: 8 }}>{erro}</div>}
      {editar && d.conectores.medx && (
        <div className="form-conta" style={{ gridTemplateColumns: "2fr 1fr 1fr 1fr auto", alignItems: "end", marginBottom: 12 }}>
          <div className="campo">
            <label htmlFor="pt-proc">Procedimento do MedX</label>
            <select id="pt-proc" value={novo.procedimentoId} onChange={(e) => setNovo({ ...novo, procedimentoId: e.target.value })}>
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
            <label htmlFor="pt-ses">Sessões</label>
            <input id="pt-ses" type="number" min={1} value={novo.sessoes} placeholder={proc?.sessoes ? String(proc.sessoes) : ""} onChange={(e) => setNovo({ ...novo, sessoes: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="pt-int">Intervalo (dias)</label>
            <input id="pt-int" type="number" min={1} value={novo.intervalo} onChange={(e) => setNovo({ ...novo, intervalo: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="pt-dur">Duração (min)</label>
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
              <th></th>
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
                <td>
                  {editar && (
                    <button className="link" onClick={() => salvar.mutate({ ...p, ativo: !p.ativo })}>
                      {p.ativo ? "desativar" : "ativar"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
