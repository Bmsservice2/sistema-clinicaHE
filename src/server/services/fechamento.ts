import ExcelJS from "exceljs";
import JSZip from "jszip";
import { and, asc, between, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { contasPagar } from "../db/schema.js";
import { CATEGORIAS, ehCategoria } from "./categorias.js";

/**
 * Fechamento do mês para o contador: um ZIP com a planilha (contas pagas, resumo por categoria e o que
 * ficou em aberto) e os documentos de cada conta paga — boleto/nota em documentos/ e comprovante em comprovantes/.
 */

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg" };
const COMO: Record<string, string> = { manual: "marcada à mão", conciliacao_mp: "relatório do Mercado Pago", payout: "Pix pelo painel" };
const MEDX: Record<string, string> = { lancada: "lançada", pendente: "aguardando", bloqueada: "bloqueada", falhou: "falhou", nao_aplica: "não se aplica (sócia)" };

/** Nome de arquivo seguro e curto (pura). */
export function nomeArquivo(base: string, ext: string) {
  const limpo = base
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9 ._-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return `${limpo || "documento"}.${ext}`;
}

export function limitesDoMes(mes: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Error("Mês inválido (use AAAA-MM).");
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return { ini: `${mes}-01`, fim: new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10) };
}

const dataBr = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

export async function fechamentoDoMes(db: Db, mes: string) {
  const { ini, fim } = limitesDoMes(mes);
  const pagas = await db
    .select()
    .from(contasPagar)
    .where(and(eq(contasPagar.status, "paga"), between(contasPagar.pagaEm, ini, fim)))
    .orderBy(asc(contasPagar.pagaEm), asc(contasPagar.fornecedor));
  const abertas = await db
    .select()
    .from(contasPagar)
    .where(and(inArray(contasPagar.status, ["a_pagar", "aprovada"]), between(contasPagar.vencimento, ini, fim)))
    .orderBy(asc(contasPagar.vencimento));

  const zip = new JSZip();
  const wb = new ExcelJS.Workbook();
  wb.creator = "Painel Clínica HE";
  wb.created = new Date();
  const moeda = '"R$" #,##0.00';
  const cabecalho = (ws: ExcelJS.Worksheet) => {
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };

  const ws = wb.addWorksheet("Contas pagas");
  ws.columns = [
    { header: "Pago em", key: "pagaEm", width: 12 },
    { header: "Fornecedor", key: "fornecedor", width: 32 },
    { header: "Descrição", key: "descricao", width: 36 },
    { header: "Categoria", key: "categoria", width: 30 },
    { header: "Centro", key: "centro", width: 10 },
    { header: "Nº da nota/documento", key: "nota", width: 20 },
    { header: "Parcela", key: "parcela", width: 9 },
    { header: "Vencimento", key: "vencimento", width: 12 },
    { header: "Valor", key: "valor", width: 14, style: { numFmt: moeda } },
    { header: "Como foi pago", key: "como", width: 24 },
    { header: "MedX", key: "medx", width: 18 },
    { header: "Arquivo da conta", key: "arquivo", width: 34 },
    { header: "Comprovante", key: "comprovante", width: 34 },
  ];
  cabecalho(ws);
  let semComprovante = 0;
  pagas.forEach((c, i) => {
    const n = String(i + 1).padStart(3, "0");
    let arquivo = "";
    let comprovante = "";
    if (c.arquivo) {
      arquivo = `documentos/${n}-${nomeArquivo(c.fornecedor, EXT[c.arquivoTipo ?? ""] ?? "pdf")}`;
      zip.file(arquivo, c.arquivo, { base64: true });
    }
    if (c.comprovante) {
      comprovante = `comprovantes/${n}-${nomeArquivo(c.fornecedor, EXT[c.comprovanteTipo ?? ""] ?? "pdf")}`;
      zip.file(comprovante, c.comprovante, { base64: true });
    } else semComprovante++;
    ws.addRow({
      pagaEm: dataBr(c.pagaEm),
      fornecedor: c.fornecedor,
      descricao: c.descricao ?? "",
      categoria: ehCategoria(c.categoria) ? CATEGORIAS[c.categoria] : "Sem categoria",
      centro: c.centro === "socia" ? "Sócia" : "Clínica",
      nota: c.numeroDocumento ?? "",
      parcela: c.parcela ?? "",
      vencimento: dataBr(c.vencimento),
      valor: c.valor != null ? Number(c.valor) : null,
      como: COMO[c.pagaComo ?? ""] ?? c.pagaComo ?? "",
      medx: MEDX[c.medxStatus ?? ""] ?? "",
      arquivo,
      comprovante,
    });
  });
  const total = pagas.reduce((a, c) => a + Number(c.valor ?? 0), 0);
  const tot = ws.addRow({ descricao: "Total pago no mês", valor: Math.round(total * 100) / 100 });
  tot.font = { bold: true };

  const wr = wb.addWorksheet("Resumo por categoria");
  wr.columns = [
    { header: "Categoria", key: "categoria", width: 36 },
    { header: "Clínica", key: "clinica", width: 16, style: { numFmt: moeda } },
    { header: "Sócia", key: "socia", width: 16, style: { numFmt: moeda } },
    { header: "Contas", key: "n", width: 9 },
  ];
  cabecalho(wr);
  const porCat = new Map<string, { clinica: number; socia: number; n: number }>();
  for (const c of pagas) {
    const k = ehCategoria(c.categoria) ? CATEGORIAS[c.categoria] : "Sem categoria";
    const x = porCat.get(k) ?? { clinica: 0, socia: 0, n: 0 };
    if (c.centro === "socia") x.socia += Number(c.valor ?? 0);
    else x.clinica += Number(c.valor ?? 0);
    x.n++;
    porCat.set(k, x);
  }
  for (const [categoria, x] of [...porCat.entries()].sort((a, b) => b[1].clinica + b[1].socia - (a[1].clinica + a[1].socia)))
    wr.addRow({ categoria, clinica: Math.round(x.clinica * 100) / 100, socia: Math.round(x.socia * 100) / 100, n: x.n });

  const wa = wb.addWorksheet("Em aberto no mês");
  wa.columns = [
    { header: "Vencimento", key: "vencimento", width: 12 },
    { header: "Fornecedor", key: "fornecedor", width: 32 },
    { header: "Categoria", key: "categoria", width: 30 },
    { header: "Centro", key: "centro", width: 10 },
    { header: "Valor", key: "valor", width: 14, style: { numFmt: moeda } },
    { header: "Situação", key: "status", width: 20 },
  ];
  cabecalho(wa);
  for (const c of abertas)
    wa.addRow({
      vencimento: dataBr(c.vencimento),
      fornecedor: c.fornecedor,
      categoria: ehCategoria(c.categoria) ? CATEGORIAS[c.categoria] : "Sem categoria",
      centro: c.centro === "socia" ? "Sócia" : "Clínica",
      valor: c.valor != null ? Number(c.valor) : null,
      status: c.status === "aprovada" ? "aprovada, não paga" : "a pagar",
    });

  zip.file(`contas-pagas-${mes}.xlsx`, Buffer.from(await wb.xlsx.writeBuffer()));
  const leia = [
    `Fechamento financeiro · Clínica HE · ${mes.split("-").reverse().join("/")}`,
    "",
    `Contas pagas no mês: ${pagas.length} · total ${total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`,
    `Sem comprovante anexado: ${semComprovante}`,
    `Em aberto com vencimento no mês: ${abertas.length}`,
    "",
    "contas-pagas-*.xlsx: abas Contas pagas, Resumo por categoria e Em aberto no mês.",
    "documentos/: boleto ou nota de cada conta paga. comprovantes/: comprovante do pagamento.",
  ].join("\r\n");
  zip.file("LEIA-ME.txt", leia);
  const conteudo = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { nome: `fechamento-${mes}.zip`, conteudo, pagas: pagas.length, total: Math.round(total * 100) / 100, semComprovante, abertas: abertas.length };
}
