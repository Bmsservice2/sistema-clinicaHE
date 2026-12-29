import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";
import { useLimite } from "../limite";

type TipoItem = "objecao" | "agendar" | "remarcacao" | "clinico" | "sinal" | "confirmacao" | "conversa" | "reabordagem" | "lote" | "aprovacao" | "conta" | "excecao";
type Situacao = "confirmada" | "aguardando_sinal" | "primeira" | "agendada" | "chegou" | "atendido" | "faltou" | "desmarcada";

interface Item {
  id: string;
  tipo: TipoItem;
  titulo: string;
  detalhe: string;
  prazo: string;
  atrasado: boolean;
  acao: { rotulo: string; destino: string };
}
interface Dados {
  agora: string;
  prazoRespostaMin: number;
  contagens: {
    conversasAguardando: number;
    rascunhosProntos: number;
    sinaisPendentes: number;
    sinalExpiraEmMin: number | null;
    confirmacoesAmanha: number;
    excecoesAbertas: number;
    atrasados: number;
  };
  resposta: { vezesHoje: number; respondidas: number; noPrazo: number; mediaMin: number | null };
  fila: Item[];
  agenda: { medxId: number; inicio: string; paciente: string; profissional: string | null; tipo: string | null; situacao: Situacao }[];
  sincronizacaoAgenda: { em: string | null; ok: boolean | null; resumo: string | null } | null;
}

const TIPOS: Record<TipoItem, [string, string]> = {
  objecao: ["Objeção", "p-laranja"],
  agendar: ["Agendar", "p-verde"],
  remarcacao: ["Remarcação", "p-azul"],
  clinico: ["Clínico", "p-roxo"],
  sinal: ["Sinal", "p-amarelo"],
  confirmacao: ["Confirmação", "p-azul"],
  conversa: ["Conversa", "p-cinza"],
  reabordagem: ["Reabordagem", "p-laranja"],
  lote: ["Lote", "p-cinza"],
  aprovacao: ["Aprovar", "p-roxo"],
  conta: ["Conta", "p-amarelo"],
  excecao: ["Exceção", "p-vermelho"],
};

const SITUACOES: Record<Situacao, [string, string]> = {
  confirmada: ["Confirmada", "p-verde"],
  aguardando_sinal: ["Aguardando sinal", "p-amarelo"],
  primeira: ["1ª consulta", "p-azul"],
  agendada: ["Sem confirmação", "p-cinza"],
  chegou: ["Chegou", "p-verde"],
  atendido: ["Atendido", "p-cinza"],
  faltou: ["Faltou", "p-vermelho"],
  desmarcada: ["Desmarcada", "p-cinza"],
};

const FILTROS: [string, string, (i: Item) => boolean][] = [
  ["todos", "Tudo", () => true],
  ["conversas", "Conversas", (i) => ["objecao", "agendar", "remarcacao", "clinico", "confirmacao", "conversa"].includes(i.tipo)],
  ["sinais", "Sinais", (i) => i.tipo === "sinal"],
  ["outros", "Lotes e exceções", (i) => ["lote", "excecao", "reabordagem", "aprovacao", "conta"].includes(i.tipo)],
];

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function prazoTexto(i: Item, agora: number) {
  const min = Math.round((new Date(i.prazo).getTime() - agora) / 60_000);
  if (i.tipo === "excecao") return "desde " + hora(i.prazo);
  if (min < 0) return min > -60 ? `atrasado ${-min} min` : `atrasado ${Math.round(-min / 60)} h`;
  if (min < 60) return `em ${min} min`;
  return `até ${hora(i.prazo)}`;
}

function minutosDesde(iso: string | null | undefined) {
  if (!iso) return null;
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
}

export function Inicio({ pode, telas }: { pode: (p: string) => boolean; telas: string[] }) {
  const [filtro, setFiltro] = useState("todos");
  const q = useQuery({ queryKey: ["inicio"], queryFn: () => api<Dados>("/api/inicio"), refetchInterval: 30_000 });
  const fila = (q.data?.fila ?? []).filter(FILTROS.find((f) => f[0] === filtro)![2]);
  const fila5 = useLimite(fila, 5, filtro);

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  const d = q.data!;
  const agora = new Date(d.agora).getTime();
  const c = d.contagens;
  const sincMin = minutosDesde(d.sincronizacaoAgenda?.em);
  const sincOk = d.sincronizacaoAgenda?.ok && sincMin != null && sincMin <= 20;
  const podeAbrir = (destino: string) => {
    const tela = destino.split(/[/?]/)[1] ?? "";
    return telas.includes(tela) || (tela === "integracoes" && pode("integracoes:ler"));
  };
  const dia = new Date(d.agora).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "America/Sao_Paulo" });
  const hoje = dia.charAt(0).toUpperCase() + dia.slice(1);

  return (
    <>
      <div className="topo">
        <div>
          <h1>
            Início <Ajuda id="geral.inicio" />
          </h1>
          <div className="sub">{hoje} · fila do dia</div>
        </div>
      </div>

      <div className="kpis">
        <div className={`kpi ${c.atrasados ? "destaque" : ""}`}>
          <b>{c.conversasAguardando}</b>
          <span>
            conversas aguardando resposta <Ajuda id="geral.inicio.conversas" />
          </span>
        </div>
        <div className="kpi">
          <b>{c.rascunhosProntos}</b>
          <span>
            rascunhos da IA prontos <Ajuda id="geral.inicio.rascunhos" />
          </span>
        </div>
        <div className={`kpi ${c.sinalExpiraEmMin != null && c.sinalExpiraEmMin <= 60 ? "destaque" : ""}`}>
          <b>{c.sinaisPendentes}</b>
          <span>
            sinais pendentes
            {c.sinalExpiraEmMin != null && ` · 1 expira em ${c.sinalExpiraEmMin < 60 ? `${Math.max(0, c.sinalExpiraEmMin)} min` : `${Math.round(c.sinalExpiraEmMin / 60)} h`}`}
            <Ajuda id="geral.inicio.sinais" />
          </span>
        </div>
        <div className="kpi">
          <b>{c.confirmacoesAmanha}</b>
          <span>
            consultas de amanhã sem confirmação <Ajuda id="geral.inicio.confirmacoes" />
          </span>
        </div>
        <div className={`kpi ${c.excecoesAbertas ? "destaque" : ""}`}>
          <b>{c.excecoesAbertas}</b>
          <span>
            {c.excecoesAbertas === 1 ? "exceção para resolver" : "exceções para resolver"} <Ajuda id="geral.inicio.excecoes" />
          </span>
        </div>
        <div className="kpi">
          <b>{d.resposta.mediaMin != null ? `${d.resposta.mediaMin.toLocaleString("pt-BR")} min` : "—"}</b>
          <span>
            tempo médio de resposta hoje
            {d.resposta.vezesHoje > 0 && ` · ${d.resposta.noPrazo} de ${d.resposta.vezesHoje} no prazo de ${d.prazoRespostaMin} min`}
            <Ajuda id="geral.inicio.resposta" />
          </span>
        </div>
      </div>

      <div className="grade g-inicio">
        <div className="cartao">
          <h2>
            Fila agora <small className="mudo" style={{ fontWeight: 500 }}>ordenada por prazo</small>
            <Ajuda id="geral.inicio.fila" />
            {c.atrasados > 0 && <span className="pilula p-vermelho" style={{ marginLeft: "auto" }}>{c.atrasados} atrasados</span>}
          </h2>
          <div className="abas" role="tablist">
            {FILTROS.map(([k, rot, f]) => (
              <button key={k} role="tab" aria-selected={filtro === k} className={`aba ${filtro === k ? "ativa" : ""}`} onClick={() => setFiltro(k)}>
                {rot} <span className="contador">{d.fila.filter(f).length}</span>
              </button>
            ))}
            <Ajuda id="geral.inicio.filtros" />
          </div>
          {fila.length === 0 ? (
            <div className="vazio">Nada pendente aqui. 🎉</div>
          ) : (
            <>
            <ul className={`fila ${fila5.expandido ? "lista-rolavel" : ""}`}>
              {fila5.visiveis.map((i) => (
                <li key={i.id} className={i.atrasado && i.tipo !== "excecao" ? "atrasado" : ""}>
                  <span className={`pilula ${TIPOS[i.tipo][1]}`}>{TIPOS[i.tipo][0]}</span>
                  <div className="texto">
                    <b>{i.titulo}</b>
                    <div>{i.detalhe}</div>
                  </div>
                  <div className="lado">
                    <span className={`prazo ${i.atrasado && i.tipo !== "excecao" ? "vermelho" : ""}`}>{prazoTexto(i, agora)}</span>
                    {podeAbrir(i.acao.destino) ? (
                      <Link className={`botao ${i.tipo === "lote" ? "primario" : ""}`} to={i.acao.destino}>
                        {i.acao.rotulo}
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {fila5.botao}
            </>
          )}
        </div>

        <div className="cartao inicio-agenda">
          <h2>
            Agenda de hoje <Ajuda id="geral.inicio.agenda" />
            <small className="mudo" style={{ fontWeight: 500, marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>
              <span className="ponto" style={{ background: !d.sincronizacaoAgenda ? "#b9a98f" : sincOk ? "var(--verde)" : "var(--laranja)" }} />
              {!d.sincronizacaoAgenda
                ? "MedX ainda não sincronizado"
                : sincMin != null && sincMin < 1
                  ? "MedX sincronizado agora"
                  : `MedX sincronizado há ${sincMin != null && sincMin >= 60 ? `${Math.round(sincMin / 60)} h` : `${sincMin} min`}`}
            </small>
          </h2>
          {d.agenda.length === 0 ? (
            <div className="vazio">{d.sincronizacaoAgenda ? "Nenhum agendamento hoje." : "A agenda aparece aqui depois da 1ª sincronização com o MedX."}</div>
          ) : (
            // Tela larga: a agenda acompanha a altura da fila e rola por dentro (sem o espaço vazio embaixo da fila).
            <div className="rolagem inicio-agenda-lista">
            <table className="tabela">
              <tbody>
                {d.agenda.map((a) => (
                  <tr key={a.medxId} style={{ opacity: a.situacao === "desmarcada" ? 0.55 : 1 }}>
                    <td className="mudo" style={{ width: 52, fontVariantNumeric: "tabular-nums" }}>{hora(a.inicio)}</td>
                    <td>
                      <b>{a.paciente}</b>
                      <div className="mudo" style={{ fontSize: 12 }}>{[a.tipo, a.profissional].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="num">
                      <span className={`pilula ${SITUACOES[a.situacao][1]}`}>{SITUACOES[a.situacao][0]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
          {d.sincronizacaoAgenda?.em && (
            <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>
              Última leitura: {dataHora(d.sincronizacaoAgenda.em)} · {d.sincronizacaoAgenda.resumo}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
