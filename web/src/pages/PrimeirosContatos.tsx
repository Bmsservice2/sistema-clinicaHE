import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";

/** A1 · Primeiros contatos: origem de cada um e o funil até a consulta. */

interface Painel {
  dias: number;
  origens: Record<string, string>;
  total: number;
  semOrigem: number;
  medianaMinutosResposta: number | null;
  funil: { origem: string; contatos: number; pre_reserva: number; sinal_pago: number; veio: number; perdeu: number }[];
  contatos: {
    id: string;
    nome: string;
    telefoneFinal: string;
    origem: string | null;
    primeiroContatoEm: string;
    respondida: boolean;
    minutosParaResponder: number | null;
    etapa: "conversou" | "pre_reserva" | "sinal_pago" | "veio" | "perdeu";
  }[];
}

const ETAPAS: Record<Painel["contatos"][number]["etapa"], [string, string]> = {
  conversou: ["Conversou", "p-cinza"],
  pre_reserva: ["Pré-reserva", "p-amarelo"],
  sinal_pago: ["Sinal pago / agendado", "p-azul"],
  veio: ["Veio à consulta", "p-verde"],
  perdeu: ["Faltou ou desmarcou", "p-vermelho"],
};

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const tempo = (m: number | null) => (m == null ? "—" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

export function PrimeirosContatos() {
  const [dias, setDias] = useState(30);
  const [filtro, setFiltro] = useState<string>("");
  const q = useQuery({ queryKey: ["primeiro-contato", dias], queryFn: () => api<Painel>(`/api/primeiro-contato?dias=${dias}`), refetchInterval: 60_000 });
  if (q.isLoading) return <div className="vazio">Carregando primeiros contatos…</div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  const d = q.data!;
  const nome = (o: string) => (o === "sem_origem" ? "Sem origem" : (d.origens[o] ?? o));
  const lista = d.contatos.filter((c) => !filtro || (c.origem ?? "sem_origem") === filtro);
  const total = d.funil.reduce((s, f) => ({ contatos: s.contatos + f.contatos, veio: s.veio + f.veio, sinal: s.sinal + f.sinal_pago }), { contatos: 0, veio: 0, sinal: 0 });

  return (
    <section style={{ marginTop: 22 }}>
      <div className="topo" style={{ marginBottom: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>
            A1 · Primeiros contatos <Ajuda id="agenda.contatos" />
          </h2>
          <div className="sub">Registrados desde a 1ª mensagem, com a origem (anúncio, Instagram, indicação…) e até onde cada um chegou.</div>
        </div>
        <div className="acoes">
          {[7, 30, 90].map((n) => (
            <button key={n} className={`chip ${dias === n ? "ativo" : ""}`} onClick={() => setDias(n)}>
              {n} dias
            </button>
          ))}
          <Ajuda id="agenda.contatos.periodo" />
        </div>
      </div>

      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <span>
            primeiros contatos <Ajuda id="agenda.contatos.total" />
          </span>
          <b>{d.total}</b>
        </div>
        <div className="kpi">
          <span>
            pagaram o sinal ou agendaram <Ajuda id="agenda.contatos.sinal" />
          </span>
          <b>{pct(total.sinal, total.contatos)}</b>
        </div>
        <div className="kpi">
          <span>
            vieram à consulta <Ajuda id="agenda.contatos.veio" />
          </span>
          <b>{pct(total.veio, total.contatos)}</b>
        </div>
        <div className="kpi">
          <span>
            1ª resposta (mediana) <Ajuda id="agenda.contatos.resposta" />
          </span>
          <b>{tempo(d.medianaMinutosResposta)}</b>
        </div>
        <div className={`kpi ${d.semOrigem ? "destaque" : ""}`}>
          <span>
            sem origem definida <Ajuda id="agenda.contatos.semOrigem" />
          </span>
          <b>{d.semOrigem}</b>
        </div>
      </div>

      <div className="g2">
        <div className="cartao">
          <h3>
            Funil por origem <Ajuda id="agenda.contatos.funil" />
          </h3>
          {d.funil.length === 0 ? (
            <div className="mudo">Nenhum primeiro contato no período.</div>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Origem</th>
                  <th>Contatos</th>
                  <th>Pré-reserva</th>
                  <th>Sinal / agendou</th>
                  <th>Veio</th>
                </tr>
              </thead>
              <tbody>
                {d.funil.map((f) => (
                  <tr key={f.origem} onClick={() => setFiltro(filtro === f.origem ? "" : f.origem)} style={{ cursor: "pointer" }} className={filtro === f.origem ? "selecionada" : ""}>
                    <td>
                      <b>{nome(f.origem)}</b>
                    </td>
                    <td>{f.contatos}</td>
                    <td>
                      {f.pre_reserva} <span className="mudo">({pct(f.pre_reserva, f.contatos)})</span>
                    </td>
                    <td>
                      {f.sinal_pago} <span className="mudo">({pct(f.sinal_pago, f.contatos)})</span>
                    </td>
                    <td>
                      {f.veio} <span className="mudo">({pct(f.veio, f.contatos)})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>
            A origem vem do anúncio “clique para o WhatsApp”, da 1ª mensagem (“vi no Instagram”, “fui indicada…”) ou da atendente, na ficha da conversa.
          </div>
        </div>

        <div className="cartao">
          <h3>
            Contatos <Ajuda id="agenda.contatos.lista" /> {filtro && <span className="pilula p-cinza">{nome(filtro)} · <button className="link" onClick={() => setFiltro("")}>limpar</button></span>}
          </h3>
          {lista.length === 0 ? (
            <div className="mudo">Nada por aqui.</div>
          ) : (
            <ul className="lista-simples">
              {lista.slice(0, 40).map((c) => (
                <li key={c.id}>
                  <div style={{ minWidth: 0 }}>
                    <Link to={`/conversas?c=${c.id}`}>
                      <b>{c.nome}</b>
                    </Link>
                    <div className="mudo" style={{ fontSize: 12 }}>
                      {dataHora(c.primeiroContatoEm)} · {c.origem ? nome(c.origem) : "sem origem"} · final {c.telefoneFinal} · resposta em {c.respondida ? tempo(c.minutosParaResponder) : "—"}
                    </div>
                  </div>
                  <span className={`pilula ${ETAPAS[c.etapa][1]}`}>{ETAPAS[c.etapa][0]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
