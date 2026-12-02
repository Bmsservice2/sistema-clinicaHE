import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, dataHora } from "../api";

interface Evento {
  id: number;
  em: string;
  atorTipo: string;
  usuario: string | null;
  acao: string;
  entidade: string | null;
  entidadeId: string | null;
  dados: unknown;
}

const FILTROS: [string, string][] = [
  ["", "Tudo"],
  ["auth.", "Acessos"],
  ["usuario.", "Usuários"],
  ["regra.", "Regras"],
  ["conversa.", "Conversas"],
  ["ia.", "IA"],
  ["medx.", "MedX"],
  ["lgpd.", "LGPD"],
  ["cobranca.", "Pagamentos"],
];

const ATOR: Record<string, string> = { sistema: "Sistema", ia: "IA", webhook: "Webhook" };

export function Auditoria() {
  const [acao, setAcao] = useState("");
  const q = useQuery({
    queryKey: ["auditoria", acao],
    queryFn: () => api<Evento[]>(`/api/auditoria?limite=200${acao ? `&acao=${encodeURIComponent(acao)}` : ""}`),
  });
  return (
    <>
      <div className="topo">
        <div>
          <h1>Auditoria</h1>
          <div className="sub">Quem fez o quê e quando: acessos, aprovações, envios, IA e gravações no MedX</div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {FILTROS.map(([k, rot]) => (
          <button key={k} className={`botao ${acao === k ? "primario" : ""}`} onClick={() => setAcao(k)}>
            {rot}
          </button>
        ))}
      </div>
      <div className="cartao rolagem">
        {q.isLoading ? (
          <div className="vazio">Carregando…</div>
        ) : !q.data?.length ? (
          <div className="vazio">Nenhum evento.</div>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Quando</th>
                <th>Quem</th>
                <th>Ação</th>
                <th>Alvo</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((e) => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{dataHora(e.em)}</td>
                  <td>{e.usuario ?? ATOR[e.atorTipo] ?? e.atorTipo}</td>
                  <td>
                    <code>{e.acao}</code>
                  </td>
                  <td className="mudo">
                    {e.entidade ? `${e.entidade} ${e.entidadeId ?? ""}` : "—"}
                    {e.dados != null && <div style={{ fontSize: 12 }}>{JSON.stringify(e.dados).slice(0, 140)}</div>}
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
