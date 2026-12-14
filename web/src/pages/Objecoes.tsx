import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";

interface Objecao {
  id: string;
  numero: number;
  categoria: string;
  gatilho: string;
  resposta: string | null;
  proposta: string | null;
  versao: number;
  status: "curadoria" | "aguarda_aprovacao" | "aprovada" | "arquivada";
  regra: string | null;
  origem: string | null;
  motivoDevolucao: string | null;
  aprovadaEm: string | null;
  aprovadaPor: string | null;
  usos: number;
  fechou: number;
  avisos: string[];
}
interface Lista {
  objecoes: Objecao[];
  contagens: Record<string, number>;
}
interface Curadoria {
  novas: { id: string; categoria: string; texto: string; em: string }[];
  porCategoria: { categoria: string; n: number }[];
  categoriasSemResposta: { categoria: string; n: number }[];
}
interface Versao {
  versao: number;
  resposta: string;
  em: string;
  autor: string | null;
  aprovadaPor: string | null;
}

const CATEGORIAS: Record<string, string> = { preco: "Preço", decisao: "Decisão", agenda: "Agenda", distancia: "Distância", convenio: "Convênio", outra: "Outra" };
const STATUS: Record<Objecao["status"], [string, string]> = {
  aprovada: ["Aprovada", "p-verde"],
  aguarda_aprovacao: ["Aguarda Dr. João", "p-laranja"],
  curadoria: ["Em curadoria", "p-cinza"],
  arquivada: ["Arquivada", "p-cinza"],
};
const ABAS: [string, string][] = [
  ["", "Todas"],
  ["aprovada", "Aprovadas"],
  ["aguarda_aprovacao", "Aguardando aprovação"],
  ["curadoria", "Em curadoria"],
  ["arquivada", "Arquivadas"],
];

type Selecao = { tipo: "nova"; categoria?: string; gatilho?: string; ocorrenciaId?: string } | { tipo: "existente"; id: string } | null;

export function Objecoes({ pode }: { pode: (p: string) => boolean }) {
  const podeEditar = pode("objecoes:editar");
  const podeAprovar = pode("objecoes:aprovar");
  const [status, setStatus] = useState(podeAprovar ? "aguarda_aprovacao" : "aprovada");
  const [categoria, setCategoria] = useState("");
  const [sel, setSel] = useState<Selecao>(null);

  const q = useQuery({
    queryKey: ["objecoes", status, categoria],
    queryFn: () => api<Lista>(`/api/objecoes?${new URLSearchParams({ ...(status ? { status } : {}), ...(categoria ? { categoria } : {}) })}`),
  });
  const cur = useQuery({ queryKey: ["objecoes-curadoria"], queryFn: () => api<Curadoria>("/api/objecoes/curadoria"), enabled: podeEditar, refetchInterval: 30_000 });

  // Lista completa para o "vincular" da curadoria e para achar a selecionada fora do filtro.
  const todas = useQuery({ queryKey: ["objecoes", "", ""], queryFn: () => api<Lista>("/api/objecoes") });
  const selecionada = sel?.tipo === "existente" ? todas.data?.objecoes.find((o) => o.id === sel.id) ?? q.data?.objecoes.find((o) => o.id === sel.id) : null;
  const total = todas.data?.contagens.total ?? 0;

  const exportar = () => {
    const aprovadas = (todas.data?.objecoes ?? []).filter((o) => o.resposta && o.status !== "arquivada");
    const txt =
      `Banco de quebra de objeções · Clínica HE\nRespostas aprovadas pelo Dr. João · gerado em ${dataHora(new Date().toISOString())}\n\n` +
      aprovadas
        .map((o) => `#${o.numero} · ${CATEGORIAS[o.categoria] ?? o.categoria} · v${o.versao}\nQuando o paciente diz: "${o.gatilho}"\nResposta: ${o.resposta}\n`)
        .join("\n");
    const url = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "banco-de-objecoes-clinica-he.txt" });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="topo">
        <div>
          <h1>
            S5 · Banco de quebra de <span className="sem-quebra">objeções <Ajuda id="atendimento.objecoes" /></span>
          </h1>
          <div className="sub">Respostas aprovadas pelo Dr. João. A IA só usa o que está aprovado; recepção e comercial usam pela tela de Conversas.</div>
        </div>
        <div className="acoes">
          <button className="botao" onClick={exportar} disabled={!total}>
            Exportar para treinamento
          </button>
          <Ajuda id="atendimento.objecoes.exportar" />
          {podeEditar && (
            <>
              <button className="botao primario" onClick={() => setSel({ tipo: "nova" })}>
                + Nova resposta
              </button>
              <Ajuda id="atendimento.objecoes.nova" />
            </>
          )}
        </div>
      </div>

      <div className="abas" role="tablist" style={{ margin: "0 0 10px", padding: 0 }}>
        {ABAS.map(([k, r]) => {
          const n = k ? todas.data?.contagens[k] ?? 0 : total;
          return (
            <button key={k} role="tab" aria-selected={status === k} className={`aba ${status === k ? "ativa" : ""}`} onClick={() => setStatus(k)}>
              {r} <span className={`contador ${k === "aguarda_aprovacao" && n ? "laranja" : ""}`}>{n}</span>
            </button>
          );
        })}
        <Ajuda id="atendimento.objecoes.abas" />
      </div>
      <div className="chips" style={{ marginBottom: 12 }}>
        {[["", "Todas as categorias"], ...Object.entries(CATEGORIAS)].map(([k, r]) => (
          <button key={k} className={`chip ${categoria === k ? "ativo" : ""}`} onClick={() => setCategoria(k ?? "")}>
            {r}
          </button>
        ))}
        <Ajuda id="atendimento.objecoes.categorias" />
      </div>

      <div className="grade g-objecoes">
        <div className="cartao rolagem">
          {q.isLoading ? (
            <div className="vazio">Carregando…</div>
          ) : !q.data?.objecoes.length ? (
            <div className="vazio">
              {status === "aguarda_aprovacao" ? "Nenhuma resposta aguardando aprovação." : "Nenhuma objeção aqui."}
              {podeEditar && !total && " Comece por “+ Nova resposta” ou pela curadoria ao lado."}
            </div>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th>#</th>
                  <th>
                    Objeção <Ajuda id="atendimento.objecoes.lista" />
                  </th>
                  <th>Resposta</th>
                  <th className="num">
                    Usos <Ajuda id="atendimento.objecoes.usos" />
                  </th>
                  <th className="num">
                    Fechou <Ajuda id="atendimento.objecoes.fechou" />
                  </th>
                  <th>
                    Situação <Ajuda id="atendimento.objecoes.situacao" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {q.data.objecoes.map((o) => (
                  <tr key={o.id} className={`clicavel ${selecionada?.id === o.id ? "sel" : ""}`} onClick={() => setSel({ tipo: "existente", id: o.id })}>
                    <td className="mudo">{o.numero}</td>
                    <td>
                      <b>“{o.gatilho}”</b>
                      <div className="mudo" style={{ fontSize: 12 }}>{CATEGORIAS[o.categoria] ?? o.categoria}</div>
                    </td>
                    <td className="mudo" style={{ maxWidth: 320 }}>
                      <div className="duas-linhas">{o.resposta ?? o.proposta ?? "—"}</div>
                    </td>
                    <td className="num">{o.usos}</td>
                    <td className="num">
                      <b>{o.usos ? `${Math.round((o.fechou / o.usos) * 100)}%` : "—"}</b>
                    </td>
                    <td>
                      <span className={`pilula ${STATUS[o.status][1]}`}>{STATUS[o.status][0]}</span>
                      {o.status === "aprovada" && o.proposta && <div className="mudo" style={{ fontSize: 11, marginTop: 3 }}>revisão em rascunho</div>}
                      {o.status === "aguarda_aprovacao" && o.resposta && <div className="mudo" style={{ fontSize: 11, marginTop: 3 }}>v{o.versao} em uso · revisão aguardando</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>
            Usos = rascunhos enviados que citaram a resposta. Fechou = dessas conversas, quantas pagaram o sinal depois.
          </div>
        </div>

        <div style={{ display: "grid", gap: 14 }}>
          {sel ? (
            <Editor
              key={sel.tipo === "existente" ? sel.id : `nova-${sel.ocorrenciaId ?? ""}`}
              sel={sel}
              objecao={selecionada ?? null}
              podeEditar={podeEditar}
              podeAprovar={podeAprovar}
              aoCriar={(id) => setSel({ tipo: "existente", id })}
              fechar={() => setSel(null)}
            />
          ) : null}
          {podeEditar && cur.data && (
            <CuradoriaCartao dados={cur.data} objecoes={todas.data?.objecoes ?? []} criar={(c, g, oc) => setSel({ tipo: "nova", categoria: c, gatilho: g, ocorrenciaId: oc })} />
          )}
          {!sel && !podeEditar && <div className="cartao mudo">Clique numa objeção para ver a resposta aprovada e o histórico.</div>}
        </div>
      </div>
    </>
  );
}

function CuradoriaCartao({ dados, objecoes, criar }: { dados: Curadoria; objecoes: Objecao[]; criar: (cat: string, gatilho: string, ocorrenciaId: string) => void }) {
  const qc = useQueryClient();
  const [vinculando, setVinculando] = useState<string | null>(null);
  const tratar = useMutation({
    mutationFn: ({ id, acao, objecaoId }: { id: string; acao: string; objecaoId?: string }) => api(`/api/objecoes/ocorrencias/${id}/${acao}`, { corpo: { objecaoId } }),
    onSuccess: () => {
      setVinculando(null);
      qc.invalidateQueries({ queryKey: ["objecoes-curadoria"] });
    },
  });
  const ativas = objecoes.filter((o) => o.status !== "arquivada");
  return (
    <div className="cartao">
      <h2>
        Curadoria <span className="pilula p-laranja">{dados.novas.length} novas</span>
        <Ajuda id="atendimento.objecoes.curadoria" />
      </h2>
      {dados.categoriasSemResposta.length > 0 && (
        <div className="aviso atencao" style={{ marginBottom: 10 }}>
          Sem resposta aprovada:{" "}
          {dados.categoriasSemResposta.map((c) => `${CATEGORIAS[c.categoria] ?? c.categoria} (${c.n} ${c.n === 1 ? "vez" : "vezes"} em 30 dias)`).join(", ")}.
        </div>
      )}
      {dados.novas.length === 0 ? (
        <div className="mudo">Nenhuma objeção nova detectada nas conversas. As frases que a IA classifica como objeção aparecem aqui.</div>
      ) : (
        <ul className="lista-curadoria">
          {dados.novas.map((n) => (
            <li key={n.id}>
              <div>
                <b>“{n.texto}”</b>
                <div className="mudo" style={{ fontSize: 12 }}>
                  {CATEGORIAS[n.categoria] ?? n.categoria} · {dataHora(n.em)}
                </div>
              </div>
              {vinculando === n.id ? (
                <select
                  autoFocus
                  aria-label="Vincular a uma objeção existente"
                  defaultValue=""
                  onChange={(e) => e.target.value && tratar.mutate({ id: n.id, acao: "vincular", objecaoId: e.target.value })}
                  onBlur={() => setVinculando(null)}
                >
                  <option value="">Escolha…</option>
                  {ativas.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.numero} · “{o.gatilho.slice(0, 40)}”
                    </option>
                  ))}
                </select>
              ) : (
                <div className="acoes-linha">
                  <button className="botao" onClick={() => criar(n.categoria, n.texto, n.id)}>
                    Criar resposta
                  </button>
                  {ativas.length > 0 && (
                    <button className="botao" onClick={() => setVinculando(n.id)}>
                      Já existe
                    </button>
                  )}
                  <button className="botao perigo" onClick={() => tratar.mutate({ id: n.id, acao: "ignorar" })} title="Não é objeção">
                    Ignorar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Editor({
  sel,
  objecao,
  podeEditar,
  podeAprovar,
  aoCriar,
  fechar,
}: {
  sel: NonNullable<Selecao>;
  objecao: Objecao | null;
  podeEditar: boolean;
  podeAprovar: boolean;
  aoCriar: (id: string) => void;
  fechar: () => void;
}) {
  const qc = useQueryClient();
  const nova = sel.tipo === "nova";
  const [categoria, setCategoria] = useState(nova ? sel.categoria ?? "preco" : objecao?.categoria ?? "preco");
  const [gatilho, setGatilho] = useState(nova ? sel.gatilho ?? "" : objecao?.gatilho ?? "");
  const [proposta, setProposta] = useState(nova ? "" : objecao?.proposta ?? "");
  const [regra, setRegra] = useState(nova ? "sem conteúdo clínico" : objecao?.regra ?? "");
  const [textoAprovacao, setTextoAprovacao] = useState(objecao?.proposta ?? "");
  const [motivo, setMotivo] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  useEffect(() => {
    if (objecao && objecao.status === "aguarda_aprovacao") setTextoAprovacao(objecao.proposta ?? "");
  }, [objecao?.proposta, objecao?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Em tela estreita o editor fica abaixo da tabela: rola até ele ao abrir.
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(max-width: 1250px)").matches) raiz.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const versoes = useQuery({
    queryKey: ["objecao-versoes", objecao?.id], placeholderData: undefined,
    queryFn: () => api<Versao[]>(`/api/objecoes/${objecao!.id}/versoes`),
    enabled: !!objecao && objecao.versao > 0,
  });

  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["objecoes"] });
    qc.invalidateQueries({ queryKey: ["objecoes-curadoria"] });
    qc.invalidateQueries({ queryKey: ["objecao-versoes"] });
    qc.invalidateQueries({ queryKey: ["inicio"] });
  };
  const chamar = useMutation({
    mutationFn: async ({ rota, corpo, metodo }: { rota: string; corpo?: unknown; metodo?: string }) => api<{ id?: string; texto?: string }>(rota, { corpo: corpo ?? {}, metodo }),
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });

  const salvar = async (depois?: "enviar") => {
    setMsg(null);
    let id = objecao?.id;
    if (nova) {
      const r = await chamar.mutateAsync({ rota: "/api/objecoes", corpo: { categoria, gatilho, proposta: proposta || null, regra, ocorrenciaId: sel.ocorrenciaId ?? null } });
      id = r.id;
    } else {
      await chamar.mutateAsync({ rota: `/api/objecoes/${id}`, metodo: "PATCH", corpo: { categoria, gatilho, proposta: proposta || null, regra } });
    }
    if (depois === "enviar") await chamar.mutateAsync({ rota: `/api/objecoes/${id}/enviar` });
    setMsg({ tipo: "ok", texto: depois === "enviar" ? "Enviada para o Dr. João aprovar." : "Salvo." });
    recarregar();
    if (nova && id) aoCriar(id);
  };
  const sugerir = async () => {
    setMsg(null);
    const r = await chamar.mutateAsync({ rota: "/api/objecoes/sugerir", corpo: { categoria, gatilho, atual: proposta || objecao?.resposta || null } });
    if (r.texto) setProposta(r.texto);
  };
  const acao = async (rota: string, corpo?: unknown, texto?: string) => {
    setMsg(null);
    await chamar.mutateAsync({ rota: `/api/objecoes/${objecao!.id}/${rota}`, corpo });
    if (texto) setMsg({ tipo: "ok", texto });
    setMotivo(null);
    recarregar();
  };

  if (!nova && !objecao) return null;
  const arquivada = objecao?.status === "arquivada";
  const aguardando = objecao?.status === "aguarda_aprovacao";
  const editavel = podeEditar && !arquivada;
  const avisosPropostas = avisosLocais(proposta);

  return (
    <div className="cartao" ref={raiz}>
      <h2 style={{ flexWrap: "wrap" }}>
        {nova ? "Nova resposta" : `#${objecao!.numero} · ${CATEGORIAS[objecao!.categoria] ?? objecao!.categoria}`}
        <Ajuda id="atendimento.objecoes.editor" />
        {objecao && <span className={`pilula ${STATUS[objecao.status][1]}`}>{STATUS[objecao.status][0]}</span>}
        {objecao && objecao.versao > 0 && <span className="pilula p-cinza">v{objecao.versao}</span>}
        <button className="botao" style={{ marginLeft: "auto" }} onClick={fechar} aria-label="Fechar">
          ✕
        </button>
      </h2>

      {objecao?.motivoDevolucao && (
        <div className="aviso atencao" style={{ marginBottom: 10 }}>
          <b>Devolvida pelo Dr. João:</b> {objecao.motivoDevolucao}
        </div>
      )}

      {objecao?.resposta && (
        <div style={{ marginBottom: 12 }}>
          <div className="rotulo-pequeno">
            Resposta em uso pela IA <Ajuda id="atendimento.objecoes.emUso" />
          </div>
          <div className="caixa-texto">{objecao.resposta}</div>
          <div className="mudo" style={{ fontSize: 12, marginTop: 4 }}>
            Aprovada por {objecao.aprovadaPor ?? "—"} em {dataHora(objecao.aprovadaEm)}
            {objecao.regra && ` · regra: ${objecao.regra}`}
          </div>
        </div>
      )}

      {aguardando && podeAprovar && (
        <div className="aprovacao">
          <div className="rotulo-pequeno">
            Proposta para aprovar{objecao!.resposta ? " (substitui a atual)" : ""} <Ajuda id="atendimento.objecoes.aprovacao" claro />
          </div>
          <div className="mudo" style={{ fontSize: 12, marginBottom: 4 }}>Quando o paciente diz: “{objecao!.gatilho}”. Você pode ajustar o texto antes de aprovar.</div>
          <textarea value={textoAprovacao} onChange={(e) => setTextoAprovacao(e.target.value)} rows={5} aria-label="Texto a aprovar" />
          {avisosLocais(textoAprovacao).length > 0 && <AvisoClinico termos={avisosLocais(textoAprovacao)} />}
          {motivo === null ? (
            <div className="acoes-linha" style={{ marginTop: 8 }}>
              <button className="botao primario" disabled={!textoAprovacao.trim() || chamar.isPending} onClick={() => acao("aprovar", { texto: textoAprovacao }, "Aprovada. A IA já usa esta resposta.")}>
                Aprovar
              </button>
              <Ajuda id="atendimento.objecoes.aprovar" claro />
              <button className="botao" onClick={() => setMotivo("")}>
                Devolver
              </button>
              <Ajuda id="atendimento.objecoes.devolver" claro />
            </div>
          ) : (
            <div className="linha-instrucao">
              <input autoFocus placeholder="O que precisa mudar?" value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo da devolução" />
              <button className="botao primario" disabled={!motivo.trim()} onClick={() => acao("devolver", { motivo }, "Devolvida para ajuste.")}>
                Devolver
              </button>
              <button className="botao" onClick={() => setMotivo(null)}>
                Cancelar
              </button>
            </div>
          )}
        </div>
      )}

      {aguardando && !podeAprovar && (
        <div className="aviso info" style={{ marginBottom: 10 }}>
          Proposta enviada ao Dr. João. Enquanto ele não aprova, a IA continua usando {objecao!.resposta ? "a versão atual" : "nenhuma resposta para esta objeção"}.
        </div>
      )}

      {editavel && (
        <>
          <div className="campo">
            <label htmlFor="ob-cat">Categoria</label>
            <select id="ob-cat" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {Object.entries(CATEGORIAS).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="ob-gat">
              Como o paciente diz <Ajuda id="atendimento.objecoes.gatilho" />
            </label>
            <input id="ob-gat" value={gatilho} onChange={(e) => setGatilho(e.target.value)} placeholder="Ex.: Achei caro, vou pensar" />
          </div>
          <div className="campo">
            <label htmlFor="ob-prop">
              {objecao?.resposta ? "Nova versão proposta" : "Resposta proposta"} <Ajuda id="atendimento.objecoes.proposta" />
            </label>
            <textarea id="ob-prop" value={proposta} onChange={(e) => setProposta(e.target.value)} rows={5} placeholder="Texto na voz do Dr. João, curto e sem conteúdo clínico" />
            {avisosPropostas.length > 0 && <AvisoClinico termos={avisosPropostas} />}
          </div>
          <div className="campo">
            <label htmlFor="ob-regra">
              Regra <Ajuda id="atendimento.objecoes.regra" />
            </label>
            <input id="ob-regra" value={regra} onChange={(e) => setRegra(e.target.value)} />
          </div>
          <div className="acoes-linha">
            <button className="botao" disabled={!gatilho.trim() || chamar.isPending} onClick={() => salvar()}>
              Salvar
            </button>
            <button className="botao" disabled={!gatilho.trim() || chamar.isPending} onClick={sugerir}>
              ✦ Sugerir com IA
            </button>
            <Ajuda id="atendimento.objecoes.sugerir" />
            <button className="botao primario" disabled={!gatilho.trim() || !proposta.trim() || chamar.isPending} onClick={() => salvar("enviar")}>
              {aguardando ? "Atualizar proposta" : "Enviar para aprovação"}
            </button>
            <Ajuda id="atendimento.objecoes.enviar" />
          </div>
        </>
      )}

      {msg && (
        <div className={`aviso ${msg.tipo === "ok" ? "ok" : "erro"}`} style={{ marginTop: 10 }}>
          {msg.texto}
        </div>
      )}

      {objecao && podeEditar && (
        <button className="botao" style={{ marginTop: 12 }} onClick={() => acao(arquivada ? "reativar" : "arquivar")}>
          {arquivada ? "Reativar" : "Arquivar (a IA deixa de usar)"}
        </button>
      )}
      {objecao && podeEditar && <Ajuda id="atendimento.objecoes.arquivar" />}

      {objecao && objecao.versao > 0 && versoes.data && (
        <details style={{ marginTop: 12 }}>
          <summary className="mudo" style={{ cursor: "pointer" }}>Histórico de versões ({versoes.data.length})</summary>
          {versoes.data.map((v) => (
            <div key={v.versao} className="versao">
              <div className="mudo" style={{ fontSize: 12 }}>
                v{v.versao} · {dataHora(v.em)} · escrita por {v.autor ?? "—"} · aprovada por {v.aprovadaPor ?? "—"}
              </div>
              <div>{v.resposta}</div>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

function AvisoClinico({ termos }: { termos: string[] }) {
  return (
    <div className="aviso atencao" style={{ marginTop: 6 }}>
      Parece ter conteúdo clínico ({termos.join(", ")}). Respostas de objeção não podem orientar sobre dose, medicação ou exame.
    </div>
  );
}

// Mesmo critério do servidor (services/objecoes.ts), para avisar enquanto digita.
const TERMOS = [/\b\d+\s?(mg|mcg|ml|ui)\b/i, /\bdose(s|gem)?\b/i, /\bmedica(ção|mento|mentos)\b/i, /\brem[eé]dio/i, /\bdiagn[oó]stic/i, /\bcolateral|colaterais\b/i, /\bcontraindica/i, /\bresultado (do|de) exame/i, /\bsuspend(a|er)\b/i, /\bpode tomar\b/i];
function avisosLocais(t: string) {
  return TERMOS.map((r) => t.match(r)?.[0]).filter((x): x is string => !!x);
}
