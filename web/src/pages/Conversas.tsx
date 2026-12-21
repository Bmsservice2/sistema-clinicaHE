import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState } from "react";
import type React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";

interface ItemLista {
  id: string;
  nome: string;
  telefone: string;
  fila: string;
  status: string;
  classificacao: string | null;
  classificacaoDetalhe: { objecao?: string | null; urgente?: boolean } | null;
  naoLidas: number;
  optOut: boolean;
  janelaAte: string | null;
  ultimaMensagemEm: string | null;
  ultimoTexto: string | null;
  ultimaDirecao: string | null;
  rascunhoPronto: boolean;
  /** Achada pela busca com algum erro de letra: o nome só se parece com o digitado. */
  parecido?: boolean;
}

interface Mensagem {
  id: string;
  direcao: "entrada" | "saida";
  tipo: string;
  texto: string | null;
  status: string | null;
  erro: string | null;
  em: string;
  enviadaPor: string | null;
  rascunhoId: string | null;
}

interface Detalhe {
  conversa: {
    id: string;
    nome: string;
    nomeWhatsapp: string | null;
    telefone: string;
    fila: string;
    status: string;
    classificacao: string | null;
    classificacaoDetalhe: { objecao?: string | null; urgente?: boolean; resumo?: string } | null;
    janelaAte: string | null;
    optOut: boolean;
    podeResponder: boolean;
    origem: string | null;
    origemDetalhe: { como?: string; indicadoPor?: string | null; titulo?: string | null; trecho?: string } | null;
    primeiroContatoEm: string | null;
  };
  paciente: { id: string; medxId: number | null; numeroFicha: number | null; nome: string; origem: string | null; indicadoPor: string | null } | null;
  mensagens: Mensagem[];
  rascunho: { id: string; texto: string; modelo: string; instrucao: string | null; baseUsada: { trechos?: string[]; encaminharDrJoao?: boolean } | null; criadoEm: string } | null;
  lateral: {
    proximaConsulta: Consulta | null;
    ultimaConsulta: Consulta | null;
    cobrancas: { id: string; valor: string; status: string; expiraEm: string | null; pagaEm: string | null }[];
    consentimentos: { finalidade: string; situacao: string; baseLegal: string | null; em: string }[];
    reabordagem: { origem: string; passo: number; totalPassos: number; status: string } | null;
  };
}
interface Consulta {
  medxId: number;
  profissionalId: number | null;
  inicio: string;
  profissional: string | null;
  tipo: string | null;
  status: string | null;
  confirmacao: string | null;
}

export const ORIGENS_CONTATO: Record<string, string> = {
  anuncio: "Anúncio",
  instagram: "Instagram",
  google: "Google",
  site: "Site",
  indicacao: "Indicação",
  paciente_da_casa: "Paciente da casa",
  reativacao: "Reativação",
  outro: "Outro",
};

const CLASSES: Record<string, [string, string]> = {
  contato_novo: ["Contato novo", "p-verde"],
  agendamento: ["Agendar", "p-verde"],
  remarcacao: ["Remarcar", "p-azul"],
  confirmacao: ["Confirmação", "p-azul"],
  pagamento: ["Sinal", "p-amarelo"],
  objecao: ["Objeção", "p-laranja"],
  duvida: ["Dúvida", "p-cinza"],
  caso_clinico: ["Clínico", "p-roxo"],
  opt_out: ["Saiu", "p-vermelho"],
  outro: ["Rotina", "p-cinza"],
};
const OBJECOES: Record<string, string> = { preco: "preço", decisao: "decisão", agenda: "agenda", distancia: "distância", convenio: "convênio", outra: "outra" };
const FILAS: Record<string, string> = { recepcao: "Recepção", comercial: "Comercial", clinico: "Clínico · Dr. João" };
const TIPOS: [string, string][] = [
  ["", "Todas"],
  ["objecao", "Objeção"],
  ["agendar", "Agendar"],
  ["remarcacao", "Remarcar"],
  ["sinal", "Sinal"],
  ["clinico", "Clínico"],
];
const STATUS_MSG: Record<string, string> = {
  enviando: "enviando…",
  enviada: "✓ enviada",
  entregue: "✓✓ entregue",
  lida: "✓✓ lida",
  falhou: "falhou",
  bloqueada: "não enviada",
};

const hora = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) === d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return hoje
    ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
};
const iniciais = (n: string) =>
  n
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";
const telefoneBonito = (t: string) => (t.length >= 12 ? `(${t.slice(2, 4)}) ${t.slice(4, -4)}-${t.slice(-4)}` : t);
const reais = (v: string) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function Janela({ ate }: { ate: string | null }) {
  if (!ate) return <span className="pilula p-cinza">Sem janela aberta</span>;
  const h = (new Date(ate).getTime() - Date.now()) / 3600_000;
  if (h <= 0) return <span className="pilula p-vermelho">Janela de 24 h fechada · só template</span>;
  return <span className={`pilula ${h < 2 ? "p-laranja" : "p-verde"}`}>Janela de 24 h: {h < 1 ? `${Math.round(h * 60)} min` : `${Math.floor(h)} h`} restantes</span>;
}

export function Conversas({ pode }: { pode: (p: string) => boolean }) {
  const [params, setParams] = useSearchParams();
  const selecionada = params.get("c");
  const [estado, setEstado] = useState<"aguardando" | "abertas" | "encerradas">("abertas");
  const [tipo, setTipo] = useState("");
  const [busca, setBusca] = useState(params.get("b") ?? "");

  const lista = useQuery({
    queryKey: ["conversas", estado, tipo, busca],
    queryFn: () =>
      api<ItemLista[]>(`/api/conversas?estado=${estado}${tipo ? `&tipo=${tipo}` : ""}${busca.trim() ? `&busca=${encodeURIComponent(busca.trim())}` : ""}`),
    refetchInterval: 10_000,
  });

  const abrir = (id: string | null) => setParams(id ? { c: id } : {});

  // Larguras da lista (esquerda) e da ficha do paciente (direita): ajustáveis arrastando o divisor,
  // lembradas neste computador. Duplo clique no divisor volta ao tamanho padrão.
  const [larguras, setLarguras] = useState<{ lista: number; ficha: number }>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("conversas-larguras") ?? "null");
      if (v && typeof v.lista === "number" && typeof v.ficha === "number") return v;
    } catch {
      /* padrão */
    }
    return { lista: 320, ficha: 290 };
  });
  const caixaRef = useRef<HTMLDivElement>(null);
  // Sem ao menos 520 px para a conversa, a ficha do paciente vira gaveta (botão "Ficha do paciente").
  const [estreita, setEstreita] = useState(false);
  useEffect(() => {
    const caixa = caixaRef.current;
    if (!caixa) return;
    const medir = () => setEstreita(caixa.clientWidth - larguras.lista - larguras.ficha - 28 < 520);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(caixa);
    return () => ro.disconnect();
  }, [larguras.lista, larguras.ficha]);
  const salvarLarguras = (l: { lista: number; ficha: number }) => {
    setLarguras(l);
    localStorage.setItem("conversas-larguras", JSON.stringify(l));
  };
  const arrastar = (qual: "lista" | "ficha") => (e: React.PointerEvent<HTMLDivElement>) => {
    const caixa = caixaRef.current;
    if (!caixa) return;
    e.preventDefault();
    const alvo = e.currentTarget;
    alvo.setPointerCapture(e.pointerId);
    const r = caixa.getBoundingClientRect();
    let atual = larguras;
    const mover = (ev: PointerEvent) => {
      atual =
        qual === "lista"
          ? { ...atual, lista: Math.round(Math.min(Math.max(ev.clientX - r.left - 7, 240), Math.max(240, Math.min(560, r.width * 0.45, r.width - (estreita ? 14 : atual.ficha + 28) - 520)))) }
          : { ...atual, ficha: Math.round(Math.min(Math.max(r.right - ev.clientX - 7, 230), Math.max(230, Math.min(520, r.width * 0.4, r.width - atual.lista - 28 - 520)))) };
      setLarguras(atual);
    };
    const soltar = () => {
      alvo.removeEventListener("pointermove", mover);
      alvo.removeEventListener("pointerup", soltar);
      salvarLarguras(atual);
    };
    alvo.addEventListener("pointermove", mover);
    alvo.addEventListener("pointerup", soltar);
  };
  const padrao = (qual: "lista" | "ficha") => () => salvarLarguras({ ...larguras, [qual]: qual === "lista" ? 320 : 290 });

  return (
    <div
      ref={caixaRef}
      className={`caixa ${selecionada ? "com-conversa" : ""} ${estreita ? "estreita" : ""}`}
      style={{ "--lista": `${larguras.lista}px`, "--ficha": `${larguras.ficha}px` } as React.CSSProperties}
    >
      <div className="divisor divisor-lista" role="separator" aria-orientation="vertical" aria-label="Arraste para mudar a largura da lista" title="Arraste para mudar a largura · duplo clique volta ao padrão" onPointerDown={arrastar("lista")} onDoubleClick={padrao("lista")} />
      {selecionada && (
        <div className="divisor divisor-ficha" role="separator" aria-orientation="vertical" aria-label="Arraste para mudar a largura da ficha do paciente" title="Arraste para mudar a largura · duplo clique volta ao padrão" onPointerDown={arrastar("ficha")} onDoubleClick={padrao("ficha")} />
      )}
      <aside className="caixa-lista">
        <div className="caixa-filtros">
          <input type="search" placeholder="Buscar nome ou telefone" aria-label="Buscar conversa" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <div className="segmentos" role="tablist">
            {(
              [
                ["aguardando", "Aguardando"],
                ["abertas", "Abertas"],
                ["encerradas", "Encerradas"],
              ] as const
            ).map(([k, r]) => (
              <button key={k} role="tab" aria-selected={estado === k} className={estado === k ? "ativo" : ""} onClick={() => setEstado(k)}>
                {r}
              </button>
            ))}
          </div>
          <div className="filtro-assunto">
            <label htmlFor="filtro-assunto">Assunto</label>
            <select id="filtro-assunto" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS.map(([k, r]) => (
                <option key={k} value={k}>
                  {k ? r : "Todos"}
                </option>
              ))}
            </select>
            <Ajuda id="atendimento.conversas.filtros" />
            {lista.data && <span className="conta">{lista.data.length === 1 ? "1 conversa" : `${lista.data.length} conversas`}</span>}
          </div>
        </div>
        <div className="caixa-itens">
          {lista.isLoading && <div className="vazio">Carregando…</div>}
          {lista.data?.length === 0 && <div className="vazio">{busca.trim() ? `Nenhuma conversa parecida com “${busca.trim()}”.` : "Nenhuma conversa aqui."}</div>}
          {lista.data?.map((c, i, todas) => {
            const cl = c.classificacao ? CLASSES[c.classificacao] : null;
            const comecoParecidos = c.parecido && !todas[i - 1]?.parecido;
            return (
              <Fragment key={c.id}>
              {comecoParecidos && (
                <div className="conv-secao">{i === 0 ? `Não achamos “${busca.trim()}” exatamente. Nomes parecidos:` : "Nomes parecidos"}</div>
              )}
              <button className={`conv ${c.id === selecionada ? "sel" : ""} ${c.naoLidas ? "nova" : ""}`} onClick={() => abrir(c.id)}>
                <span className="avatar">{iniciais(c.nome)}</span>
                <span className="conv-texto">
                  <span className="conv-topo">
                    <b>{c.nome}</b>
                    <time>{hora(c.ultimaMensagemEm)}</time>
                  </span>
                  <span className="conv-ultima">
                    {c.ultimaDirecao === "saida" ? "Você: " : ""}
                    {c.ultimoTexto}
                  </span>
                  <span className="conv-tags">
                    {cl && <span className={`pilula ${cl[1]}`}>{cl[0]}</span>}
                    {c.classificacaoDetalhe?.urgente && <span className="pilula p-vermelho">Urgente</span>}
                    {c.rascunhoPronto && <span className="pilula p-azul">✦ rascunho</span>}
                    {c.optOut && <span className="pilula p-cinza">opt-out</span>}
                    {c.parecido && <span className="pilula p-amarelo">parecido</span>}
                    {c.naoLidas > 0 && <span className="bolinha">{c.naoLidas}</span>}
                  </span>
                </span>
              </button>
              </Fragment>
            );
          })}
        </div>
      </aside>

      {selecionada ? (
        <ConversaAberta key={selecionada} id={selecionada} pode={pode} voltar={() => abrir(null)} />
      ) : (
        <section className="caixa-vazia">
          <div className="vazio">
            Escolha uma conversa à esquerda. <Ajuda id="atendimento.conversas" />
          </div>
        </section>
      )}
    </div>
  );
}

function ConversaAberta({ id, pode, voltar }: { id: string; pode: (p: string) => boolean; voltar: () => void }) {
  const qc = useQueryClient();
  // placeholderData: undefined: ao trocar de conversa nunca mostrar as mensagens da anterior.
  const q = useQuery({ queryKey: ["conversa", id], queryFn: () => api<Detalhe>(`/api/conversas/${id}`), refetchInterval: 5_000, placeholderData: undefined });
  const fimRef = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState("");
  const [rascunhoUsado, setRascunhoUsado] = useState<string | null>(null);
  const [instrucao, setInstrucao] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [lateral, setLateral] = useState(false);

  const d = q.data;
  const totalMsgs = d?.mensagens.length ?? 0;
  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: "end" });
  }, [totalMsgs]);

  // Rascunho novo da IA preenche o campo (sem apagar o que a atendente já digitou sem rascunho).
  useEffect(() => {
    if (d?.rascunho && d.rascunho.id !== rascunhoUsado) {
      setTexto(d.rascunho.texto);
      setRascunhoUsado(d.rascunho.id);
    }
    if (!d?.rascunho && rascunhoUsado) setRascunhoUsado(null);
  }, [d?.rascunho?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["conversa", id] });
    qc.invalidateQueries({ queryKey: ["conversas"] });
    qc.invalidateQueries({ queryKey: ["inicio"] });
  };
  const enviar = useMutation({
    mutationFn: () => api(`/api/conversas/${id}/enviar`, { corpo: { texto, rascunhoId: d?.rascunho && rascunhoUsado === d.rascunho.id ? d.rascunho.id : null } }),
    onSuccess: () => {
      setTexto("");
      setRascunhoUsado(null);
      setErro(null);
      recarregar();
    },
    onError: (e) => setErro((e as Error).message),
  });
  const gerar = useMutation({
    mutationFn: (inst: string | null) => api<{ id: string; texto: string }>(`/api/conversas/${id}/rascunho`, { corpo: { instrucao: inst } }),
    onSuccess: () => {
      setInstrucao(null);
      setErro(null);
      recarregar();
    },
    onError: (e) => setErro((e as Error).message),
  });
  const descartar = useMutation({
    mutationFn: (rid: string) => api(`/api/rascunhos/${rid}/descartar`, { corpo: {} }),
    onSuccess: () => {
      setTexto("");
      setRascunhoUsado(null);
      recarregar();
    },
  });
  const acao = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo?: unknown }) => api(`/api/conversas/${id}/${rota}`, { corpo: corpo ?? {} }),
    onSuccess: recarregar,
    onError: (e) => setErro((e as Error).message),
  });

  if (q.isLoading) return <section className="caixa-conversa"><div className="vazio">Carregando…</div></section>;
  if (q.error || !d) return <section className="caixa-conversa"><div className="aviso erro">{(q.error as Error)?.message}</div></section>;

  const c = d.conversa;
  const janelaAberta = !!c.janelaAte && new Date(c.janelaAte).getTime() > Date.now();
  const comRascunho = !!d.rascunho && rascunhoUsado === d.rascunho.id;
  const editado = comRascunho && texto.replace(/\s+/g, " ").trim() !== d.rascunho!.texto.replace(/\s+/g, " ").trim();
  const ultimaEntradaIdx = d.mensagens.map((m) => m.direcao).lastIndexOf("entrada");
  const cl = c.classificacao ? CLASSES[c.classificacao] : null;

  return (
    <>
      <section className="caixa-conversa">
        <header className="conversa-topo">
          <button className="botao so-celular" onClick={voltar} aria-label="Voltar à lista">
            ←
          </button>
          <span className="avatar">{iniciais(c.nome)}</span>
          <div className="conversa-quem">
            <b title={c.nome}>{c.nome}</b>
            <span className="sub">
              {telefoneBonito(c.telefone).replace(/ /g, "\u00a0")} · {FILAS[c.fila] ?? c.fila}
              {c.status === "encerrada" && " · encerrada"}
            </span>
          </div>
          <div className="conversa-topo-acoes">
            <Janela ate={c.janelaAte} />
            <Ajuda id="atendimento.conversas.janela" />
            {c.optOut && <span className="pilula p-cinza">Pediu para não receber mensagens</span>}
            <button className="botao so-estreito" title="Abrir a ficha do paciente" onClick={() => setLateral(!lateral)}>
              Ficha
            </button>
          </div>
        </header>

        <div className="mensagens">
          {d.mensagens.length === 0 && <div className="vazio">Sem mensagens.</div>}
          {d.mensagens.map((m, i) => (
            <div key={m.id} style={{ display: "contents" }}>
              <div className={`bolha ${m.direcao === "entrada" ? "entra" : "sai"} ${m.status === "falhou" || m.status === "bloqueada" ? "erro" : ""}`}>
                {m.texto ?? <i className="mudo">[{m.tipo}]</i>}
                <small>
                  {dataHora(m.em)}
                  {m.direcao === "saida" && ` · ${m.enviadaPor ?? "painel"}${m.rascunhoId ? " · rascunho da IA" : ""} · ${STATUS_MSG[m.status ?? ""] ?? m.status}`}
                  {m.erro && <span title={m.erro}> · {m.erro.slice(0, 80)}</span>}
                </small>
              </div>
              {i === ultimaEntradaIdx && cl && (
                <div className="classificou">
                  IA classificou: <b>{cl[0].toLowerCase()}</b>
                  {c.classificacaoDetalhe?.objecao && ` · ${OBJECOES[c.classificacaoDetalhe.objecao] ?? c.classificacaoDetalhe.objecao}`}
                  {c.classificacaoDetalhe?.urgente && <b style={{ color: "var(--vermelho)" }}> · urgente</b>}
                  <Ajuda id="atendimento.conversas.classificacao" />
                </div>
              )}
            </div>
          ))}
          <div ref={fimRef} />
        </div>

        <footer className="compositor">
          {erro && <div className="aviso erro" style={{ marginBottom: 8 }}>{erro}</div>}
          {info && <div className="aviso ok" style={{ marginBottom: 8 }}>{info}</div>}
          {!c.podeResponder ? (
            <div className="aviso info">
              {c.fila === "clinico" ? "Caso clínico encaminhado: aguardando a resposta do Dr. João." : "Seu perfil acompanha esta fila, mas não responde por ela."}
            </div>
          ) : !janelaAberta ? (
            <div className="aviso atencao">
              Fora da janela de 24 h do WhatsApp: só é possível enviar um modelo (template) aprovado pela Meta. Os modelos entram com os lotes de lembrete e reabordagem.
            </div>
          ) : (
            <>
              {comRascunho && (
                <div className="rascunho-topo">
                  <span>
                    ✦ Rascunho da IA <span className="mudo">· na voz do Dr. João{d.rascunho!.instrucao ? ` · “${d.rascunho!.instrucao}”` : ""}</span>
                  </span>
                  {d.rascunho!.baseUsada?.trechos?.map((t) => (
                    <span key={t} className="pilula p-azul" title="Trecho da base usado">
                      {t}
                    </span>
                  ))}
                  <Ajuda id="atendimento.conversas.rascunho" />
                </div>
              )}
              {comRascunho && d.rascunho!.baseUsada?.encaminharDrJoao && (
                <div className="aviso atencao" style={{ marginBottom: 8 }}>
                  A IA sugere encaminhar ao Dr. João: a pergunta pede o médico e não há resposta aprovada na base.{" "}
                  <button className="botao" onClick={() => acao.mutate({ rota: "fila", corpo: { fila: "clinico" } })}>
                    Encaminhar
                  </button>
                  <Ajuda id="atendimento.conversas.sugereEncaminhar" />
                </div>
              )}
              <textarea
                className={`campo-resposta ${comRascunho ? "com-rascunho" : ""}`}
                aria-label="Resposta"
                placeholder={gerar.isPending ? "A IA está escrevendo…" : "Escreva a resposta"}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                rows={4}
              />
              {instrucao !== null && (
                <div className="linha-instrucao">
                  <input
                    autoFocus
                    placeholder="Instrução para a IA (ex.: mais curto, ofereça quinta de manhã)"
                    value={instrucao}
                    onChange={(e) => setInstrucao(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && gerar.mutate(instrucao)}
                    aria-label="Instrução para a nova versão"
                  />
                  <button className="botao primario" disabled={gerar.isPending} onClick={() => gerar.mutate(instrucao)}>
                    Gerar
                  </button>
                  <button className="botao" onClick={() => setInstrucao(null)}>
                    Cancelar
                  </button>
                </div>
              )}
              <div className="compositor-acoes">
                <button className="botao primario" disabled={!texto.trim() || enviar.isPending} onClick={() => enviar.mutate()}>
                  {enviar.isPending ? "Enviando…" : comRascunho ? (editado ? "Enviar editado" : "Enviar como está") : "Enviar"}
                </button>
                <Ajuda id="atendimento.conversas.enviar" />
                {comRascunho ? (
                  <>
                    <button className="botao" disabled={gerar.isPending} onClick={() => setInstrucao("")}>
                      {gerar.isPending ? "Gerando…" : "Outra versão"}
                    </button>
                    <Ajuda id="atendimento.conversas.outraVersao" />
                    <button className="botao perigo" onClick={() => descartar.mutate(d.rascunho!.id)}>
                      Descartar
                    </button>
                    <Ajuda id="atendimento.conversas.descartar" />
                  </>
                ) : (
                  <>
                    <button className="botao" disabled={gerar.isPending} onClick={() => gerar.mutate(null)}>
                      {gerar.isPending ? "A IA está escrevendo…" : "✦ Gerar rascunho"}
                    </button>
                    <Ajuda id="atendimento.conversas.gerarRascunho" />
                  </>
                )}
                <span className="mudo" style={{ fontSize: 12, marginLeft: "auto" }}>
                  Nada sai sem o seu clique.
                </span>
              </div>
            </>
          )}
        </footer>
      </section>

      <aside className={`caixa-lateral ${lateral ? "aberta" : ""}`}>
        <div className="ficha-fechar so-estreito">
          <b>Ficha do paciente</b>
          <button className="botao" onClick={() => setLateral(false)}>
            Fechar
          </button>
        </div>
        <div className="lateral-bloco">
          <h3>
            Paciente <Ajuda id="atendimento.conversas.paciente" />
          </h3>
          {d.paciente ? (
            <>
              <div className="linha-kv">
                <span>Nome no MedX</span>
                <b>{d.paciente.nome}</b>
              </div>
              {d.paciente.numeroFicha != null && (
                <div className="linha-kv">
                  <span>Ficha</span>
                  <b>nº {d.paciente.numeroFicha}</b>
                </div>
              )}
              {d.paciente.indicadoPor && (
                <div className="linha-kv">
                  <span>Indicado por</span>
                  <b>{d.paciente.indicadoPor}</b>
                </div>
              )}
            </>
          ) : (
            <div className="mudo">Contato novo: ainda não está no MedX.</div>
          )}
        </div>

        <div className="lateral-bloco">
          <h3>
            Primeiro contato <Ajuda id="atendimento.conversas.primeiroContato" />
          </h3>
          <div className="linha-kv">
            <span>Desde</span>
            <b>{c.primeiroContatoEm ? dataHora(c.primeiroContatoEm) : "—"}</b>
          </div>
          <div className="linha-kv" style={{ alignItems: "center" }}>
            <span>
              Origem <Ajuda id="atendimento.conversas.origem" />
            </span>
            {pode("conversas:responder") ? (
              <select
                aria-label="Origem do contato"
                value={c.origem ?? ""}
                onChange={(e) => e.target.value && acao.mutate({ rota: "origem", corpo: { origem: e.target.value } })}
                style={{ width: "auto", padding: "4px 10px" }}
              >
                <option value="">Não sei ainda</option>
                {Object.entries(ORIGENS_CONTATO).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            ) : (
              <b>{c.origem ? ORIGENS_CONTATO[c.origem] ?? c.origem : "—"}</b>
            )}
          </div>
          {c.origemDetalhe && (
            <div className="mudo" style={{ fontSize: 12 }}>
              {c.origemDetalhe.como === "referral"
                ? `Pelo anúncio${c.origemDetalhe.titulo ? ` “${c.origemDetalhe.titulo}”` : ""}`
                : c.origemDetalhe.como === "texto"
                  ? `Pela 1ª mensagem${c.origemDetalhe.indicadoPor ? ` · indicação de ${c.origemDetalhe.indicadoPor}` : ""}`
                  : c.origemDetalhe.como === "medx"
                    ? "Telefone já estava no MedX"
                    : "Informada pela atendente"}
            </div>
          )}
        </div>

        <div className="lateral-bloco">
          <h3>
            Consultas <Ajuda id="atendimento.conversas.consultas" />
          </h3>
          <div className="linha-kv">
            <span>Próxima</span>
            <b>{d.lateral.proximaConsulta ? dataHora(d.lateral.proximaConsulta.inicio) : "—"}</b>
          </div>
          {d.lateral.proximaConsulta && (
            <div className="mudo" style={{ fontSize: 12, marginTop: -4, marginBottom: 6 }}>
              {[d.lateral.proximaConsulta.tipo, d.lateral.proximaConsulta.profissional, d.lateral.proximaConsulta.confirmacao ? "confirmada" : "sem confirmação"]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
          <div className="linha-kv">
            <span>Última</span>
            <b>{d.lateral.ultimaConsulta ? dataHora(d.lateral.ultimaConsulta.inicio) : "—"}</b>
          </div>
          {(pode("agenda:gravar") || pode("agenda:ler")) && (
            <div className="acoes-linha" style={{ marginTop: 6 }}>
              {d.lateral.proximaConsulta && pode("agenda:gravar") && (
                <Link
                  className="botao"
                  to={`/confirmacoes?${new URLSearchParams({ remarcar: String(d.lateral.proximaConsulta.medxId), prof: String(d.lateral.proximaConsulta.profissionalId ?? ""), nome: c.nome, inicio: d.lateral.proximaConsulta.inicio, c: c.id })}`}
                >
                  Remarcar
                </Link>
              )}
              {d.lateral.proximaConsulta && pode("agenda:gravar") && <Ajuda id="atendimento.conversas.remarcar" />}
              {pode("agenda:ler") && (
                <button
                  className="botao"
                  title="Avisar quando abrir um horário (ou um horário mais cedo)"
                  onClick={() =>
                    api("/api/espera", { corpo: { conversaId: c.id, agendamentoMedxId: d.lateral.proximaConsulta?.medxId ?? null, nome: c.nome } })
                      .then(() => setInfo("Entrou na lista de espera (Confirmações → Vagas)."))
                      .catch((e: Error) => setErro(e.message))
                  }
                >
                  Lista de espera
                </button>
              )}
              {pode("agenda:ler") && <Ajuda id="atendimento.conversas.espera" />}
            </div>
          )}
        </div>

        <div className="lateral-bloco">
          <h3>
            Sinal <Ajuda id="atendimento.conversas.sinal" />
          </h3>
          {pode("cobranca:criar") && pode("agenda:gravar") && !d.lateral.cobrancas.some((s) => s.status === "aguardando" || s.status === "criada") && (
            <Link className="botao" style={{ width: "100%", marginBottom: 6 }} to={`/agenda?c=${c.id}`}>
              Agendar e cobrar sinal
            </Link>
          )}
          {d.lateral.cobrancas.length === 0 ? (
            <div className="mudo">Nenhuma cobrança.</div>
          ) : (
            d.lateral.cobrancas.map((s) => (
              <div className="linha-kv" key={s.id}>
                <span>{reais(s.valor)}</span>
                <b>
                  {s.status === "paga" ? `pago ${dataHora(s.pagaEm)}` : s.status === "aguardando" || s.status === "criada" ? `vence ${dataHora(s.expiraEm)}` : s.status}
                </b>
              </div>
            ))
          )}
        </div>

        <div className="lateral-bloco">
          <h3>
            Consentimento <Ajuda id="atendimento.conversas.consentimento" />
          </h3>
          {d.lateral.consentimentos.length === 0 ? (
            <div className="mudo">Nada registrado.</div>
          ) : (
            d.lateral.consentimentos.map((x) => (
              <div className="linha-kv" key={x.finalidade}>
                <span>{x.finalidade}</span>
                <b className={x.situacao === "opt_out" ? "texto-vermelho" : ""}>{x.situacao === "opt_out" ? "não quer" : "permitido"}</b>
              </div>
            ))
          )}
          {!c.optOut && c.podeResponder && (
            <button
              className="botao"
              style={{ marginTop: 8, width: "100%" }}
              onClick={() => confirm("Registrar que este contato não quer receber mensagens de reativação, lembretes e marketing?") && acao.mutate({ rota: "opt-out" })}
            >
              Registrar opt-out
            </button>
          )}
        </div>

        <div className="lateral-bloco">
          <h3>
            Reabordagem e aplicações <Ajuda id="atendimento.conversas.reabordagem" />
          </h3>
          <div className="linha-kv">
            <span>Reabordagem</span>
            <b>{d.lateral.reabordagem ? `${d.lateral.reabordagem.passo + 1} de ${d.lateral.reabordagem.totalPassos}` : "—"}</b>
          </div>
          {!d.lateral.reabordagem && !c.optOut && pode("reabordagem:aprovar") && (
            <button
              className="botao"
              style={{ width: "100%", margin: "6px 0" }}
              onClick={() =>
                api("/api/reabordagens", { corpo: { conversaId: c.id, origem: "primeira_consulta" } })
                  .then(recarregar)
                  .catch((e: Error) => setErro(e.message))
              }
            >
              Pôr em reabordagem
            </button>
          )}
          <div className="linha-kv">
            <span>Aplicações</span>
            <b className="mudo">entra com o T6</b>
          </div>
        </div>

        {pode("conversas:responder") && (
          <div className="lateral-bloco">
            <h3>
              Encaminhar <Ajuda id="atendimento.conversas.encaminhar" />
            </h3>
            <select
              aria-label="Mover para a fila"
              value={c.fila}
              onChange={(e) => acao.mutate({ rota: "fila", corpo: { fila: e.target.value } })}
              style={{ width: "100%", minHeight: 38, borderRadius: 8, border: "1px solid var(--linha)", padding: "0 8px" }}
            >
              {Object.entries(FILAS).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </select>
            <button className="botao" style={{ marginTop: 8, width: "100%" }} onClick={() => acao.mutate({ rota: c.status === "encerrada" ? "reabrir" : "encerrar" })}>
              {c.status === "encerrada" ? "Reabrir conversa" : "Encerrar conversa"}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
