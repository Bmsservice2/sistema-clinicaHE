import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { Ajuda } from "./ajuda/Ajuda";

interface UsoIaMes {
  mes: string;
  gastoUsd: number;
  chamadas: number;
  tokens: { entrada: number; saida: number; cacheLidos: number; cacheGravados: number; total: number };
  limiteMensalUsd: number;
  limiteDiarioUsd: number;
  gastoHojeUsd: number;
  diasCorridos: number;
  diasNoMes: number;
  projecaoUsd: number | null;
  porFinalidade: { finalidade: string; chamadas: number; custoUsd: number; tokens: number }[];
}

const FINALIDADE: Record<string, string> = {
  classificar: "Classificar conversas",
  rascunhar: "Rascunhos de resposta",
  extrair_conta: "Ler contas (e-mail e boleto)",
  lote_reativacao: "Frases da reativação",
  sugerir_objecao: "Sugestão de resposta a objeção",
};

/** Porcentagem de um gasto sobre um total. A tela não mostra valores em dinheiro, só a porcentagem. */
const pctDe = (v: number, total: number) => (total > 0 ? (v / total) * 100 : v > 0 ? 100 : 0);
const pctTxt = (p: number) =>
  (p > 0 && p < 0.1 ? "menos de 0,1" : p.toLocaleString("pt-BR", { maximumFractionDigits: p < 10 ? 1 : 0 })) + "%";
const num = (v: number) => v.toLocaleString("pt-BR");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function Barra({ usado, limite, previsto }: { usado: number; limite: number; previsto?: number | null }) {
  const pct = limite > 0 ? usado / limite : 1;
  const cor = pct >= 1 ? "var(--vermelho)" : pct >= 0.8 ? "var(--laranja)" : "var(--ouro)";
  const largura = Math.min(pct, 1) * 100;
  const prev = previsto != null && limite > 0 ? Math.min(previsto / limite, 1) * 100 : null;
  return (
    <div className="uso-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(pct, 1) * 100)}>
      {prev != null && prev > largura && <div className="uso-previsto" style={{ left: `${largura}%`, width: `${prev - largura}%` }} />}
      <div className="uso-cheio" style={{ width: `${largura}%`, background: cor }} />
    </div>
  );
}

/** Barra de uso da IA no mês: gasto real (somado chamada a chamada), limite mensal e estimativa até o fim do mês. */
export function UsoIa() {
  const q = useQuery({ queryKey: ["ia-uso"], queryFn: () => api<UsoIaMes>("/api/ia/uso"), refetchInterval: 60_000 });
  if (!q.data) return null;
  const d = q.data;
  const [ano, mes] = d.mes.split("-").map(Number);
  const pct = d.limiteMensalUsd > 0 ? pctDe(d.gastoUsd, d.limiteMensalUsd) : 100;
  const porDia = d.diasCorridos >= 1 ? d.gastoUsd / d.diasCorridos : null;
  // Dia em que, no ritmo atual, o gasto chega no limite (só se for dentro deste mês).
  const diaLimite = porDia && porDia > 0 && d.projecaoUsd != null && d.projecaoUsd >= d.limiteMensalUsd ? Math.ceil(d.limiteMensalUsd / porDia) : null;
  const pausada = d.limiteMensalUsd <= 0 || d.gastoUsd >= d.limiteMensalUsd;

  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <h3>
        Uso da IA em {MESES[(mes ?? 1) - 1]} de {ano} <Ajuda id="sistema.integracoes.usoIa" />
      </h3>
      <div className="uso-linha">
        <b>{pctTxt(pct)} usado</b>
        <span className="mudo">do limite do mês</span>
      </div>
      <Barra usado={d.gastoUsd} limite={d.limiteMensalUsd} previsto={d.projecaoUsd} />
      <div className="uso-legenda">
        {pausada ? (
          <span style={{ color: "var(--vermelho)" }}>Limite do mês atingido: a IA está pausada até o dia 1º (o painel segue funcionando sem ela).</span>
        ) : d.projecaoUsd == null ? (
          <span>A estimativa do mês aparece a partir do 2º dia, quando já há um dia inteiro de uso para medir o ritmo.</span>
        ) : (
          <span>
            Estimativa para o mês inteiro, no ritmo atual: <b>{pctTxt(pctDe(d.projecaoUsd, d.limiteMensalUsd))}</b> do limite
            {diaLimite != null && diaLimite <= d.diasNoMes ? (
              <span style={{ color: "var(--laranja)" }}> · nesse ritmo, o limite é atingido por volta do dia {diaLimite}</span>
            ) : (
              <> · dentro do limite</>
            )}
          </span>
        )}
      </div>

      <div className="uso-linha" style={{ marginTop: 14 }}>
        <span>
          Hoje: <b>{pctTxt(d.limiteDiarioUsd > 0 ? pctDe(d.gastoHojeUsd, d.limiteDiarioUsd) : 100)}</b> do limite do dia
        </span>
      </div>
      <Barra usado={d.gastoHojeUsd} limite={d.limiteDiarioUsd} />

      <div className="uso-detalhe">
        <span>
          <b>{num(d.chamadas)}</b> chamadas à IA no mês
        </span>
        <span>
          <b>{num(d.tokens.total)}</b> tokens: {num(d.tokens.entrada)} de entrada · {num(d.tokens.saida)} de saída · {num(d.tokens.cacheLidos + d.tokens.cacheGravados)} de cache
        </span>
      </div>
      {d.porFinalidade.length > 0 && (
        <table className="tabela" style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th>Para quê</th>
              <th style={{ textAlign: "right" }}>Chamadas</th>
              <th style={{ textAlign: "right" }}>Tokens</th>
              <th style={{ textAlign: "right" }}>Parte do gasto</th>
            </tr>
          </thead>
          <tbody>
            {d.porFinalidade.map((f) => (
              <tr key={f.finalidade}>
                <td>{FINALIDADE[f.finalidade] ?? f.finalidade}</td>
                <td style={{ textAlign: "right" }}>{num(f.chamadas)}</td>
                <td style={{ textAlign: "right" }}>{num(f.tokens)}</td>
                <td style={{ textAlign: "right" }}>{pctTxt(pctDe(f.custoUsd, d.gastoUsd))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
