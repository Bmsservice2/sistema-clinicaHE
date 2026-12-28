import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Ajuda } from "../ajuda/Ajuda";
import type { ChaveAjuda } from "../ajuda/textos";
import { api } from "../api";
import { Icone } from "../icones";

/**
 * "Tudo no Financeiro vira botão": clicar num quadrado abre um menu suspenso, logo abaixo dele, com a lista
 * do que compõe o número. O total no rodapé do menu é o mesmo número do quadrado (o servidor usa a mesma regra).
 */

const reais = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dataBr = (d: string | null | undefined) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeMesLongo = (m: string) => NOMES_MES[Number(m.slice(5, 7)) - 1] ?? m;

/**
 * Props para um cartão/linha inteira virar botão (toque, clique, Enter e Espaço), sem trocar a tag nem o visual.
 * `abrir` recebe o próprio elemento clicado: o menu suspenso abre ancorado logo abaixo dele.
 */
export function clicavel(abrir: (el: HTMLElement) => void, rotulo: string, ativo = false, menu = true) {
  return {
    role: "button" as const,
    tabIndex: 0,
    "aria-description": rotulo,
    "aria-pressed": ativo || undefined,
    "aria-haspopup": menu ? ("dialog" as const) : undefined,
    "data-clicavel": "",
    onClick: (e: MouseEvent<HTMLElement>) => abrir(e.currentTarget),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return; // o "?" dentro do cartão tem o próprio teclado
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        abrir(e.currentTarget);
      }
    },
  };
}

/** Um menu suspenso aberto por vez; clicar de novo no mesmo quadrado fecha. */
export function useMenu<T>() {
  const [aberto, setAberto] = useState<{ item: T; ancora: HTMLElement } | null>(null);
  const abrir = useCallback((ancora: HTMLElement, item: T) => setAberto((a) => (a?.ancora === ancora ? null : { item, ancora })), []);
  const fechar = useCallback(() => setAberto(null), []);
  return { aberto, abrir, fechar };
}

/**
 * Menu suspenso: desce logo abaixo do quadrado clicado, por cima do conteúdo, com uma seta apontando para ele.
 * Rolagem interna (até ~60% da altura da tela), Fechar, Esc e clique fora fecham. No tablet em pé (810 px)
 * ocupa a largura do conteúdo; nunca sai da tela.
 */
export function Suspenso({
  ancora,
  titulo,
  sub,
  ajuda,
  fechar,
  children,
  rodape,
}: {
  ancora: HTMLElement;
  titulo: string;
  sub?: ReactNode;
  ajuda: ChaveAjuda;
  fechar: () => void;
  children: ReactNode;
  rodape?: ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number; seta: number } | null>(null);

  useLayoutEffect(() => {
    // Se o quadrado está perto do pé da tela, rola até ele ficar no alto, para o menu caber embaixo.
    const r0 = ancora.getBoundingClientRect();
    if (r0.bottom > window.innerHeight - 280) {
      ancora.style.scrollMarginTop = "72px";
      ancora.scrollIntoView({ block: "start", behavior: "smooth" });
    }
    const calcular = () => {
      const r = ancora.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const m = 12;
      const cont = ancora.closest(".conteudo")?.getBoundingClientRect();
      let left: number;
      let width: number;
      if (vw <= 810) {
        left = Math.max(m, (cont?.left ?? 0) + 8);
        width = Math.min(vw - m, (cont?.right ?? vw) - 8) - left;
      } else {
        width = Math.max(Math.min(820, vw - 2 * m), Math.min(r.width, vw - 2 * m));
        left = Math.min(Math.max(m, r.left), vw - m - width);
      }
      const top = r.bottom + 10;
      const maxH = Math.max(180, Math.min(vh * 0.6, vh - top - m));
      const seta = Math.min(Math.max(r.left + Math.min(r.width / 2, 60) - left, 20), width - 20);
      setPos({ top, left, width, maxH, seta });
    };
    calcular();
    window.addEventListener("resize", calcular);
    window.addEventListener("scroll", calcular, true);
    return () => {
      window.removeEventListener("resize", calcular);
      window.removeEventListener("scroll", calcular, true);
    };
  }, [ancora]);

  useEffect(() => {
    botao.current?.focus({ preventScroll: true });
    const tecla = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".ajuda-balao")) {
        fechar();
        ancora.focus({ preventScroll: true });
      }
    };
    const fora = (e: PointerEvent) => {
      const t = e.target as Element;
      if (caixa.current?.contains(t) || ancora.contains(t) || t.closest?.(".ajuda-balao")) return;
      fechar();
    };
    document.addEventListener("keydown", tecla);
    document.addEventListener("pointerdown", fora);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("pointerdown", fora);
    };
  }, [ancora, fechar]);

  return createPortal(
    <div
      ref={caixa}
      className="suspenso"
      role="dialog"
      aria-label={titulo}
      style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxH } : { visibility: "hidden" }}
    >
      <i className="suspenso-seta" aria-hidden="true" style={{ left: pos?.seta ?? 20 }} />
      <div className="suspenso-topo">
        <div>
          <h3>
            {titulo} <Ajuda id={ajuda} />
          </h3>
          {sub && <div className="mudo">{sub}</div>}
        </div>
        <button ref={botao} type="button" className="botao-icone suspenso-fechar" onClick={fechar} aria-label="Fechar">
          <Icone nome="fechar" />
        </button>
      </div>
      <div className="suspenso-lista">{children}</div>
      {rodape && <div className="suspenso-rodape">{rodape}</div>}
    </div>,
    document.body,
  );
}

// ───────────── Visão geral e A receber ─────────────

export interface LinhaDetalhe {
  id: string;
  data: string | null;
  nome: string;
  descricao?: string;
  extra?: string;
  dias?: number;
  situacao?: string;
  origem?: "MedX" | "Painel";
  contaId?: string;
  grupo?: string;
  valor: number;
}
export interface Detalhe {
  tipo: string;
  chave: string | null;
  mes: string;
  fonteEntradas: "recebimentos" | "faturas";
  semLista: boolean;
  linhas: LinhaDetalhe[];
  total: number;
  subtotais: { rotulo: string; valor: number }[];
}
export type PedidoDetalhe =
  | { tipo: "entradas"; mes: string; ateDia: number }
  | { tipo: "saidas"; mes: string; ateDia: number }
  | { tipo: "resultado"; mes: string; ateDia: number }
  | { tipo: "categoria"; mes: string; chave: string; nome: string }
  | { tipo: "parcelas"; chave: "vencidas" | "avencer" }
  | { tipo: "paciente"; chave: string; nome: string }
  | { tipo: "saude"; chave: "fixos" | "variaveis" | "insumos" | "ticket" | "pacientes" | "todas"; titulo: string };

const urlDetalhe = (tipo: string, centro: string, p: Record<string, string | number | undefined>) =>
  `/api/financeiro/detalhe?${new URLSearchParams(Object.entries({ tipo, centro, ...p }).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])).toString()}`;

function useDetalhe(tipo: string, centro: string, p: Record<string, string | number | undefined>, ligado = true) {
  const url = urlDetalhe(tipo, centro, p);
  return useQuery({ queryKey: ["fin-detalhe", url], queryFn: () => api<Detalhe>(url), enabled: ligado });
}

const SEM_LISTA = "A lista aparece depois da próxima leitura do MedX (clique em \"Atualizar agora\" no fim da tela e espere de 1 a 3 minutos).";

/** Tabela do menu: as colunas mudam com o tipo do número clicado. */
function Tabela({ d, tipo, abrirConta }: { d: Detalhe; tipo: string; abrirConta?: (id: string, paga: boolean) => void }) {
  if (!d.linhas.length) return <div className="vazio">Nada neste período.</div>;
  const faturas = d.fonteEntradas === "faturas";
  type Col = { t: string; v: (l: LinhaDetalhe) => ReactNode; num?: boolean };
  const origem: Col = {
    t: "Origem",
    v: (l) =>
      l.contaId && abrirConta ? (
        <button type="button" className="link-botao" onClick={() => abrirConta(l.contaId!, l.situacao === "Paga")}>
          Painel · abrir conta
        </button>
      ) : (
        l.origem ?? "—"
      ),
  };
  const valor: Col = { t: "Valor", v: (l) => reais(l.valor), num: true };
  const cols: Col[] =
    tipo === "entradas"
      ? faturas
        ? [{ t: "Data", v: (l) => dataBr(l.data) }, { t: "Paciente", v: (l) => l.nome }, { t: "Profissional", v: (l) => l.descricao ?? "—" }, valor, { t: "Situação da fatura", v: (l) => l.situacao ?? "—" }]
        : [{ t: "Data pgto", v: (l) => dataBr(l.data) }, { t: "Paciente", v: (l) => l.nome }, { t: "Tipo", v: (l) => l.descricao ?? "—" }, { t: "Conta", v: (l) => l.extra ?? "—" }, valor]
      : tipo === "saidas"
        ? [{ t: "Data pgto", v: (l) => dataBr(l.data) }, { t: "Fornecedor / descrição", v: (l) => <Nome l={l} /> }, { t: "Categoria", v: (l) => l.descricao ?? "—" }, valor, origem]
        : tipo === "categoria"
          ? [{ t: "Data", v: (l) => dataBr(l.data) }, { t: "Fornecedor / descrição", v: (l) => <Nome l={l} mostrarDescricao /> }, valor, { t: "Situação", v: (l) => <Situacao s={l.situacao} /> }, origem]
          : tipo === "parcelas" || tipo === "paciente"
            ? [
                ...(tipo === "parcelas" ? [{ t: "Paciente", v: (l: LinhaDetalhe) => l.nome }] : []),
                { t: "Vencimento", v: (l) => dataBr(l.data) },
                { t: "Dias", v: (l) => (l.dias == null ? "—" : l.dias > 0 ? `há ${l.dias}` : l.dias === 0 ? "hoje" : `em ${-l.dias}`), num: true },
                valor,
                { t: "Descrição", v: (l) => l.descricao ?? "—" },
              ]
            : tipo === "saude-pacientes"
              ? [{ t: "Mês", v: (l) => nomeMesLongo(l.data ?? "") }, { t: "Paciente", v: (l) => l.nome }, { t: "Lançamentos", v: (l) => l.extra ?? "—" }, valor]
              : [{ t: "Data pgto", v: (l) => dataBr(l.data) }, { t: "Fornecedor / descrição", v: (l) => <Nome l={l} /> }, { t: "Categoria", v: (l) => l.descricao ?? "—" }, { t: "Custo", v: (l) => l.grupo ?? "—" }, valor, origem];
  return (
    <div className="rolagem suspenso-tabela">
      <table className="tabela">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.t} className={c.num ? "num" : ""}>
                {c.t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.linhas.map((l) => (
            <tr key={l.id}>
              {cols.map((c) => (
                <td key={c.t} className={c.num ? "num" : ""}>
                  {c.v(l)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Nome({ l, mostrarDescricao }: { l: LinhaDetalhe; mostrarDescricao?: boolean }) {
  const sub = [mostrarDescricao ? l.descricao : null, l.extra].filter(Boolean).join(" · ");
  return (
    <>
      {l.nome}
      {sub && <div className="mudo" style={{ fontSize: 12 }}>{sub}</div>}
    </>
  );
}
function Situacao({ s }: { s?: string }) {
  if (!s) return <>—</>;
  return <span className={`pilula ${s === "Paga" ? "p-verde" : s === "Vencida" || s === "Possível duplicada" ? "p-laranja" : "p-amarelo"}`}>{s}</span>;
}

function Rodape({ itens }: { itens: { rotulo: string; valor: string; forte?: boolean }[] }) {
  return (
    <div className="suspenso-totais">
      {itens.map((i) => (
        <div key={i.rotulo} className={i.forte ? "forte" : ""}>
          <span>{i.rotulo}</span>
          <b>{i.valor}</b>
        </div>
      ))}
    </div>
  );
}

const qtd = (n: number) => `${n} ${n === 1 ? "item" : "itens"}`;

/** O menu suspenso de um número da Visão geral ou da aba A receber. */
export function MenuDetalhe({ pedido, ancora, centro, fechar, abrirConta }: { pedido: PedidoDetalhe; ancora: HTMLElement; centro: string; fechar: () => void; abrirConta?: (id: string, paga: boolean) => void }) {
  const resultado = pedido.tipo === "resultado";
  const base: Record<string, string | number | undefined> = {
    mes: "mes" in pedido ? pedido.mes : undefined,
    ateDia: "ateDia" in pedido ? pedido.ateDia : undefined,
    chave: "chave" in pedido ? pedido.chave : undefined,
  };
  const tipoA = resultado ? "entradas" : pedido.tipo;
  const a = useDetalhe(tipoA, centro, base);
  const b = useDetalhe("saidas", centro, base, resultado);

  let titulo = "";
  let sub: ReactNode = null;
  let ajuda: ChaveAjuda = "financeiro.detalhe.entradas";
  const periodo = "mes" in pedido && "ateDia" in pedido ? `${nomeMesLongo(pedido.mes)} até o dia ${pedido.ateDia}` : "";
  if (pedido.tipo === "entradas") {
    titulo = `Entradas de ${periodo}`;
    sub = a.data?.fonteEntradas === "faturas" ? "Faturas da clínica no MedX (faturado), pela data da fatura." : "Pagamentos recebidos no MedX, pela data do pagamento.";
  } else if (pedido.tipo === "saidas") {
    titulo = `Saídas de ${periodo}`;
    sub = "Despesas pagas no MedX e contas pagas aqui no painel que ainda não foram lançadas nele.";
    ajuda = "financeiro.detalhe.saidas";
  } else if (pedido.tipo === "resultado") {
    titulo = `Resultado de ${periodo}`;
    sub = "Entradas menos saídas, com as duas listas.";
    ajuda = "financeiro.detalhe.resultado";
  } else if (pedido.tipo === "categoria") {
    titulo = `${pedido.nome} · ${nomeMesLongo(pedido.mes)}`;
    sub = "O que já foi pago no mês (MedX e painel) e as contas do painel em aberto que vencem no mês.";
    ajuda = "financeiro.detalhe.categoria";
  } else if (pedido.tipo === "parcelas") {
    titulo = pedido.chave === "vencidas" ? "Parcelas vencidas e não recebidas" : "A receber nos próximos 30 dias";
    sub = "Parcelas de pacientes em aberto no MedX, pelo dia da última leitura.";
    ajuda = "financeiro.detalhe.parcelas";
  } else if (pedido.tipo === "paciente") {
    titulo = pedido.nome;
    sub = "Parcelas vencidas deste paciente em aberto no MedX.";
    ajuda = "financeiro.detalhe.paciente";
  } else {
    titulo = pedido.titulo;
    sub = "Base: os 3 últimos meses completos, como nos indicadores.";
    ajuda = "financeiro.detalhe.saude";
  }

  const carregando = a.isLoading || (resultado && b.isLoading);
  const erro = (a.error ?? b.error) as Error | null;
  const tipoTabela = pedido.tipo === "saude" && (pedido.chave === "pacientes" || pedido.chave === "ticket") ? "saude-pacientes" : pedido.tipo === "saude" ? "saude" : tipoA;

  let rodape: ReactNode = null;
  if (a.data && !carregando) {
    if (resultado && b.data) {
      const r = Math.round((a.data.total - b.data.total) * 100) / 100;
      rodape = (
        <Rodape
          itens={[
            { rotulo: `Entradas (${qtd(a.data.linhas.length)})`, valor: reais(a.data.total) },
            { rotulo: `Saídas (${qtd(b.data.linhas.length)})`, valor: `− ${reais(b.data.total)}` },
            { rotulo: "Resultado", valor: reais(r), forte: true },
            { rotulo: "Margem (resultado ÷ entradas)", valor: a.data.total ? `${((r / a.data.total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—" },
          ]}
        />
      );
    } else if (pedido.tipo === "saude") {
      const s = Object.fromEntries(a.data.subtotais.map((x) => [x.rotulo, x.valor]));
      const receita = s["Receita (3 meses)"] ?? 0;
      const itens: { rotulo: string; valor: string; forte?: boolean }[] = [];
      if (pedido.chave === "pacientes") {
        itens.push({ rotulo: "Recebido no mês", valor: reais(a.data.total) }, { rotulo: "Pacientes diferentes", valor: String(s.Pacientes ?? 0), forte: true });
      } else if (pedido.chave === "ticket") {
        itens.push(
          { rotulo: "Receita dos 3 meses", valor: reais(a.data.total) },
          { rotulo: "Pacientes (somados mês a mês)", valor: String(s.Pacientes ?? 0) },
          { rotulo: "Ticket médio", valor: reais(s["Ticket médio"]), forte: true },
        );
      } else {
        for (const x of a.data.subtotais.filter((x) => x.rotulo.startsWith("Custo"))) itens.push({ rotulo: x.rotulo, valor: reais(x.valor) });
        itens.push(
          { rotulo: `Total dos 3 meses (${qtd(a.data.linhas.length)})`, valor: reais(a.data.total), forte: true },
          { rotulo: "Média por mês", valor: reais(Math.round((a.data.total / 3) * 100) / 100) },
          { rotulo: "Receita dos 3 meses", valor: reais(receita) },
          { rotulo: "÷ receita", valor: receita ? `${((a.data.total / receita) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—" },
        );
      }
      rodape = <Rodape itens={itens} />;
    } else {
      rodape = <Rodape itens={[...a.data.subtotais.map((x) => ({ rotulo: x.rotulo, valor: reais(x.valor) })), { rotulo: `Total (${qtd(a.data.linhas.length)})`, valor: reais(a.data.total), forte: true }]} />;
    }
  }

  const fecharEAbrir = abrirConta
    ? (id: string, paga: boolean) => {
        fechar();
        abrirConta(id, paga);
      }
    : undefined;

  return (
    <Suspenso ancora={ancora} titulo={titulo} sub={sub} ajuda={ajuda} fechar={fechar} rodape={rodape}>
      {carregando ? (
        <div className="vazio">Carregando a lista…</div>
      ) : erro ? (
        <div className="aviso erro">{erro.message}</div>
      ) : (
        <>
          {(a.data?.semLista || b.data?.semLista) && <div className="aviso info">{SEM_LISTA}</div>}
          {resultado ? (
            <>
              <div className="rotulo-pequeno">Entradas</div>
              <Tabela d={a.data!} tipo="entradas" />
              <div className="rotulo-pequeno">Saídas</div>
              <Tabela d={b.data!} tipo="saidas" abrirConta={fecharEAbrir} />
            </>
          ) : (
            <Tabela d={a.data!} tipo={tipoTabela} abrirConta={fecharEAbrir} />
          )}
        </>
      )}
    </Suspenso>
  );
}

// ───────────── Relatórios › Para onde vai o dinheiro ─────────────

interface ContasCategoria {
  itens: { id: string; fornecedor: string; descricao: string | null; numeroDocumento: string | null; categoria: string; centro: string; status: string; vencimento: string | null; pagaEm: string | null; valor: number; coluna: "pago" | "aberto" | "socia"; vencida: boolean }[];
  total: { pago: number; aberto: number; socia: number; geral: number };
}
const ROTULO_COLUNA = { pago: "Pago", aberto: "Em aberto", socia: "Sócia" } as const;

export function MenuContasCategoria({
  ancora,
  mes,
  categoria,
  nome,
  coluna,
  fechar,
  abrirConta,
}: {
  ancora: HTMLElement;
  mes: string;
  categoria: string | null;
  nome: string | null;
  coluna: "pago" | "aberto" | "socia" | null;
  fechar: () => void;
  abrirConta: (id: string, paga: boolean) => void;
}) {
  const p = new URLSearchParams({ mes });
  if (categoria) p.set("categoria", categoria);
  if (coluna) p.set("coluna", coluna);
  const q = useQuery({ queryKey: ["fin-categoria-contas", p.toString()], queryFn: () => api<ContasCategoria>(`/api/financeiro/categorias/contas?${p}`) });
  const titulo = `${nome ?? "Todas as contas"}${coluna ? ` · ${ROTULO_COLUNA[coluna]}` : ""} · ${nomeMesLongo(mes)}`;
  const t = q.data?.total;
  const rodape = t ? (
    <Rodape
      itens={[
        ...(!coluna ? (["pago", "aberto", "socia"] as const).filter((k) => t[k]).map((k) => ({ rotulo: ROTULO_COLUNA[k], valor: reais(t[k]) })) : []),
        { rotulo: `Total (${qtd(q.data!.itens.length)})`, valor: reais(t.geral), forte: true },
      ]}
    />
  ) : null;
  return (
    <Suspenso ancora={ancora} titulo={titulo} sub="Contas do painel: pagas no mês e em aberto com vencimento no mês." ajuda="financeiro.detalhe.contasCategoria" fechar={fechar} rodape={rodape}>
      {q.isLoading ? (
        <div className="vazio">Carregando a lista…</div>
      ) : q.error ? (
        <div className="aviso erro">{(q.error as Error).message}</div>
      ) : !q.data!.itens.length ? (
        <div className="vazio">Nenhuma conta aqui.</div>
      ) : (
        <div className="rolagem suspenso-tabela">
          <table className="tabela">
            <thead>
              <tr>
                <th>Fornecedor</th>
                <th>Descrição / NF</th>
                <th>Vencimento</th>
                <th>Pago em</th>
                <th className="num">Valor</th>
                <th>Situação</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {q.data!.itens.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.fornecedor} {c.centro === "socia" && <span className="pilula p-roxo">sócia</span>}
                  </td>
                  <td>{[c.numeroDocumento && `NF ${c.numeroDocumento}`, c.descricao].filter(Boolean).join(" · ") || "—"}</td>
                  <td>{dataBr(c.vencimento)}</td>
                  <td>{dataBr(c.pagaEm)}</td>
                  <td className="num">{reais(c.valor)}</td>
                  <td>
                    <Situacao s={c.status === "paga" ? "Paga" : c.vencida ? "Vencida" : "A pagar"} />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="link-botao"
                      onClick={() => {
                        fechar();
                        abrirConta(c.id, c.status === "paga");
                      }}
                    >
                      Abrir conta
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Suspenso>
  );
}

// ───────────── Contas a pagar › cartões ─────────────

export type FiltroCartao = "vencem7" | "vencidas" | "revisar" | "semMedx";
export const NOME_FILTRO: Record<FiltroCartao, string> = { vencem7: "vencem em 7 dias", vencidas: "vencidas", revisar: "para revisar a leitura", semMedx: "pagas sem lançamento no MedX" };
interface ContasDoCartao {
  hoje: string;
  contas: { id: string; fornecedor: string; descricao: string | null; numeroDocumento: string | null; centro: string; valor: number | null; vencimento: string | null; pagaEm: string | null; status: string; leitura: string }[];
}

/** Menu suspenso de um cartão de Contas a pagar: as contas que o cartão conta, com "Ver na lista". */
export function MenuContasFiltro({
  ancora,
  filtro,
  centro,
  fechar,
  verNaLista,
  abrirConta,
}: {
  ancora: HTMLElement;
  filtro: FiltroCartao;
  centro: string;
  fechar: () => void;
  verNaLista: () => void;
  abrirConta: (id: string, paga: boolean) => void;
}) {
  const url = `/api/financeiro?status=abertas&filtro=${filtro}${centro ? `&centro=${centro}` : ""}`;
  const q = useQuery({ queryKey: ["financeiro-cartao", url], queryFn: () => api<ContasDoCartao>(url) });
  const contas = q.data?.contas ?? [];
  const total = Math.round(contas.reduce((s, c) => s + (c.valor ?? 0), 0) * 100) / 100;
  const pagas = filtro === "semMedx";
  const rodape = q.data ? (
    <div className="suspenso-rodape-linha">
      <Rodape itens={[{ rotulo: `Total (${contas.length} ${contas.length === 1 ? "conta" : "contas"})`, valor: reais(total), forte: true }]} />
      <button
        type="button"
        className="botao primario"
        onClick={() => {
          fechar();
          verNaLista();
        }}
      >
        Ver na lista
      </button>
    </div>
  ) : null;
  return (
    <Suspenso ancora={ancora} titulo={`Contas ${NOME_FILTRO[filtro]}`} sub="Clique numa conta para abrir. Em “Ver na lista”, a lista de baixo mostra só estas contas." ajuda="financeiro.contas.filtroCartao" fechar={fechar} rodape={rodape}>
      {q.isLoading ? (
        <div className="vazio">Carregando a lista…</div>
      ) : q.error ? (
        <div className="aviso erro">{(q.error as Error).message}</div>
      ) : !contas.length ? (
        <div className="vazio">Nenhuma conta aqui.</div>
      ) : (
        <div className="rolagem suspenso-tabela">
          <table className="tabela">
            <thead>
              <tr>
                <th>Fornecedor</th>
                <th>{pagas ? "Pago em" : "Vencimento"}</th>
                <th className="num">Valor</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {contas.map((c) => {
                const vencida = !pagas && !!c.vencimento && c.vencimento < q.data!.hoje && c.status !== "duplicada";
                return (
                  <tr
                    key={c.id}
                    className="clicavel"
                    {...clicavel(
                      () => {
                        fechar();
                        abrirConta(c.id, c.status === "paga");
                      },
                      `Abrir a conta de ${c.fornecedor}`,
                      false,
                      false,
                    )}
                  >
                    <td>
                      {c.fornecedor} {c.centro === "socia" && <span className="pilula p-roxo">sócia</span>}
                      {(c.numeroDocumento || c.descricao) && <div className="mudo" style={{ fontSize: 12 }}>{[c.numeroDocumento && `NF ${c.numeroDocumento}`, c.descricao].filter(Boolean).join(" · ")}</div>}
                    </td>
                    <td className={vencida ? "texto-vermelho" : ""}>{dataBr(pagas ? c.pagaEm : c.vencimento)}</td>
                    <td className="num">{reais(c.valor)}</td>
                    <td>
                      <Situacao s={c.status === "paga" ? "Paga" : c.status === "duplicada" ? "Possível duplicada" : vencida ? "Vencida" : "A pagar"} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Suspenso>
  );
}
