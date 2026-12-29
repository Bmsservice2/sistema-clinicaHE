import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, dataHora } from "../api";
import { Ajuda } from "../ajuda/Ajuda";
import { BotaoExcel } from "./BotaoExcel";
import type { ChaveAjuda } from "../ajuda/textos";
import { MenuLista, clicavel, rolarAte, useMenu, type Coluna } from "./MenuQuadrado";

/** E2 pedido de compra com aprovação · E3 envio ao fornecedor e entrega (tela S9). */

interface ItemPedido {
  id: string;
  itemId: number;
  nome: string;
  apresentacao: string | null;
  quantidadeSugerida: number | null;
  quantidade: number;
  custoUnitario: number | null;
  controlado: boolean;
  recebido: number;
  entradaNoMedx: number | null;
}
type Canal = "whatsapp" | "email" | "telefone" | "outro";
type TipoOcorrencia = "atraso" | "entrega_parcial" | "item_errado" | "validade_curta" | "falta_produto" | "outro";
interface Aviso {
  tipo: "bloqueado" | "pedido_minimo" | "receita_no_pedido" | "atraso";
  texto: string;
}
interface Fornecedor {
  id: string;
  nome: string;
  contato: string | null;
  telefone: string | null;
  email: string | null;
  prazoEntregaDias: number | null;
  observacao: string | null;
  ativo: boolean;
  bloqueado: boolean;
  motivoBloqueio: string | null;
  bloqueadoEm: string | null;
  canalPedido: Canal | null;
  receitaNoPedido: boolean;
  pedidoMinimo: number | null;
  diasEntrega: number[] | null;
  historico?: { ocorrencias: { total: number; porTipo: Partial<Record<TipoOcorrencia, number>> }; atrasoMedioDias: number | null; entregasAtrasadas: number };
  itensAlternativos?: { itemId: number; nome: string }[];
}
interface Ocorrencia {
  id: string;
  fornecedorId: string;
  pedidoId: string | null;
  pedidoNumero: number | null;
  tipo: TipoOcorrencia;
  descricao: string | null;
  automatica: boolean;
  registradaPor: string | null;
  registradaPorNome: string | null;
  em: string;
}
interface Pedido {
  id: string;
  numero: number;
  status: "rascunho" | "aguarda_aprovacao" | "aprovado" | "enviado" | "parcial" | "entregue" | "cancelado";
  observacao: string | null;
  temReceita: boolean;
  receitaNome: string | null;
  criador: string | null;
  criadoEm: string;
  aprovadoEm: string | null;
  motivoDevolucao: string | null;
  enviadoEm: string | null;
  enviadoComo: string | null;
  previsaoEntrega: string | null;
  entregueEm: string | null;
  canceladoMotivo: string | null;
  fornecedorId: string | null;
  fornecedor: {
    id: string;
    nome: string;
    telefone: string | null;
    email: string | null;
    prazoEntregaDias: number | null;
    canalPedido?: Canal | null;
    bloqueado?: boolean;
    motivoBloqueio?: string | null;
    receitaNoPedido?: boolean;
    pedidoMinimo?: number | null;
    diasEntrega?: number[] | null;
  } | null;
  avisos?: Aviso[];
  itens: ItemPedido[];
  total: number | null;
  atrasado: boolean;
  bloqueio: string | null;
  texto: string;
}
export interface DadosCompras {
  resumo: { rascunhos: number; aguardandoAprovacao: number; paraEnviar: number; aCaminho: number; atrasados: number };
  pedidos: Pedido[];
  fornecedores: Fornecedor[];
  itens: { itemId: number; nome: string; apresentacao: string | null; saldo: number; fornecedorId: string | null; fornecedorAlternativoId?: string | null; controlado: boolean; custoUnitario: number | null }[];
  podeAprovar: boolean;
}

const STATUS: Record<Pedido["status"], [string, string]> = {
  rascunho: ["Rascunho", "p-cinza"],
  aguarda_aprovacao: ["Aguarda aprovação", "p-amarelo"],
  aprovado: ["Aprovado · enviar", "p-azul"],
  enviado: ["A caminho", "p-azul"],
  parcial: ["Entrega parcial", "p-laranja"],
  entregue: ["Entregue", "p-verde"],
  cancelado: ["Cancelado", "p-cinza"],
};
const CANAIS: [Canal, string][] = [
  ["whatsapp", "WhatsApp"],
  ["email", "E-mail"],
  ["telefone", "Telefone"],
  ["outro", "Outro"],
];
export const TIPOS_OCORRENCIA: [TipoOcorrencia, string][] = [
  ["atraso", "Atraso na entrega"],
  ["entrega_parcial", "Entrega parcial (faltou parte)"],
  ["item_errado", "Item errado"],
  ["validade_curta", "Validade curta"],
  ["falta_produto", "Falta de produto"],
  ["outro", "Outro problema"],
];
const nomeTipo = (t: TipoOcorrencia) => TIPOS_OCORRENCIA.find(([k]) => k === t)?.[1] ?? t;
const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const nomeFornecedor = (f: Fornecedor) => (f.bloqueado ? `${f.nome} (bloqueado)` : f.nome);
const reais = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const num = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const dia = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }) : "—");

export const useCompras = () => useQuery({ queryKey: ["compras"], queryFn: () => api<DadosCompras>("/api/compras"), refetchInterval: 60_000 });

function lerArquivo(f: File): Promise<string> {
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => erro(r.error);
    r.readAsDataURL(f);
  });
}

// ───────────── Quadrados dos pedidos: menu com a lista do que forma o número ─────────────

type KpiPedidos = keyof DadosCompras["resumo"];
const KPIS_PEDIDOS: { id: KpiPedidos; rotulo: string; ajuda: ChaveAjuda; destaque?: boolean }[] = [
  { id: "rascunhos", rotulo: "rascunhos", ajuda: "estoque.pedidos.kpi.rascunhos" },
  { id: "aguardandoAprovacao", rotulo: "aguardando aprovação", ajuda: "estoque.pedidos.kpi.aguardando" },
  { id: "paraEnviar", rotulo: "aprovados para enviar", ajuda: "estoque.pedidos.kpi.paraEnviar", destaque: true },
  { id: "aCaminho", rotulo: "a caminho", ajuda: "estoque.pedidos.kpi.aCaminho" },
  { id: "atrasados", rotulo: "entregas atrasadas", ajuda: "estoque.pedidos.kpi.atrasados", destaque: true },
];
const FILTRO_PEDIDOS: Record<KpiPedidos, (p: Pedido) => boolean> = {
  rascunhos: (p) => p.status === "rascunho",
  aguardandoAprovacao: (p) => p.status === "aguarda_aprovacao",
  paraEnviar: (p) => p.status === "aprovado",
  aCaminho: (p) => p.status === "enviado" || p.status === "parcial",
  atrasados: (p) => p.atrasado,
};

function MenuPedidos({ k, ancora, d, fechar, verPedido }: { k: KpiPedidos; ancora: HTMLElement; d: DadosCompras; fechar: () => void; verPedido: (p: Pedido) => void }) {
  const def = KPIS_PEDIDOS.find((x) => x.id === k)!;
  const linhas = d.pedidos.filter(FILTRO_PEDIDOS[k]);
  const cols: Coluna<Pedido>[] = [
    { t: "Pedido", v: (p) => <><b>nº {p.numero}</b><div className="mudo" style={{ fontSize: 12 }}>{p.fornecedor?.nome ?? "sem fornecedor"}</div></> },
    { t: "Itens", num: true, v: (p) => p.itens.length },
    { t: "Total", num: true, v: (p) => reais(p.total) },
    { t: k === "aCaminho" || k === "atrasados" ? "Previsão" : "Criado", v: (p) => (k === "aCaminho" || k === "atrasados" ? <span className={p.atrasado ? "texto-vermelho" : ""}>{dia(p.previsaoEntrega)}</span> : dia(p.criadoEm)) },
    { t: "Situação", v: (p) => <span className={`pilula ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span> },
  ];
  return (
    <MenuLista
      ancora={ancora}
      titulo={`Pedidos: ${def.rotulo}`}
      sub="Clique em Ver pedido para ir até ele na lista."
      ajuda={def.ajuda}
      fechar={fechar}
      linhas={linhas}
      colunas={cols}
      chave={(p) => p.id}
      rotuloTotal={(n) => `${n} ${n === 1 ? "pedido" : "pedidos"}`}
      vazio="Nenhum pedido aqui."
      abrir={verPedido}
      rotuloAbrir="Ver pedido"
    />
  );
}

export function Pedidos() {
  const qc = useQueryClient();
  const q = useCompras();
  const menu = useMenu<KpiPedidos>();
  const [filtro, setFiltro] = useState<"abertos" | "todos">("abertos");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["compras"] });
    qc.invalidateQueries({ queryKey: ["menu"] });
  };
  const acao = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo?: unknown; ok?: string }) =>
      api<{
        pedidos?: number;
        itens?: number;
        semFornecedor?: string[];
        semFornecedorDetalhe?: { itemId: number; nome: string; motivo: string }[];
        grupos?: { numero: number; fornecedor: string; viaAlternativo?: string[] }[];
        completo?: boolean;
        ocorrencias?: string[];
      }>(rota, { corpo: corpo ?? {} }),
    onSuccess: (r, v) => {
      if (r?.semFornecedor) {
        const fora = r.semFornecedorDetalhe?.length ? r.semFornecedorDetalhe.map((x) => `${x.nome} (${x.motivo})`) : r.semFornecedor;
        const alternativos = (r.grupos ?? []).filter((g) => g.viaAlternativo?.length).map((g) => `${g.viaAlternativo!.join(", ")} → pedido nº ${g.numero} (${g.fornecedor})`);
        setMsg({
          tipo: fora.length || alternativos.length ? "info" : "ok",
          texto: [
            `${r.itens ?? 0} itens em ${r.pedidos ?? 0} pedidos novos (rascunhos completados também).`,
            alternativos.length ? `Foram para o fornecedor alternativo, porque o principal está bloqueado ou inativo: ${alternativos.join("; ")}.` : "",
            fora.length ? `Ficaram de fora: ${fora.join(", ")} — defina o fornecedor (ou o alternativo) na aba Estoque.` : "",
          ]
            .filter(Boolean)
            .join(" "),
        });
      } else if (r?.ocorrencias?.length)
        setMsg({
          tipo: "info",
          texto: `${v.ok ?? "Feito."} Ficou anotado no histórico do fornecedor: ${r.ocorrencias.map((t) => nomeTipo(t as TipoOcorrencia).toLowerCase()).join(" e ")}.`,
        });
      else if (v.ok) setMsg({ tipo: "ok", texto: v.ok });
      recarregar();
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const d = q.data;
  const lista = d.pedidos.filter((p) => filtro === "todos" || !["entregue", "cancelado"].includes(p.status));

  return (
    <>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      <div className="kpis" style={{ marginBottom: 14 }}>
        {KPIS_PEDIDOS.map((k) => {
          const n = d.resumo[k.id];
          const ativo = menu.aberto?.item === k.id;
          const destaque = k.id === "aguardandoAprovacao" ? n && d.podeAprovar : k.destaque && n;
          return (
            <div key={k.id} className={`kpi ${destaque ? "destaque" : ""} ${ativo ? "kpi-ativo" : ""}`} {...clicavel((el) => menu.abrir(el, k.id), `Abrir a lista: ${k.rotulo}`, ativo)}>
              <span>
                {k.rotulo} <Ajuda id={k.ajuda} />
              </span>
              <b>{n}</b>
            </div>
          );
        })}
      </div>
      {menu.aberto && (
        <MenuPedidos
          k={menu.aberto.item}
          ancora={menu.aberto.ancora}
          d={d}
          fechar={menu.fechar}
          verPedido={(p) => {
            if (["entregue", "cancelado"].includes(p.status)) setFiltro("todos");
            rolarAte(`pedido-${p.id}`);
          }}
        />
      )}
      <div className="barra-lote">
        <div style={{ display: "flex", gap: 6 }}>
          <button className={`chip ${filtro === "abertos" ? "ativo" : ""}`} onClick={() => setFiltro("abertos")}>
            Em andamento
          </button>
          <button className={`chip ${filtro === "todos" ? "ativo" : ""}`} onClick={() => setFiltro("todos")}>
            Todos (45 dias)
          </button>
          <Ajuda id="estoque.pedidos.filtros" />
          <BotaoExcel
            titulo={filtro === "todos" ? "Pedidos de compra dos últimos 45 dias" : "Pedidos de compra em andamento"}
            ajuda="estoque.pedidos.excel"
            montar={() => ({
              colunas: [{ t: "Pedido nº", num: true }, { t: "Fornecedor" }, { t: "Situação" }, { t: "Criado em" }, { t: "Previsão de entrega" }, { t: "Item" }, { t: "Apresentação" }, { t: "Controlado" }, { t: "Sugerido", num: true }, { t: "Pedir", num: true }, { t: "Custo un.", num: true }, { t: "Recebido", num: true }, { t: "Total do pedido", num: true }],
              linhas: lista.flatMap((p) => {
                const data = (x: string | null) => (x ? new Date(`${x.slice(0, 10)}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");
                const cab = [p.numero, p.fornecedor?.nome ?? "sem fornecedor", STATUS[p.status][0] + (p.atrasado ? " · atrasado" : ""), data(p.criadoEm), data(p.previsaoEntrega)];
                if (!p.itens.length) return [[...cab, "(sem itens)", "", "", null, null, null, null, p.total]];
                return p.itens.map((i) => [...cab, i.nome, i.apresentacao ?? "", i.controlado ? "sim" : "não", i.quantidadeSugerida, i.quantidade, i.custoUnitario, ["enviado", "parcial", "entregue"].includes(p.status) ? i.recebido : null, p.total]);
              }),
            })}
          />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="botao" onClick={() => acao.mutate({ rota: "/api/compras", ok: "Pedido em branco criado." })}>
            Pedido em branco
          </button>
          <Ajuda id="estoque.pedidos.branco" />
          <button className="botao primario" disabled={acao.isPending} onClick={() => acao.mutate({ rota: "/api/compras/sugerir" })}>
            Gerar pedido sugerido
          </button>
          <Ajuda id="estoque.pedidos.sugerido" />
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="cartao vazio">Nenhum pedido em andamento. “Gerar pedido sugerido” monta um rascunho por fornecedor com os itens zerados, abaixo do mínimo ou com cobertura curta.</div>
      ) : (
        lista.map((p) => (
          <CartaoPedido
            key={p.id}
            p={p}
            d={d}
            acao={(rota, corpo, ok) => acao.mutate({ rota, corpo, ok })}
            erro={(t) => setMsg({ tipo: "erro", texto: t })}
            avisar={(t) => {
              setMsg({ tipo: "ok", texto: t });
              recarregar();
            }}
          />
        ))
      )}
    </>
  );
}

function CartaoPedido({ p, d, acao, erro, avisar }: { p: Pedido; d: DadosCompras; acao: (rota: string, corpo?: unknown, ok?: string) => void; erro: (t: string) => void; avisar: (t: string) => void }) {
  const [qtd, setQtd] = useState<Record<number, string>>({});
  const [movendo, setMovendo] = useState<number | null>(null);
  const [problema, setProblema] = useState(false);
  // Rascunho: todos movem. Aguardando aprovação: só quem aprova.
  const movivel = p.status === "rascunho" || (p.status === "aguarda_aprovacao" && d.podeAprovar);
  const destinos = d.fornecedores.filter((f) => f.ativo && !f.bloqueado && f.id !== p.fornecedorId);
  const [rec, setRec] = useState<Record<number, string>>({});
  const [novoItem, setNovoItem] = useState("");
  const editavel = p.status === "rascunho";
  const base = `/api/compras/${p.id}`;
  const tel = p.fornecedor?.telefone;
  const copiar = () => navigator.clipboard?.writeText(p.texto);
  const anexar = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return erro("Arquivo maior que 5 MB.");
    acao(`${base}/dados`, { receita: { nome: f.name, tipo: f.type || "application/octet-stream", base64: await lerArquivo(f) } }, "Receita anexada.");
  };
  const salvarQtds = () => {
    const itens = Object.entries(qtd).map(([k, v]) => ({ itemId: Number(k), quantidade: Number(v.replace(",", ".")) || 0 }));
    if (itens.length) acao(`${base}/itens`, { itens }, "Quantidades salvas.");
    setQtd({});
  };

  return (
    <div className="cartao" id={`pedido-${p.id}`} style={{ marginBottom: 12 }}>
      <div className="barra-lote" style={{ marginBottom: 6 }}>
        <div>
          <h3 style={{ margin: 0 }}>
            Pedido nº {p.numero} · {p.fornecedor?.nome ?? "sem fornecedor"} <span className={`pilula ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span>
            {p.atrasado && <span className="pilula p-vermelho" style={{ marginLeft: 6 }}>atrasado</span>}
            <Ajuda id="estoque.pedido" />
          </h3>
          <div className="mudo" style={{ fontSize: 12 }}>
            {[
              `criado ${dataHora(p.criadoEm)}${p.criador ? ` por ${p.criador}` : ""}`,
              p.aprovadoEm ? `aprovado ${dataHora(p.aprovadoEm)}` : null,
              p.enviadoEm ? `enviado ${dataHora(p.enviadoEm)} (${p.enviadoComo})` : null,
              p.previsaoEntrega && !p.entregueEm ? `previsão ${dia(p.previsaoEntrega)}` : null,
              p.entregueEm ? `entregue ${dataHora(p.entregueEm)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        <b>{reais(p.total)}</b>
      </div>
      {p.motivoDevolucao && p.status === "rascunho" && <div className="aviso atencao" style={{ marginBottom: 8 }}>Devolvido: {p.motivoDevolucao}</div>}
      {p.canceladoMotivo && <div className="mudo" style={{ marginBottom: 8 }}>Cancelado: {p.canceladoMotivo}</div>}
      {!!p.avisos?.length && (
        <div className={`aviso ${p.avisos.some((a) => a.tipo === "bloqueado") ? "erro" : "atencao"}`} style={{ marginBottom: 8 }}>
          <b>Atenção neste pedido</b> <Ajuda id="estoque.pedido.avisos" />
          {p.avisos.map((a) => (
            <div key={a.tipo}>• {a.texto}</div>
          ))}
        </div>
      )}

      {editavel && (
        <div className="campo" style={{ maxWidth: 320 }}>
          <label htmlFor={`f-${p.id}`}>
            Fornecedor <Ajuda id="estoque.pedido.fornecedor" />
          </label>
          <select id={`f-${p.id}`} value={p.fornecedorId ?? ""} onChange={(e) => acao(`${base}/dados`, { fornecedorId: e.target.value || null })}>
            <option value="">— escolha —</option>
            {d.fornecedores
              .filter((f) => f.ativo)
              .map((f) => (
                <option key={f.id} value={f.id} disabled={f.bloqueado && f.id !== p.fornecedorId}>
                  {nomeFornecedor(f)}
                </option>
              ))}
          </select>
        </div>
      )}

      <table className="tabela">
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">
              Sugerido <Ajuda id="estoque.pedido.sugerido" />
            </th>
            <th className="num">
              Pedir <Ajuda id="estoque.pedido.pedir" />
            </th>
            <th className="num">Custo un.</th>
            {["enviado", "parcial", "entregue"].includes(p.status) && (
              <th className="num">
                Recebido <Ajuda id="estoque.pedido.recebido" />
              </th>
            )}
            {movivel && (
              <th>
                Mover <Ajuda id="estoque.pedido.mover" />
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {p.itens.map((i) => (
            <tr key={i.id}>
              <td>
                <b>{i.nome}</b> {i.controlado && <span className="pilula p-vermelho">controlado</span>}
                <div className="mudo" style={{ fontSize: 12 }}>
                  {i.apresentacao}
                  {i.entradaNoMedx != null && i.entradaNoMedx > 0 && p.status !== "entregue" && <> · entrada de {num(i.entradaNoMedx)} percebida no MedX</>}
                </div>
              </td>
              <td className="num">{i.quantidadeSugerida == null ? "—" : num(i.quantidadeSugerida)}</td>
              <td className="num">
                {editavel ? (
                  <input
                    aria-label={`Quantidade de ${i.nome}`}
                    style={{ width: 90, textAlign: "right" }}
                    value={qtd[i.itemId] ?? String(i.quantidade)}
                    onChange={(e) => setQtd({ ...qtd, [i.itemId]: e.target.value })}
                  />
                ) : (
                  <b>{num(i.quantidade)}</b>
                )}
              </td>
              <td className="num">{reais(i.custoUnitario)}</td>
              {["enviado", "parcial", "entregue"].includes(p.status) && (
                <td className="num">
                  {p.status === "entregue" ? (
                    num(i.recebido)
                  ) : (
                    <input
                      aria-label={`Recebido de ${i.nome}`}
                      style={{ width: 90, textAlign: "right" }}
                      value={rec[i.itemId] ?? String(p.status === "parcial" ? i.recebido : i.quantidade)}
                      onChange={(e) => setRec({ ...rec, [i.itemId]: e.target.value })}
                    />
                  )}
                </td>
              )}
              {movivel && (
                <td>
                  {movendo === i.itemId ? (
                    <select
                      aria-label={`Mover ${i.nome} para outro fornecedor`}
                      autoFocus
                      value=""
                      style={{ maxWidth: 200 }}
                      onBlur={() => setMovendo(null)}
                      onChange={(e) => {
                        const f = destinos.find((x) => x.id === e.target.value);
                        if (f) acao(`${base}/mover`, { itemId: i.itemId, fornecedorId: f.id }, `${i.nome} foi para o rascunho de ${f.nome}.`);
                        setMovendo(null);
                      }}
                    >
                      <option value="">para qual fornecedor?</option>
                      {destinos.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.nome}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button className="botao" disabled={!destinos.length} title={destinos.length ? "" : "Não há outro fornecedor ativo e liberado."} onClick={() => setMovendo(i.itemId)}>
                      Mover
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {editavel && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
          <select aria-label="Incluir item" value={novoItem} onChange={(e) => setNovoItem(e.target.value)} style={{ maxWidth: 320 }}>
            <option value="">+ incluir item…</option>
            {d.itens
              .filter((i) => !p.itens.some((x) => x.itemId === i.itemId))
              .map((i) => (
                <option key={i.itemId} value={i.itemId}>
                  {i.nome} (saldo {num(i.saldo)})
                </option>
              ))}
          </select>
          {novoItem && (
            <button className="botao" onClick={() => { acao(`${base}/itens`, { itens: [{ itemId: Number(novoItem), quantidade: 1 }] }); setNovoItem(""); }}>
              Incluir
            </button>
          )}
          {Object.keys(qtd).length > 0 && (
            <button className="botao" onClick={salvarQtds}>
              Salvar quantidades
            </button>
          )}
          <span className="mudo" style={{ fontSize: 12 }}>Quantidade 0 tira o item.</span>
          <Ajuda id="estoque.pedido.itens" />
        </div>
      )}

      {p.itens.some((i) => i.controlado) && (
        <div className="aviso info" style={{ marginTop: 10 }}>
          Item controlado: a aprovação exige a receita/notificação anexada.{" "}
          {p.temReceita ? (
            <>
              Anexada: {d.podeAprovar ? <a href={`${base}/receita`} target="_blank" rel="noreferrer">{p.receitaNome}</a> : <b>{p.receitaNome}</b>}.
            </>
          ) : (
            <b>Ainda sem receita.</b>
          )}{" "}
          {["rascunho", "aguarda_aprovacao"].includes(p.status) && (
            <label className="botao" style={{ display: "inline-flex", cursor: "pointer" }}>
              {p.temReceita ? "Trocar arquivo" : "Anexar receita"}
              <input type="file" accept="application/pdf,image/*" style={{ display: "none" }} onChange={(e) => anexar(e.target.files?.[0])} />
            </label>
          )}
          {["rascunho", "aguarda_aprovacao"].includes(p.status) && <Ajuda id="estoque.pedido.receita" />}
        </div>
      )}

      {["aprovado", "enviado", "parcial"].includes(p.status) && <div className="previa-modelo">{p.texto}</div>}

      <div className="acoes-linha" style={{ marginTop: 10, flexWrap: "wrap" }}>
        {p.status === "rascunho" && (
          <button className="botao primario" onClick={() => acao(`${base}/pedir_aprovacao`, {}, `Pedido nº ${p.numero} enviado para aprovação.`)}>
            Mandar para aprovação
          </button>
        )}
        {p.status === "rascunho" && <Ajuda id="estoque.pedido.mandar" />}
        {d.podeAprovar && ["aguarda_aprovacao", "rascunho"].includes(p.status) && (
          <button className="botao primario" disabled={!!p.bloqueio} title={p.bloqueio ?? ""} onClick={() => acao(`${base}/aprovar`, {}, `Pedido nº ${p.numero} aprovado.`)}>
            Aprovar
          </button>
        )}
        {d.podeAprovar && ["aguarda_aprovacao", "rascunho"].includes(p.status) && <Ajuda id="estoque.pedido.aprovar" />}
        {d.podeAprovar && p.status === "aguarda_aprovacao" && (
          <button
            className="botao"
            onClick={() => {
              const motivo = prompt("O que ajustar?");
              if (motivo) acao(`${base}/devolver`, { motivo }, "Pedido devolvido para ajuste.");
            }}
          >
            Devolver
          </button>
        )}
        {d.podeAprovar && p.status === "aguarda_aprovacao" && <Ajuda id="estoque.pedido.devolver" />}
        {p.bloqueio && ["aguarda_aprovacao", "rascunho"].includes(p.status) && !p.avisos?.some((a) => a.tipo === "bloqueado") && <span className="texto-vermelho" style={{ fontSize: 13 }}>{p.bloqueio}</span>}
        {p.status === "aprovado" && (
          <>
            <button className="botao" onClick={copiar}>
              Copiar texto
            </button>
            <Ajuda id="estoque.pedido.copiar" />
            {tel && (
              <a className="botao" href={`https://wa.me/${tel}?text=${encodeURIComponent(p.texto)}`} target="_blank" rel="noreferrer">
                Abrir no WhatsApp
              </a>
            )}
            {tel && <Ajuda id="estoque.pedido.whatsapp" />}
            {p.fornecedor?.email && (
              <a className="botao" href={`mailto:${p.fornecedor.email}?subject=${encodeURIComponent(`Pedido nº ${p.numero} · Clínica HE`)}&body=${encodeURIComponent(p.texto)}`}>
                Abrir e-mail
              </a>
            )}
            {p.fornecedor?.email && <Ajuda id="estoque.pedido.email" />}
            <button className="botao primario" onClick={() => acao(`${base}/enviado`, { como: p.fornecedor?.canalPedido ?? (tel ? "whatsapp" : p.fornecedor?.email ? "email" : "outro") }, `Pedido nº ${p.numero} marcado como enviado.`)}>
              Marcar como enviado
            </button>
            <Ajuda id="estoque.pedido.enviado" />
          </>
        )}
        {["enviado", "parcial"].includes(p.status) && (
          <button
            className="botao primario"
            onClick={() =>
              acao(
                `${base}/receber`,
                { itens: p.itens.map((i) => ({ itemId: i.itemId, quantidade: Number((rec[i.itemId] ?? String(p.status === "parcial" ? i.recebido : i.quantidade)).replace(",", ".")) || 0 })) },
                "Recebimento registrado. Lance a entrada no estoque do MedX (nota fiscal e lote).",
              )
            }
          >
            Registrar recebimento
          </button>
        )}
        {["enviado", "parcial"].includes(p.status) && <Ajuda id="estoque.pedido.receber" />}
        {p.fornecedorId && ["enviado", "parcial", "entregue"].includes(p.status) && !problema && (
          <button className="botao" onClick={() => setProblema(true)}>
            Registrar problema
          </button>
        )}
        {p.fornecedorId && ["enviado", "parcial", "entregue"].includes(p.status) && !problema && <Ajuda id="estoque.pedido.problema" />}
        {(["rascunho", "aguarda_aprovacao"].includes(p.status) || (d.podeAprovar && ["aprovado", "enviado", "parcial"].includes(p.status))) && (
          <button
            className="botao perigo"
            onClick={() => {
              const motivo = prompt("Motivo do cancelamento?");
              if (motivo) acao(`${base}/cancelar`, { motivo }, `Pedido nº ${p.numero} cancelado.`);
            }}
          >
            Cancelar
          </button>
        )}
        {(["rascunho", "aguarda_aprovacao"].includes(p.status) || (d.podeAprovar && ["aprovado", "enviado", "parcial"].includes(p.status))) && <Ajuda id="estoque.pedido.cancelar" />}
      </div>
      {problema && p.fornecedorId && (
        <FormOcorrencia
          fornecedorId={p.fornecedorId}
          titulo={`Problema no pedido nº ${p.numero} · ${p.fornecedor?.nome ?? ""}`}
          pedidoId={p.id}
          onFechar={() => setProblema(false)}
          onFeito={() => {
            setProblema(false);
            avisar(`Problema registrado no histórico de ${p.fornecedor?.nome ?? "fornecedor"}.`);
          }}
        />
      )}
    </div>
  );
}

/** Registrar uma ocorrência (problema) com o fornecedor: tipo, descrição e, se quiser, o pedido. */
function FormOcorrencia({
  fornecedorId,
  titulo,
  pedidoId,
  pedidos,
  onFechar,
  onFeito,
}: {
  fornecedorId: string;
  titulo: string;
  pedidoId?: string;
  pedidos?: { id: string; numero: number }[];
  onFechar: () => void;
  onFeito: () => void;
}) {
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<TipoOcorrencia | "">("");
  const [descricao, setDescricao] = useState("");
  const [pedido, setPedido] = useState(pedidoId ?? "");
  const salvar = useMutation({
    mutationFn: () => api(`/api/fornecedores/${fornecedorId}/ocorrencias`, { corpo: { tipo, descricao: descricao.trim() || null, pedidoId: pedido || null } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ocorrencias", fornecedorId] });
      qc.invalidateQueries({ queryKey: ["compras"] });
      onFeito();
    },
  });
  return (
    <div className="aviso info" style={{ marginTop: 10 }}>
      <b>{titulo}</b> <Ajuda id="estoque.ocorrencia.nova" />
      <div className="form-conta form-4" style={{ marginTop: 8 }}>
        <div className="campo">
          <label htmlFor={`oc-tipo-${fornecedorId}`}>O que aconteceu</label>
          <select id={`oc-tipo-${fornecedorId}`} value={tipo} onChange={(e) => setTipo(e.target.value as TipoOcorrencia)}>
            <option value="">— escolha —</option>
            {TIPOS_OCORRENCIA.map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </div>
        {pedidos && (
          <div className="campo">
            <label htmlFor={`oc-ped-${fornecedorId}`}>Pedido (se quiser)</label>
            <select id={`oc-ped-${fornecedorId}`} value={pedido} onChange={(e) => setPedido(e.target.value)}>
              <option value="">nenhum</option>
              {pedidos.map((x) => (
                <option key={x.id} value={x.id}>
                  Pedido nº {x.numero}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="campo" style={{ gridColumn: "span 2" }}>
          <label htmlFor={`oc-desc-${fornecedorId}`}>Detalhes</label>
          <input id={`oc-desc-${fornecedorId}`} maxLength={500} value={descricao} placeholder="ex.: faltaram 2 caixas" onChange={(e) => setDescricao(e.target.value)} />
        </div>
      </div>
      <div className="acoes-linha">
        <button className="botao primario" disabled={!tipo || salvar.isPending} onClick={() => salvar.mutate()}>
          Registrar
        </button>
        <button className="botao" onClick={onFechar}>
          Cancelar
        </button>
      </div>
      {salvar.error && <div className="texto-vermelho" style={{ fontSize: 13, marginTop: 6 }}>{(salvar.error as Error).message}</div>}
    </div>
  );
}

export function Fornecedores() {
  const qc = useQueryClient();
  const q = useCompras();
  const vazio = {
    id: null as string | null,
    nome: "",
    contato: "",
    telefone: "",
    email: "",
    prazoEntregaDias: "",
    observacao: "",
    canalPedido: "" as Canal | "",
    pedidoMinimo: "",
    receitaNoPedido: false,
    diasEntrega: [] as number[],
  };
  const [form, setForm] = useState<typeof vazio | null>(null);
  const [vendo, setVendo] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const salvar = useMutation({
    mutationFn: (f: typeof vazio) =>
      api("/api/fornecedores", {
        corpo: {
          id: f.id,
          nome: f.nome,
          contato: f.contato || null,
          telefone: f.telefone || null,
          email: f.email || null,
          prazoEntregaDias: f.prazoEntregaDias ? Number(f.prazoEntregaDias) : null,
          observacao: f.observacao || null,
          canalPedido: f.canalPedido || null,
          pedidoMinimo: f.pedidoMinimo ? Number(f.pedidoMinimo.replace(",", ".")) || null : null,
          receitaNoPedido: f.receitaNoPedido,
          diasEntrega: f.diasEntrega.length && f.diasEntrega.length < 7 ? [...f.diasEntrega].sort() : null,
        },
      }),
    onSuccess: () => {
      setMsg({ tipo: "ok", texto: "Fornecedor salvo." });
      setForm(null);
      qc.invalidateQueries({ queryKey: ["compras"] });
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const bloqueio = useMutation({
    mutationFn: (v: { id: string; bloqueado: boolean; motivo?: string }) => api(`/api/fornecedores/${v.id}/bloqueio`, { corpo: { bloqueado: v.bloqueado, motivo: v.motivo } }),
    onSuccess: (_r, v) => {
      setMsg({ tipo: "ok", texto: v.bloqueado ? "Fornecedor bloqueado. Ele não recebe pedidos até ser desbloqueado." : "Fornecedor desbloqueado." });
      qc.invalidateQueries({ queryKey: ["compras"] });
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const excluir = useMutation({
    mutationFn: (id: string) => api<{ nome: string; pedidosApagados: number }>(`/api/fornecedores/${id}`, { metodo: "DELETE" }),
    onSuccess: (r) => {
      setMsg({ tipo: "ok", texto: `Fornecedor ${r.nome} excluído${r.pedidosApagados ? ` (com ${r.pedidosApagados} pedido(s) em rascunho)` : ""}.` });
      setVendo(null);
      qc.invalidateQueries({ queryKey: ["compras"] });
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const podeEditar = q.data.podeAprovar;
  const usados = (id: string) => q.data!.itens.filter((i) => i.fornecedorId === id).length;
  const fVendo = q.data.fornecedores.find((f) => f.id === vendo);
  const regras = (f: Fornecedor) =>
    [
      f.canalPedido ? `pedido por ${CANAIS.find(([k]) => k === f.canalPedido)?.[1]}` : null,
      f.pedidoMinimo ? `mínimo ${reais(f.pedidoMinimo)}` : null,
      f.diasEntrega?.length ? `entrega ${f.diasEntrega.map((x) => DIAS_SEMANA[x]).join(", ")}` : null,
      f.receitaNoPedido ? "mandar a receita junto" : null,
    ].filter(Boolean);
  return (
    <>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      {form && (
        <div className="cartao" style={{ marginBottom: 14 }}>
          <h3>
            {form.id ? "Editar fornecedor" : "Novo fornecedor"} <Ajuda id="estoque.fornecedor.form" />
          </h3>
          <div className="form-conta">
            {(
              [
                ["nome", "Nome"],
                ["contato", "Contato (vendedor)"],
                ["telefone", "WhatsApp (com DDD)"],
                ["email", "E-mail"],
                ["prazoEntregaDias", "Prazo de entrega (dias)"],
                ["observacao", "Observação"],
              ] as const
            ).map(([k, rot]) => (
              <div className="campo" key={k}>
                <label htmlFor={`fo-${k}`}>
                  {rot}
                  {k === "telefone" && <Ajuda id="estoque.fornecedor.whatsapp" />}
                  {k === "prazoEntregaDias" && <Ajuda id="estoque.fornecedor.prazo" />}
                </label>
                <input id={`fo-${k}`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} type={k === "prazoEntregaDias" ? "number" : "text"} />
              </div>
            ))}
            <div className="campo">
              <label htmlFor="fo-canal">
                Canal do pedido <Ajuda id="estoque.fornecedor.canal" />
              </label>
              <select id="fo-canal" value={form.canalPedido} onChange={(e) => setForm({ ...form, canalPedido: e.target.value as Canal | "" })}>
                <option value="">automático</option>
                {CANAIS.map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="fo-minimo">
                Pedido mínimo (R$) <Ajuda id="estoque.fornecedor.minimo" />
              </label>
              <input id="fo-minimo" type="number" min={0} step="0.01" inputMode="decimal" placeholder="sem mínimo" value={form.pedidoMinimo} onChange={(e) => setForm({ ...form, pedidoMinimo: e.target.value })} />
            </div>
            <div className="campo">
              <span style={{ fontWeight: 600, fontSize: 13, color: "#4b3d2f" }}>
                Receita junto do pedido <Ajuda id="estoque.fornecedor.receita" />
              </span>
              <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44, fontSize: 13 }}>
                <input type="checkbox" style={{ width: 22, height: 22, minHeight: 0, flex: "none" }} checked={form.receitaNoPedido} onChange={(e) => setForm({ ...form, receitaNoPedido: e.target.checked })} /> exige a receita do controlado
              </label>
            </div>
            <div className="campo" style={{ gridColumn: "1 / -1" }}>
              <span style={{ fontWeight: 600, fontSize: 13, color: "#4b3d2f" }}>
                Dias de entrega <Ajuda id="estoque.fornecedor.dias" />
              </span>
              <div className="chips dias-semana" role="group" aria-label="Dias de entrega">
                {DIAS_SEMANA.map((t, n) => {
                  const on = form.diasEntrega.includes(n);
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={on}
                      className={`chip ${on ? "ativo" : ""}`}
                      onClick={() => setForm({ ...form, diasEntrega: on ? form.diasEntrega.filter((x) => x !== n) : [...form.diasEntrega, n] })}
                    >
                      {t}
                    </button>
                  );
                })}
                <span className="mudo" style={{ fontSize: 12, alignSelf: "center" }}>
                  {form.diasEntrega.length === 0 || form.diasEntrega.length === 7 ? "nenhum marcado = entrega em qualquer dia" : ""}
                </span>
              </div>
            </div>
          </div>
          <div className="acoes-linha">
            <button
              className="botao primario"
              disabled={form.nome.trim().length < 2 || salvar.isPending}
              onClick={() => salvar.mutate({ ...form, telefone: form.telefone && !form.telefone.replace(/\D/g, "").startsWith("55") ? `55${form.telefone}` : form.telefone })}
            >
              Salvar
            </button>
            <button className="botao" onClick={() => setForm(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {fVendo && <OcorrenciasFornecedor f={fVendo} pedidos={q.data.pedidos.filter((p) => p.fornecedorId === fVendo.id)} podeApagar={podeEditar} onFechar={() => setVendo(null)} />}
      <div className="cartao">
        <div className="barra-lote">
          <h3 style={{ margin: 0 }}>
            Fornecedores <Ajuda id="estoque.fornecedores" />
          </h3>
          {podeEditar && !form && (
            <button className="botao primario" onClick={() => setForm(vazio)}>
              + Fornecedor
            </button>
          )}
        </div>
        {q.data.fornecedores.length === 0 ? (
          <div className="vazio">Nenhum fornecedor cadastrado. A lista com prazos vem da Dra. Renata (09/12).</div>
        ) : (
          // Lista longa: caixa com altura máxima, barra de rolagem e títulos das colunas fixos (diretor, 29/12).
          <div className="rolagem rolagem-lista">
          <table className="tabela">
            <thead>
              <tr>
                <th>Fornecedor</th>
                <th className="num">Prazo</th>
                <th className="num">
                  Itens <Ajuda id="estoque.fornecedores.itens" />
                </th>
                <th>
                  6 meses <Ajuda id="estoque.fornecedores.historico" />
                </th>
                <th>
                  Ações <Ajuda id="estoque.fornecedores.acoes" />
                </th>
              </tr>
            </thead>
            <tbody>
              {q.data.fornecedores.map((f) => {
                const h = f.historico;
                const alt = f.itensAlternativos?.length ?? 0;
                return (
                  <tr key={f.id} className={vendo === f.id ? "sel" : ""}>
                    <td style={{ minWidth: 190 }}>
                      <b>{f.nome}</b> {f.bloqueado && <span className="pilula p-vermelho">bloqueado</span>} {!f.ativo && <span className="pilula p-cinza">inativo</span>}
                      <div className="mudo" style={{ fontSize: 12, overflowWrap: "anywhere" }}>{[f.contato, f.telefone, f.email].filter(Boolean).join(" · ") || "sem contato"}</div>
                      {f.bloqueado && f.motivoBloqueio && (
                        <div className="texto-vermelho" style={{ fontSize: 12 }}>
                          Motivo: {f.motivoBloqueio}
                          {f.bloqueadoEm ? ` (desde ${dataHora(f.bloqueadoEm).slice(0, 10)})` : ""}
                        </div>
                      )}
                      {regras(f).length > 0 && <div className="mudo" style={{ fontSize: 12 }}>{regras(f).join(" · ")}</div>}
                      {f.observacao && <div className="mudo" style={{ fontSize: 12 }}>{f.observacao}</div>}
                    </td>
                    <td className="num">{f.prazoEntregaDias ? `${f.prazoEntregaDias} dias` : "padrão"}</td>
                    <td className="num">
                      {usados(f.id)}
                      {alt > 0 && <div className="mudo" style={{ fontSize: 12, whiteSpace: "nowrap" }}>+{alt} alternativo</div>}
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {h && h.ocorrencias.total > 0 ? (
                        <>
                          {h.ocorrencias.total} {h.ocorrencias.total === 1 ? "ocorrência" : "ocorrências"}
                        </>
                      ) : (
                        <span className="mudo">sem ocorrência</span>
                      )}
                      {h?.atrasoMedioDias != null && h.atrasoMedioDias >= 1 && (
                        <div className="texto-vermelho" style={{ fontSize: 12 }}>
                          atrasa {num(h.atrasoMedioDias)} {h.atrasoMedioDias === 1 ? "dia" : "dias"} em média
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="acoes-linha">
                        {podeEditar && (
                          <button
                            className="botao"
                            onClick={() =>
                              setForm({
                                id: f.id,
                                nome: f.nome,
                                contato: f.contato ?? "",
                                telefone: f.telefone ?? "",
                                email: f.email ?? "",
                                prazoEntregaDias: f.prazoEntregaDias ? String(f.prazoEntregaDias) : "",
                                observacao: f.observacao ?? "",
                                canalPedido: f.canalPedido ?? "",
                                pedidoMinimo: f.pedidoMinimo ? String(f.pedidoMinimo) : "",
                                receitaNoPedido: f.receitaNoPedido,
                                diasEntrega: f.diasEntrega ?? [],
                              })
                            }
                          >
                            Editar
                          </button>
                        )}
                        {podeEditar &&
                          (f.bloqueado ? (
                            <button className="botao" disabled={bloqueio.isPending} onClick={() => confirm(`Desbloquear ${f.nome}? Ele volta a poder receber pedidos.`) && bloqueio.mutate({ id: f.id, bloqueado: false })}>
                              Desbloquear
                            </button>
                          ) : (
                            <button
                              className="botao perigo"
                              disabled={bloqueio.isPending}
                              onClick={() => {
                                const motivo = prompt(`Por que bloquear ${f.nome}?`)?.trim();
                                if (motivo) bloqueio.mutate({ id: f.id, bloqueado: true, motivo: motivo.slice(0, 300) });
                              }}
                            >
                              Bloquear
                            </button>
                          ))}
                        {podeEditar && (
                          <button
                            className="botao perigo"
                            disabled={excluir.isPending}
                            onClick={() => confirm(`Excluir ${f.nome}? Some da lista, junto com os pedidos em rascunho dele, e os itens ficam sem esse fornecedor. Não dá para desfazer.`) && excluir.mutate(f.id)}
                          >
                            Excluir
                          </button>
                        )}
                        <button className="botao" onClick={() => setVendo(vendo === f.id ? null : f.id)}>
                          Ocorrências
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </>
  );
}

/** Histórico de problemas com o fornecedor (manuais e automáticas). */
function OcorrenciasFornecedor({ f, pedidos, podeApagar, onFechar }: { f: Fornecedor; pedidos: Pedido[]; podeApagar: boolean; onFechar: () => void }) {
  const qc = useQueryClient();
  const [nova, setNova] = useState(false);
  const [ok, setOk] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["ocorrencias", f.id], queryFn: () => api<Ocorrencia[]>(`/api/fornecedores/${f.id}/ocorrencias`) });
  const apagar = useMutation({
    mutationFn: (id: string) => api(`/api/fornecedores/${f.id}/ocorrencias/${id}`, { metodo: "DELETE" }),
    onSuccess: () => {
      setOk("Ocorrência apagada.");
      qc.invalidateQueries({ queryKey: ["ocorrencias", f.id] });
      qc.invalidateQueries({ queryKey: ["compras"] });
    },
  });
  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <div className="barra-lote">
        <h3 style={{ margin: 0 }}>
          Ocorrências · {f.nome} <Ajuda id="estoque.fornecedor.ocorrencias" />
        </h3>
        <div className="acoes-linha">
          {!nova && (
            <button className="botao primario" onClick={() => { setNova(true); setOk(null); }}>
              + Registrar ocorrência
            </button>
          )}
          <button className="botao" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </div>
      {ok && <div className="aviso ok" style={{ marginBottom: 8 }}>{ok}</div>}
      {apagar.error && <div className="aviso erro" style={{ marginBottom: 8 }}>{(apagar.error as Error).message}</div>}
      {nova && (
        <FormOcorrencia
          fornecedorId={f.id}
          titulo="Nova ocorrência"
          pedidos={pedidos.map((p) => ({ id: p.id, numero: p.numero }))}
          onFechar={() => setNova(false)}
          onFeito={() => {
            setNova(false);
            setOk("Ocorrência registrada.");
          }}
        />
      )}
      {q.isLoading ? (
        <div className="vazio">Carregando…</div>
      ) : q.error ? (
        <div className="aviso erro">{(q.error as Error).message}</div>
      ) : !q.data?.length ? (
        <div className="vazio">Nenhuma ocorrência registrada com este fornecedor.</div>
      ) : (
        <table className="tabela" style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th>Quando</th>
              <th>O que aconteceu</th>
              <th>Pedido</th>
              <th>Quem</th>
              {podeApagar && <th></th>}
            </tr>
          </thead>
          <tbody>
            {q.data.map((o) => (
              <tr key={o.id}>
                <td style={{ whiteSpace: "nowrap" }}>{dataHora(o.em)}</td>
                <td>
                  <b>{nomeTipo(o.tipo)}</b> {o.automatica && <span className="pilula p-cinza">automática</span>}
                  {o.descricao && <div className="mudo" style={{ fontSize: 12 }}>{o.descricao}</div>}
                </td>
                <td>{o.pedidoNumero ? `nº ${o.pedidoNumero}` : "—"}</td>
                <td style={{ fontSize: 13 }}>{o.automatica ? "o painel" : o.registradaPorNome ?? "—"}</td>
                {podeApagar && (
                  <td>
                    {!o.automatica && (
                      <button className="botao perigo" disabled={apagar.isPending} onClick={() => confirm("Apagar esta ocorrência?") && apagar.mutate(o.id)}>
                        Apagar
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Cadastro de compra do item (fornecedor, controlado, custo) dentro da linha do estoque. */
export function CompraDoItem({ itemId }: { itemId: number }) {
  const qc = useQueryClient();
  const q = useCompras();
  const salvar = useMutation({
    mutationFn: (corpo: { fornecedorId?: string | null; fornecedorAlternativoId?: string | null; controlado?: boolean; custoUnitario?: number | null }) => api(`/api/estoque/itens/${itemId}/compra`, { corpo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["compras"] }),
  });
  const it = q.data?.itens.find((i) => i.itemId === itemId);
  if (!q.data || !it) return null;
  return (
    <div style={{ marginTop: 10 }}>
      <div className="rotulo-pequeno">
        Compra <Ajuda id="estoque.compraDoItem" />
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <select
          aria-label="Fornecedor do item"
          value={it.fornecedorId ?? ""}
          onChange={(e) => {
            const id = e.target.value || null;
            // O alternativo nunca é igual ao principal: se escolher o alternativo como principal, o alternativo fica vazio.
            salvar.mutate(id && id === it.fornecedorAlternativoId ? { fornecedorId: id, fornecedorAlternativoId: null } : { fornecedorId: id });
          }}
          style={{ maxWidth: 220 }}
        >
          <option value="">sem fornecedor</option>
          {q.data.fornecedores.filter((f) => f.ativo).map((f) => (
            <option key={f.id} value={f.id}>
              {nomeFornecedor(f)}
            </option>
          ))}
        </select>
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
          <input type="checkbox" checked={it.controlado} onChange={(e) => salvar.mutate({ controlado: e.target.checked })} /> controlado (exige receita)
          <Ajuda id="estoque.controlado" />
        </label>
        <input
          aria-label="Custo unitário"
          type="number"
          step="0.01"
          min={0}
          placeholder="custo un. (R$)"
          defaultValue={it.custoUnitario ?? ""}
          style={{ width: 130 }}
          onBlur={(e) => {
            const v = e.target.value ? Number(e.target.value) : null;
            if (v !== it.custoUnitario) salvar.mutate({ custoUnitario: v });
          }}
        />
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 8 }}>
        <select
          aria-label="Fornecedor alternativo do item"
          value={it.fornecedorAlternativoId ?? ""}
          disabled={!it.fornecedorId}
          onChange={(e) => salvar.mutate({ fornecedorAlternativoId: e.target.value || null })}
          style={{ maxWidth: 220 }}
        >
          <option value="">sem alternativo</option>
          {q.data.fornecedores
            .filter((f) => f.ativo && f.id !== it.fornecedorId)
            .map((f) => (
              <option key={f.id} value={f.id}>
                alternativo: {nomeFornecedor(f)}
              </option>
            ))}
        </select>
        <Ajuda id="estoque.fornecedorAlternativo" />
      </div>
      {salvar.error && <div className="texto-vermelho" style={{ fontSize: 12 }}>{(salvar.error as Error).message}</div>}
    </div>
  );
}
