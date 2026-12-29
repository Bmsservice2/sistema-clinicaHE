import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Titular } from "./Titular";
import { api, dataHora } from "../api";
import { Ajuda } from "../ajuda/Ajuda";
import { UsoIa } from "../usoIa";

interface Conector {
  conector: string;
  ok: boolean | null;
  ultimoOkEm: string | null;
  ultimoErroEm: string | null;
  ultimoErro: string | null;
  detalhes: Record<string, unknown> | null;
  atualizadoEm: string;
}
interface Excecao {
  id: string;
  titulo: string;
  detalhe: string | null;
  tentativas: number;
  fila: string | null;
  criadaEm: string;
}
interface Dados {
  modos: { medxEscrita: string; whatsappEnvio: string; cobrancaPix: string; pixFornecedor: string };
  sincronizacoes: { chave: string; executadaEm: string | null; ok: boolean | null; resumo: string | null }[];
  conectores: Conector[];
  excecoes: Excecao[];
  lgpd: {
    chamadasIaHoje: number;
    custoIaHojeUsd: number;
    optOuts30d: number;
    usuariosAtivos: number;
    usuariosCom2fa: number;
    prontuarioNaIa: boolean;
  };
}

const NOMES: Record<string, string> = {
  medx: "MedX API v1",
  whatsapp: "WhatsApp Cloud",
  claude: "Claude API",
  mercadopago: "Mercado Pago",
  email: "Gmail · cobranças",
  backup: "Backup S3",
};
const LEITURAS: Record<string, string> = {
  "medx.agenda": "MedX · agenda (a cada 10 min)",
  "medx.contatos": "MedX · contatos (toda madrugada)",
  "medx.estoque": "MedX · estoque e lotes",
  "aplicacao.tratamentos": "MedX · tratamentos (faturas)",
  posvenda: "MedX · orçamentos e faturas (pós-venda)",
  "reativacao.base": "MedX · base de reativação e retornos",
  "agenda.sinal": "Mercado Pago · conferência do sinal",
  "lembretes.lote": "Lembretes · lote do dia",
  "financeiro.email": "Gmail · contas de cobrança",
  "mp.relatorios": "Mercado Pago · relatório de liberações",
  "financeiro.conferencia_medx": "MedX · conferência do a receber",
  "financeiro.visao": "MedX · foto do financeiro",
  "financeiro.fixas": "Financeiro · contas fixas do mês",
  "financeiro.resumo": "Financeiro · resumo para a direção",
};
const ORDEM = ["medx", "whatsapp", "claude", "mercadopago", "email", "backup"];
const AJUDA_CONECTOR = {
  medx: "sistema.integracoes.conector.medx",
  whatsapp: "sistema.integracoes.conector.whatsapp",
  claude: "sistema.integracoes.conector.claude",
  mercadopago: "sistema.integracoes.conector.mercadopago",
  email: "sistema.integracoes.conector.email",
  backup: "sistema.integracoes.conector.backup",
} as const;

const MODOS: Record<string, [string, string]> = {
  desligado: ["Desligado", "p-cinza"],
  somente_teste: ["Só teste", "p-amarelo"],
  liberado: ["Produção", "p-verde"],
};

function situacao(c?: Conector): [string, string, string] {
  if (!c || c.detalhes?.configurado === false) return ["Não configurado", "p-cinza", "#b9a98f"];
  if (c.ok) return ["Funcionando", "p-verde", "var(--verde)"];
  if (c.ok === false) return ["Com erro", "p-vermelho", "var(--vermelho)"];
  return ["Aguardando checagem", "p-cinza", "#b9a98f"];
}

interface ItemProntidao {
  grupo: string;
  item: string;
  situacao: "ok" | "falta" | "aviso";
  detalhe: string;
}

/** Dados de demonstração: fictícios, marcados "(demo)", para apresentar o sistema. Remover antes de usar de verdade. */
function Demonstracao() {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const agir = useMutation({
    mutationFn: (acao: "carregar" | "limpar") => api<{ resumo?: string }>(`/api/demo/${acao}`, { corpo: {} }),
    onSuccess: (r, acao) => {
      setMsg(acao === "carregar" ? (r.resumo ?? "Demonstração carregada.") : "Dados de demonstração removidos.");
      qc.invalidateQueries();
    },
    onError: (e) => setMsg((e as Error).message),
  });
  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <h3>
        Dados de demonstração <span className="mudo">· para apresentar o sistema</span>
        <Ajuda id="sistema.integracoes.demo" />
      </h3>
      <p className="mudo" style={{ marginTop: 0 }}>
        Pacientes, conversas, agenda, sinais, estoque, compras, contas, objeções e campanhas fictícios, todos marcados "(demo)" e com telefones que não existem. Nada é enviado a ninguém nem gravado no MedX. "Remover" apaga só o que tem a marca de demonstração.
      </p>
      <div className="acoes-linha">
        <button className="botao primario" disabled={agir.isPending} onClick={() => agir.mutate("carregar")}>
          {agir.isPending && agir.variables === "carregar" ? "Carregando…" : "Carregar demonstração"}
        </button>
        <Ajuda id="sistema.integracoes.demoCarregar" />
        <button
          className="botao perigo"
          disabled={agir.isPending}
          onClick={() => confirm("Remover todos os dados de demonstração? Os dados reais não são tocados.") && agir.mutate("limpar")}
        >
          {agir.isPending && agir.variables === "limpar" ? "Removendo…" : "Remover demonstração"}
        </button>
        <Ajuda id="sistema.integracoes.demoRemover" />
      </div>
      {msg && <div className="aviso info" style={{ marginTop: 10 }}>{msg}</div>}
    </div>
  );
}

/** Prontidão para a produção (22/12): o que ainda impede ligar a Fundação no número real. */
function Prontidao() {
  const q = useQuery({ queryKey: ["prontidao"], queryFn: () => api<{ itens: ItemProntidao[]; faltas: number; avisos: number }>("/api/integracoes/prontidao"), refetchInterval: 60_000 });
  const [aberto, setAberto] = useState(false);
  if (!q.data) return null;
  const { itens, faltas, avisos } = q.data;
  const pendentes = itens.filter((i) => i.situacao !== "ok");
  const mostrar = aberto ? itens : pendentes.filter((i) => i.situacao === "falta");
  const cor = { ok: "p-verde", falta: "p-vermelho", aviso: "p-amarelo" } as const;
  const rotulo = { ok: "ok", falta: "falta", aviso: "aviso" } as const;
  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <h3 style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        Prontidão para a produção (22/12)
        <Ajuda id="sistema.integracoes.prontidao" />
        <span className={`pilula ${faltas ? "p-vermelho" : "p-verde"}`}>{faltas ? `${faltas} impedem a virada` : "pronto para a virada"}</span>
        {avisos > 0 && <span className="pilula p-amarelo">{avisos} avisos</span>}
      </h3>
      {mostrar.length === 0 ? (
        <div className="mudo">Nada impede a virada.</div>
      ) : (
        mostrar.map((i) => (
          <div className="linha-kv" key={i.grupo + i.item}>
            <span>
              {i.item}
              <div className="mudo" style={{ fontSize: 12 }}>
                {i.grupo} · {i.detalhe}
              </div>
            </span>
            <span className={`pilula ${cor[i.situacao]}`}>{rotulo[i.situacao]}</span>
          </div>
        ))
      )}
      <button className="link" style={{ fontSize: 12, marginTop: 8 }} aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        {aberto ? "Mostrar só o que falta" : `Ver todos os ${itens.length} itens`}
      </button>
    </div>
  );
}

export function Integracoes({ pode, souAdmin }: { pode: (p: string) => boolean; souAdmin: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["integracoes"], queryFn: () => api<Dados>("/api/integracoes"), refetchInterval: 30_000 });
  const verificar = useMutation({
    mutationFn: () => api("/api/integracoes/verificar", { corpo: {} }),
    onSuccess: () => setTimeout(() => qc.invalidateQueries({ queryKey: ["integracoes"] }), 4000),
  });
  const contatos = useMutation({
    mutationFn: () => api("/api/integracoes/medx/contatos", { corpo: {} }),
    onSuccess: () => setTimeout(() => qc.invalidateQueries({ queryKey: ["integracoes"] }), 8000),
  });
  const agir = useMutation({
    mutationFn: ({ id, acao }: { id: string; acao: string }) => api(`/api/excecoes/${id}/${acao}`, { corpo: {} }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["integracoes"] }),
  });

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  const d = q.data!;
  const porNome = new Map(d.conectores.map((c) => [c.conector, c]));

  return (
    <>
      <div className="topo">
        <div>
          <h1>
            S12 · Integrações e <span className="sem-quebra">LGPD <Ajuda id="sistema.integracoes" /></span>
          </h1>
          <div className="sub">Status dos conectores, fila de erros e proteção do dado de saúde</div>
        </div>
        <div className="acoes">
          <button className="botao" onClick={() => verificar.mutate()} disabled={verificar.isPending}>
            {verificar.isPending ? "Verificando…" : "Verificar agora"}
          </button>
          <Ajuda id="sistema.integracoes.verificar" />
        </div>
      </div>

      {souAdmin && <Demonstracao />}
      <Prontidao />
      <UsoIa />

      <div className="cartao" style={{ marginBottom: 14 }}>
        <h3>
          Travas de saída deste ambiente <Ajuda id="sistema.integracoes.travas" />
        </h3>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          {(
            [
              ["Gravação no MedX", d.modos.medxEscrita],
              ["Envio pelo WhatsApp", d.modos.whatsappEnvio],
              ["Cobrança Pix", d.modos.cobrancaPix],
              ["Pix a fornecedor", d.modos.pixFornecedor],
            ] as const
          ).map(([rotulo, modo]) => (
            <div key={rotulo} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {rotulo} <span className={`pilula ${MODOS[modo]?.[1] ?? "p-cinza"}`}>{MODOS[modo]?.[0] ?? modo}</span>
            </div>
          ))}
        </div>
        <div className="mudo" style={{ marginTop: 8, fontSize: 12 }}>
          Antes de 22/12 nada sai para paciente. "Só teste" libera apenas pacientes e números de teste. Alteradas pelas variáveis do Coolify.
        </div>
      </div>

      <div className="cartao" style={{ marginBottom: 14 }}>
        <div className="barra-lote">
          <h3 style={{ margin: 0 }}>
            Leituras automáticas <Ajuda id="sistema.integracoes.leituras" />
          </h3>
          {porNome.get("medx")?.ok && (
            <span>
              <button className="botao" disabled={contatos.isPending || contatos.isSuccess} onClick={() => contatos.mutate()}>
                {contatos.isSuccess ? "Carga dos contatos pedida" : "Carregar contatos do MedX agora"}
              </button>
              <Ajuda id="sistema.integracoes.contatos" />
            </span>
          )}
        </div>
        {d.sincronizacoes.length === 0 ? (
          <div className="mudo">Nenhuma leitura rodou ainda.</div>
        ) : (
          <ul className="lista-simples">
            {d.sincronizacoes.map((x) => (
              <li key={x.chave}>
                <div style={{ minWidth: 0 }}>
                  <b style={{ fontSize: 13, overflowWrap: "anywhere" }}>{LEITURAS[x.chave] ?? x.chave}</b>
                  <div className="mudo" style={{ fontSize: 12, overflowWrap: "anywhere" }}>{x.resumo ?? "—"}</div>
                </div>
                <span className={`pilula ${x.ok === false ? "p-vermelho" : "p-cinza"}`}>{x.executadaEm ? dataHora(x.executadaEm) : "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="kpis">
        {ORDEM.map((nome) => {
          const c = porNome.get(nome);
          const [rotulo, classe, cor] = situacao(c);
          return (
            <div className="kpi" key={nome}>
              <div style={{ display: "flex", gap: 7, alignItems: "center", marginBottom: 4 }}>
                <span className="ponto" style={{ background: cor }} />
                <strong>{NOMES[nome]}</strong>
                {nome in AJUDA_CONECTOR && <Ajuda id={AJUDA_CONECTOR[nome as keyof typeof AJUDA_CONECTOR]} />}
              </div>
              <span className={`pilula ${classe}`}>{rotulo}</span>
              <div style={{ fontSize: 12, color: "var(--mudo)", marginTop: 6 }}>
                {c?.ok === false ? <span title={c.ultimoErro ?? ""}>{(c.ultimoErro ?? "").slice(0, 80)}</span> : c?.ultimoOkEm ? `ok em ${dataHora(c.ultimoOkEm)}` : "—"}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grade g-larga">
        <div className="cartao">
          <h2>
            Fila de erros <span className="pilula p-laranja">{d.excecoes.length}</span>
            <Ajuda id="sistema.integracoes.excecoes" />
          </h2>
          {d.excecoes.length === 0 ? (
            <div className="vazio">Nenhuma exceção aberta.</div>
          ) : (
            <div className="rolagem">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Evento</th>
                    <th>Tentativas</th>
                    <th>Quando</th>
                    <th>{pode("integracoes:gerir") && <Ajuda id="sistema.integracoes.excecoesAcoes" />}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.excecoes.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <b>{e.titulo}</b>
                        <div className="mudo" style={{ fontSize: 12 }}>{e.detalhe}</div>
                      </td>
                      <td>{e.tentativas}</td>
                      <td>{dataHora(e.criadaEm)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {pode("integracoes:gerir") && (
                          <>
                            {e.fila && (
                              <button className="botao" onClick={() => agir.mutate({ id: e.id, acao: "reprocessar" })}>
                                Reprocessar
                              </button>
                            )}{" "}
                            <button className="botao" onClick={() => agir.mutate({ id: e.id, acao: "resolver" })}>
                              Resolvido
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="cartao escuro" style={{ alignSelf: "start" }}>
          <h2>
            LGPD e acesso <Ajuda id="sistema.integracoes.lgpd" claro />
          </h2>
          <div className="linha-kv">
            <span>
              Prontuário enviado à IA <Ajuda id="sistema.integracoes.lgpd.prontuario" claro />
            </span>
            <b>{d.lgpd.prontuarioNaIa ? "sim" : "nunca"}</b>
          </div>
          <div className="linha-kv">
            <span>
              Chamadas à IA hoje (todas registradas) <Ajuda id="sistema.integracoes.lgpd.chamadas" claro />
            </span>
            <b>{d.lgpd.chamadasIaHoje}</b>
          </div>
          <div className="linha-kv">
            <span>
              Custo da IA hoje <Ajuda id="sistema.integracoes.lgpd.custo" claro />
            </span>
            <b>US$ {d.lgpd.custoIaHojeUsd.toFixed(2)}</b>
          </div>
          <div className="linha-kv">
            <span>
              Opt-outs nos últimos 30 dias <Ajuda id="sistema.integracoes.lgpd.optouts" claro />
            </span>
            <b>{d.lgpd.optOuts30d}</b>
          </div>
          <div className="linha-kv">
            <span>
              Acessos com 2FA <Ajuda id="sistema.integracoes.lgpd.2fa" claro />
            </span>
            <b>
              {d.lgpd.usuariosCom2fa} de {d.lgpd.usuariosAtivos}
            </b>
          </div>
          <div className="linha-kv">
            <span>
              Backup diário <Ajuda id="sistema.integracoes.lgpd.backup" claro />
            </span>
            <b>{porNome.get("backup")?.ultimoOkEm ? dataHora(porNome.get("backup")!.ultimoOkEm) : "configurar no Coolify"}</b>
          </div>
        </div>
      </div>
      {pode("lgpd:titular") && <Titular />}
    </>
  );
}
