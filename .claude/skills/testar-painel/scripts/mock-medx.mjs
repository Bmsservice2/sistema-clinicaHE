import http from "node:http";
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const dia = (n) => new Date(Date.parse(hoje + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const log = [];
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const p = u.pathname.replace("/api/integration/v1", "");
  log.push(`${req.method} ${p}${u.search}`);
  const json = (o, st = 200) => { res.writeHead(st, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (p === "/_log") return json(log);
  if (p === "/financas/subgrupos") return json({ categoria: "subgrupos", subgrupos: [{ id: 101, nome: "Aluguel", grupoId: 1 }, { id: 102, nome: "Energia Elétrica", grupoId: 1 }, { id: 103, nome: "Despesas com Pessoal", grupoId: 2 }, { id: 104, nome: "Despesas Gerais", grupoId: 3 }, { id: -5, nome: "Impostos e Taxas", grupoId: 4 }], page: { hasMore: false } });
  if (p === "/financas/contas-correntes") return json({ categoria: "contas", contasCorrentes: [{ id: 7, nome: "Caixa", tipo: "caixa" }, { id: 8, nome: "Banco Itaú", tipo: "banco" }], page: { hasMore: false } });
  if (p === "/financas/lancamentos") return json({ items: [
    { id: 1, vencimento: hoje, valorOriginal: -100, valorPago: -100, saldo: 0, conta: { id: 8, nome: "Banco Itaú" }, subgrupo: { id: 104, nome: "Despesas Gerais" } },
    { id: 2, vencimento: hoje, valorOriginal: -100, valorPago: -100, saldo: 0, conta: { id: 8, nome: "Banco Itaú" }, subgrupo: { id: 104, nome: "Despesas Gerais" } },
    { id: 3, vencimento: hoje, valorOriginal: -100, valorPago: -100, saldo: 0, conta: { id: 7, nome: "Caixa" }, subgrupo: { id: 101, nome: "Aluguel" } },
  ], page: { hasMore: false } });
  if (p === "/financas/resumo") {
    const nat = u.searchParams.get("natureza"), grp = u.searchParams.get("agruparPor");
    if (nat === "receber" && grp === "dia") return json({ quantidade: 3, aReceber: 4500, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 4500, grupos: [
      { chave: dia(2), quantidade: 1, aReceber: 1500, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 1500 },
      { chave: dia(9), quantidade: 1, aReceber: 1500, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 1500 },
      { chave: dia(40), quantidade: 1, aReceber: 1500, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 1500 } ] });
    if (nat === "receber") return json({ quantidade: 1, aReceber: 800, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 800, aVencer: 0 });
    return json({ quantidade: 2, aReceber: 0, aPagar: -2300, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 0 });
  }
  if (p.startsWith("/usuarios") || p.includes("/me")) return json({ id: 1, nome: "Teste", escopos: ["financas:read"] });
  return json({ items: [], page: { hasMore: false } });
}).listen(4555, () => console.log("mock medx :4555"));
