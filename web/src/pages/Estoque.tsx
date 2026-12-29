import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { useLimite } from "../limite";
import { Link, useSearchParams } from "react-router-dom";
import { CompraDoItem, Fornecedores, Pedidos } from "./Compras";
import { api, dataHora } from "../api";
import { Ajuda } from "../ajuda/Ajuda";
import { BotaoExcel } from "./BotaoExcel";
import { MenuLista, clicavel, rolarAte, useMenu, type Coluna } from "./MenuQuadrado";

/** S9 · Estoque × mínimo × consumo (E1 · T7a), lido do MedX. */

type Situacao = "negativo" | "zerado" | "abaixo" | "repor" | "ok" | "sem_consumo" | "parado";
interface Item {
  itemId: number;
  nome: string;
  apresentacao: string | null;
  marca: string | null;
  saldo: number;
  minimoMedx: number | null;
  minimoSugerido: number | null;
  consumoDia: number | null;
  consumoPeriodo: number;
  diasComLeitura: number;
  cobertura: number | null;
  prazoEntregaDias: number | null;
  prazoUsado: number;
  /** De onde veio o prazo usado (servidor novo); sem ele, a tela deduz. */
  prazoOrigem?: "item" | "fornecedor" | "padrao";
  situacao: Situacao;
  proximoVencimento: string | null;
  observacao: string | null;
  lotes: { lote: string | null; validade: string | null; saldo: number; vencido: boolean; fefo: boolean }[];
  vencendo: number;
  vencidoComSaldo: number;
}
interface Painel {
  regra: { janela: number; prazoPadrao: number; margem: number; alertaVenc: number };
  leitura: { em: string; resumo: string } | null;
  historicoDesde: string | null;
  resumo: { itens: number; zerados: number; negativos?: number; parados?: number; abaixo: number; repor: number; semMinimo: number; lotesVencendo: number; lotesVencidos: number };
  itens: Item[];
  vencimentos: { itemId: number; item: string; lote: string | null; validade: string | null; saldo: number; vencido: boolean }[];
  conectores: { medx: boolean };
}

const SITUACOES: Record<Situacao, [string, string]> = {
  negativo: ["Saldo negativo", "p-vermelho"],
  zerado: ["Zerado", "p-vermelho"],
  abaixo: ["Abaixo do mínimo", "p-laranja"],
  repor: ["Repor (cobertura curta)", "p-amarelo"],
  ok: ["Ok", "p-verde"],
  sem_consumo: ["Sem consumo medido", "p-cinza"],
  parado: ["Zerado parado", "p-cinza"],
};
/** Entram em "Pedem ação" (o mesmo critério do número do menu e do pedido sugerido). */
const PEDEM_ACAO: Situacao[] = ["negativo", "zerado", "abaixo", "repor"];
const num = (v: number | null, casas = 0) => (v == null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: casas }));
const dia = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit" }) : "—");

type Aba = "estoque" | "pedidos" | "fornecedores";

export function Estoque({ pode }: { pode: (p: string) => boolean }) {
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba | null) ?? "estoque";
  return (
    <>
      <div className="topo">
        <div>
          <h1>
            S9 · Estoque e <span className="sem-quebra">compras <Ajuda id="estoque.pagina" /></span>
          </h1>
          <div className="sub">Saldo e consumo lidos do MedX, pedido de compra com aprovação da direção, envio ao fornecedor e entrega.</div>
        </div>
        <div className="acoes">
          {(
            [
              ["estoque", "Estoque"],
              ["pedidos", "Pedidos de compra"],
              ["fornecedores", "Fornecedores"],
            ] as const
          ).map(([k, t]) => (
            <button key={k} className={`chip ${aba === k ? "ativo" : ""}`} onClick={() => setParams(k === "estoque" ? {} : { aba: k })}>
              {t}
            </button>
          ))}
          <Ajuda id="estoque.abas" />
        </div>
      </div>
      {aba === "estoque" && <Itens pode={pode} />}
      {aba === "pedidos" && <Pedidos />}
      {aba === "fornecedores" && <Fornecedores />}
    </>
  );
}

// ───────────── Quadrados do topo: menu com a lista do que forma o número ─────────────

type KpiEstoque = "zerados" | "abaixo" | "repor" | "vencendo" | "vencidos" | "semMinimo";
const KPIS_ESTOQUE: { id: KpiEstoque; rotulo: string; destaque?: boolean }[] = [
  { id: "zerados", rotulo: "zerados", destaque: true },
  { id: "abaixo", rotulo: "abaixo do mínimo", destaque: true },
  { id: "repor", rotulo: "repor (cobertura curta)" },
  { id: "vencendo", rotulo: "lotes vencendo" },
  { id: "vencidos", rotulo: "vencidos com saldo", destaque: true },
  { id: "semMinimo", rotulo: "itens sem mínimo no MedX" },
];
const qtdItens = (n: number) => `${n} ${n === 1 ? "item" : "itens"}`;
const qtdLotes = (n: number) => `${n} ${n === 1 ? "lote" : "lotes"}`;

function MenuEstoque({ k, ancora, d, fechar, verItem, verFiltro }: { k: KpiEstoque; ancora: HTMLElement; d: Painel; fechar: () => void; verItem: (i: { itemId: number; nome: string }) => void; verFiltro: (f: "" | "acao" | Situacao) => void }) {
  const ajuda = `estoque.kpi.${k}` as const;
  if (k === "vencendo" || k === "vencidos") {
    const linhas = d.vencimentos.filter((v) => v.vencido === (k === "vencidos"));
    const cols: Coluna<Painel["vencimentos"][number]>[] = [
      { t: "Item", v: (v) => <b>{v.item}</b> },
      { t: "Lote", v: (v) => v.lote ?? "—" },
      { t: "Validade", v: (v) => <span className={v.vencido ? "texto-vermelho" : ""}>{dia(v.validade)}</span> },
      { t: "Saldo", num: true, v: (v) => num(v.saldo, 2) },
    ];
    return (
      <MenuLista
        ancora={ancora}
        titulo={k === "vencidos" ? "Lotes vencidos com saldo" : `Lotes vencendo em ${d.regra.alertaVenc} dias`}
        sub={k === "vencidos" ? "Separe para não usar e faça o descarte e a baixa no MedX." : "Use estes lotes primeiro."}
        ajuda={ajuda}
        fechar={fechar}
        linhas={linhas}
        colunas={cols}
        chave={(v) => `${v.itemId}|${v.lote}|${v.validade}`}
        rotuloTotal={qtdLotes}
        vazio="Nenhum lote aqui."
        abrir={(v) => verItem({ itemId: v.itemId, nome: v.item })}
        rotuloAbrir="Ver item"
      />
    );
  }
  const filtros: Record<Exclude<KpiEstoque, "vencendo" | "vencidos">, [string, string, (i: Item) => boolean, ("" | "acao" | Situacao)?]> = {
    zerados: ["Itens zerados", "Itens em uso com saldo zero ou negativo no MedX (os parados ficam de fora).", (i) => i.situacao === "zerado" || i.situacao === "negativo", "acao"],
    abaixo: ["Abaixo do mínimo", "Saldo menor que o mínimo cadastrado no MedX.", (i) => i.situacao === "abaixo", "acao"],
    repor: ["Repor (cobertura curta)", "No ritmo de uso atual, acabam antes de uma nova compra chegar.", (i) => i.situacao === "repor", "acao"],
    semMinimo: ["Itens sem mínimo no MedX", "Cadastre o mínimo no MedX (use o mínimo sugerido como base).", (i) => !i.minimoMedx],
  };
  const [titulo, sub, f, filtro] = filtros[k];
  const linhas = d.itens.filter(f);
  const cols: Coluna<Item>[] = [
    { t: "Item", v: (i) => <><b>{i.nome}</b>{i.apresentacao && <div className="mudo" style={{ fontSize: 12 }}>{i.apresentacao}</div>}</> },
    { t: "Saldo", num: true, v: (i) => <b className={i.saldo < 0 ? "texto-vermelho" : ""}>{num(i.saldo, 2)}</b> },
    { t: k === "semMinimo" ? "Mín. sugerido" : "Mínimo", num: true, v: (i) => num(k === "semMinimo" ? i.minimoSugerido : i.minimoMedx, 2) },
    { t: "Validade", v: (i) => dia(i.proximoVencimento) },
    { t: "Situação", v: (i) => <span className={`pilula ${SITUACOES[i.situacao][1]}`}>{SITUACOES[i.situacao][0]}</span> },
  ];
  return (
    <MenuLista
      ancora={ancora}
      titulo={titulo}
      sub={sub}
      ajuda={ajuda}
      fechar={fechar}
      linhas={linhas}
      colunas={cols}
      chave={(i) => i.itemId}
      rotuloTotal={qtdItens}
      vazio="Nenhum item aqui."
      abrir={verItem}
      rotuloAbrir="Ver item"
      verTudo={filtro != null ? { rotulo: "Ver em Pedem ação", fazer: () => verFiltro(filtro) } : undefined}
    />
  );
}

function Itens({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState<"" | "acao" | Situacao>("acao");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const q = useQuery({ queryKey: ["estoque"], queryFn: () => api<Painel>("/api/estoque"), refetchInterval: 120_000 });
  const menu = useMenu<KpiEstoque>();
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["estoque"] });
    qc.invalidateQueries({ queryKey: ["menu"] });
  };
  const ler = useMutation({
    mutationFn: () => api("/api/estoque/ler", { corpo: {} }),
    onSuccess: () => {
      setMsg({ tipo: "ok", texto: "Leitura do MedX pedida: os números atualizam em instantes." });
      setTimeout(recarregar, 6000);
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const deixar = useMutation({
    mutationFn: (id: number) => api(`/api/estoque/itens/${id}/deixar`, { corpo: {} }),
    onSuccess: recarregar,
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const ajustar = useMutation({
    mutationFn: ({ id, prazo }: { id: number; prazo: number | null }) => api(`/api/estoque/itens/${id}`, { corpo: { prazoEntregaDias: prazo } }),
    onSuccess: recarregar,
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });

  const t = busca.trim().toLowerCase();
  const lista = (q.data?.itens ?? [])
    .filter((i) => (filtro === "" ? true : filtro === "acao" ? PEDEM_ACAO.includes(i.situacao) : filtro === "sem_consumo" ? i.situacao === "sem_consumo" || i.situacao === "parado" : i.situacao === filtro))
    .filter((i) => !t || `${i.nome} ${i.apresentacao ?? ""} ${i.marca ?? ""}`.toLowerCase().includes(t));
  const itens10 = useLimite(lista, 10, `${filtro}|${t}`);
  const venc10 = useLimite(q.data?.vencimentos ?? [], 10);

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const d = q.data;
  const r = d.resumo;
  const podeAjustar = pode("estoque:aprovar_pedido");

  return (
    <>
      <div className="topo topo-aba">
        <div>
          <div className="sub">Saldo, mínimo e lotes lidos do MedX; consumo por dia, cobertura e mínimo sugerido calculados pelo painel.</div>
        </div>
        <div className="acoes">
          {d.conectores.medx && (
            <button className="botao" disabled={ler.isPending} onClick={() => ler.mutate()}>
              Ler o MedX agora
            </button>
          )}
          {d.conectores.medx && <Ajuda id="estoque.ler" />}
        </div>
      </div>

      <div className="regra-sinal">
        <span>
          <b>Como conta:</b> consumo = queda do saldo de um dia para o outro (média dos últimos {d.regra.janela} dias; entradas não contam). Mínimo sugerido = consumo/dia × (prazo de entrega + {d.regra.margem}{" "}
          dias). Prazo padrão: {d.regra.prazoPadrao} dias. {pode("regras:ler") && <Link to="/regras">Ajustar</Link>} <Ajuda id="estoque.comoConta" />
        </span>
        <span className="mudo">
          {d.leitura ? `Lido do MedX ${dataHora(d.leitura.em)} · ${d.leitura.resumo}` : "Ainda não leu o MedX."}
          {d.historicoDesde ? ` · histórico de saldo desde ${dia(d.historicoDesde)}` : ""}
        </span>
      </div>
      {!d.conectores.medx && <div className="aviso info" style={{ marginBottom: 12 }}>O estoque vem do MedX: configure o token para começar.</div>}
      {d.itens.length > 0 && d.itens.every((i) => i.consumoDia == null) && (
        <div className="aviso info" style={{ marginBottom: 12 }}>
          O consumo aparece depois de 7 dias de leituras do saldo (o MedX não expõe as movimentações). Até lá, valem o saldo, o mínimo do MedX e os vencimentos.
        </div>
      )}
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      {d.conectores.medx && <BuscarItens aoIncluir={(t) => { setMsg({ tipo: "ok", texto: t }); recarregar(); }} />}

      <div className="kpis" style={{ marginBottom: 14 }}>
        {KPIS_ESTOQUE.map((k) => {
          const n = k.id === "vencendo" ? r.lotesVencendo : k.id === "vencidos" ? r.lotesVencidos : r[k.id];
          const ativo = menu.aberto?.item === k.id;
          return (
            <div key={k.id} className={`kpi ${k.destaque && n ? "destaque" : ""} ${ativo ? "kpi-ativo" : ""}`} {...clicavel((el) => menu.abrir(el, k.id), `Abrir a lista: ${k.rotulo}`, ativo)}>
              <span>
                {k.id === "vencendo" ? `lotes vencendo (${d.regra.alertaVenc} dias)` : k.rotulo} <Ajuda id={`estoque.kpi.${k.id}`} />
              </span>
              <b>
                {n}
                {k.id === "semMinimo" && <span className="mudo" style={{ fontSize: 14 }}> de {r.itens}</span>}
              </b>
            </div>
          );
        })}
      </div>
      {menu.aberto && (
        <MenuEstoque
          k={menu.aberto.item}
          ancora={menu.aberto.ancora}
          d={d}
          fechar={menu.fechar}
          verItem={(i) => {
            setFiltro("");
            setBusca(i.nome);
            setAberto(i.itemId);
            rolarAte(`item-${i.itemId}`);
          }}
          verFiltro={(f) => {
            setBusca("");
            setFiltro(f);
            rolarAte("lista-estoque");
          }}
        />
      )}

      <div className="g-larga">
        <div className="cartao" id="lista-estoque">
          <div className="barra-lote">
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(
                [
                  ["acao", "Pedem ação"],
                  ["", "Todos"],
                  ["ok", "Ok"],
                  ["sem_consumo", "Sem consumo"],
                ] as const
              ).map(([k, rot]) => (
                <button key={k} className={`chip ${filtro === k ? "ativo" : ""}`} onClick={() => setFiltro(k)}>
                  {rot}
                </button>
              ))}
              <Ajuda id="estoque.filtros" />
            </div>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <input aria-label="Buscar item" placeholder="Buscar item…" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ maxWidth: 240 }} />
              <BotaoExcel
                titulo={`Estoque ${filtro === "acao" ? "itens que pedem ação" : filtro === "" ? "todos os itens" : filtro === "sem_consumo" ? "itens sem consumo" : SITUACOES[filtro][0]}`}
                sub={t ? `Busca: ${busca.trim()}` : undefined}
                ajuda="estoque.excel"
                montar={() => ({
                  colunas: [{ t: "Item" }, { t: "Apresentação" }, { t: "Marca" }, { t: "Próximo vencimento" }, { t: "Saldo", num: true }, { t: "Mínimo MedX", num: true }, { t: "Mínimo sugerido", num: true }, { t: "Consumo/dia", num: true }, { t: "Cobertura (dias)", num: true }, { t: "Situação" }, { t: "Vencido com saldo", num: true }],
                  linhas: lista.map((i) => [
                    i.nome,
                    i.apresentacao ?? "",
                    i.marca ?? "",
                    i.proximoVencimento ? new Date(`${i.proximoVencimento.slice(0, 10)}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—",
                    i.saldo,
                    i.minimoMedx,
                    i.minimoSugerido,
                    i.consumoDia,
                    i.cobertura,
                    SITUACOES[i.situacao][0],
                    i.vencidoComSaldo || null,
                  ]),
                })}
              />
            </span>
          </div>
          {lista.length === 0 ? (
            <div className="vazio">{d.itens.length ? "Nenhum item neste filtro." : "Nenhum item lido do MedX ainda."}</div>
          ) : (
            // Com "Ver tudo" aberto, a lista fica numa caixa com barra de rolagem e os títulos das colunas fixos (diretor, 29/12);
            // com um item aberto, a caixa se solta.
            <div className={`rolagem ${itens10.expandido && aberto == null ? "rolagem-lista" : ""}`}>
            <table className="tabela">
              <thead>
                <tr>
                  <th>
                    Item <Ajuda id="estoque.col.item" />
                  </th>
                  <th className="num">Saldo</th>
                  <th className="num">
                    Mínimo MedX <Ajuda id="estoque.col.minimoMedx" />
                  </th>
                  <th className="num">
                    Mínimo sugerido <Ajuda id="estoque.col.minimoSugerido" />
                  </th>
                  <th className="num">
                    Consumo/dia <Ajuda id="estoque.col.consumo" />
                  </th>
                  <th className="num">
                    Cobertura <Ajuda id="estoque.col.cobertura" />
                  </th>
                  <th>
                    Situação <Ajuda id="estoque.col.situacao" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {itens10.visiveis.map((i) => (
                  <Fragment key={i.itemId}>
                    <tr
                      id={`item-${i.itemId}`}
                      onClick={(e) => {
                        // Na caixa com barra de rolagem, o item aberto solta a caixa (os lotes e o cálculo não ficam espremidos).
                        const naCaixa = !!e.currentTarget.closest(".rolagem-lista");
                        setAberto(aberto === i.itemId ? null : i.itemId);
                        if (naCaixa && aberto !== i.itemId) requestAnimationFrame(() => document.getElementById(`item-${i.itemId}`)?.scrollIntoView({ block: "start" }));
                      }} style={{ cursor: "pointer" }} className={aberto === i.itemId ? "selecionada" : ""}>
                      <td>
                        <b>{i.nome}</b>
                        <div className="mudo" style={{ fontSize: 12 }}>
                          {[i.apresentacao, i.marca, i.proximoVencimento ? `vence ${dia(i.proximoVencimento)}` : null].filter(Boolean).join(" · ")}
                        </div>
                      </td>
                      <td className="num">
                        <b>{num(i.saldo, 2)}</b>
                      </td>
                      <td className="num">{num(i.minimoMedx, 2)}</td>
                      <td className="num">
                        {num(i.minimoSugerido)}
                        {i.minimoSugerido != null && i.minimoMedx != null && Math.abs(i.minimoSugerido - i.minimoMedx) / Math.max(1, i.minimoMedx) > 0.3 && (
                          <div className="mudo" style={{ fontSize: 11 }}>rever no MedX</div>
                        )}
                      </td>
                      <td className="num">{num(i.consumoDia, 2)}</td>
                      <td className="num">{i.cobertura == null ? "—" : `${i.cobertura} dias`}</td>
                      <td>
                        <span className={`pilula ${SITUACOES[i.situacao][1]}`}>{SITUACOES[i.situacao][0]}</span>
                        {i.vencidoComSaldo > 0 && <div className="texto-vermelho" style={{ fontSize: 12, marginTop: 4 }}>{num(i.vencidoComSaldo, 2)} vencido</div>}
                      </td>
                    </tr>
                    {aberto === i.itemId && (
                      <tr>
                        <td colSpan={7}>
                          <div className="g2" style={{ gap: 14 }}>
                            <div>
                              <div className="rotulo-pequeno">
                                Lotes (FEFO: usar primeiro o que vence antes) <Ajuda id="estoque.lotes" />
                              </div>
                              {i.lotes.length === 0 ? (
                                <div className="mudo">Sem lotes com saldo.</div>
                              ) : (
                                <ul className="lista-simples">
                                  {i.lotes.map((l, k) => (
                                    <li key={k}>
                                      <span>
                                        <b>{l.lote ?? "sem lote"}</b> · validade {dia(l.validade)}
                                      </span>
                                      <span>
                                        {num(l.saldo, 2)} {l.vencido ? <span className="pilula p-vermelho">vencido</span> : l.fefo ? <span className="pilula p-verde">usar primeiro</span> : null}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <div>
                              <div className="rotulo-pequeno">
                                Cálculo <Ajuda id="estoque.calculo" />
                              </div>
                              <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                                Saídas em {i.diasComLeitura} dias com leitura: <b>{num(i.consumoPeriodo, 2)}</b>
                                <br />
                                Prazo de entrega: <b>{i.prazoUsado} dias</b> {(i.prazoOrigem ? i.prazoOrigem !== "item" : i.prazoEntregaDias == null) && (
                                  <span className="mudo">{(i.prazoOrigem ?? (i.prazoUsado === d.regra.prazoPadrao ? "padrao" : "fornecedor")) === "fornecedor" ? "(do fornecedor)" : "(padrão)"}</span>
                                )}
                              </div>
                              {podeAjustar && (
                                <div className="campo" style={{ maxWidth: 260, marginTop: 8 }}>
                                  <label htmlFor={`pz-${i.itemId}`}>
                                    Prazo de entrega deste item (dias) <Ajuda id="estoque.prazo" />
                                  </label>
                                  <input
                                    id={`pz-${i.itemId}`}
                                    type="number"
                                    min={1}
                                    max={120}
                                    defaultValue={i.prazoEntregaDias ?? ""}
                                    placeholder={`padrão ${d.regra.prazoPadrao}`}
                                    onBlur={(e) => {
                                      const v = e.target.value ? Number(e.target.value) : null;
                                      if (v !== i.prazoEntregaDias) ajustar.mutate({ id: i.itemId, prazo: v });
                                    }}
                                  />
                                </div>
                              )}
                              {podeAjustar && <CompraDoItem itemId={i.itemId} />}
                              {podeAjustar && !i.minimoMedx && (
                                <button className="link" style={{ fontSize: 12, marginTop: 8 }} onClick={() => confirm(`Deixar de acompanhar ${i.nome}?`) && deixar.mutate(i.itemId)}>
                                  deixar de acompanhar
                                </button>
                              )}
                              {podeAjustar && !i.minimoMedx && <Ajuda id="estoque.deixar" />}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            </div>
          )}
          {itens10.botao}
        </div>

        <div className="cartao">
          <h3>
            Vencimentos <Ajuda id="estoque.vencimentos" />
          </h3>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
            Lotes vencidos com saldo e os que vencem em {d.regra.alertaVenc} dias.
          </div>
          {d.vencimentos.length === 0 ? (
            <div className="mudo">Nada vencendo.</div>
          ) : (
            <ul className={`lista-simples ${venc10.expandido ? "lista-rolavel" : ""}`}>
              {venc10.visiveis.map((v, k) => (
                <li key={k}>
                  <div style={{ minWidth: 0 }}>
                    <b>{v.item}</b>
                    <div className="mudo" style={{ fontSize: 12 }}>
                      lote {v.lote ?? "—"} · {num(v.saldo, 2)} un.
                    </div>
                  </div>
                  <span className={`pilula ${v.vencido ? "p-vermelho" : "p-amarelo"}`}>{v.vencido ? "vencido" : dia(v.validade)}</span>
                </li>
              ))}
            </ul>
          )}
          {venc10.botao}
        </div>
      </div>
    </>
  );
}

/** A API do MedX não lista o estoque inteiro: os itens são escolhidos pela busca por nome. */
function BuscarItens({ aoIncluir }: { aoIncluir: (t: string) => void }) {
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState<Record<number, string>>({});
  const q = useQuery({
    queryKey: ["estoque-busca", busca],
    queryFn: () => api<{ itemId: number; nome: string | null; apresentacao: string | null; marca: string | null; saldo: number; estoqueMinimo: number | null; acompanhado: boolean }[]>(`/api/estoque/buscar?q=${encodeURIComponent(busca)}`),
    enabled: busca.length >= 2,
  });
  const incluir = useMutation({
    mutationFn: () => api<{ incluidos: number }>("/api/estoque/acompanhar", { corpo: { itens: Object.entries(marcados).map(([id, nome]) => ({ itemId: Number(id), nome })) } }),
    onSuccess: (r) => {
      aoIncluir(`${r.incluidos} itens passaram a ser acompanhados.`);
      setMarcados({});
      setBusca("");
      setTermo("");
    },
  });
  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <form
        style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}
        onSubmit={(e) => {
          e.preventDefault();
          setBusca(termo.trim());
        }}
      >
        <b style={{ fontSize: 14 }}>Acompanhar itens do MedX</b>
        <Ajuda id="estoque.acompanhar" />
        <input aria-label="Buscar no estoque do MedX" placeholder="nome do item (2+ letras)" value={termo} onChange={(e) => setTermo(e.target.value)} style={{ maxWidth: 260 }} />
        <button className="botao" disabled={termo.trim().length < 2}>
          Buscar
        </button>
        <span className="mudo" style={{ fontSize: 12 }}>Todos os itens do MedX já entram sozinhos (menos os ocultos).</span>
      </form>
      {q.isLoading && busca && <div className="mudo" style={{ marginTop: 8 }}>Buscando…</div>}
      {q.error && <div className="aviso erro" style={{ marginTop: 8 }}>{(q.error as Error).message}</div>}
      {q.data && (
        <div style={{ marginTop: 8 }}>
          {q.data.length === 0 ? (
            <div className="mudo">Nada encontrado.</div>
          ) : (
            <ul className="lista-simples">
              {q.data.map((i) => (
                <li key={i.itemId}>
                  <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input
                      type="checkbox"
                      disabled={i.acompanhado}
                      checked={i.acompanhado || i.itemId in marcados}
                      onChange={(e) => {
                        const m = { ...marcados };
                        if (e.target.checked) m[i.itemId] = i.nome ?? "";
                        else delete m[i.itemId];
                        setMarcados(m);
                      }}
                    />
                    <span>
                      <b>{i.nome}</b> <span className="mudo" style={{ fontSize: 12 }}>{[i.apresentacao, i.marca].filter(Boolean).join(" · ")}</span>
                    </span>
                  </label>
                  <span className="mudo" style={{ fontSize: 12 }}>
                    saldo {i.saldo.toLocaleString("pt-BR")}
                    {i.acompanhado ? " · já acompanhado" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {Object.keys(marcados).length > 0 && (
            <button className="botao primario" style={{ marginTop: 8 }} disabled={incluir.isPending} onClick={() => incluir.mutate()}>
              Acompanhar {Object.keys(marcados).length}
            </button>
          )}
          {incluir.error && <div className="aviso erro" style={{ marginTop: 8 }}>{(incluir.error as Error).message}</div>}
        </div>
      )}
    </div>
  );
}
