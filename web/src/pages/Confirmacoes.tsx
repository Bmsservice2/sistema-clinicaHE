import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";
import { MedicaoFaltas, Remarcar, Retornos, Vagas, type AlvoRemarcar } from "./Vagas";

/** S4 · Confirmações: lote diário de lembretes com o Pix do sinal (A3 · T5). */

interface Item {
  id: string;
  agendamentoMedxId: number;
  nome: string;
  telefoneFinal: string | null;
  inicio: string;
  profissional: string | null;
  tipoNome: string | null;
  perfil: "primeira" | "casa" | "aplicacao";
  comSinal: boolean;
  valorSinal: number | null;
  situacao: string;
  motivo: string | null;
  conversaId: string | null;
  enviadoEm: string | null;
  resposta: string | null;
  respondeuEm: string | null;
  medxSituacao: string | null;
  medxErro: string | null;
  cobrancaStatus: string | null;
  profissionalId: number | null;
}
interface Tela {
  dia: string;
  regra: { antecedencia: number; cobrarSinal: boolean };
  conferencia: { em: string; resumo: string } | null;
  modelos: { nome: string; corpo: string; parametros: number }[];
  resumo: { noLote: number; bloqueados: number; fora: number; enviados: number; confirmaram: number; remarcar: number; taxaConfirmacao: number | null };
  itens: Item[];
  amanhaSemConfirmacao: { agendamentoMedxId: number; nome: string | null; inicio: string; profissional: string | null; lembrete: string | null; conversaId: string | null; profissionalId: number | null }[];
  conectores: { medx: boolean; mercadoPago: boolean };
  modos: { medxEscrita: string; cobranca: string; whatsapp: string };
}

const SITUACOES: Record<string, [string, string]> = {
  no_lote: ["No lote", "p-amarelo"],
  bloqueado: ["Não saiu", "p-vermelho"],
  retirado: ["Fora do lote", "p-cinza"],
  sem_telefone: ["Sem celular", "p-cinza"],
  opt_out: ["Pediu para não receber", "p-cinza"],
  enviado: ["Enviado · aguardando", "p-azul"],
  confirmou: ["Confirmou", "p-verde"],
  pagou: ["Pagou o sinal", "p-verde"],
  remarcar: ["Quer remarcar", "p-laranja"],
  sem_resposta: ["Sem resposta", "p-cinza"],
  remarcado: ["Remarcada", "p-cinza"],
};

const fuso = { timeZone: "America/Sao_Paulo" } as const;
const reais = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit" });
const diaExtenso = (d: string) => new Date(`${d}T12:00:00-03:00`).toLocaleDateString("pt-BR", { ...fuso, weekday: "long", day: "2-digit", month: "long" });
const somaDias = (d: string, n: number) => new Date(new Date(`${d}T12:00:00-03:00`).getTime() + n * 86400_000).toISOString().slice(0, 10);

type Aba = "lembretes" | "vagas" | "retornos" | "medicao";
const ABAS: [Aba, string][] = [
  ["lembretes", "Lembretes"],
  ["vagas", "Vagas e lista de espera"],
  ["retornos", "Retornos"],
  ["medicao", "Faltas evitadas"],
];

export function Confirmacoes({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba | null) ?? "lembretes";
  const [alvo, setAlvo] = useState<AlvoRemarcar | null>(() => {
    const id = Number(params.get("remarcar"));
    return id ? { agendamentoMedxId: id, profissionalId: Number(params.get("prof")) || null, nome: params.get("nome") ?? "Paciente", inicio: params.get("inicio") ?? new Date().toISOString(), conversaId: params.get("c") } : null;
  });
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <>
      <div className="topo">
        <div>
          <h1>
            S4 · Confirmações e <span className="sem-quebra">vagas <Ajuda id="agenda.confirmacoes" /></span>
          </h1>
          <div className="sub">Lembretes com o sinal, remarcação, vagas para a lista de espera, retorno no ciclo e as faltas evitadas.</div>
        </div>
        <div className="acoes">
          {ABAS.map(([k, t]) => (
            <button key={k} className={`chip ${aba === k ? "ativo" : ""}`} onClick={() => setParams(k === "lembretes" ? {} : { aba: k })}>
              {t}
            </button>
          ))}
          <Ajuda id="agenda.confirmacoes.abas" />
        </div>
      </div>
      {aviso && <div className="aviso ok" style={{ marginBottom: 12 }}>{aviso}</div>}
      {alvo && (
        <Remarcar
          alvo={alvo}
          fechar={() => setAlvo(null)}
          feito={(t) => {
            setAviso(t);
            setAlvo(null);
            qc.invalidateQueries();
          }}
        />
      )}
      {aba === "lembretes" && <Lembretes pode={pode} remarcar={(a) => { setAviso(null); setAlvo(a); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
      {aba === "vagas" && <Vagas pode={pode} />}
      {aba === "retornos" && <Retornos pode={pode} />}
      {aba === "medicao" && <MedicaoFaltas />}
    </>
  );
}

function Lembretes({ pode, remarcar }: { pode: (p: string) => boolean; remarcar: (a: AlvoRemarcar) => void }) {
  const qc = useQueryClient();
  const [dia, setDia] = useState<string | null>(null);
  const [modelo, setModelo] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const q = useQuery({ queryKey: ["confirmacoes", dia], queryFn: () => api<Tela>(`/api/confirmacoes${dia ? `?dia=${dia}` : ""}`), refetchInterval: 30_000 });
  const d = q.data;
  useEffect(() => {
    if (d && !modelo && d.modelos[0]) setModelo(d.modelos[0].nome);
  }, [d, modelo]);
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["confirmacoes"] });
    qc.invalidateQueries({ queryKey: ["inicio"] });
    qc.invalidateQueries({ queryKey: ["menu"] });
  };
  const erro = (e: unknown) => setMsg({ tipo: "erro", texto: (e as Error).message });
  const montar = useMutation({
    mutationFn: () => api<{ novos: number; retirados: number }>("/api/confirmacoes/montar", { corpo: { dia: d?.dia } }),
    onSuccess: (r) => {
      setMsg({ tipo: "ok", texto: `Lote atualizado: ${r.novos} novos, ${r.retirados} retirados (desmarcados ou já confirmados no MedX).` });
      recarregar();
    },
    onError: erro,
  });
  const item = useMutation({
    mutationFn: ({ id, corpo }: { id: string; corpo: { incluir?: boolean; comSinal?: boolean } }) => api(`/api/confirmacoes/itens/${id}`, { corpo }),
    onSuccess: recarregar,
    onError: erro,
  });
  const espera = useMutation({
    mutationFn: (agendamentoMedxId: number) => api("/api/espera", { corpo: { agendamentoMedxId } }),
    onSuccess: () => {
      setMsg({ tipo: "ok", texto: "Entrou na lista de espera: quando abrir uma vaga antes, aparece na aba Vagas." });
      recarregar();
    },
    onError: erro,
  });
  const aprovar = useMutation({
    mutationFn: () => api<{ enviados: number; bloqueados: number; optOut: number }>("/api/confirmacoes/aprovar", { corpo: { dia: d!.dia, template: modelo } }),
    onSuccess: (r) => {
      setMsg({
        tipo: r.bloqueados ? "info" : "ok",
        texto: `${r.enviados} lembretes enviados${r.bloqueados ? ` · ${r.bloqueados} não saíram (veja o motivo na linha)` : ""}${r.optOut ? ` · ${r.optOut} pediram para não receber` : ""}.`,
      });
      recarregar();
    },
    onError: erro,
  });

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !d) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const m = d.modelos.find((x) => x.nome === modelo);
  const pendentes = d.resumo.noLote + d.resumo.bloqueados;
  const podeEnviar = pode("cobranca:criar");

  return (
    <>
      <div className="topo topo-aba">
        <div>
          <div className="sub">
            Lote diário de lembretes das consultas de daqui a {d.regra.antecedencia} {d.regra.antecedencia === 1 ? "dia" : "dias"}, com o Pix do sinal de quem ainda não pagou. “Sim” confirma, Pix pago
            confirma, “remarcar” cai na conversa. A confirmação é gravada no MedX.
          </div>
        </div>
        <div className="acoes">
          <button className="botao" onClick={() => montar.mutate()} disabled={montar.isPending}>
            {montar.isPending ? "Lendo a agenda…" : "Atualizar lote"}
          </button>
          <Ajuda id="agenda.lembretes.atualizar" />
        </div>
      </div>

      <div className="regra-sinal">
        <span>
          <b>Regra:</b> lembrete {d.regra.antecedencia} {d.regra.antecedencia === 1 ? "dia" : "dias"} antes · {d.regra.cobrarSinal ? "com Pix do sinal para quem não pagou" : "sem cobrança de sinal"}.{" "}
          <Link to="/regras">Ajustar</Link> <Ajuda id="agenda.lembretes.regra" />
        </span>
        <span className="mudo">{d.conferencia ? `Montado ${dataHora(d.conferencia.em)} · ${d.conferencia.resumo}` : "O lote é montado sozinho às 7h30 e às 12h."}</span>
      </div>
      {(d.modos.whatsapp !== "liberado" || d.modos.cobranca !== "liberado" || d.modos.medxEscrita !== "liberado") && (
        <div className="aviso atencao" style={{ marginBottom: 12 }}>
          Ambiente com trava: WhatsApp <b>{d.modos.whatsapp}</b>, cobrança Pix <b>{d.modos.cobranca}</b>, gravação no MedX <b>{d.modos.medxEscrita}</b>. Fora dos números e pacientes de teste, o lembrete fica como
          “não saiu”. <Ajuda id="agenda.lembretes.trava" />
        </div>
      )}
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}

      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className={`kpi ${pendentes ? "destaque" : ""}`}>
          <span>
            no lote para aprovar <Ajuda id="agenda.lembretes.kpiLote" />
          </span>
          <b>{pendentes}</b>
        </div>
        <div className="kpi">
          <span>
            enviados <Ajuda id="agenda.lembretes.kpiEnviados" />
          </span>
          <b>{d.resumo.enviados}</b>
        </div>
        <div className="kpi">
          <span>
            confirmaram (sim ou Pix) <Ajuda id="agenda.lembretes.kpiConfirmaram" />
          </span>
          <b>{d.resumo.confirmaram}</b>
        </div>
        <div className={`kpi ${d.resumo.remarcar ? "destaque" : ""}`}>
          <span>
            querem remarcar <Ajuda id="agenda.lembretes.kpiRemarcar" />
          </span>
          <b>{d.resumo.remarcar}</b>
        </div>
        <div className="kpi">
          <span>
            taxa de confirmação <Ajuda id="agenda.lembretes.kpiTaxa" />
          </span>
          <b>{d.resumo.taxaConfirmacao == null ? "—" : `${d.resumo.taxaConfirmacao}%`}</b>
        </div>
      </div>

      <div className="g-larga">
        <div className="cartao">
          <div className="barra-lote">
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button className="botao" aria-label="Dia anterior" onClick={() => setDia(somaDias(d.dia, -1))}>
                ‹
              </button>
              <h3 style={{ margin: 0 }}>
                Consultas de {diaExtenso(d.dia)} <Ajuda id="agenda.lembretes.lote" />
              </h3>
              <button className="botao" aria-label="Próximo dia" onClick={() => setDia(somaDias(d.dia, 1))}>
                ›
              </button>
              {dia && (
                <button className="link" onClick={() => setDia(null)}>
                  lote de hoje
                </button>
              )}
            </div>
            {podeEnviar && pendentes > 0 && (
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                {d.modelos.length > 0 ? (
                  <select aria-label="Modelo do lembrete" value={modelo} onChange={(e) => setModelo(e.target.value)}>
                    {d.modelos.map((x) => (
                      <option key={x.nome} value={x.nome}>
                        {x.nome}
                      </option>
                    ))}
                  </select>
                ) : null}
                {d.modelos.length > 0 && <Ajuda id="agenda.lembretes.modelo" />}
                <button
                  className="botao primario"
                  disabled={!modelo || aprovar.isPending}
                  onClick={() => confirm(`Enviar ${pendentes} lembretes${d.itens.some((i) => i.comSinal && ["no_lote", "bloqueado"].includes(i.situacao)) ? " (com o Pix do sinal de quem não pagou)" : ""}?`) && aprovar.mutate()}
                >
                  {aprovar.isPending ? "Enviando…" : `Aprovar e enviar ${pendentes}`}
                </button>
                <Ajuda id="agenda.lembretes.aprovar" />
              </div>
            )}
          </div>
          {d.modelos.length === 0 && (
            <div className="aviso info" style={{ marginBottom: 10 }}>
              Nenhum modelo de lembrete pronto. Cadastre em <Link to="/reabordagem">Reabordagem → Modelos de mensagem</Link> com uso “lembrete”, aprovado pela Meta e pelo Dr. João. Sugestão de texto: “Oi, {"{{1}}"}!
              Passando para lembrar da sua consulta na Clínica HE {"{{2}}"}. {"{{3}}"} Se não quiser mais receber lembretes, responda PARAR.”
            </div>
          )}
          {m && pendentes > 0 && <div className="previa-modelo">{m.corpo}</div>}

          {d.itens.length === 0 ? (
            <div className="vazio">Nenhuma consulta a lembrar neste dia. Use “Atualizar lote” depois de a agenda do MedX sincronizar.</div>
          ) : (
            <table className="tabela" style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Paciente</th>
                  <th>
                    Sinal <Ajuda id="agenda.lembretes.colSinal" />
                  </th>
                  <th>
                    Situação <Ajuda id="agenda.lembretes.colSituacao" />
                  </th>
                  <th>
                    <Ajuda id="agenda.lembretes.botoes" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.itens.map((i) => {
                  const editavel = podeEnviar && ["no_lote", "retirado", "bloqueado"].includes(i.situacao);
                  const [rotulo, cor] = SITUACOES[i.situacao] ?? [i.situacao, "p-cinza"];
                  return (
                    <tr key={i.id} className={`lembrete-linha ${["retirado", "sem_telefone", "opt_out"].includes(i.situacao) ? "fora" : ""}`}>
                      <td>
                        <b>{hora(i.inicio)}</b>
                      </td>
                      <td>
                        <b>{i.nome}</b>
                        <div className="mudo" style={{ fontSize: 12 }}>
                          {[i.perfil === "primeira" ? "1ª consulta" : i.perfil === "aplicacao" ? "aplicação" : "paciente da casa", i.perfil === "primeira" ? null : i.tipoNome, i.profissional, i.telefoneFinal ? `final ${i.telefoneFinal}` : null].filter(Boolean).join(" · ")}
                        </div>
                        {i.resposta && <div style={{ fontSize: 13, marginTop: 4 }}>“{i.resposta}”</div>}
                      </td>
                      <td>
                        {i.comSinal ? (
                          <>
                            <b>{reais(i.valorSinal)}</b>
                            {i.cobrancaStatus && (
                              <div className="mudo" style={{ fontSize: 12 }}>
                                Pix {i.cobrancaStatus === "paga" ? "pago" : i.cobrancaStatus === "aguardando" ? "aguardando" : i.cobrancaStatus}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="mudo">{i.motivo === "sinal já pago" ? "já pago" : "sem Pix"}</span>
                        )}
                        {editavel && d.regra.cobrarSinal && i.motivo !== "sinal já pago" && (
                          <div>
                            <button className="link" style={{ fontSize: 12 }} onClick={() => item.mutate({ id: i.id, corpo: { comSinal: !i.comSinal } })}>
                              {i.comSinal ? "tirar o Pix" : "cobrar o sinal"}
                            </button>
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`pilula ${cor}`}>{rotulo}</span>
                        {i.motivo && i.situacao !== "no_lote" && <div className="mudo" style={{ fontSize: 12, marginTop: 4 }}>{i.motivo}</div>}
                        {i.medxSituacao && (
                          <div className="mudo" style={{ fontSize: 12, marginTop: 4 }}>
                            MedX: {i.medxSituacao === "confirmada" ? "confirmado" : i.medxSituacao === "bloqueada" ? "gravação travada neste ambiente" : `falhou · ${i.medxErro ?? ""}`}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="acoes-linha">
                          {editavel && i.situacao !== "retirado" && (
                            <button className="botao" onClick={() => item.mutate({ id: i.id, corpo: { incluir: false } })}>
                              Tirar
                            </button>
                          )}
                          {editavel && i.situacao === "retirado" && i.telefoneFinal && (
                            <button className="botao" onClick={() => item.mutate({ id: i.id, corpo: { incluir: true } })}>
                              Incluir
                            </button>
                          )}
                          {pode("agenda:gravar") && ["no_lote", "bloqueado", "enviado", "remarcar", "confirmou", "pagou"].includes(i.situacao) && new Date(i.inicio) > new Date() && (
                            <button
                              className={`botao ${i.situacao === "remarcar" ? "primario" : ""}`}
                              onClick={() => remarcar({ agendamentoMedxId: i.agendamentoMedxId, profissionalId: i.profissionalId, nome: i.nome, inicio: i.inicio, conversaId: i.conversaId })}
                            >
                              Remarcar
                            </button>
                          )}
                          {i.situacao === "remarcar" && (
                            <button className="botao" title="Quer outro horário mais cedo quando abrir vaga" onClick={() => espera.mutate(i.agendamentoMedxId)}>
                              Lista de espera
                            </button>
                          )}
                          {i.conversaId && (
                            <Link className="botao" to={`/conversas?c=${i.conversaId}`}>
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

        <div className="cartao">
          <div className="barra-lote" style={{ marginBottom: 4 }}>
            <h3 style={{ margin: 0 }}>
              Amanhã sem confirmação <Ajuda id="agenda.lembretes.amanha" />
            </h3>
            <button className="botao sem-impressao" title="Lista em papel para a volta ao manual" onClick={() => window.print()}>
              Imprimir
            </button>
          </div>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
            Consultas de amanhã que ainda não confirmaram: vale uma ligação ou uma mensagem na conversa.
          </div>
          {d.amanhaSemConfirmacao.length === 0 ? (
            <div className="mudo">Tudo confirmado para amanhã.</div>
          ) : (
            <ul className="lista-simples">
              {d.amanhaSemConfirmacao.map((a) => (
                <li key={a.agendamentoMedxId}>
                  <div style={{ minWidth: 0 }}>
                    <b>
                      {hora(a.inicio)} · {a.nome ?? "Paciente"}
                    </b>
                    <div className="mudo" style={{ fontSize: 12 }}>
                      {[a.profissional, a.lembrete ? `lembrete: ${(SITUACOES[a.lembrete] ?? [a.lembrete])[0].toLowerCase()}` : "sem lembrete"].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div className="acoes-linha">
                    {pode("agenda:gravar") && (
                      <button className="botao" onClick={() => remarcar({ agendamentoMedxId: a.agendamentoMedxId, profissionalId: a.profissionalId, nome: a.nome ?? "Paciente", inicio: a.inicio, conversaId: a.conversaId })}>
                        Remarcar
                      </button>
                    )}
                    {a.conversaId && (
                      <Link className="botao" to={`/conversas?c=${a.conversaId}`}>
                        Conversa
                      </Link>
                    )}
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
