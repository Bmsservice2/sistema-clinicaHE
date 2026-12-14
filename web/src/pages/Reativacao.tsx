import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";

interface Painel {
  funil: { base: number; elegiveis: number; enviados: number; responderam: number; agendaram: number; aguardando: number };
  porMotivo: { motivo: string | null; n: number }[];
  porSegmento: { segmento: string; n: number }[];
  respostas: { categoria: string | null; n: number }[];
  lote: null | {
    id: string;
    numero: number;
    template: string;
    quantidade: number;
    personalizadoPorIa: boolean;
    corpo: string | null;
    itens: { id: string; nome: string; segmento: string; ultimaConsultaEm: string | null; parametros: string[]; texto: string | null }[];
  };
  historico: { id: string; numero: number; aprovadoEm: string | null; enviados: number; naoEnviados: number; responderam: number; agendaram: number }[];
  base: { em: string | null; ok: boolean | null; resumo: string | null } | null;
  limite: { diario: number; usadoHoje: number };
  medicao: { consultasRetomadas: number; ticketMedio: number | null; receitaEstimada: number | null };
  baseLegal: string;
  modelos: { nome: string; corpo: string; parametros: number }[];
  iaDisponivel: boolean;
  medxDisponivel: boolean;
}
interface Contato {
  id: string;
  nome: string;
  segmento: string;
  ultimaConsultaEm: string | null;
  ultimoAgendamentoEm: string | null;
  vezesCompareceu: number;
  situacao: string;
  motivoExclusao: string | null;
  respostaCategoria: string | null;
  conversaId: string | null;
}

const MOTIVOS: Record<string, string> = {
  tem_consulta_marcada: "já tem consulta marcada",
  consultou_recentemente: "consultou há pouco",
  faltou_ha_poucos_dias: "faltou há poucos dias",
  sem_historico: "sem histórico de consulta",
  sem_telefone: "sem telefone",
  opt_out: "pediu para não receber",
  contato_recente: "conversou há pouco no WhatsApp",
  ficha_indisponivel: "ficha indisponível no MedX",
};
const SEGMENTOS: Record<string, [string, string]> = {
  A: ["A · consultou há até 6 meses", "p-azul"],
  B: ["B · consultou há mais tempo", "p-cinza"],
  C: ["C · agendou e não veio", "p-laranja"],
};
const RESPOSTAS: Record<string, [string, string, string]> = {
  agendar: ["Quer agendar", "→ Agenda e sinal", "p-verde"],
  objecao: ["Objeção", "→ Banco de objeções", "p-laranja"],
  duvida: ["Dúvida", "→ Conversas", "p-azul"],
  clinico: ["Caso clínico", "→ Dr. João", "p-roxo"],
  opt_out: ["Pediu para sair", "opt-out registrado", "p-vermelho"],
};
const mes = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: "America/Sao_Paulo" }) : "—");
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function Reativacao() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["reativacao"], queryFn: () => api<Painel>("/api/reativacao"), refetchInterval: 15_000 });
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["reativacao"] });
    qc.invalidateQueries({ queryKey: ["reativacao-contatos"] });
  };
  const atualizarBase = useMutation({
    mutationFn: () => api("/api/reativacao/base", { corpo: {} }),
    onSuccess: () => setAviso("Atualização da base iniciada. Leva alguns minutos (o MedX limita as chamadas)."),
    onError: (e) => setErro((e as Error).message),
  });

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  const d = q.data!;
  const f = d.funil;
  const etapas: [string, number][] = [
    ["Base tratada", f.base],
    ["Elegíveis", f.elegiveis],
    ["Enviados", f.enviados],
    ["Responderam", f.responderam],
    ["Agendaram", f.agendaram],
  ];
  const max = Math.max(1, f.base);
  const totalRespostas = d.respostas.reduce((a, r) => a + r.n, 0);

  return (
    <>
      <div className="topo">
        <div>
          <h1>S7 · <span className="sem-quebra">Reativação <Ajuda id="retorno.reativacao" /></span></h1>
          <div className="sub">Etapa 1 · pacientes sem retorno, lote diário na voz do Dr. João, aprovado antes de sair.</div>
        </div>
        <div className="acoes">
          <button className="botao" disabled={!d.medxDisponivel || atualizarBase.isPending} onClick={() => atualizarBase.mutate()} title={d.medxDisponivel ? "" : "Configure o token do MedX"}>
            Atualizar base pelo MedX
          </button>
          <Ajuda id="retorno.reativacao.atualizarBase" />
        </div>
      </div>
      {erro && <div className="aviso erro" style={{ marginBottom: 12 }}>{erro}</div>}
      {aviso && <div className="aviso info" style={{ marginBottom: 12 }}>{aviso}</div>}

      <div className="grade g3" style={{ marginBottom: 14 }}>
        <div className="cartao">
          <h2>Funil da campanha <small className="mudo" style={{ fontWeight: 500 }}>acumulado</small> <Ajuda id="retorno.reativacao.funil" /></h2>
          <div className="funil">
            {etapas.map(([r, n]) => (
              <div className="funil-linha" key={r}>
                <span>{r}</span>
                <div className="barra">
                  <i style={{ width: `${(n / max) * 100}%` }} />
                </div>
                <b>{n}</b>
              </div>
            ))}
          </div>
          <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>Elegível = sem consulta marcada, com telefone e sem opt-out.</div>
        </div>
        <div className="cartao escuro" style={{ alignSelf: "start" }}>
          <h2>Respostas classificadas <small className="mudo" style={{ fontWeight: 500 }}>pela IA</small> <Ajuda id="retorno.reativacao.respostas" claro /></h2>
          {totalRespostas === 0 ? (
            <div className="mudo">Nenhuma resposta ainda.</div>
          ) : (
            d.respostas.map((r) => {
              const c = RESPOSTAS[r.categoria ?? ""] ?? ["Aguardando classificação", "", "p-cinza"];
              return (
                <div className="linha-kv" key={r.categoria ?? "nula"}>
                  <span>
                    <span className={`pilula ${c[2]}`}>{c[0]}</span> <span className="mudo">{c[1]}</span>
                  </span>
                  <b>{r.n}</b>
                </div>
              );
            })
          )}
        </div>
        <div className="cartao">
          <h2>Medição da etapa 1 <Ajuda id="retorno.reativacao.medicao" /></h2>
          <div className="linha-kv">
            <span>Consultas retomadas <Ajuda id="retorno.reativacao.retomadas" /></span>
            <b>{d.medicao.consultasRetomadas}</b>
          </div>
          <div className="linha-kv">
            <span>Ticket médio (regra consulta.valor) <Ajuda id="retorno.reativacao.ticket" /></span>
            <b>{d.medicao.ticketMedio != null ? reais(d.medicao.ticketMedio) : "definir"}</b>
          </div>
          <div className="linha-kv">
            <span>Consultas × ticket médio <Ajuda id="retorno.reativacao.receita" /></span>
            <b>{d.medicao.receitaEstimada != null ? reais(d.medicao.receitaEstimada) : "—"}</b>
          </div>
          <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>
            Retomada = quem recebeu e depois marcou consulta no MedX ou pagou o sinal. Medição oficial em 03/02.
          </div>
        </div>
      </div>

      <Lote painel={d} recarregar={recarregar} setErro={setErro} />

      <div className="grade g-larga" style={{ alignItems: "start", marginTop: 14 }}>
        <Base painel={d} />
        <div className="cartao">
          <h2>Lotes enviados <Ajuda id="retorno.reativacao.historico" /></h2>
          {d.historico.length === 0 ? (
            <div className="mudo">Nenhum lote enviado ainda.</div>
          ) : (
            <div className="rolagem">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Lote</th>
                  <th className="num">Enviados</th>
                  <th className="num">Resp.</th>
                  <th className="num">Agend.</th>
                </tr>
              </thead>
              <tbody>
                {d.historico.map((h) => (
                  <tr key={h.id}>
                    <td>
                      <b>#{h.numero}</b>
                      <div className="mudo" style={{ fontSize: 12 }}>
                        {dataHora(h.aprovadoEm)}
                        {h.naoEnviados ? ` · ${h.naoEnviados} não saíram` : ""}
                      </div>
                    </td>
                    <td className="num">{h.enviados}</td>
                    <td className="num">{h.responderam}</td>
                    <td className="num">{h.agendaram}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Lote({ painel: d, recarregar, setErro }: { painel: Painel; recarregar: () => void; setErro: (e: string | null) => void }) {
  const livre = Math.max(0, d.limite.diario - d.limite.usadoHoje);
  const [modelo, setModelo] = useState(d.modelos[0]?.nome ?? "");
  const [tamanho, setTamanho] = useState(Math.min(livre, d.funil.aguardando) || 0);
  const [usarIa, setUsarIa] = useState(true);
  const [resultado, setResultado] = useState<string | null>(null);
  useEffect(() => {
    if (!modelo && d.modelos[0]) setModelo(d.modelos[0].nome);
  }, [d.modelos, modelo]);
  const m = d.modelos.find((x) => x.nome === modelo);

  const montar = useMutation({
    mutationFn: () => api("/api/reativacao/lotes", { corpo: { tamanho, template: modelo, usarIa } }),
    onSuccess: () => {
      setErro(null);
      recarregar();
    },
    onError: (e) => setErro((e as Error).message),
  });
  const aprovar = useMutation({
    mutationFn: (id: string) => api<{ enviados: number; naoEnviados: number; optOut: number }>(`/api/reativacao/lotes/${id}/aprovar`, { corpo: {} }),
    onSuccess: (r) => {
      setResultado(
        `${r.enviados} mensagens na fila de envio.` +
          (r.naoEnviados ? ` ${r.naoEnviados} não saíram (trava deste ambiente ou limite do dia) e voltaram para a base.` : "") +
          (r.optOut ? ` ${r.optOut} tinham pedido para sair.` : ""),
      );
      recarregar();
    },
    onError: (e) => setErro((e as Error).message),
  });
  const descartar = useMutation({ mutationFn: (id: string) => api(`/api/reativacao/lotes/${id}/descartar`, { corpo: {} }), onSuccess: recarregar });

  const usoPct = Math.min(100, (d.limite.usadoHoje / Math.max(1, d.limite.diario)) * 100);

  return (
    <div className="cartao">
      <h2 style={{ flexWrap: "wrap" }}>
        {d.lote ? `Lote ${d.lote.numero} · ${d.lote.itens.length} mensagens` : "Lote do dia"}
        <Ajuda id="retorno.reativacao.lote" />
        <span className="mudo" style={{ fontWeight: 500, fontSize: 13 }}>
          limite da Meta hoje: {d.limite.diario} contatos novos · usado: {d.limite.usadoHoje} <Ajuda id="retorno.reativacao.limite" />
        </span>
        <span className="barra" style={{ width: 120 }}>
          <i style={{ width: `${usoPct}%` }} />
        </span>
      </h2>
      {resultado && <div className="aviso ok" style={{ marginBottom: 10 }}>{resultado}</div>}

      {!d.lote ? (
        d.modelos.length === 0 ? (
          <div className="aviso atencao">
            Nenhum modelo de reativação aprovado pela Meta e pelo Dr. João. Cadastre um modelo com uso “Reativação” na tela de{" "}
            <Link to="/reabordagem">Reabordagem › Modelos de mensagem</Link>. Use {"{{1}}"} para o primeiro nome e {"{{2}}"} para a frase personalizada.
          </div>
        ) : d.funil.aguardando === 0 ? (
          <div className="mudo">Nenhum contato elegível aguardando. {d.medxDisponivel ? "Atualize a base pelo MedX." : "Configure o MedX para montar a base."}</div>
        ) : livre === 0 ? (
          <div className="aviso info">Limite de hoje atingido. O próximo lote pode ser montado amanhã.</div>
        ) : (
          <div className="form-lote">
            <div className="campo">
              <label htmlFor="lt-modelo">Modelo <Ajuda id="retorno.reativacao.modelo" /></label>
              <select id="lt-modelo" value={modelo} onChange={(e) => setModelo(e.target.value)}>
                {d.modelos.map((x) => (
                  <option key={x.nome} value={x.nome}>
                    {x.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="lt-tam">Quantos contatos <Ajuda id="retorno.reativacao.quantidade" /></label>
              <input id="lt-tam" type="number" min={1} max={livre} value={tamanho} onChange={(e) => setTamanho(Math.max(1, Math.min(livre, Number(e.target.value) || 1)))} />
              <span className="ajuda">{d.funil.aguardando} elegíveis · {livre} livres hoje</span>
            </div>
            <label style={{ display: "flex", gap: 8, alignItems: "center", alignSelf: "center" }}>
              <input type="checkbox" checked={usarIa && !!m && m.parametros >= 2 && d.iaDisponivel} disabled={!m || m.parametros < 2 || !d.iaDisponivel} onChange={(e) => setUsarIa(e.target.checked)} />
              Frase personalizada pela IA {m && m.parametros < 2 ? "(o modelo não tem {{2}})" : !d.iaDisponivel ? "(Claude não configurada)" : ""} <Ajuda id="retorno.reativacao.fraseIa" />
            </label>
            <span style={{ display: "flex", gap: 6, alignItems: "center", alignSelf: "center" }}>
            <button className="botao primario" disabled={!modelo || tamanho < 1 || montar.isPending} onClick={() => montar.mutate()} style={{ alignSelf: "center" }}>
              {montar.isPending ? "Montando…" : "Montar lote"}
            </button>
            <Ajuda id="retorno.reativacao.montar" />
            </span>
            {m && <div className="bolha sai previa" style={{ gridColumn: "1 / -1" }}>{m.corpo}</div>}
          </div>
        )
      ) : (
        <>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
            Modelo <code>{d.lote.template}</code> · {d.lote.personalizadoPorIa ? "frases escritas pela IA na voz do Dr. João" : "frases padrão por segmento"}. Edite o que quiser, tire quem não
            deve receber e aprove.
          </div>
          <div className="rolagem" style={{ maxHeight: 460, overflowY: "auto" }}>
            <table className="tabela">
              <thead>
                <tr>
                  <th>Seg. <Ajuda id="retorno.reativacao.segmento" /></th>
                  <th>Paciente</th>
                  <th>Última consulta</th>
                  <th>Mensagem</th>
                  <th><Ajuda id="retorno.reativacao.itens" /></th>
                </tr>
              </thead>
              <tbody>
                {d.lote.itens.map((i) => (
                  <ItemLote key={i.id} item={i} corpo={d.lote!.corpo} recarregar={recarregar} />
                ))}
              </tbody>
            </table>
          </div>
          <div className="acoes-linha" style={{ marginTop: 10 }}>
            <button className="botao primario" disabled={aprovar.isPending || !d.lote.itens.length} onClick={() => confirm(`Enviar ${d.lote!.itens.length} mensagens agora?`) && aprovar.mutate(d.lote!.id)}>
              {aprovar.isPending ? "Enviando…" : `Aprovar lote (${d.lote.itens.length})`}
            </button>
            <Ajuda id="retorno.reativacao.aprovarLote" />
            <button className="botao perigo" onClick={() => descartar.mutate(d.lote!.id)}>
              Descartar lote
            </button>
            <Ajuda id="retorno.reativacao.descartar" />
          </div>
        </>
      )}
    </div>
  );
}

function ItemLote({ item, corpo, recarregar }: { item: NonNullable<Painel["lote"]>["itens"][number]; corpo: string | null; recarregar: () => void }) {
  const [editando, setEditando] = useState(false);
  const [frase, setFrase] = useState(item.parametros[1] ?? "");
  const salvar = useMutation({
    mutationFn: () => api(`/api/reativacao/itens/${item.id}`, { metodo: "PATCH", corpo: { parametros: [item.parametros[0] ?? "", frase] } }),
    onSuccess: () => {
      setEditando(false);
      recarregar();
    },
  });
  const tirar = useMutation({ mutationFn: () => api(`/api/reativacao/itens/${item.id}`, { metodo: "DELETE" }), onSuccess: recarregar });
  return (
    <tr>
      <td>
        <span className={`pilula ${SEGMENTOS[item.segmento]?.[1] ?? "p-cinza"}`}>{item.segmento}</span>
      </td>
      <td>
        <b>{item.nome}</b>
      </td>
      <td>{mes(item.ultimaConsultaEm)}</td>
      <td style={{ minWidth: 280 }}>
        {editando ? (
          <div className="linha-instrucao" style={{ marginTop: 0 }}>
            <input value={frase} onChange={(e) => setFrase(e.target.value)} aria-label="Frase personalizada" />
            <button className="botao primario" onClick={() => salvar.mutate()}>
              Salvar
            </button>
          </div>
        ) : (
          <span className="mudo">{corpo ? item.texto : item.parametros.join(" · ")}</span>
        )}
      </td>
      <td style={{ whiteSpace: "nowrap" }}>
        {item.parametros.length >= 2 && !editando && (
          <button className="botao" onClick={() => setEditando(true)}>
            Editar
          </button>
        )}{" "}
        <button className="botao" onClick={() => tirar.mutate()} title="Tirar do lote">
          Tirar
        </button>
      </td>
    </tr>
  );
}

function Base({ painel: d }: { painel: Painel }) {
  const [ver, setVer] = useState(false);
  const contatos = useQuery({ queryKey: ["reativacao-contatos"], queryFn: () => api<Contato[]>("/api/reativacao/contatos"), enabled: ver });
  return (
    <div className="cartao">
      <h2>Base sem retorno (R1) <Ajuda id="retorno.reativacao.base" /></h2>
      <div className="linha-kv">
        <span>Última atualização</span>
        <b>{d.base?.em ? dataHora(d.base.em) : "nunca"}</b>
      </div>
      {d.base?.resumo && <div className="mudo" style={{ fontSize: 12, marginBottom: 6 }}>{d.base.ok === false ? "Falhou: " : ""}{d.base.resumo}</div>}
      <div className="rotulo-pequeno" style={{ marginTop: 10 }}>Elegíveis por segmento <Ajuda id="retorno.reativacao.segmentos" /></div>
      {d.porSegmento.length === 0 ? (
        <div className="mudo">—</div>
      ) : (
        d.porSegmento.map((s) => (
          <div className="linha-kv" key={s.segmento}>
            <span>
              <span className={`pilula ${SEGMENTOS[s.segmento]?.[1]}`}>{SEGMENTOS[s.segmento]?.[0] ?? s.segmento}</span>
            </span>
            <b>{s.n}</b>
          </div>
        ))
      )}
      {d.porMotivo.length > 0 && (
        <>
          <div className="rotulo-pequeno" style={{ marginTop: 10 }}>Fora da reativação <Ajuda id="retorno.reativacao.fora" /></div>
          {d.porMotivo.map((m) => (
            <div className="linha-kv" key={m.motivo ?? "?"}>
              <span>{MOTIVOS[m.motivo ?? ""] ?? m.motivo}</span>
              <b>{m.n}</b>
            </div>
          ))}
        </>
      )}
      <div className="rotulo-pequeno" style={{ marginTop: 10 }}>Base legal registrada em cada envio (D4) <Ajuda id="retorno.reativacao.baseLegal" /></div>
      <div className="mudo" style={{ fontSize: 13 }}>
        {d.baseLegal} <Link to="/regras">Editar nas regras</Link>
      </div>
      <button className="botao" style={{ marginTop: 10 }} onClick={() => setVer(!ver)}>
        {ver ? "Esconder contatos" : "Ver contatos da base"}
      </button>{" "}
      <Ajuda id="retorno.reativacao.verContatos" />
      {ver && (
        <div className="rolagem" style={{ maxHeight: 380, overflowY: "auto", marginTop: 8 }}>
          <table className="tabela">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Seg.</th>
                <th>Última consulta</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {contatos.data?.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.conversaId ? <Link to={`/conversas?c=${c.conversaId}`}>{c.nome}</Link> : c.nome}
                    <div className="mudo" style={{ fontSize: 11 }}>
                      {c.vezesCompareceu} {c.vezesCompareceu === 1 ? "consulta" : "consultas"} no período
                    </div>
                  </td>
                  <td>{c.segmento}</td>
                  <td>{mes(c.ultimaConsultaEm ?? c.ultimoAgendamentoEm)}</td>
                  <td className="mudo">{c.situacao === "excluido" ? MOTIVOS[c.motivoExclusao ?? ""] ?? c.motivoExclusao : c.situacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
