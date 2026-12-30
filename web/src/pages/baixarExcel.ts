/**
 * "Baixar em Excel" dos menus suspensos: lê a lista que está aberta na tela (as mesmas colunas, as mesmas linhas e os
 * totais do rodapé) e gera um .xlsx no próprio navegador, com o ExcelJS (que já é dependência do projeto e só é
 * carregado no clique). Valores em reais saem como número (formato R$), porcentagens como número (formato %) e datas
 * dd/mm/aaaa como data.
 */

const DATA_BR = /^(\d{2})\/(\d{2})\/(\d{4})$/;
// "R$ 1.400,00", "-R$ 12,00", "− R$ 12,00" (o espaço do toLocaleString é o \u00a0).
const REAIS = /^([−-])?\s*R\$\s*([−-])?\s*([\d.]+,\d{2})$/;
const INTEIRO = /^\d+$/;
// Número com vírgula decimal e/ou ponto de milhar ("1.234", "12,5", "-3,75"): só em coluna numérica.
const NUMERO_BR = /^-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/;
const PORCENTO = /^(-?[\d.]+(?:,\d+)?)%$/;

type Celula = string | number | Date | null;
interface Valor {
  v: Celula;
  fmt?: string;
}

/** Converte o texto da célula no tipo certo: reais → número, dd/mm/aaaa → data, inteiro (em coluna numérica) → número. */
export function converter(texto: string, numerica = false): Valor {
  const t = texto.replace(/\s+/g, " ").trim();
  if (!t || t === "—") return { v: t || null };
  const r = REAIS.exec(t);
  if (r) {
    const n = Number(r[3]!.replace(/\./g, "").replace(",", "."));
    return { v: r[1] || r[2] ? -n : n, fmt: '"R$" #,##0.00;-"R$" #,##0.00' };
  }
  const d = DATA_BR.exec(t);
  if (d) return { v: new Date(Date.UTC(Number(d[3]), Number(d[2]) - 1, Number(d[1]))), fmt: "dd/mm/yyyy" };
  const pc = PORCENTO.exec(t);
  if (pc) return { v: Number(pc[1]!.replace(/\./g, "").replace(",", ".")) / 100, fmt: "0.0%" };
  if (numerica && INTEIRO.test(t)) return { v: Number(t) };
  if (numerica && NUMERO_BR.test(t)) return { v: Number(t.replace(/\./g, "").replace(",", ".")) };
  return { v: t };
}

/** Texto de uma célula: o texto principal e, depois de " · ", as linhas menores (.mudo). Botões ficam de fora, a não ser os que têm data-excel. */
function textoCelula(el: Element): string {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll("[data-excel]").forEach((x) => x.replaceWith(x.getAttribute("data-excel") ?? ""));
  c.querySelectorAll("button, .ajuda-botao").forEach((x) => x.remove());
  const subs = [...c.querySelectorAll(".mudo")].map((x) => {
    const s = x.textContent ?? "";
    x.remove();
    return s;
  });
  return [c.textContent ?? "", ...subs]
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" · ");
}

/** Nome do arquivo: título sem acentos e sem palavras curtas + a data de hoje. Ex.: "Entradas-dezembro-ate-29-2026-12-29.xlsx". */
export function nomeArquivo(titulo: string, hoje = new Date()): string {
  const fora = new Set(["de", "do", "da", "dos", "das", "o", "a", "os", "as", "dia", "e", "em", "no", "na"]);
  const base =
    titulo
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^A-Za-z0-9]+/)
      .filter((p) => p && !fora.has(p.toLowerCase()))
      .join("-")
      .slice(0, 80) || "lista";
  const data = hoje.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD
  return `${base}-${data}.xlsx`;
}

/** Monta as linhas da planilha a partir do menu aberto (título, seções, tabelas e totais do rodapé). */
export function lerMenu(caixa: HTMLElement) {
  const linhas: { tipo: "titulo" | "secao" | "cabecalho" | "dado" | "total" | "vazio"; celulas: Valor[] }[] = [];
  const lista = caixa.querySelector(".suspenso-lista");
  let colValor = 1; // coluna (base 0) onde o valor do total entra: a primeira coluna em reais da última tabela
  let maxCols = 2;
  for (const el of lista ? [...lista.querySelectorAll(".rotulo-pequeno, table, .vazio")] : []) {
    if (el.matches(".rotulo-pequeno")) {
      linhas.push({ tipo: "secao", celulas: [{ v: textoCelula(el) }] });
      continue;
    }
    if (el.matches(".vazio")) {
      linhas.push({ tipo: "vazio", celulas: [{ v: textoCelula(el) }] });
      continue;
    }
    const ths = [...el.querySelectorAll("thead th")];
    const usar = ths.map((th) => textoCelula(th) !== ""); // colunas sem título são só botões ("Ver", "Abrir conta")
    const num = ths.map((th) => th.classList.contains("num"));
    linhas.push({ tipo: "cabecalho", celulas: ths.filter((_, i) => usar[i]).map((th) => ({ v: textoCelula(th) })) });
    let achouValor = false;
    for (const tr of el.querySelectorAll("tbody tr")) {
      const tds = [...tr.children];
      const cel = tds.filter((_, i) => usar[i] !== false).map((td, j) => {
        const i = tds.indexOf(td);
        const v = converter(textoCelula(td), num[i]);
        if (!achouValor && typeof v.v === "number" && v.fmt) {
          colValor = j;
          achouValor = true;
        }
        return v;
      });
      linhas.push({ tipo: "dado", celulas: cel });
    }
    maxCols = Math.max(maxCols, usar.filter(Boolean).length);
    linhas.push({ tipo: "vazio", celulas: [] });
  }
  const totais = [...caixa.querySelectorAll(".suspenso-totais > div")];
  if (totais.length) {
    if (linhas.at(-1)?.tipo !== "vazio") linhas.push({ tipo: "vazio", celulas: [] });
    for (const t of totais) {
      const [rot, val] = [...t.children].map((x) => textoCelula(x));
      const celulas: Valor[] = Array.from({ length: Math.max(colValor + 1, 2) }, () => ({ v: null }));
      celulas[0] = { v: rot ?? "" };
      celulas[Math.max(colValor, 1)] = converter(val ?? "", true);
      linhas.push({ tipo: "total", celulas });
    }
  }
  return { linhas, maxCols };
}

type Linha = ReturnType<typeof lerMenu>["linhas"][number];

/** Gera e baixa o .xlsx do menu aberto. */
export async function baixarExcel(caixa: HTMLElement, titulo: string, sub?: string) {
  const { linhas, maxCols } = lerMenu(caixa);
  await gerarXlsx(titulo, sub, linhas, maxCols);
}

/** Linha de total da planilha: o rótulo e os valores, na ordem das colunas (o 1º valor fica na 2ª coluna). */
export type LinhaTotal = [string, ...(string | number | null)[]];

/** Coluna de uma tabela da tela para a planilha: o título e se é numérica (alinhada à direita na tela). */
export interface ColunaPlanilha {
  t: string;
  num?: boolean;
}

/**
 * Monta as linhas da planilha de uma tabela da própria tela (Contas a pagar, Quem deve, Estoque, Pedidos,
 * Tratamentos). Recebe TODAS as linhas da lista (não só as que aparecem antes do "Ver mais"), com o texto igual ao
 * da tela; o texto vira número, data ou porcentagem como no menu suspenso.
 */
export function linhasDaTabela(colunas: ColunaPlanilha[], dados: (string | number | null | undefined)[][], totais: LinhaTotal[] = []) {
  const linhas: Linha[] = [{ tipo: "cabecalho", celulas: colunas.map((c) => ({ v: c.t })) }];
  for (const d of dados) linhas.push({ tipo: "dado", celulas: d.map((x, i) => (typeof x === "number" ? { v: x } : converter(x ?? "", colunas[i]?.num))) });
  if (totais.length) {
    linhas.push({ tipo: "vazio", celulas: [] });
    // ["Total", "R$ 10,00"] põe o valor na 2ª coluna; com mais valores, cada um fica embaixo da sua coluna (ex.: Pago, Em aberto, Sócia).
    for (const [rot, ...vals] of totais) linhas.push({ tipo: "total", celulas: [{ v: rot ?? "" }, ...vals.map((x) => (typeof x === "number" ? { v: x } : converter(x ?? "", true)))] });
  }
  return { linhas, maxCols: Math.max(2, colunas.length) };
}

/** Gera e baixa o .xlsx de uma tabela da tela (todas as linhas da lista, não só as visíveis). */
export async function baixarTabela(titulo: string, colunas: ColunaPlanilha[], dados: (string | number | null | undefined)[][], sub?: string, totais?: LinhaTotal[]) {
  const { linhas, maxCols } = linhasDaTabela(colunas, dados, totais);
  await gerarXlsx(titulo, sub, linhas, maxCols);
}

async function gerarXlsx(titulo: string, sub: string | undefined, linhas: Linha[], maxCols: number) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Painel Clínica HE";
  const ws = wb.addWorksheet(titulo.replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || "Lista");
  const t = ws.addRow([titulo]);
  t.font = { bold: true, size: 14 };
  if (sub) ws.addRow([sub]).font = { italic: true, color: { argb: "FF6B6C72" } };
  ws.addRow([]);
  const larguras: number[] = Array.from({ length: maxCols }, () => 10);
  for (const l of linhas) {
    const row = ws.addRow(l.celulas.map((c) => c.v));
    l.celulas.forEach((c, i) => {
      if (c.fmt) row.getCell(i + 1).numFmt = c.fmt;
      if (l.tipo !== "secao" && l.tipo !== "vazio") {
        const n = c.v instanceof Date ? 10 : typeof c.v === "number" ? 14 : String(c.v ?? "").length;
        larguras[i] = Math.min(60, Math.max(larguras[i] ?? 10, n + 2));
      }
    });
    if (l.tipo === "cabecalho") {
      row.font = { bold: true };
      row.eachCell((c) => {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3EEDF" } };
        c.border = { bottom: { style: "thin", color: { argb: "FFC9B98A" } } };
      });
    } else if (l.tipo === "secao") row.font = { bold: true, size: 12 };
    else if (l.tipo === "total") row.font = { bold: true };
    else if (l.tipo === "vazio" && l.celulas.length) row.font = { italic: true };
  }
  larguras.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo(titulo);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
