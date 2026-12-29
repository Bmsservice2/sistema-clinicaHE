import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Ajuda } from "../ajuda/Ajuda";
import type { ChaveAjuda } from "../ajuda/textos";
import { api } from "../api";
import { Icone } from "../icones";
import { baixarExcel } from "./baixarExcel";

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
  // Abre embaixo do quadrado; se não couber embaixo (ex.: últimos indicadores no pé da tela), abre em cima, com a seta para baixo.
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; width: number; maxH: number; seta: number; acima: boolean } | null>(null);
  // "Baixar em Excel" só fica ativo quando a lista (alguma tabela) já está na tela.
  const [temTabela, setTemTabela] = useState(false);
  const [baixando, setBaixando] = useState(false);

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
      const seta = Math.min(Math.max(r.left + Math.min(r.width / 2, 60) - left, 20), width - 20);
      // Altura que o menu quer (topo + lista inteira + rodapé), limitada a 60% da tela.
      const c = caixa.current;
      const natural = c
        ? (c.querySelector(".suspenso-topo") as HTMLElement | null)?.offsetHeight! + (c.querySelector(".suspenso-lista") as HTMLElement | null)?.scrollHeight! + ((c.querySelector(".suspenso-rodape") as HTMLElement | null)?.offsetHeight ?? 0) + 2
        : 300;
      const quer = Math.min(vh * 0.6, natural || 300);
      const barra = (document.querySelector(".barra-movel") as HTMLElement | null)?.getBoundingClientRect().bottom ?? 0;
      const embaixo = vh - r.bottom - 10 - m;
      const emCima = r.top - 10 - Math.max(m, barra + m);
      const acima = embaixo < quer && emCima > embaixo;
      if (acima) setPos({ bottom: vh - r.top + 10, left, width, maxH: Math.min(vh * 0.6, emCima), seta, acima });
      else setPos({ top: r.bottom + 10, left, width, maxH: Math.max(Math.min(160, embaixo), Math.min(vh * 0.6, embaixo)), seta, acima });
    };
    const conferirTabela = () => setTemTabela(!!caixa.current?.querySelector(".suspenso-lista table tbody tr"));
    calcular();
    conferirTabela();
    // A lista chega depois ("Carregando…"): recalcula quando o conteúdo muda de tamanho.
    const obs = new MutationObserver(() => {
      calcular();
      conferirTabela();
    });
    if (caixa.current) obs.observe(caixa.current, { childList: true, subtree: true });
    window.addEventListener("resize", calcular);
    window.addEventListener("scroll", calcular, true);
    return () => {
      obs.disconnect();
      window.removeEventListener("resize", calcular);
      window.removeEventListener("scroll", calcular, true);
    };
  }, [ancora]);

  // O foco vai para o Fechar só depois que o menu está posicionado e visível.
  const posicionado = pos != null;
  useEffect(() => {
    if (posicionado) botao.current?.focus({ preventScroll: true });
  }, [posicionado]);

  useEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".ajuda-balao")) {
        fechar();
        ancora.focus({ preventScroll: true });
      }
      // Tab circula dentro do menu enquanto ele está aberto.
      if (e.key === "Tab" && caixa.current && !document.querySelector(".ajuda-balao")) {
        const itens = [...caixa.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute("disabled"));
        if (!itens.length) return;
        const primeiro = itens[0]!;
        const ultimo = itens[itens.length - 1]!;
        const dentro = caixa.current.contains(document.activeElement);
        if (e.shiftKey && (document.activeElement === primeiro || !dentro)) {
          e.preventDefault();
          ultimo.focus();
        } else if (!e.shiftKey && (document.activeElement === ultimo || !dentro)) {
          e.preventDefault();
          primeiro.focus();
        }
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
      style={pos ? { top: pos.top, bottom: pos.bottom, left: pos.left, width: pos.width, maxHeight: pos.maxH } : { visibility: "hidden" }}
      data-acima={pos?.acima ? "" : undefined}
    >
      <i className={`suspenso-seta ${pos?.acima ? "embaixo" : ""}`} aria-hidden="true" style={{ left: pos?.seta ?? 20 }} />
      <div className="suspenso-topo">
        <div>
          <h3>
            {titulo} <Ajuda id={ajuda} />
          </h3>
          {sub && <div className="mudo">{sub}</div>}
        </div>
        <div className="suspenso-acoes">
          <button
            type="button"
            className="botao suspenso-excel"
            disabled={!temTabela || baixando}
            onClick={async () => {
              if (!caixa.current) return;
              setBaixando(true);
              try {
                await baixarExcel(caixa.current, titulo, typeof sub === "string" ? sub : undefined);
              } catch (e) {
                window.alert(`Não deu para gerar a planilha: ${(e as Error).message}`);
              } finally {
                setBaixando(false);
              }
            }}
          >
            <Icone nome="baixar" tamanho={18} />
            {baixando ? "Gerando…" : "Baixar em Excel"}
          </button>
          <Ajuda id="geral.suspenso.excel" />
          <button ref={botao} type="button" className="botao-icone suspenso-fechar" onClick={fechar} aria-label="Fechar">
            <Icone nome="fechar" />
          </button>
        </div>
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
  centro?: string;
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
  /** Um mês do gráfico "Entradas × saídas, mês a mês" (o mês inteiro, como a barra). */
  | { tipo: "mes"; mes: string; parcial: boolean; ateDia: number }
  /** Uma barra de "De onde veio o dinheiro": chave "grupo|nome" (ou "grupo|*outros*"). */
  | { tipo: "origem"; chave: string; nome: string; grupo: "tipo" | "conta" | "profissional" | "procedimento" }
  | { tipo: "categoria"; mes: string; chave: string; nome: string }
  | { tipo: "parcelas"; chave: "vencidas" | "avencer" }
  /** Uma faixa de "Há quanto tempo está vencido" (faixa1 = 1 a 30 dias … faixa4 = mais de 90), pela idade de cada parcela. */
  | { tipo: "parcelas"; chave: "faixa1" | "faixa2" | "faixa3" | "faixa4"; faixa: string }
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
function Tabela({ d, tipo, abrirConta }: { d: Detalhe; tipo: string; abrirConta?: (id: string, paga: boolean, centro?: string) => void }) {
  if (!d.linhas.length) return <div className="vazio">Nada neste período.</div>;
  const faturas = d.fonteEntradas === "faturas";
  type Col = { t: string; v: (l: LinhaDetalhe) => ReactNode; num?: boolean };
  const origem: Col = {
    t: "Origem",
    v: (l) =>
      l.contaId && abrirConta ? (
        <button type="button" className="link-botao" data-excel="Painel" onClick={() => abrirConta(l.contaId!, l.situacao === "Paga", l.centro)}>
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
            : tipo === "origem"
              ? [
                  { t: "Data", v: (l) => dataBr(l.data) },
                  { t: "Paciente", v: (l) => l.nome },
                  { t: "Detalhe", v: (l) => <Nome l={{ ...l, nome: l.descricao ?? "—" }} /> },
                  valor,
                  ...(faturas || d.linhas.some((l) => l.situacao) ? [{ t: "Situação da fatura", v: (l: LinhaDetalhe) => l.situacao ?? "—" }] : []),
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
export function MenuDetalhe({ pedido, ancora, centro, fechar, abrirConta }: { pedido: PedidoDetalhe; ancora: HTMLElement; centro: string; fechar: () => void; abrirConta?: (id: string, paga: boolean, centro?: string) => void }) {
  const resultado = pedido.tipo === "resultado" || pedido.tipo === "mes";
  const base: Record<string, string | number | undefined> = {
    mes: "mes" in pedido ? pedido.mes : undefined,
    // O mês do gráfico é o mês inteiro (como a barra); os quadrados vão até hoje.
    ateDia: pedido.tipo === "mes" ? undefined : "ateDia" in pedido ? pedido.ateDia : undefined,
    chave: "chave" in pedido ? pedido.chave : undefined,
  };
  const tipoA = resultado ? "entradas" : pedido.tipo;
  const a = useDetalhe(tipoA, centro, base);
  const b = useDetalhe("saidas", centro, base, resultado);

  let titulo = "";
  let sub: ReactNode = null;
  let ajuda: ChaveAjuda = "financeiro.detalhe.entradas";
  const periodo = "mes" in pedido && "ateDia" in pedido ? `${nomeMesLongo(pedido.mes)} até o dia ${pedido.ateDia}` : "";
  if (pedido.tipo === "mes") {
    titulo = `Entradas e saídas de ${nomeMesLongo(pedido.mes)} de ${pedido.mes.slice(0, 4)}${pedido.parcial ? ` (até o dia ${pedido.ateDia})` : ""}`;
    sub = "As entradas e as saídas do mês, com o resultado. O total de cada lista é o valor da barra no gráfico.";
    ajuda = "financeiro.detalhe.mes";
  } else if (pedido.tipo === "origem") {
    titulo = pedido.nome;
    sub =
      pedido.grupo === "profissional"
        ? "Faturas dos últimos 90 dias deste profissional no MedX."
        : pedido.grupo === "procedimento"
          ? "Itens das faturas dos últimos 30 dias no MedX."
          : a.data?.fonteEntradas === "faturas"
            ? "Faturas dos 3 últimos meses e do mês atual no MedX."
            : "Pagamentos recebidos nos 3 últimos meses e no mês atual no MedX.";
    ajuda = "financeiro.detalhe.origem";
  } else if (pedido.tipo === "entradas") {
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
    titulo = "faixa" in pedido ? `Parcelas vencidas há ${pedido.faixa}` : pedido.chave === "vencidas" ? "Parcelas vencidas e não recebidas" : "A receber nos próximos 30 dias";
    sub = "faixa" in pedido ? "Cada parcela vencida nesta faixa de atraso (pela idade da parcela), no MedX, pelo dia da última leitura." : "Parcelas de pacientes em aberto no MedX, pelo dia da última leitura.";
    ajuda = "financeiro.detalhe.parcelas";
  } else if (pedido.tipo === "paciente") {
    titulo = pedido.nome;
    sub = "Parcelas vencidas deste paciente em aberto no MedX.";
    ajuda = "financeiro.detalhe.paciente";
  } else {
    titulo = pedido.titulo;
    sub = pedido.chave === "pacientes" ? "Cada paciente que pagou neste mês, até hoje, com o valor do mês." : "Base: os 3 últimos meses completos, como nos indicadores.";
    ajuda = "financeiro.detalhe.saude";
  }

  const carregando = a.isLoading || (resultado && b.isLoading);
  const erro = (a.error ?? b.error) as Error | null;
  const tipoTabela = pedido.tipo === "saude" && (pedido.chave === "pacientes" || pedido.chave === "ticket") ? "saude-pacientes" : pedido.tipo === "saude" ? "saude" : tipoA;
  const quantidades = pedido.tipo === "origem" && pedido.grupo === "procedimento" && a.data ? a.data.linhas.reduce((s, l) => s + (Number(/^\d+/.exec(l.extra ?? "")?.[0]) || 0), 0) : null;

  let rodape: ReactNode = null;
  // Foto antiga (sem a lista): sem rodapé, para não mostrar um "Total R$ 0,00" que não é o número do quadrado.
  const semLista = !!(a.data?.semLista || b.data?.semLista);
  if (a.data && !carregando && !semLista) {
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
        itens.push({ rotulo: a.data.fonteEntradas === "faturas" ? "Faturado no mês" : "Recebido no mês", valor: reais(a.data.total) }, { rotulo: "Pacientes diferentes", valor: String(s.Pacientes ?? 0), forte: true });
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
      rodape = (
        <Rodape
          itens={[
            ...a.data.subtotais.map((x) => ({ rotulo: x.rotulo, valor: reais(x.valor) })),
            ...(quantidades != null ? [{ rotulo: "Quantidade vendida", valor: String(quantidades) }] : []),
            { rotulo: `Total (${qtd(a.data.linhas.length)})`, valor: reais(a.data.total), forte: true },
          ]}
        />
      );
    }
  }

  const fecharEAbrir = abrirConta
    ? (id: string, paga: boolean, centro?: string) => {
        fechar();
        abrirConta(id, paga, centro);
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
  abrirConta: (id: string, paga: boolean, centro?: string) => void;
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
                        abrirConta(c.id, c.status === "paga", c.centro);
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
/** Um dia do calendário "Próximos 30 dias" (as contas abertas que vencem nele, clínica e sócia). */
export type FiltroDia = { dia: string };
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
  filtro: FiltroCartao | FiltroDia;
  centro: string;
  fechar: () => void;
  verNaLista: () => void;
  abrirConta: (id: string, paga: boolean, centro?: string) => void;
}) {
  const dia = typeof filtro === "object" ? filtro.dia : null;
  const url = dia ? `/api/financeiro?status=abertas&dia=${dia}` : `/api/financeiro?status=abertas&filtro=${filtro}${centro ? `&centro=${centro}` : ""}`;
  const q = useQuery({ queryKey: ["financeiro-cartao", url], queryFn: () => api<ContasDoCartao>(url) });
  const contas = q.data?.contas ?? [];
  const total = Math.round(contas.reduce((s, c) => s + (c.valor ?? 0), 0) * 100) / 100;
  const pagas = filtro === "semMedx";
  const titulo = dia ? `Contas que vencem em ${dataBr(dia)}` : `Contas ${NOME_FILTRO[filtro as FiltroCartao]}`;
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
    <Suspenso
      ancora={ancora}
      titulo={titulo}
      sub={dia ? "Contas da clínica e da sócia ainda não pagas. Clique numa conta para abrir. Em “Ver na lista”, a lista de baixo mostra só estas contas." : "Clique numa conta para abrir. Em “Ver na lista”, a lista de baixo mostra só estas contas."}
      ajuda={dia ? "financeiro.detalhe.contasDia" : "financeiro.contas.filtroCartao"}
      fechar={fechar}
      rodape={rodape}
    >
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
                        abrirConta(c.id, c.status === "paga", c.centro);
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

// ───────────── Caixa › previsão: o que entra e o que sai num dia ou numa semana ─────────────

interface LinhaCaixa {
  id: string;
  data: string;
  vencimento?: string;
  nome: string;
  descricao?: string;
  contaId?: string;
  valor: number;
}
type GrupoCaixa = "medx" | "consultas" | "contas" | "fixas";
interface DetalheCaixa {
  hoje: string;
  saldoInformado: boolean;
  de: string;
  ate: string;
  semLista: boolean;
  grupos: Record<GrupoCaixa, LinhaCaixa[]>;
  totais: Record<GrupoCaixa, number>;
  entradas: number;
  saidas: number;
  saldoAntes: number;
  saldoFim: number;
}
const GRUPOS_CAIXA: { k: GrupoCaixa; nome: string; entra: boolean }[] = [
  { k: "medx", nome: "A receber no MedX", entra: true },
  { k: "consultas", nome: "Consultas agendadas", entra: true },
  { k: "contas", nome: "Contas a pagar", entra: false },
  { k: "fixas", nome: "Contas fixas", entra: false },
];
/** O que o menu destaca: as entradas, as saídas, o saldo (tudo) ou uma semana / um dia (tudo, como a linha da tabela). */
export type FocoCaixa = "entradas" | "saidas" | "saldo" | "periodo";

/**
 * Menu suspenso da previsão de caixa (aba Caixa e curva da Visão geral): os mesmos lançamentos da curva e da tabela,
 * separados em a receber no MedX, consultas agendadas, contas a pagar e contas fixas. Os totais batem com o número clicado.
 */
export function MenuCaixa({
  ancora,
  de,
  ate,
  titulo,
  foco,
  fechar,
  abrirConta,
}: {
  ancora: HTMLElement;
  de: string;
  ate: string;
  titulo: string;
  foco: FocoCaixa;
  fechar: () => void;
  abrirConta?: (id: string, paga: boolean, centro?: string) => void;
}) {
  const url = `/api/financeiro/previsao/detalhe?de=${de}&ate=${ate}`;
  const q = useQuery({ queryKey: ["fin-previsao-detalhe", url], queryFn: () => api<DetalheCaixa>(url) });
  const d = q.data;
  const grupos = GRUPOS_CAIXA.filter((g) => (foco === "entradas" ? g.entra : foco === "saidas" ? !g.entra : true));
  const n = d ? grupos.reduce((s, g) => s + d.grupos[g.k].length, 0) : 0;
  let rodape: ReactNode = null;
  if (d) {
    const itens: { rotulo: string; valor: string; forte?: boolean }[] = grupos.map((g) => ({ rotulo: `${g.nome} (${qtd(d.grupos[g.k].length)})`, valor: g.entra ? reais(d.totais[g.k]) : `− ${reais(d.totais[g.k])}` }));
    if (foco === "entradas") itens.push({ rotulo: `Entradas previstas (${qtd(n)})`, valor: reais(d.entradas), forte: true });
    else if (foco === "saidas") itens.push({ rotulo: `Saídas previstas (${qtd(n)})`, valor: reais(d.saidas), forte: true });
    else if (d.saldoInformado)
      itens.push({ rotulo: de === d.hoje ? "Saldo em conta hoje (informado)" : "Saldo no começo", valor: reais(d.saldoAntes) }, { rotulo: "Saldo no fim", valor: reais(d.saldoFim), forte: true });
    else itens.push({ rotulo: "Entradas − saídas", valor: reais(Math.round((d.entradas - d.saidas) * 100) / 100), forte: foco === "saldo" }, ...(foco === "periodo" ? [{ rotulo: "Acumulado no fim", valor: reais(d.saldoFim), forte: true }] : []));
    rodape = <Rodape itens={itens} />;
  }
  const fecharEAbrir = (id: string) => {
    fechar();
    abrirConta?.(id, false, "clinica");
  };
  return (
    <Suspenso ancora={ancora} titulo={titulo} sub="Os mesmos lançamentos da curva e da tabela por semana. Contas vencidas e não pagas contam no dia de hoje." ajuda="financeiro.detalhe.caixa" fechar={fechar} rodape={rodape}>
      {q.isLoading ? (
        <div className="vazio">Carregando a lista…</div>
      ) : q.error ? (
        <div className="aviso erro">{(q.error as Error).message}</div>
      ) : (
        <>
          {d!.semLista && <div className="aviso info">A lista de cada parcela do MedX aparece depois da próxima leitura do MedX (clique em "Atualizar agora" no fim da Visão geral e espere de 1 a 3 minutos). Até lá, aparece o total de cada dia.</div>}
          {grupos.map((g) => (
            <div key={g.k}>
              <div className="rotulo-pequeno">
                {g.nome} · {g.entra ? reais(d!.totais[g.k]) : `− ${reais(d!.totais[g.k])}`}
              </div>
              {!d!.grupos[g.k].length ? (
                <div className="vazio">Nada neste período.</div>
              ) : (
                <div className="rolagem suspenso-tabela">
                  <table className="tabela">
                    <thead>
                      <tr>
                        <th>Dia</th>
                        <th>{g.k === "contas" || g.k === "fixas" ? "Fornecedor" : "Paciente"}</th>
                        <th className="num">Valor</th>
                        {g.k === "contas" && <th />}
                      </tr>
                    </thead>
                    <tbody>
                      {d!.grupos[g.k].map((l) => (
                        <tr key={l.id}>
                          <td>
                            {dataBr(l.data)}
                            {l.vencimento && <div className="mudo texto-vermelho" style={{ fontSize: 12 }}>venceu em {dataBr(l.vencimento)}</div>}
                          </td>
                          <td>
                            {l.nome}
                            {l.descricao && <div className="mudo" style={{ fontSize: 12 }}>{l.descricao}</div>}
                          </td>
                          <td className="num">{reais(l.valor)}</td>
                          {g.k === "contas" && (
                            <td>
                              {l.contaId && abrirConta && (
                                <button type="button" className="link-botao" onClick={() => fecharEAbrir(l.contaId!)}>
                                  Abrir conta
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </Suspenso>
  );
}

// ───────────── Caixa › Conciliação Mercado Pago: os movimentos de um tipo ─────────────

interface Movimentos {
  tipo: string;
  mes: string;
  movimentos: { id: string; data: string; descricao: string | null; referencia: string | null; meio: string | null; valor: number; situacao: string; contaId: string | null }[];
  total: number;
}
const SITUACAO_MP: Record<string, string> = { conciliado: "Conciliado", divergente: "Divergente", ignorado: "Ignorado" };

export function MenuMovimentos({ ancora, tipo, nome, fechar, abrirConta }: { ancora: HTMLElement; tipo: string; nome: string; fechar: () => void; abrirConta: (id: string, paga: boolean, centro?: string) => void }) {
  const q = useQuery({ queryKey: ["fin-movimentos", tipo], queryFn: () => api<Movimentos>(`/api/financeiro/movimentos?tipo=${tipo}`) });
  const d = q.data;
  const rodape = d ? <Rodape itens={[{ rotulo: `Total (${d.movimentos.length} ${d.movimentos.length === 1 ? "movimento" : "movimentos"})`, valor: reais(d.total), forte: true }]} /> : null;
  return (
    <Suspenso ancora={ancora} titulo={`${nome} · ${nomeMesLongo(d?.mes ?? new Date().toISOString().slice(0, 7))}`} sub="Movimentos do Mercado Pago deste mês, do relatório importado. Valor com sinal de menos é saída." ajuda="financeiro.detalhe.movimentos" fechar={fechar} rodape={rodape}>
      {q.isLoading ? (
        <div className="vazio">Carregando a lista…</div>
      ) : q.error ? (
        <div className="aviso erro">{(q.error as Error).message}</div>
      ) : !d!.movimentos.length ? (
        <div className="vazio">Nenhum movimento deste tipo no mês.</div>
      ) : (
        <div className="rolagem suspenso-tabela">
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th className="num">Valor</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {d!.movimentos.map((m) => (
                <tr key={m.id}>
                  <td>{new Date(m.data).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                  <td>
                    {m.descricao ?? "—"}
                    {(m.meio || m.referencia) && <div className="mudo" style={{ fontSize: 12 }}>{[m.meio, m.referencia].filter(Boolean).join(" · ")}</div>}
                  </td>
                  <td className={`num ${m.valor < 0 ? "texto-vermelho" : ""}`}>{reais(m.valor)}</td>
                  <td>
                    <span className={`pilula ${m.situacao === "conciliado" ? "p-verde" : m.situacao === "divergente" ? "p-laranja" : "p-cinza"}`}>{SITUACAO_MP[m.situacao] ?? m.situacao}</span>
                    {m.contaId && (
                      <div>
                        <button
                          type="button"
                          className="link-botao"
                          onClick={() => {
                            fechar();
                            abrirConta(m.contaId!, true);
                          }}
                        >
                          Abrir conta
                        </button>
                      </div>
                    )}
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
