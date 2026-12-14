import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Ajuda } from "../ajuda/Ajuda";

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

/** Ajuda (?) de cada etapa e de cada número, pelo código/rótulo que vem do servidor. */
const AJUDA_ETAPAS = {
  "Etapa 1": "sistema.direcao.etapa1",
  "Etapa 2": "sistema.direcao.etapa2",
  "Etapa 3": "sistema.direcao.etapa3",
  "Etapa 4": "sistema.direcao.etapa4",
  "Etapa 5": "sistema.direcao.etapa5",
} as const;
const AJUDA_NUMEROS = {
  "Contas pagas em dia": "sistema.direcao.contasEmDia",
  "Contas lidas do e-mail": "sistema.direcao.contasLidas",
  "Contas vencidas em aberto": "sistema.direcao.contasVencidas",
  "Movimentos do Mercado Pago conciliados": "sistema.direcao.conciliados",
  "Divergências para conferir": "sistema.direcao.divergencias",
  "Despesas lançadas no MedX": "sistema.direcao.lancadasMedx",
  "Sessões aplicadas": "sistema.direcao.sessoesAplicadas",
  "Tratamentos em andamento": "sistema.direcao.tratamentosAndamento",
  "Sessões programadas à frente": "sistema.direcao.sessoesProgramadas",
  "Sessões sem baixa de insumo": "sistema.direcao.semBaixa",
  "Itens zerados agora": "sistema.direcao.zerados",
  "Capital vencido": "sistema.direcao.capitalVencido",
  "Entregas no prazo": "sistema.direcao.entregasPrazo",
  "Pedidos aprovados": "sistema.direcao.pedidosAprovados",
  "Entregas atrasadas agora": "sistema.direcao.entregasAtrasadas",
  "Tempo médio de entrega": "sistema.direcao.tempoEntrega",
  "Valor recebido em compras": "sistema.direcao.valorComprado",
  "Capital em estoque": "sistema.direcao.capitalEstoque",
  "Capital parado (30 dias sem saída)": "sistema.direcao.capitalParado",
  "Faltas evitadas em reais": "sistema.direcao.faltasEvitadas",
  "Respostas em até 15 min": "sistema.direcao.respostas15",
  "Tempo de 1ª resposta (mediana)": "sistema.direcao.primeiraResposta",
  "Perda de horários": "sistema.direcao.perdaHorarios",
  "Horas liberadas": "sistema.direcao.horasLiberadas",
  "Primeiro contato → veio à consulta": "sistema.direcao.contatoConsulta",
  "Custo da IA": "sistema.direcao.custoIa",
  "Receita retomada": "sistema.direcao.receitaRetomada",
  "Contatos reativados": "sistema.direcao.reativados",
  "Retornos no ciclo que agendaram": "sistema.direcao.retornosAgendaram",
  "Vagas reaproveitadas": "sistema.direcao.vagasReaproveitadas",
  "Pós-venda: indicado → fechado": "sistema.direcao.posvendaTaxa",
  "Pós-venda: valor fechado": "sistema.direcao.posvendaValor",
} as const;
const ajudaDe = <T extends Record<string, string>>(mapa: T, chave: string): T[keyof T] | undefined => (chave in mapa ? mapa[chave as keyof T] : undefined);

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
        <span style={{ fontSize: grande ? 14 : 13.5 }}>
          {n.rotulo}
          {ajudaDe(AJUDA_NUMEROS, n.rotulo) && <Ajuda id={ajudaDe(AJUDA_NUMEROS, n.rotulo)!} />}
        </span>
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
          <h1>
            S11 · Painel da <span className="sem-quebra">direção <Ajuda id="sistema.direcao" /></span>
          </h1>
          <div className="sub">A medição de cada etapa. Todo número abre a base de cálculo: de onde vem, a conta e o período.</div>
        </div>
        <div className="acoes">
          {[7, 30, 90].map((n) => (
            <button key={n} className={`chip ${dias === n ? "ativo" : ""}`} onClick={() => setDias(n)}>
              {n} dias
            </button>
          ))}
          <Ajuda id="sistema.direcao.periodo" />
        </div>
      </div>
      {q.isLoading && <div className="vazio">Calculando…</div>}
      {q.error && <div className="aviso erro">{(q.error as Error).message}</div>}
      {q.data && (
        <div className="g2">
          {q.data.etapas.map((e) => (
            <section key={e.codigo} className="cartao">
              <div className="rotulo-pequeno">{e.codigo}</div>
              <h3 style={{ marginBottom: 2 }}>
                {e.titulo}
                {ajudaDe(AJUDA_ETAPAS, e.codigo) && <Ajuda id={ajudaDe(AJUDA_ETAPAS, e.codigo)!} />}
              </h3>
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
