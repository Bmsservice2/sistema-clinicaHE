import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";

/** P4 · Pós-venda de protocolo (T9): indicado (orçamento no MedX) × fechado e a sequência. */

interface Grupo {
  nome: string;
  indicados: number;
  fechados: number;
  valorIndicado: number;
  valorFechado: number;
}
interface Linha {
  id: string;
  orcamentoMedxId: number;
  data: string;
  pacienteNome: string | null;
  profissional: string | null;
  valor: number;
  itens: { procedimento: string; quantidade: number; valorTotal: number; sessoes: number | null }[] | null;
  situacao: "indicado" | "sequencia" | "fechado" | "perdido" | "sem_contato";
  valorFechado: number | null;
  fechadoEm: string | null;
  motivo: string | null;
  reabordagemId: string | null;
  reabordagemStatus: string | null;
  passo: number | null;
  totalPassos: number | null;
  conversaId: string | null;
}
interface Painel {
  dias: number;
  regra: { diasParaSequencia: number; automatica: boolean };
  leitura: { em: string; resumo: string } | null;
  totais: {
    indicados: number;
    fechados: number;
    taxa: number | null;
    valorIndicado: number;
    valorFechado: number;
    emSequencia: number;
    fechadosNaSequencia: number;
    valorNaSequencia: number;
    aguardando: number;
  };
  porProfissional: Grupo[];
  porProcedimento: Grupo[];
  lista: Linha[];
  conectores: { medx: boolean };
}

const SITUACOES: Record<Linha["situacao"], [string, string]> = {
  indicado: ["Indicado · aguardando", "p-amarelo"],
  sequencia: ["Na sequência", "p-azul"],
  fechado: ["Fechado", "p-verde"],
  perdido: ["Não fechou", "p-cinza"],
  sem_contato: ["Sem celular", "p-vermelho"],
};
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });

function TabelaGrupo({ titulo, grupos }: { titulo: string; grupos: Grupo[] }) {
  return (
    <div className="cartao">
      <h3>{titulo} <Ajuda id="retorno.posvenda.grupos" /></h3>
      {grupos.length === 0 ? (
        <div className="mudo">—</div>
      ) : (
        <table className="tabela">
          <thead>
            <tr>
              <th></th>
              <th className="num">Indicados</th>
              <th className="num">Fechados</th>
              <th>Conversão</th>
              <th className="num">Fechado (R$)</th>
            </tr>
          </thead>
          <tbody>
            {grupos.map((g) => {
              const t = g.indicados ? Math.round((g.fechados / g.indicados) * 100) : 0;
              return (
                <tr key={g.nome}>
                  <td>
                    <b>{g.nome}</b>
                  </td>
                  <td className="num">{g.indicados}</td>
                  <td className="num">{g.fechados}</td>
                  <td>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <div className="barra-pct">
                        <i style={{ width: `${t}%` }} />
                      </div>
                      {t}%
                    </div>
                  </td>
                  <td className="num">{reais(g.valorFechado)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function Posvenda() {
  const qc = useQueryClient();
  const [dias, setDias] = useState(90);
  const [filtro, setFiltro] = useState<"" | Linha["situacao"]>("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const q = useQuery({ queryKey: ["posvenda", dias], queryFn: () => api<Painel>(`/api/posvenda?dias=${dias}`), refetchInterval: 60_000 });
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["posvenda"] });
    qc.invalidateQueries({ queryKey: ["reabordagens"] });
  };
  const acao = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo?: unknown }) => api(rota, { corpo: corpo ?? {} }),
    onSuccess: (_r, v) => {
      setMsg({ tipo: "ok", texto: v.rota.endsWith("/ler") ? "Leitura do MedX pedida: os números atualizam em instantes." : "Feito." });
      recarregar();
      if (v.rota.endsWith("/ler")) setTimeout(recarregar, 8000);
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const d = q.data;
  const t = d.totais;
  const lista = d.lista.filter((l) => !filtro || l.situacao === filtro);

  return (
    <>
      <div className="regra-sinal">
        <span>
          <b>Pós-venda:</b> a recepção registra o orçamento do protocolo no MedX na saída da consulta. Sem fechar em {d.regra.diasParaSequencia} dias, o paciente entra na sequência
          {d.regra.automatica ? " sozinho" : " (manual)"}, com cada envio aprovado aqui na reabordagem. <Link to="/regras">Ajustar</Link> <Ajuda id="retorno.posvenda" />
        </span>
        <span className="mudo">
          {d.leitura ? `Lido do MedX ${dataHora(d.leitura.em)} · ${d.leitura.resumo}` : "Ainda não leu o MedX (roda às 6h15 e às 18h15)."}{" "}
          {d.conectores.medx && (
            <>
              <button className="link" onClick={() => acao.mutate({ rota: "/api/posvenda/ler" })}>
                ler agora
              </button>{" "}
              <Ajuda id="retorno.posvenda.lerAgora" />
            </>
          )}
        </span>
      </div>
      {!d.conectores.medx && <div className="aviso info" style={{ marginBottom: 12 }}>Orçamentos e faturas vêm do MedX: configure o token para começar.</div>}
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}

      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <span>indicados ({dias} dias) <Ajuda id="retorno.posvenda.kpi.indicados" /></span>
          <b>{t.indicados}</b>
        </div>
        <div className="kpi">
          <span>fechados <Ajuda id="retorno.posvenda.kpi.fechados" /></span>
          <b>{t.fechados}</b>
        </div>
        <div className="kpi destaque">
          <span>conversão indicado → fechado <Ajuda id="retorno.posvenda.kpi.conversao" /></span>
          <b>{t.taxa == null ? "—" : `${t.taxa}%`}</b>
        </div>
        <div className="kpi">
          <span>valor fechado × indicado <Ajuda id="retorno.posvenda.kpi.valor" /></span>
          <b style={{ fontSize: 24 }}>
            {reais(t.valorFechado)} <span className="mudo" style={{ fontSize: 14 }}>de {reais(t.valorIndicado)}</span>
          </b>
        </div>
        <div className="kpi">
          <span>fechados depois da sequência <Ajuda id="retorno.posvenda.kpi.sequencia" /></span>
          <b>{t.fechadosNaSequencia}</b>
        </div>
      </div>

      <div className="g2" style={{ marginBottom: 14 }}>
        <TabelaGrupo titulo="Por profissional" grupos={d.porProfissional} />
        <TabelaGrupo titulo="Por protocolo / procedimento" grupos={d.porProcedimento} />
      </div>

      <div className="cartao">
        <div className="barra-lote">
          <h3 style={{ margin: 0 }}>Orçamentos <Ajuda id="retorno.posvenda.orcamentos" /></h3>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["", "indicado", "sequencia", "fechado", "perdido", "sem_contato"] as const).map((s) => (
              <button key={s} className={`chip ${filtro === s ? "ativo" : ""}`} onClick={() => setFiltro(s)}>
                {s ? SITUACOES[s][0] : "Todos"} · {s ? d.lista.filter((l) => l.situacao === s).length : d.lista.length}
              </button>
            ))}
            <Ajuda id="retorno.posvenda.filtroSituacao" />
            {[30, 90, 180].map((n) => (
              <button key={n} className={`chip ${dias === n ? "ativo" : ""}`} onClick={() => setDias(n)}>
                {n} dias
              </button>
            ))}
            <Ajuda id="retorno.posvenda.periodo" />
          </div>
        </div>
        {lista.length === 0 ? (
          <div className="vazio">Nenhum orçamento no período.</div>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Paciente</th>
                <th>Protocolo</th>
                <th className="num">Valor</th>
                <th>Situação <Ajuda id="retorno.posvenda.situacao" /></th>
                <th><Ajuda id="retorno.posvenda.acoes" /></th>
              </tr>
            </thead>
            <tbody>
              {lista.map((l) => (
                <tr key={l.id}>
                  <td>{dia(l.data)}</td>
                  <td>
                    <b>{l.pacienteNome ?? "—"}</b>
                    <div className="mudo" style={{ fontSize: 12 }}>
                      {l.profissional ?? ""} · orçamento nº {l.orcamentoMedxId}
                    </div>
                  </td>
                  <td style={{ fontSize: 13 }}>{l.itens?.length ? l.itens.map((i) => `${i.procedimento}${i.sessoes ? ` (${i.sessoes} sessões)` : ""}`).join(", ") : <span className="mudo">—</span>}</td>
                  <td className="num">
                    {reais(l.valor)}
                    {l.valorFechado != null && l.valorFechado !== l.valor && <div className="mudo" style={{ fontSize: 12 }}>fechou {reais(l.valorFechado)}</div>}
                  </td>
                  <td>
                    <span className={`pilula ${SITUACOES[l.situacao][1]}`}>{SITUACOES[l.situacao][0]}</span>
                    {l.situacao === "sequencia" && l.passo != null && (
                      <div className="mudo" style={{ fontSize: 12, marginTop: 4 }}>
                        envio {Math.min(l.passo + 1, l.totalPassos ?? 0)} de {l.totalPassos} · {l.reabordagemStatus === "aguarda_aprovacao" ? "aguardando aprovação" : l.reabordagemStatus === "respondeu" ? "respondeu" : "esperando a data"}
                      </div>
                    )}
                    {l.fechadoEm && <div className="mudo" style={{ fontSize: 12, marginTop: 4 }}>em {dia(l.fechadoEm)}</div>}
                    {l.motivo && <div className="mudo" style={{ fontSize: 12, marginTop: 4 }}>{l.motivo}</div>}
                  </td>
                  <td>
                    <div className="acoes-linha">
                      {(l.situacao === "indicado" || l.situacao === "sem_contato") && (
                        <button className="botao" onClick={() => acao.mutate({ rota: `/api/posvenda/${l.id}/sequencia` })}>
                          Iniciar sequência
                        </button>
                      )}
                      {l.conversaId && (
                        <Link className="botao" to={`/conversas?c=${l.conversaId}`}>
                          Conversa
                        </Link>
                      )}
                      {(l.situacao === "indicado" || l.situacao === "sequencia") && (
                        <button
                          className="botao perigo"
                          onClick={() => {
                            const motivo = prompt("Por que não vai fechar? (ex.: fez em outro lugar, sem condição agora)");
                            if (motivo && motivo.trim().length >= 2) acao.mutate({ rota: `/api/posvenda/${l.id}/perdido`, corpo: { motivo } });
                          }}
                        >
                          Não fechou
                        </button>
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
