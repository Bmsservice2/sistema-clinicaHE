import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";

/** A4 remarcação, vaga e lista de espera · A5 retorno · A6 medição (tela S4). */

const fuso = { timeZone: "America/Sao_Paulo" } as const;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit" });
const diaLongo = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { ...fuso, weekday: "short", day: "2-digit", month: "2-digit" });
const hojeIso = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const reais = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
const diaCurto = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00-03:00`).toLocaleDateString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit" });

export interface AlvoRemarcar {
  agendamentoMedxId: number;
  profissionalId: number | null;
  nome: string;
  inicio: string;
  conversaId: string | null;
}

/** Escolher um horário livre do MedX e remarcar o mesmo agendamento. */
export function Remarcar({ alvo, fechar, feito }: { alvo: AlvoRemarcar; fechar: () => void; feito: (t: string) => void }) {
  const [aPartir, setAPartir] = useState(hojeIso());
  const [slot, setSlot] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const horarios = useQuery({
    queryKey: ["horarios-remarcar", alvo.profissionalId, aPartir], placeholderData: undefined,
    queryFn: () => api<{ horarios: { inicio: string }[] }>(`/api/agenda/horarios?profissionalId=${alvo.profissionalId}&aPartirDe=${aPartir}&dias=7`),
    enabled: alvo.profissionalId != null,
  });
  const porDia = useMemo(() => {
    const m = new Map<string, { inicio: string }[]>();
    for (const h of horarios.data?.horarios ?? []) {
      const d = new Date(new Date(h.inicio).getTime() - 3 * 3600_000).toISOString().slice(0, 10);
      m.set(d, [...(m.get(d) ?? []), h]);
    }
    return [...m.entries()];
  }, [horarios.data]);
  const ir = useMutation({
    mutationFn: () => api("/api/agenda/remarcar", { corpo: { agendamentoMedxId: alvo.agendamentoMedxId, inicio: slot, conversaId: alvo.conversaId } }),
    onSuccess: () => feito(`${alvo.nome}: remarcada para ${diaLongo(slot!)} às ${hora(slot!)}. O horário antigo virou vaga${alvo.conversaId ? " e a mensagem de confirmação está pronta na conversa" : ""}.`),
    onError: (e) => setErro((e as Error).message),
  });
  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <h2>
        Remarcar · {alvo.nome} <Ajuda id="agenda.remarcar" />
        <button className="botao" style={{ marginLeft: "auto" }} onClick={fechar} aria-label="Fechar">
          ✕
        </button>
      </h2>
      <div className="mudo" style={{ marginBottom: 8 }}>
        Consulta atual: {diaLongo(alvo.inicio)} às {hora(alvo.inicio)}
      </div>
      {alvo.profissionalId == null ? (
        <div className="aviso info">Agendamento sem profissional no espelho do MedX: remarque direto no MedX.</div>
      ) : (
        <>
          <div className="campo" style={{ maxWidth: 220 }}>
            <label htmlFor="rm-data">Horários a partir de</label>
            <input id="rm-data" type="date" value={aPartir} onChange={(e) => { setAPartir(e.target.value); setSlot(null); }} />
          </div>
          {horarios.isLoading ? (
            <div className="mudo">Buscando…</div>
          ) : horarios.error ? (
            <div className="aviso erro">{(horarios.error as Error).message}</div>
          ) : porDia.length === 0 ? (
            <div className="mudo">Nenhum horário livre nesses 7 dias.</div>
          ) : (
            <div className="horarios">
              {porDia.map(([dia, lista]) => (
                <div key={dia} className="horarios-dia">
                  <b>{diaLongo(`${dia}T12:00:00-03:00`)}</b>
                  <div>
                    {lista.map((h) => (
                      <button key={h.inicio} className={`chip ${slot === h.inicio ? "ativo" : ""}`} onClick={() => setSlot(h.inicio)}>
                        {hora(h.inicio)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {erro && <div className="aviso erro" style={{ marginTop: 10 }}>{erro}</div>}
      {slot && (
        <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span>
            Remarcar para <b>{diaLongo(slot)} às {hora(slot)}</b> no MedX?
          </span>
          <button className="botao primario" disabled={ir.isPending} onClick={() => ir.mutate()}>
            {ir.isPending ? "Remarcando…" : "Remarcar"}
          </button>
          <Ajuda id="agenda.remarcar.confirmar" />
        </div>
      )}
    </div>
  );
}

// ───────────── vagas e lista de espera ─────────────

interface Espera {
  id: string;
  nome: string;
  telefoneFinal: string | null;
  conversaId: string | null;
  pacienteMedxId: number | null;
  profissionalNome: string | null;
  preferencia: string | null;
  situacao: "aguardando" | "oferecida" | "aceitou";
  vagaId: string | null;
  motivo: string | null;
  criadoEm: string;
  agendamentoAtualInicio: string | null;
}
interface Vaga {
  id: string;
  inicio: string;
  fim: string;
  profissional: string | null;
  origem: string;
  situacao: "aberta" | "oferecida";
  esperaId: string | null;
  quando: string;
  candidatos: string[];
}
const ESPERA: Record<Espera["situacao"], [string, string]> = {
  aguardando: ["Aguardando", "p-amarelo"],
  oferecida: ["Vaga oferecida", "p-azul"],
  aceitou: ["Aceitou · marcar", "p-verde"],
};

export function Vagas({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const q = useQuery({ queryKey: ["vagas"], queryFn: () => api<{ regra: { listaEspera: boolean }; vagas: Vaga[]; espera: Espera[] }>("/api/vagas"), refetchInterval: 30_000 });
  const acao = useMutation({
    mutationFn: ({ rota, corpo, ok }: { rota: string; corpo?: unknown; ok: string }) => api(rota, { corpo: corpo ?? {} }).then(() => ok),
    onSuccess: (ok) => {
      setMsg({ tipo: "ok", texto: ok });
      qc.invalidateQueries({ queryKey: ["vagas"] });
      qc.invalidateQueries({ queryKey: ["menu"] });
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const { vagas, espera } = q.data;
  const porId = new Map(espera.map((e) => [e.id, e]));
  const gravar = pode("agenda:gravar");

  return (
    <>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      {!q.data.regra.listaEspera && <div className="aviso info" style={{ marginBottom: 12 }}>A regra “vaga.lista_espera” está desligada: as vagas aparecem, sem sugestão da lista.</div>}
      <div className="g2">
        <div className="cartao">
          <h3>
            Vagas abertas <Ajuda id="agenda.vagas.abertas" />
          </h3>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>Horários desmarcados no MedX ou liberados por remarcação, dos próximos 30 dias.</div>
          {vagas.length === 0 ? (
            <div className="mudo">Nenhuma vaga aberta.</div>
          ) : (
            <ul className="lista-simples">
              {vagas.map((v) => {
                const ofertada = v.esperaId ? porId.get(v.esperaId) : null;
                return (
                  <li key={v.id} style={{ display: "block" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <div>
                        <b>{v.quando}</b>
                        <div className="mudo" style={{ fontSize: 12 }}>
                          {[v.profissional, v.origem === "remarcado" ? "liberada por remarcação" : "desmarcada no MedX"].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      {gravar && (
                        <button className="link" style={{ fontSize: 12 }} onClick={() => acao.mutate({ rota: `/api/vagas/${v.id}/descartar`, ok: "Vaga descartada." })}>
                          descartar
                        </button>
                      )}
                    </div>
                    {ofertada && (
                      <div style={{ marginTop: 6, fontSize: 13 }}>
                        Oferecida a <b>{ofertada.nome}</b> · <span className={`pilula ${ESPERA[ofertada.situacao][1]}`}>{ESPERA[ofertada.situacao][0]}</span>
                        {gravar && (
                          <button className="botao primario" style={{ marginLeft: 8 }} onClick={() => acao.mutate({ rota: `/api/vagas/${v.id}/marcar`, corpo: { esperaId: ofertada.id }, ok: `Marcado no MedX para ${ofertada.nome}.` })}>
                            Marcar no MedX
                          </button>
                        )}
                      </div>
                    )}
                    {!ofertada && v.candidatos.length > 0 && (
                      <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                        <span className="mudo" style={{ fontSize: 12 }}>Da lista:</span>
                        {v.candidatos.map((id) => {
                          const e = porId.get(id);
                          if (!e) return null;
                          return (
                            <span key={id} style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                              <b style={{ fontSize: 13 }}>{e.nome}</b>
                              {gravar && (
                                <>
                                  <button className="botao" onClick={() => acao.mutate({ rota: `/api/vagas/${v.id}/oferecer`, corpo: { esperaId: id }, ok: `Vaga oferecida a ${e.nome}.` })}>
                                    Oferecer
                                  </button>
                                  <button className="botao" title="Paciente já combinou por telefone" onClick={() => acao.mutate({ rota: `/api/vagas/${v.id}/marcar`, corpo: { esperaId: id }, ok: `Marcado no MedX para ${e.nome}.` })}>
                                    Marcar
                                  </button>
                                </>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {!ofertada && v.candidatos.length === 0 && <div className="mudo" style={{ fontSize: 12, marginTop: 6 }}>Ninguém na lista para esse profissional e horário.</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="cartao">
          <h3>
            Lista de espera <Ajuda id="agenda.vagas.espera" />
          </h3>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
            Entra pela conversa (“Lista de espera” na ficha) ou pela linha do lembrete. Quem já tem consulta e quer antecipar tem a consulta remarcada para a vaga.
          </div>
          {espera.length === 0 ? (
            <div className="mudo">Ninguém aguardando.</div>
          ) : (
            <ul className="lista-simples">
              {espera.map((e) => (
                <li key={e.id}>
                  <div style={{ minWidth: 0 }}>
                    <b>{e.nome}</b>
                    <div className="mudo" style={{ fontSize: 12 }}>
                      {[
                        `desde ${dataHora(e.criadoEm)}`,
                        e.profissionalNome,
                        e.agendamentoAtualInicio ? `quer antecipar a de ${diaLongo(e.agendamentoAtualInicio)}` : e.pacienteMedxId ? null : "ainda não está no MedX",
                        e.preferencia,
                        e.motivo,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <div className="acoes-linha">
                    <span className={`pilula ${ESPERA[e.situacao][1]}`}>{ESPERA[e.situacao][0]}</span>
                    {e.conversaId && (
                      <Link className="botao" to={`/conversas?c=${e.conversaId}`}>
                        Conversa
                      </Link>
                    )}
                    <button
                      className="botao perigo"
                      onClick={() => {
                        const motivo = prompt("Por que sai da lista? (ex.: marcou por telefone, desistiu)");
                        if (motivo && motivo.trim().length >= 2) acao.mutate({ rota: `/api/espera/${e.id}/sair`, corpo: { motivo }, ok: `${e.nome} saiu da lista.` });
                      }}
                    >
                      Tirar
                    </button>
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

// ───────────── A5 · retornos ─────────────

interface Retorno {
  id: string;
  nome: string;
  telefoneFinal: string | null;
  ultimaConsultaEm: string;
  devidoEm: string;
  situacao: string;
  motivo: string | null;
  adiadoAte: string | null;
  conversaId: string | null;
  enviadoEm: string | null;
}
const RETORNO: Record<string, [string, string]> = {
  devido: ["Para enviar", "p-amarelo"],
  enviado: ["Enviado", "p-azul"],
  respondeu: ["Respondeu · marcar", "p-verde"],
  agendou: ["Agendou", "p-verde"],
  adiado: ["Adiado", "p-cinza"],
  retirado: ["Fora", "p-cinza"],
  opt_out: ["Pediu para não receber", "p-cinza"],
  sem_telefone: ["Sem celular", "p-cinza"],
};

export function Retornos({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [modelo, setModelo] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const q = useQuery({
    queryKey: ["retornos"],
    queryFn: () =>
      api<{
        regra: { ciclo: number; antecedencia: number };
        modelos: { nome: string; corpo: string }[];
        resumo: { devidos: number; enviados: number; responderam: number; agendaram30: number; enviados30: number };
        itens: Retorno[];
      }>("/api/retornos"),
    refetchInterval: 60_000,
  });
  useEffect(() => {
    if (q.data && !modelo && q.data.modelos[0]) setModelo(q.data.modelos[0].nome);
  }, [q.data, modelo]);
  const acao = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo?: unknown }) => api<{ enviados?: number; naoSairam?: number }>(rota, { corpo: corpo ?? {} }),
    onSuccess: (r) => {
      if (r?.enviados != null) setMsg({ tipo: r.naoSairam ? "info" : "ok", texto: `${r.enviados} lembretes de retorno enviados${r.naoSairam ? ` · ${r.naoSairam} não saíram (motivo na linha)` : ""}.` });
      qc.invalidateQueries({ queryKey: ["retornos"] });
      qc.invalidateQueries({ queryKey: ["menu"] });
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const d = q.data;
  const m = d.modelos.find((x) => x.nome === modelo);

  return (
    <>
      <div className="regra-sinal">
        <span>
          <b>Ciclo:</b> retorno {d.regra.ciclo} dias depois da última consulta; entra na lista {d.regra.antecedencia} dias antes de vencer. Quem marca consulta sai sozinho; passou 30 dias do vencimento, vai
          para a reativação. <Link to="/regras">Ajustar</Link> <Ajuda id="agenda.retornos.ciclo" />
        </span>
        <span className="mudo">A lista é atualizada toda madrugada, com a leitura da agenda do MedX.</span>
      </div>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className={`kpi ${d.resumo.devidos ? "destaque" : ""}`}>
          <span>
            para enviar <Ajuda id="agenda.retornos.kpiParaEnviar" />
          </span>
          <b>{d.resumo.devidos}</b>
        </div>
        <div className="kpi">
          <span>
            enviados aguardando <Ajuda id="agenda.retornos.kpiEnviados" />
          </span>
          <b>{d.resumo.enviados}</b>
        </div>
        <div className={`kpi ${d.resumo.responderam ? "destaque" : ""}`}>
          <span>
            responderam · marcar <Ajuda id="agenda.retornos.kpiResponderam" />
          </span>
          <b>{d.resumo.responderam}</b>
        </div>
        <div className="kpi">
          <span>
            agendaram (30 dias) <Ajuda id="agenda.retornos.kpiAgendaram" />
          </span>
          <b>
            {d.resumo.agendaram30}
            <span className="mudo" style={{ fontSize: 14 }}> de {d.resumo.enviados30}</span>
          </b>
        </div>
      </div>
      <div className="cartao">
        <div className="barra-lote">
          <h3 style={{ margin: 0 }}>
            Retornos no ciclo <Ajuda id="agenda.retornos.lista" />
          </h3>
          {pode("cobranca:criar") && d.resumo.devidos > 0 && (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {d.modelos.length > 0 && (
                <select aria-label="Modelo do retorno" value={modelo} onChange={(e) => setModelo(e.target.value)}>
                  {d.modelos.map((x) => (
                    <option key={x.nome}>{x.nome}</option>
                  ))}
                </select>
              )}
              {d.modelos.length > 0 && <Ajuda id="agenda.retornos.modelo" />}
              <button className="botao primario" disabled={!modelo || acao.isPending} onClick={() => confirm(`Enviar o lembrete de retorno a ${d.resumo.devidos} pacientes?`) && acao.mutate({ rota: "/api/retornos/enviar", corpo: { template: modelo } })}>
                Aprovar e enviar {d.resumo.devidos}
              </button>
              <Ajuda id="agenda.retornos.enviar" />
            </div>
          )}
        </div>
        {d.modelos.length === 0 && (
          <div className="aviso info" style={{ marginBottom: 10 }}>
            Nenhum modelo de retorno pronto. Cadastre em <Link to="/reabordagem">Reabordagem → Modelos</Link> com uso “Lembrete de retorno”. Sugestão: “Oi, {"{{1}}"}! Tudo bem? Pelo seu acompanhamento,{" "}
            {"{{2}}"}. Quer que a gente veja um horário para você? Se não quiser mais receber lembretes, responda PARAR.”
          </div>
        )}
        {m && d.resumo.devidos > 0 && <div className="previa-modelo">{m.corpo}</div>}
        {d.itens.length === 0 ? (
          <div className="vazio">Ninguém no ciclo de retorno agora.</div>
        ) : (
          <table className="tabela" style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Última consulta</th>
                <th>Retorno vence</th>
                <th>
                  Situação <Ajuda id="agenda.retornos.situacao" />
                </th>
                <th>
                  <Ajuda id="agenda.retornos.botoes" />
                </th>
              </tr>
            </thead>
            <tbody>
              {d.itens.map((r) => {
                const [rot, cor] = RETORNO[r.situacao] ?? [r.situacao, "p-cinza"];
                return (
                  <tr key={r.id}>
                    <td>
                      <b>{r.nome}</b>
                      <div className="mudo" style={{ fontSize: 12 }}>{r.telefoneFinal ? `final ${r.telefoneFinal}` : "sem celular"}</div>
                    </td>
                    <td>{diaCurto(r.ultimaConsultaEm)}</td>
                    <td>{diaCurto(r.devidoEm)}</td>
                    <td>
                      <span className={`pilula ${cor}`}>{rot}</span>
                      {(r.motivo || r.adiadoAte) && (
                        <div className="mudo" style={{ fontSize: 12, marginTop: 4 }}>
                          {r.adiadoAte ? `até ${diaCurto(r.adiadoAte)} · ` : ""}
                          {r.motivo}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="acoes-linha">
                        {r.situacao === "devido" && (
                          <>
                            <button className="botao" onClick={() => acao.mutate({ rota: `/api/retornos/${r.id}/adiar`, corpo: { dias: 15 } })}>
                              Adiar 15 dias
                            </button>
                            <button className="botao" onClick={() => acao.mutate({ rota: `/api/retornos/${r.id}/retirar` })}>
                              Tirar
                            </button>
                          </>
                        )}
                        {["retirado", "adiado"].includes(r.situacao) && r.telefoneFinal && (
                          <button className="botao" onClick={() => acao.mutate({ rota: `/api/retornos/${r.id}/incluir` })}>
                            Incluir
                          </button>
                        )}
                        {r.conversaId && (
                          <Link className="botao" to={`/conversas?c=${r.conversaId}`}>
                            Conversa
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

// ───────────── A6 · medição ─────────────

interface Medicao {
  dias: number;
  dadosDesde: string | null;
  ticket: number | null;
  agenda: { agendados: number; compareceram: number; faltas: number; desmarcados: number; vagasPreenchidas: number };
  perdidos: number;
  perdaPct: number | null;
  perdaBasePct: number;
  evitadas: number;
  valorEvitado: number | null;
  lembretes: { enviados: number; confirmaram: number; vieram: number; faltaram: number; remarcaram: number };
  sinal: { pagos: number; faltaram: number };
}

export function MedicaoFaltas() {
  const [dias, setDias] = useState(30);
  const q = useQuery({ queryKey: ["medicao-faltas", dias], queryFn: () => api<Medicao>(`/api/medicao/faltas?dias=${dias}`) });
  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const d = q.data;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  return (
    <>
      <div className="regra-sinal">
        <span>
          <b>Como conta:</b> perda de horário = faltas + desmarcados que não viraram vaga preenchida. Antes do painel: <b>{d.perdaBasePct}%</b> (diagnóstico). Faltas evitadas = diferença × agendamentos, em reais
          pelo ticket de {reais(d.ticket)}. <Link to="/regras">Ajustar</Link> <Ajuda id="agenda.medicao.conta" />
        </span>
        <span className="mudo">
          {d.dadosDesde ? `Agenda do MedX no painel desde ${diaCurto(d.dadosDesde)}; só consultas que já passaram.` : "A agenda do MedX ainda não foi sincronizada."}{" "}
          {[30, 60, 90].map((n) => (
            <button key={n} className={`chip ${dias === n ? "ativo" : ""}`} style={{ marginLeft: 4 }} onClick={() => setDias(n)}>
              {n} dias
            </button>
          ))}
          <Ajuda id="agenda.medicao.periodo" />
        </span>
      </div>
      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <span>
            perda de horários agora <Ajuda id="agenda.medicao.perdaAgora" />
          </span>
          <b>{d.perdaPct == null ? "—" : `${d.perdaPct}%`}</b>
        </div>
        <div className="kpi">
          <span>
            antes do painel <Ajuda id="agenda.medicao.antes" />
          </span>
          <b>{d.perdaBasePct}%</b>
        </div>
        <div className="kpi destaque">
          <span>
            faltas evitadas <Ajuda id="agenda.medicao.evitadas" />
          </span>
          <b>{d.evitadas}</b>
        </div>
        <div className="kpi destaque">
          <span>
            em consultas (× ticket) <Ajuda id="agenda.medicao.valor" />
          </span>
          <b>{reais(d.valorEvitado)}</b>
        </div>
      </div>
      <div className="g2">
        <div className="cartao">
          <h3>
            Agenda no período <Ajuda id="agenda.medicao.agenda" />
          </h3>
          <table className="tabela">
            <tbody>
              {[
                ["Agendamentos", d.agenda.agendados],
                ["Compareceram", d.agenda.compareceram],
                ["Faltaram", d.agenda.faltas],
                ["Desmarcados", d.agenda.desmarcados],
                ["Vagas reaproveitadas pela lista de espera", d.agenda.vagasPreenchidas],
                ["Horários perdidos", d.perdidos],
              ].map(([k, v]) => (
                <tr key={k as string}>
                  <td>{k}</td>
                  <td className="num">
                    <b>{v}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="cartao">
          <h3>
            Lembretes e sinal <Ajuda id="agenda.medicao.lembretes" />
          </h3>
          <table className="tabela">
            <tbody>
              <tr>
                <td>Lembretes enviados</td>
                <td className="num">
                  <b>{d.lembretes.enviados}</b>
                </td>
              </tr>
              <tr>
                <td>Confirmaram (sim ou Pix)</td>
                <td className="num">
                  <b>{d.lembretes.confirmaram}</b> <span className="mudo">({pct(d.lembretes.confirmaram, d.lembretes.enviados)})</span>
                </td>
              </tr>
              <tr>
                <td>Remarcaram em vez de faltar</td>
                <td className="num">
                  <b>{d.lembretes.remarcaram}</b>
                </td>
              </tr>
              <tr>
                <td>Faltaram mesmo com lembrete</td>
                <td className="num">
                  <b>{d.lembretes.faltaram}</b> <span className="mudo">({pct(d.lembretes.faltaram, d.lembretes.enviados)})</span>
                </td>
              </tr>
              <tr>
                <td>Pagaram o sinal · faltaram</td>
                <td className="num">
                  <b>
                    {d.sinal.pagos} · {d.sinal.faltaram}
                  </b>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
