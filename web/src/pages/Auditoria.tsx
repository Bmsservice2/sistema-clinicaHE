import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, dataHora, NOMES_PERFIL, type Eu } from "../api";
import { Ajuda } from "../ajuda/Ajuda";

interface Evento {
  id: number;
  em: string;
  atorTipo: string;
  usuario: string | null;
  perfil: string | null;
  acao: string;
  descricao: string;
  entidade: string | null;
  entidadeId: string | null;
  dados: unknown;
  ip: string | null;
}

const ATOR: Record<string, string> = { sistema: "Sistema (automático)", ia: "IA", webhook: "Aviso externo (webhook)" };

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

const ATOR_CURTO: Record<string, string> = { sistema: "Sistema", ia: "IA", webhook: "Webhook" };

export function Auditoria({ eu }: { eu: Eu }) {
  const [aba, setAba] = useState<"eventos" | "registro">("eventos");
  const [meus, setMeus] = useState(false);
  return (
    <>
      <div className="topo">
        <div>
          <h1>
            Auditoria <Ajuda id="geral.auditoria" />
          </h1>
          <div className="sub">Quem fez o quê e quando: acessos, aprovações, envios, IA e gravações no MedX</div>
        </div>
      </div>
      <div className="abas" role="tablist">
        <button role="tab" aria-selected={aba === "eventos"} className={`aba ${aba === "eventos" ? "ativa" : ""}`} onClick={() => setAba("eventos")}>
          Eventos
        </button>
        <button role="tab" aria-selected={aba === "registro"} className={`aba ${aba === "registro" ? "ativa" : ""}`} onClick={() => setAba("registro")}>
          Registro de ações
        </button>
        <Ajuda id="geral.auditoria.abas" />
      </div>
      {aba === "eventos" ? <Eventos /> : <RegistroAcoes />}
      {eu.perfil === "admin" && (
        <div className="meus-registros">
          {meus ? (
            <MeusRegistros fechar={() => setMeus(false)} />
          ) : (
            <span>
              <button className="link" onClick={() => setMeus(true)}>
                Meus registros
              </button>{" "}
              <Ajuda id="geral.auditoria.meus" />
            </span>
          )}
        </div>
      )}
    </>
  );
}

/** Aba "Eventos": a tela original da auditoria, com os filtros por área. */
function Eventos() {
  const [acao, setAcao] = useState("");
  const q = useQuery({
    queryKey: ["auditoria-eventos", acao],
    queryFn: () => api<Evento[]>(`/api/auditoria?limite=200${acao ? `&acao=${encodeURIComponent(acao)}` : ""}`),
  });
  return (
    <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {FILTROS.map(([k, rot]) => (
          <button key={k} className={`botao ${acao === k ? "primario" : ""}`} onClick={() => setAcao(k)}>
            {rot}
          </button>
        ))}
        <Ajuda id="geral.auditoria.filtros" />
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
                  <td>{e.usuario ?? ATOR_CURTO[e.atorTipo] ?? e.atorTipo}</td>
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
const POR_PAGINA = 100;
const fuso = { timeZone: "America/Sao_Paulo" } as const;

/** Detalhe da ação em texto corrido: "chave: valor", sem chaves vazias. */
function detalhe(d: unknown): string {
  if (d == null) return "";
  if (typeof d !== "object") return String(d);
  const pares: [string, unknown][] = [];
  for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
    // Objetos aninhados viram "antes nome: …" em vez de JSON.
    if (v && typeof v === "object" && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) pares.push([`${k} ${k2}`, v2]);
    else pares.push([k, v]);
  }
  return pares
    .filter(([, v]) => v != null && v !== "")
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ")
    .slice(0, 300);
}

/** Aba "Registro de ações": data, hora, quem fez e o quê, com busca por pessoa e por palavras. */
function RegistroAcoes() {
  const [pessoa, setPessoa] = useState("");
  const [texto, setTexto] = useState("");
  const [busca, setBusca] = useState("");
  // Busca enquanto digita, com uma pequena espera para não consultar a cada letra.
  useEffect(() => {
    const t = setTimeout(() => setBusca(texto.trim()), 350);
    return () => clearTimeout(t);
  }, [texto]);

  const pessoas = useQuery({ queryKey: ["auditoria-pessoas"], queryFn: () => api<{ id: string; nome: string | null }[]>("/api/auditoria/pessoas") });
  const q = useInfiniteQuery({
    queryKey: ["auditoria", pessoa, busca],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ limite: String(POR_PAGINA) });
      if (pessoa === "pessoas" || pessoa === "sistema") p.set("quem", pessoa);
      else if (pessoa) p.set("usuarioId", pessoa);
      if (busca) p.set("texto", busca);
      if (pageParam) p.set("antesDe", String(pageParam));
      return api<Evento[]>(`/api/auditoria?${p}`);
    },
    getNextPageParam: (ult) => (ult.length === POR_PAGINA ? ult[ult.length - 1]!.id : undefined),
  });
  const linhas = q.data?.pages.flat() ?? [];

  return (
    <>
      <div className="cartao" style={{ marginBottom: 16, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div className="campo" style={{ margin: 0, flex: "1 1 220px" }}>
          <label htmlFor="a-pessoa">
            Quem <Ajuda id="geral.auditoria.quem" />
          </label>
          <select id="a-pessoa" value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
            <option value="">Todos</option>
            <option value="pessoas">Só pessoas</option>
            <option value="sistema">Só sistema, IA e avisos externos</option>
            {pessoas.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome ?? "Conta excluída"}
              </option>
            ))}
          </select>
        </div>
        <div className="campo" style={{ margin: 0, flex: "3 1 320px" }}>
          <label htmlFor="a-texto">
            Buscar na ação <Ajuda id="geral.auditoria.busca" />
          </label>
          <input
            id="a-texto"
            type="search"
            placeholder="Ex.: aprovou pagamento, senha, Enel, remarcou…"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
        {(pessoa || texto) && (
          <button
            className="botao"
            onClick={() => {
              setPessoa("");
              setTexto("");
            }}
          >
            Limpar
          </button>
        )}
      </div>

      <div className="cartao rolagem">
        {q.isLoading ? (
          <div className="vazio">Carregando…</div>
        ) : q.isError ? (
          <div className="vazio">{(q.error as Error).message}</div>
        ) : !linhas.length ? (
          <div className="vazio">Nenhum registro encontrado.</div>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Hora</th>
                <th>Quem</th>
                <th>O que foi feito</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((e) => {
                const d = new Date(e.em);
                const det = detalhe(e.dados);
                return (
                  <tr key={e.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{d.toLocaleDateString("pt-BR", fuso)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{d.toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                    <td>
                      <b>{e.atorTipo === "usuario" ? (e.usuario ?? "Conta excluída") : (ATOR[e.atorTipo] ?? e.atorTipo)}</b>
                      {e.perfil && <div className="mudo" style={{ fontSize: 12 }}>{NOMES_PERFIL[e.perfil as Eu["perfil"]] ?? e.perfil}</div>}
                    </td>
                    <td>
                      {e.descricao}
                      {det && (
                        <div className="mudo" style={{ fontSize: 12, overflowWrap: "anywhere" }}>
                          {det}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {q.hasNextPage && (
        <div style={{ textAlign: "center", marginTop: 14 }}>
          <button className="botao" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            {q.isFetchingNextPage ? "Carregando…" : "Carregar mais"}
          </button>
        </div>
      )}
    </>
  );
}

/** Só a conta admin BMS: lista os registros da própria conta (que não aparecem na auditoria) para apagar um a um. */
function MeusRegistros({ fechar }: { fechar: () => void }) {
  const qc = useQueryClient();
  const q = useInfiniteQuery({
    queryKey: ["auditoria-minhas"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api<Evento[]>(`/api/auditoria/minhas?limite=${POR_PAGINA}${pageParam ? `&antesDe=${pageParam}` : ""}`),
    getNextPageParam: (ult) => (ult.length === POR_PAGINA ? ult[ult.length - 1]!.id : undefined),
  });
  const apagar = useMutation({
    mutationFn: (id: number) => api(`/api/auditoria/minhas/${id}`, { metodo: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["auditoria-minhas"] }),
  });
  const linhas = q.data?.pages.flat() ?? [];
  return (
    <div className="cartao" style={{ textAlign: "left" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 10 }}>
        <b>
          Meus registros <Ajuda id="geral.auditoria.meus" />
        </b>
        <button className="botao" onClick={fechar}>
          Fechar
        </button>
      </div>
      <div className="mudo" style={{ fontSize: 13, marginBottom: 10 }}>
        Só a sua conta. Estes registros não aparecem para ninguém na auditoria. Remover apaga de vez.
      </div>
      {apagar.isError && <div className="aviso erro">{(apagar.error as Error).message}</div>}
      {q.isLoading ? (
        <div className="vazio">Carregando…</div>
      ) : q.isError ? (
        <div className="vazio">{(q.error as Error).message}</div>
      ) : !linhas.length ? (
        <div className="vazio">Nenhum registro da sua conta.</div>
      ) : (
        <div className="rolagem">
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Hora</th>
                <th>O que foi feito</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((e) => {
                const d = new Date(e.em);
                const det = detalhe(e.dados);
                return (
                  <tr key={e.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{d.toLocaleDateString("pt-BR", fuso)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{d.toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                    <td>
                      {e.descricao}
                      {det && (
                        <div className="mudo" style={{ fontSize: 12, overflowWrap: "anywhere" }}>
                          {det}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button className="botao" disabled={apagar.isPending && apagar.variables === e.id} onClick={() => apagar.mutate(e.id)}>
                        {apagar.isPending && apagar.variables === e.id ? "Removendo…" : "Remover"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {q.hasNextPage && (
        <div style={{ textAlign: "center", marginTop: 14 }}>
          <button className="botao" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            {q.isFetchingNextPage ? "Carregando…" : "Carregar mais"}
          </button>
        </div>
      )}
    </div>
  );
}
