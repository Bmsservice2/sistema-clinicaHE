import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";

/** S11 · Painel da direção: medição de cada etapa, com a base de cálculo aberta. */

interface Numero {
  rotulo: string;
  valor: number | null;
  formato: "inteiro" | "reais" | "pct" | "horas" | "min" | "usd" | "dias";
  base: string;
}
interface Painel {
  dias: number;
  ticket: number | null;
  etapas: { codigo: string; titulo: string; meta: string; destaque: Numero; numeros: Numero[] }[];
}

function formatar(n: Numero) {
  const v = n.valor;
  if (v == null) return "—";
  switch (n.formato) {
    case "reais":
      return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
    case "usd":
      return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
    case "pct":
      return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
    case "horas":
      return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`;
    case "dias":
      return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`;
    case "min":
      return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} min`;
    default:
      return v.toLocaleString("pt-BR");
  }
}

function Valor({ n, grande = false }: { n: Numero; grande?: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className={grande ? "" : "linha-numero"}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <span style={{ fontSize: grande ? 14 : 13.5 }}>{n.rotulo}</span>
        <b style={{ fontFamily: "var(--fonte-titulo)", fontSize: grande ? 34 : 18, whiteSpace: "nowrap" }}>{formatar(n)}</b>
      </div>
      <button className="link" style={{ fontSize: 12 }} aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        {aberto ? "fechar a base" : "como foi calculado"}
      </button>
      {aberto && <div className="base-calculo">{n.base}</div>}
    </div>
  );
}

export function Direcao() {
  const [dias, setDias] = useState(30);
  const q = useQuery({ queryKey: ["direcao", dias], queryFn: () => api<Painel>(`/api/direcao?dias=${dias}`), refetchInterval: 300_000 });
  return (
    <>
      <div className="topo">
        <div>
          <h1>S11 · Painel da direção</h1>
          <div className="sub">A medição de cada etapa. Todo número abre a base de cálculo: de onde vem, a conta e o período.</div>
        </div>
        <div className="acoes">
          {[7, 30, 90].map((n) => (
            <button key={n} className={`chip ${dias === n ? "ativo" : ""}`} onClick={() => setDias(n)}>
              {n} dias
            </button>
          ))}
        </div>
      </div>
      {q.isLoading && <div className="vazio">Calculando…</div>}
      {q.error && <div className="aviso erro">{(q.error as Error).message}</div>}
      {q.data && (
        <div className="g2">
          {q.data.etapas.map((e) => (
            <section key={e.codigo} className="cartao">
              <div className="rotulo-pequeno">{e.codigo}</div>
              <h3 style={{ marginBottom: 2 }}>{e.titulo}</h3>
              <div className="mudo" style={{ fontSize: 12, marginBottom: 10 }}>{e.meta}</div>
              <div className="destaque-direcao">
                <Valor n={e.destaque} grande />
              </div>
              {e.numeros.map((n) => (
                <Valor key={n.rotulo} n={n} />
              ))}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
