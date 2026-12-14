import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { Posvenda } from "./Posvenda";
import { Link } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";

interface Linha {
  id: string;
  conversaId: string | null;
  nome: string;
  origem: "primeira_consulta" | "protocolo" | "sinal_expirado";
  objecaoCategoria: string | null;
  respostaNumero: number | null;
  gatilho: string | null;
  passo: number;
  totalPassos: number;
  proximoEnvioEm: string | null;
  ultimoEnvioEm: string | null;
  status: string;
  encerradaMotivo: string | null;
  automatica: boolean;
  janelaAberta: boolean;
  previa: { template: string; parametros: string[]; texto: string } | null;
}
interface Dados {
  contagens: Record<string, number>;
  modelos: { nome: string; corpo: string }[];
  reabordagens: Linha[];
}
interface Modelo {
  nome: string;
  idioma: string;
  categoria: string;
  corpo: string;
  statusMeta: string | null;
  aprovadoDrJoao: boolean;
  aprovadoPor: string | null;
  uso: string;
}

const ORIGENS: Record<Linha["origem"], string> = { primeira_consulta: "1ª consulta", protocolo: "Protocolo", sinal_expirado: "Sinal expirado" };
const OBJ: Record<string, string> = { preco: "Preço", decisao: "Decisão", agenda: "Agenda", distancia: "Distância", convenio: "Convênio", outra: "Outra" };
const STATUS: Record<string, [string, string]> = {
  aguarda_aprovacao: ["Aguarda aprovação", "p-amarelo"],
  ativa: ["Programado", "p-azul"],
  respondeu: ["Respondeu", "p-verde"],
  voltou: ["Voltou", "p-verde"],
  encerrada: ["Encerrado", "p-cinza"],
  opt_out: ["Opt-out", "p-vermelho"],
};
const MOTIVOS: Record<string, string> = { sem_resposta: "sem resposta", desistiu: "desistiu", voltou: "voltou", opt_out: "pediu para sair", outro: "outro" };
const renderizar = (corpo: string, p: string[]) => corpo.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n: string) => p[Number(n) - 1] || `[${n}]`);
const nParams = (corpo: string) => Math.max(0, ...[...corpo.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1])));

export function Reabordagem({ pode }: { pode: (p: string) => boolean }) {
  const [origem, setOrigem] = useState<"" | "primeira" | "protocolo">("");
  const [situacao, setSituacao] = useState<"ativas" | "encerradas">("ativas");
  const [aberta, setAberta] = useState<string | null>(null);
  const [aba, setAba] = useState<"cadencia" | "posvenda">(() => (new URLSearchParams(location.search).get("aba") === "posvenda" ? "posvenda" : "cadencia"));
  const q = useQuery({
    queryKey: ["reabordagens", situacao],
    queryFn: () => api<Dados>(`/api/reabordagens?situacao=${situacao}`),
    refetchInterval: 30_000,
  });
  const c = q.data?.contagens ?? {};
  const linhas = (q.data?.reabordagens ?? []).filter((l) =>
    origem === "" ? true : origem === "protocolo" ? l.origem === "protocolo" : l.origem !== "protocolo",
  );

  return (
    <>
      <div className="topo">
        <div>
          <h1>S6 · <span className="sem-quebra">Reabordagem <Ajuda id="retorno.reabordagem" /></span></h1>
          <div className="sub">Quem não fechou entra numa cadência. Cada envio passa pela sua aprovação; se o paciente responder, a cadência para.</div>
        </div>
        <div className="acoes">
          <button className={`chip ${aba === "cadencia" ? "ativo" : ""}`} onClick={() => setAba("cadencia")}>
            Cadência
          </button>
          <button className={`chip ${aba === "posvenda" ? "ativo" : ""}`} onClick={() => setAba("posvenda")}>
            Pós-venda de protocolo
          </button>
          <Ajuda id="retorno.reabordagem.abas" />
        </div>
      </div>

      {aba === "posvenda" ? (
        <Posvenda />
      ) : (
      <>

      <div className="kpis">
        <div className="kpi">
          <b>{c.emReabordagem ?? 0}</b>
          <span>em reabordagem <Ajuda id="retorno.reabordagem.kpi.emReabordagem" /></span>
        </div>
        <div className={`kpi ${c.aguardando ? "destaque" : ""}`}>
          <b>{c.aguardando ?? 0}</b>
          <span>envios aguardando aprovação <Ajuda id="retorno.reabordagem.kpi.aguardando" /></span>
        </div>
        <div className="kpi">
          <b>{c.responderam ?? 0}</b>
          <span>responderam · atender na conversa <Ajuda id="retorno.reabordagem.kpi.responderam" /></span>
        </div>
        <div className="kpi">
          <b>{c.voltaramMes ?? 0}</b>
          <span>voltaram este mês (sinal ou consulta) <Ajuda id="retorno.reabordagem.kpi.voltaram" /></span>
        </div>
        <div className="kpi">
          <b>{c.semRespostaMes ?? 0}</b>
          <span>sem resposta este mês <Ajuda id="retorno.reabordagem.kpi.semResposta" /></span>
        </div>
        <div className="kpi">
          <b>{c.optOutMes ?? 0}</b>
          <span>pediram para sair este mês <Ajuda id="retorno.reabordagem.kpi.optOut" /></span>
        </div>
      </div>

      {q.data && q.data.modelos.length === 0 && (
        <div className="aviso atencao" style={{ marginBottom: 12 }}>
          Nenhum modelo de mensagem de reabordagem aprovado pela Meta e pelo Dr. João. Fora da janela de 24 h o envio só sai com um modelo: cadastre abaixo.
        </div>
      )}

      <div className="cartao" style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <div className="chips">
            <button className={`chip ${origem === "" ? "ativo" : ""}`} onClick={() => setOrigem("")}>
              Todas
            </button>
            <button className={`chip ${origem === "primeira" ? "ativo" : ""}`} onClick={() => setOrigem("primeira")}>
              1ª consulta · {c.primeiraConsulta ?? 0}
            </button>
            <button className={`chip ${origem === "protocolo" ? "ativo" : ""}`} onClick={() => setOrigem("protocolo")}>
              Protocolo não fechado · {c.protocolo ?? 0}
            </button>
            <Ajuda id="retorno.reabordagem.filtroOrigem" />
          </div>
          <div className="segmentos" style={{ marginLeft: "auto", width: 230, gridTemplateColumns: "1fr 1fr" }}>
            <button className={situacao === "ativas" ? "ativo" : ""} onClick={() => setSituacao("ativas")}>
              Em andamento
            </button>
            <button className={situacao === "encerradas" ? "ativo" : ""} onClick={() => setSituacao("encerradas")}>
              Encerradas
            </button>
          </div>
          <Ajuda id="retorno.reabordagem.filtroSituacao" />
        </div>
        <div className="rolagem">
          {q.isLoading ? (
            <div className="vazio">Carregando…</div>
          ) : linhas.length === 0 ? (
            <div className="vazio">
              {situacao === "ativas"
                ? "Ninguém em reabordagem. Os contatos entram sozinhos (objeção sem resposta, sinal expirado) ou pela tela de Conversas."
                : "Nenhuma reabordagem encerrada ainda."}
            </div>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Paciente <Ajuda id="retorno.reabordagem.lista" /></th>
                  <th>Origem</th>
                  <th>Objeção</th>
                  <th>Resposta usada <Ajuda id="retorno.reabordagem.respostaUsada" /></th>
                  <th>Cadência <Ajuda id="retorno.reabordagem.cadencia" /></th>
                  <th>Próximo envio</th>
                  <th>Situação <Ajuda id="retorno.reabordagem.situacao" /></th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <Fragment key={l.id}>
                    <tr className={`clicavel ${aberta === l.id ? "sel" : ""}`} onClick={() => setAberta(aberta === l.id ? null : l.id)}>
                      <td>
                        <b>{l.nome}</b>
                        {l.automatica && <div className="mudo" style={{ fontSize: 11 }}>entrou sozinho</div>}
                      </td>
                      <td>{ORIGENS[l.origem]}</td>
                      <td>{l.objecaoCategoria ? OBJ[l.objecaoCategoria] ?? l.objecaoCategoria : "—"}</td>
                      <td className="mudo">{l.respostaNumero ? `#${l.respostaNumero}${l.gatilho ? ` · “${l.gatilho.slice(0, 28)}”` : ""}` : "—"}</td>
                      <td>{l.passo < l.totalPassos ? `${l.passo + 1} de ${l.totalPassos}` : `${l.totalPassos} de ${l.totalPassos} enviados`}</td>
                      <td>{["ativa", "aguarda_aprovacao"].includes(l.status) ? dataHora(l.proximoEnvioEm) : "—"}</td>
                      <td>
                        <span className={`pilula ${STATUS[l.status]?.[1] ?? "p-cinza"}`}>{STATUS[l.status]?.[0] ?? l.status}</span>
                        {l.encerradaMotivo && l.status === "encerrada" && <div className="mudo" style={{ fontSize: 11 }}>{MOTIVOS[l.encerradaMotivo] ?? l.encerradaMotivo}</div>}
                      </td>
                    </tr>
                    {aberta === l.id && (
                      <tr>
                        <td colSpan={7} style={{ background: "#fbf4e6" }}>
                          <Painel linha={l} modelos={q.data!.modelos} fechar={() => setAberta(null)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      </>
      )}

      <Modelos podeEditar={pode("objecoes:editar")} podeAprovar={pode("objecoes:aprovar")} />
    </>
  );
}

function Painel({ linha, modelos, fechar }: { linha: Linha; modelos: Dados["modelos"]; fechar: () => void }) {
  const qc = useQueryClient();
  const [template, setTemplate] = useState(linha.previa?.template ?? modelos[0]?.nome ?? "");
  const modelo = modelos.find((m) => m.nome === template);
  const [params, setParams] = useState<string[]>(linha.previa?.parametros ?? []);
  const [livre, setLivre] = useState(false);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const envios = useQuery({
    queryKey: ["reabordagem-envios", linha.id],
    queryFn: () => api<{ passo: number; situacao: string; texto: string | null; em: string; template: string | null }[]>(`/api/reabordagens/${linha.id}/envios`),
  });
  const agir = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo?: unknown }) => api(`/api/reabordagens/${linha.id}/${rota}`, { corpo: corpo ?? {} }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reabordagens"] });
      qc.invalidateQueries({ queryKey: ["inicio"] });
      fechar();
    },
    onError: (e) => setErro((e as Error).message),
  });
  const total = modelo ? nParams(modelo.corpo) : 0;
  const lista = Array.from({ length: total }, (_, i) => params[i] ?? "");

  return (
    <div className="painel-reab">
      <div>
        {linha.status === "aguarda_aprovacao" ? (
          <>
            <div className="rotulo-pequeno">Envio {linha.passo + 1} de {linha.totalPassos} · confira e aprove <Ajuda id="retorno.reabordagem.painel" /></div>
            {linha.janelaAberta && (
              <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
                <input type="checkbox" checked={livre} onChange={(e) => setLivre(e.target.checked)} />
                Janela de 24 h aberta: escrever texto livre em vez do modelo <Ajuda id="retorno.reabordagem.textoLivre" />
              </label>
            )}
            {livre ? (
              <textarea className="campo-resposta" rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Mensagem para o paciente" aria-label="Texto livre" />
            ) : modelos.length === 0 ? (
              <div className="aviso atencao">Sem modelo aprovado para reabordagem. Cadastre e aprove um modelo na seção abaixo.</div>
            ) : (
              <>
                <div className="campo" style={{ marginBottom: 8 }}>
                  <label htmlFor={`tpl-${linha.id}`}>Modelo <Ajuda id="retorno.reabordagem.modeloEnvio" /></label>
                  <select id={`tpl-${linha.id}`} value={template} onChange={(e) => setTemplate(e.target.value)}>
                    {modelos.map((m) => (
                      <option key={m.nome} value={m.nome}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
                {lista.map((v, i) => (
                  <div className="campo" key={i} style={{ marginBottom: 8 }}>
                    <label htmlFor={`p-${linha.id}-${i}`}>{`{{${i + 1}}}`}{i === 0 ? " · primeiro nome" : ""}</label>
                    <input id={`p-${linha.id}-${i}`} value={v} onChange={(e) => setParams(Object.assign([...lista], { [i]: e.target.value }))} />
                  </div>
                ))}
                {modelo && <div className="bolha sai previa">{renderizar(modelo.corpo, lista)}</div>}
              </>
            )}
            {erro && <div className="aviso erro" style={{ marginTop: 8 }}>{erro}</div>}
            <div className="acoes-linha" style={{ marginTop: 10 }}>
              <button
                className="botao primario"
                disabled={agir.isPending || (livre ? !texto.trim() : !modelo || lista.some((p) => !p.trim()))}
                onClick={() => agir.mutate({ rota: "aprovar", corpo: livre ? { texto } : { template, parametros: lista } })}
              >
                Aprovar envio
              </button>
              <Ajuda id="retorno.reabordagem.aprovar" />
              <button className="botao" onClick={() => agir.mutate({ rota: "pular" })}>
                Pular este envio
              </button>
              <Ajuda id="retorno.reabordagem.pular" />
              <button className="botao" onClick={() => agir.mutate({ rota: "adiar", corpo: { dias: 3 } })}>
                Adiar 3 dias
              </button>
              <Ajuda id="retorno.reabordagem.adiar3" />
              <button className="botao perigo" onClick={() => agir.mutate({ rota: "encerrar", corpo: { motivo: "desistiu" } })}>
                Encerrar
              </button>
              <Ajuda id="retorno.reabordagem.encerrar" />
            </div>
          </>
        ) : linha.status === "ativa" ? (
          <>
            <div className="mudo">Próximo envio programado para {dataHora(linha.proximoEnvioEm)}. Ele aparece aqui para aprovação nesse dia.</div>
            <div className="acoes-linha" style={{ marginTop: 10 }}>
              <button className="botao" onClick={() => agir.mutate({ rota: "adiar", corpo: { dias: 7 } })}>
                Adiar 7 dias
              </button>
              <Ajuda id="retorno.reabordagem.adiar7" />
              <button className="botao" onClick={() => agir.mutate({ rota: "encerrar", corpo: { motivo: "voltou" } })}>
                Marcar que voltou
              </button>
              <Ajuda id="retorno.reabordagem.voltou" />
              <button className="botao perigo" onClick={() => agir.mutate({ rota: "encerrar", corpo: { motivo: "desistiu" } })}>
                Encerrar
              </button>
              <Ajuda id="retorno.reabordagem.encerrar" />
            </div>
          </>
        ) : linha.status === "respondeu" ? (
          <>
            <div className="aviso ok">O paciente respondeu: a cadência parou. Continue pela conversa.</div>
            <div className="acoes-linha" style={{ marginTop: 10 }}>
              <button className="botao" onClick={() => agir.mutate({ rota: "encerrar", corpo: { motivo: "voltou" } })}>
                Marcar que voltou
              </button>
              <Ajuda id="retorno.reabordagem.voltou" />
              <button className="botao" onClick={() => agir.mutate({ rota: "encerrar", corpo: { motivo: "desistiu" } })}>
                Encerrar
              </button>
              <Ajuda id="retorno.reabordagem.encerrar" />
            </div>
          </>
        ) : (
          <div className="mudo">Reabordagem encerrada{linha.encerradaMotivo ? ` (${MOTIVOS[linha.encerradaMotivo] ?? linha.encerradaMotivo})` : ""}.</div>
        )}
        {linha.conversaId && (
          <>
            <Link className="botao" style={{ marginTop: 10 }} to={`/conversas?c=${linha.conversaId}`}>
              Abrir conversa
            </Link>{" "}
            <Ajuda id="retorno.reabordagem.abrirConversa" />
          </>
        )}
      </div>
      <div>
        <div className="rotulo-pequeno">Envios anteriores <Ajuda id="retorno.reabordagem.enviosAnteriores" /></div>
        {envios.data?.length ? (
          envios.data.map((e) => (
            <div key={e.passo} className="versao">
              <div className="mudo" style={{ fontSize: 12 }}>
                Envio {e.passo + 1} · {dataHora(e.em)} · {e.situacao === "pulado" ? "pulado" : e.template ? `modelo ${e.template}` : "texto livre"}
              </div>
              {e.texto && <div>{e.texto}</div>}
            </div>
          ))
        ) : (
          <div className="mudo">Nenhum envio ainda.</div>
        )}
      </div>
    </div>
  );
}

function Modelos({ podeEditar, podeAprovar }: { podeEditar: boolean; podeAprovar: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["templates"], queryFn: () => api<Modelo[]>("/api/templates") });
  const vazio = { nome: "", categoria: "marketing", uso: "reabordagem", corpo: "", statusMeta: "PENDING" };
  const [form, setForm] = useState<typeof vazio | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["templates"] });
    qc.invalidateQueries({ queryKey: ["reabordagens"] });
  };
  const salvar = useMutation({
    mutationFn: () => api(`/api/templates/${encodeURIComponent(form!.nome)}`, { metodo: "PUT", corpo: { categoria: form!.categoria, uso: form!.uso, corpo: form!.corpo, statusMeta: form!.statusMeta } }),
    onSuccess: () => {
      setForm(null);
      setMsg({ tipo: "ok", texto: "Modelo salvo. O Dr. João precisa aprovar o texto." });
      recarregar();
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const aprovar = useMutation({
    mutationFn: ({ nome, acao }: { nome: string; acao: string }) => api(`/api/templates/${encodeURIComponent(nome)}/${acao}`, { corpo: {} }),
    onSuccess: recarregar,
  });
  const sinc = useMutation({
    mutationFn: () => api<{ atualizados: number }>("/api/templates-sincronizar", { corpo: {} }),
    onSuccess: (r) => {
      setMsg({ tipo: "ok", texto: `${r.atualizados} modelos atualizados da Meta.` });
      recarregar();
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });

  return (
    <div className="cartao">
      <h2 style={{ flexWrap: "wrap" }}>
        Modelos de mensagem (templates)
        <Ajuda id="retorno.modelos" />
        <span className="mudo" style={{ fontWeight: 500, fontSize: 13 }}>fora da janela de 24 h só sai modelo aprovado pela Meta e pelo Dr. João</span>
        {podeEditar && (
          <span className="acoes-linha" style={{ marginLeft: "auto" }}>
            <button className="botao" onClick={() => sinc.mutate()} disabled={sinc.isPending}>
              Sincronizar com a Meta
            </button>
            <Ajuda id="retorno.modelos.sincronizar" />
            <button className="botao primario" onClick={() => setForm(vazio)}>
              + Modelo
            </button>
            <Ajuda id="retorno.modelos.novo" />
          </span>
        )}
      </h2>
      {msg && <div className={`aviso ${msg.tipo === "ok" ? "ok" : "erro"}`} style={{ marginBottom: 10 }}>{msg.texto}</div>}
      {form && (
        <div className="form-modelo">
          <div className="campo">
            <label htmlFor="tm-nome">Nome exato na Meta <Ajuda id="retorno.modelos.nome" /></label>
            <input id="tm-nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value.toLowerCase() })} placeholder="reabordagem_preco_1" />
          </div>
          <div className="campo">
            <label htmlFor="tm-uso">Uso <Ajuda id="retorno.modelos.uso" /></label>
            <select id="tm-uso" value={form.uso} onChange={(e) => setForm({ ...form, uso: e.target.value })}>
              <option value="reabordagem">Reabordagem</option>
              <option value="lembrete">Lembrete de consulta</option>
              <option value="vaga">Vaga liberada (lista de espera)</option>
              <option value="retorno">Lembrete de retorno</option>
              <option value="aplicacao">Lembrete de aplicação</option>
              <option value="fim_tratamento">Fim de tratamento</option>
              <option value="reativacao">Reativação</option>
              <option value="outro">Outro</option>
            </select>
          </div>
          <div className="campo">
            <label htmlFor="tm-cat">Categoria na Meta <Ajuda id="retorno.modelos.categoria" /></label>
            <select id="tm-cat" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
              <option value="marketing">Marketing</option>
              <option value="utility">Utilidade</option>
            </select>
          </div>
          <div className="campo">
            <label htmlFor="tm-st">Status na Meta <Ajuda id="retorno.modelos.status" /></label>
            <select id="tm-st" value={form.statusMeta} onChange={(e) => setForm({ ...form, statusMeta: e.target.value })}>
              <option value="PENDING">Em análise</option>
              <option value="APPROVED">Aprovado</option>
              <option value="REJECTED">Rejeitado</option>
            </select>
          </div>
          <div className="campo" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="tm-corpo">Texto (use {"{{1}}"} para o primeiro nome) <Ajuda id="retorno.modelos.texto" /></label>
            <textarea id="tm-corpo" rows={4} value={form.corpo} onChange={(e) => setForm({ ...form, corpo: e.target.value })} placeholder="Oi, {{1}}! Passando para saber se ficou alguma dúvida sobre a consulta com o Dr. João…" />
            <div className="ajuda">O texto precisa ser igual ao cadastrado na Meta. Depois de salvo, o Dr. João aprova aqui.</div>
          </div>
          <div className="acoes-linha" style={{ gridColumn: "1 / -1" }}>
            <button className="botao primario" disabled={!form.nome || form.corpo.length < 5 || salvar.isPending} onClick={() => salvar.mutate()}>
              Salvar modelo
            </button>
            <Ajuda id="retorno.modelos.salvar" />
            <button className="botao" onClick={() => setForm(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {q.data?.length === 0 ? (
        <div className="mudo">Nenhum modelo cadastrado.</div>
      ) : (
        <div className="rolagem">
          <table className="tabela">
            <thead>
              <tr>
                <th>Modelo</th>
                <th>Uso</th>
                <th>Texto</th>
                <th>Meta <Ajuda id="retorno.modelos.meta" /></th>
                <th>Dr. João <Ajuda id="retorno.modelos.drJoao" /></th>
                <th><Ajuda id="retorno.modelos.acoes" /></th>
              </tr>
            </thead>
            <tbody>
              {q.data?.map((m) => (
                <tr key={m.nome}>
                  <td>
                    <code>{m.nome}</code>
                    <div className="mudo" style={{ fontSize: 11 }}>{m.categoria}</div>
                  </td>
                  <td>{m.uso}</td>
                  <td className="mudo" style={{ maxWidth: 380 }}>
                    <div className="duas-linhas">{m.corpo}</div>
                  </td>
                  <td>
                    <span className={`pilula ${m.statusMeta === "APPROVED" ? "p-verde" : m.statusMeta === "REJECTED" ? "p-vermelho" : m.statusMeta ? "p-amarelo" : ""}`}>
                      {m.statusMeta === "APPROVED" ? "Aprovado" : m.statusMeta === "REJECTED" ? "Rejeitado" : m.statusMeta ? "Em análise" : "Não enviado"}
                    </span>
                  </td>
                  <td>
                    {m.aprovadoDrJoao ? <span className="pilula p-verde">Aprovado</span> : <span className="pilula p-laranja">Pendente</span>}
                    {m.aprovadoPor && <div className="mudo" style={{ fontSize: 11 }}>{m.aprovadoPor}</div>}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {podeAprovar && (
                      <button className="botao" onClick={() => aprovar.mutate({ nome: m.nome, acao: m.aprovadoDrJoao ? "reprovar" : "aprovar" })}>
                        {m.aprovadoDrJoao ? "Retirar aprovação" : "Aprovar texto"}
                      </button>
                    )}{" "}
                    {podeEditar && (
                      <button className="botao" onClick={() => setForm({ nome: m.nome, categoria: m.categoria, uso: m.uso, corpo: m.corpo, statusMeta: m.statusMeta ?? "PENDING" })}>
                        Editar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
