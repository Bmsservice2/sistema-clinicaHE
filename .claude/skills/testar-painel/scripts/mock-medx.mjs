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
  // Visão geral do Financeiro: recebimentos e despesas fictícios de 13 meses (determinísticos), parcelas em aberto, faturas e itens.
  if (p === "/financas/lancamentos" && u.searchParams.get("tipo") === "receber") {
    const q = u.searchParams;
    const nomes = ["Ana Souza", "Bruno Lima", "Carla Dias", "Diego Rocha", "Elisa Prado", "Fábio Nunes", "Gabi Torres", "Hugo Melo"];
    const contas = [{ id: 1, nome: "Mercado Pago" }, { id: 8, nome: "Banco Itaú" }, { id: 7, nome: "Caixa" }];
    const tipos = [{ id: 501, nome: "Consultas" }, { id: 502, nome: "Protocolos e aplicações" }, { id: 503, nome: "Exames" }];
    const items = [];
    if (q.get("status") === "pago") {
      for (let d = q.get("pagamentoInicio"); d <= q.get("pagamentoFim") && d <= hoje; d = new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10)) {
        const n = Number(d.replaceAll("-", ""));
        if (new Date(d + "T12:00:00Z").getUTCDay() === 0) continue;
        for (let k = 0; k < 3; k++) {
          const s = (n * 7 + k * 13) % 97;
          items.push({ id: n * 10 + k, vencimento: d, pagamento: d + "T10:00:00", valorOriginal: 350 + s * 9, valorPago: 350 + s * 9, saldo: 0,
            paciente: { id: (s % 8) + 1, nome: nomes[s % 8] }, conta: contas[s % 3], subgrupo: tipos[k % 3] });
        }
      }
    } else {
      for (let k = 1; k <= 9; k++) {
        const v = dia(-k * 13 + 20);
        if (v < q.get("vencimentoInicio") || v > q.get("vencimentoFim")) continue;
        items.push({ id: 900 + k, vencimento: v, valorOriginal: 600 + k * 50, valorPago: 0, saldo: 600 + k * 50, paciente: { id: (k % 5) + 1, nome: nomes[k % 5] }, descricao: `Parcela ${k}/10` });
      }
    }
    return json({ items, page: { hasMore: false } });
  }
  if (p === "/financas/lancamentos" && u.searchParams.get("pagamentoInicio") && u.searchParams.get("pagamentoInicio") < dia(-100)) {
    // Despesas antigas (janelas da visão geral): aluguel, pessoal e insumos de cada mês.
    const q = u.searchParams, items = [];
    for (let d = q.get("pagamentoInicio"); d <= q.get("pagamentoFim"); d = new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10)) {
      const n = Number(d.replaceAll("-", ""));
      if (d.endsWith("-10")) items.push({ id: n * 10 + 1, vencimento: d, pagamento: d, valorOriginal: -4500, valorPago: -4500, saldo: 0, subgrupo: { id: 101, nome: "Aluguel" } });
      if (d.endsWith("-05")) items.push({ id: n * 10 + 2, vencimento: d, pagamento: d, valorOriginal: -14000, valorPago: -14000, saldo: 0, subgrupo: { id: 103, nome: "Despesas com Pessoal" } });
      if (d.endsWith("-15")) items.push({ id: n * 10 + 3, vencimento: d, pagamento: d, valorOriginal: -(3000 + (n % 9) * 300), valorPago: -(3000 + (n % 9) * 300), saldo: 0, subgrupo: { id: 105, nome: "Medicamentos e insumos" } });
    }
    return json({ items, page: { hasMore: false } });
  }
  if (p === "/financas/faturas") {
    const profs = [{ id: 1, nome: "Dr. João" }, { id: 2, nome: "Dra. Renata" }, { id: 3, nome: "Enfermagem HE" }];
    return json({ items: Array.from({ length: 40 }, (_, i) => ({ id: 3000 + i, data: dia(-i * 2) + "T10:00:00-03:00", paciente: { id: (i % 8) + 1 }, profissional: profs[i % 3], tipo: "fatura", status: "fechada", valor: 400 + (i % 6) * 250, convertido: false })), page: { hasMore: false } });
  }
  if (/^\/financas\/faturas\/\d+\/itens$/.test(p)) {
    const id = Number(p.split("/")[3]);
    // Fatura que não existe mais no MedX (como a do tratamento de demonstração em produção).
    if (id === 9990001) return json({ status: 404, title: "Not Found", detail: `Fatura ${id} não encontrado.`, code: "resource_not_found" }, 404);
    const procs = ["Consulta", "Soroterapia", "Implante hormonal", "Injetável vitamina D", "Bioimpedância"];
    return json({ items: [{ id: id * 10, procedimentoId: 70 + (id % 5), procedimento: procs[id % 5], quantidade: 1, valorUnitario: 400 + (id % 6) * 250, valorTotal: 400 + (id % 6) * 250 }], page: { hasMore: false } });
  }
  if (p === "/financas/lancamentos") return json({ items: [
    { id: 1, vencimento: hoje, valorOriginal: -100, valorPago: -100, saldo: 0, conta: { id: 8, nome: "Banco Itaú" }, subgrupo: { id: 104, nome: "Despesas Gerais" } },
    { id: 2, vencimento: hoje, valorOriginal: -100, valorPago: -100, saldo: 0, conta: { id: 8, nome: "Banco Itaú" }, subgrupo: { id: 104, nome: "Despesas Gerais" } },
    { id: 3, vencimento: hoje, valorOriginal: -100, valorPago: -100, saldo: 0, conta: { id: 7, nome: "Caixa" }, subgrupo: { id: 101, nome: "Aluguel" } },
  ], page: { hasMore: false } });
  if (p === "/financas/resumo") {
    const nat = u.searchParams.get("natureza"), grp = u.searchParams.get("agruparPor");
    // 30/12: pagos no período (pelo vencimento), com os mesmos lançamentos fictícios de /financas/lancamentos.
    if (u.searchParams.get("situacao") === "pago") {
      const de = u.searchParams.get("vencimentoInicio"), ate = u.searchParams.get("vencimentoFim");
      let valor = 0, quantidade = 0;
      if (nat === "receber") {
        for (let d = de; d <= ate && d <= hoje; d = new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10)) {
          const n = Number(d.replaceAll("-", ""));
          if (new Date(d + "T12:00:00Z").getUTCDay() === 0) continue;
          for (let k = 0; k < 3; k++) { valor += 350 + ((n * 7 + k * 13) % 97) * 9; quantidade++; }
        }
        return json({ quantidade, aReceber: 0, aPagar: 0, pagos: 0, recebidos: valor, vencidos: 0, aVencer: 0 });
      }
      // As 3 despesas de hoje (ids 1, 2 e 3) da lista genérica.
      if (de <= hoje && hoje <= ate) { valor = -300; quantidade = 3; }
      return json({ quantidade, aReceber: 0, aPagar: 0, pagos: valor, recebidos: 0, vencidos: 0, aVencer: 0 });
    }
    if (nat === "receber" && grp === "dia") return json({ quantidade: 3, aReceber: 4500, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 4500, grupos: [
      { chave: dia(2), quantidade: 1, aReceber: 1500, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 1500 },
      { chave: dia(9), quantidade: 1, aReceber: 1500, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 1500 },
      { chave: dia(40), quantidade: 1, aReceber: 1500, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 1500 } ] });
    if (nat === "receber") return json({ quantidade: 1, aReceber: 800, aPagar: 0, pagos: 0, recebidos: 0, vencidos: 800, aVencer: 0 });
    return json({ quantidade: 2, aReceber: 0, aPagar: -2300, pagos: 0, recebidos: 0, vencidos: 0, aVencer: 0 });
  }
  // Aplicações (16/12): procedimentos com nomes do MedX real e os tipos da agenda, para a aba Protocolos.
  if (p === "/financas/procedimentos") return json({ procedimentos: [
    { id: 8801, nome: "SORO VITAMINA C", sessoes: 1, precoBase: 600 },
    { id: 8802, nome: "IMPLANTE TESTO 75 MG", sessoes: 1, precoBase: 0 },
    { id: 8803, nome: "PROTOCOLO SEMANAL EMAGRECEDOR  (8 SEMANAS)", sessoes: 1, precoBase: 9980 },
    { id: 8804, nome: "PROTOCOLO QUINZENAL EMAGRECEDOR  (8 SEMANAS)", sessoes: 1, precoBase: 4650 },
    { id: 8805, nome: "KIT PILL FOOD PLUS - 5 APLICAÇÕES", sessoes: 1, precoBase: 1000 },
    { id: 8806, nome: "CONSULTA", sessoes: 0, precoBase: 1050 },
  ], page: { hasMore: false } });
  if (p === "/agenda/catalogos") return json({ profissionais: [{ id: 3, nome: "*ENFERMAGEM HE" }, { id: 1, nome: "Dr. João" }], setores: [], status: [], tipos: ["Consulta", "Implante Hormonal", "Injetável", "Retorno", "Soroterapia"].map((nome, i) => ({ id: 600 + i, nome })) });
  // Estoque (16/12): catálogo pequeno com busca por trecho (nome, apresentação, marca), abaixo do mínimo e ocultos.
  if (p === "/estoque/itens") {
    const sem = (t) => (t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const cat = [
      { itemId: 9101, nome: "Testo Enantato 250 mg (teste)", apresentacao: "AMPOLA", marca: "FORMEDICA", estoqueMinimo: 10, saldoTotal: -5, oculto: false },
      { itemId: 9102, nome: "Colagentek (teste)", apresentacao: "POTE", marca: "VITAFOR", estoqueMinimo: 5, saldoTotal: 0, oculto: false },
      { itemId: 9103, nome: "Ipamorelin 10mg (teste)", apresentacao: "INJETAVEL", marca: "New Way", estoqueMinimo: 5, saldoTotal: 0, oculto: false },
      { itemId: 9104, nome: "Soro fisiológico 250 ml (teste)", apresentacao: "BOLSA", marca: "Fresenius", estoqueMinimo: 20, saldoTotal: 50, oculto: false },
      { itemId: 9105, nome: "Item escondido (teste)", apresentacao: "AMPOLA", marca: "X", estoqueMinimo: 5, saldoTotal: 0, oculto: true },
      { itemId: 9106, nome: "Agulha 30G (teste)", apresentacao: "UNIDADE", marca: "BD", estoqueMinimo: null, saldoTotal: 300, oculto: false },
    ].map((i) => ({ ...i, abaixoDoMinimo: i.estoqueMinimo != null && i.saldoTotal < i.estoqueMinimo, codigoDeBarras: null, proximoVencimento: null, saldos: [{ unidadeId: 1, unidade: "Clínica", saldo: i.saldoTotal }] }));
    const q = sem(u.searchParams.get("query"));
    const ocultos = u.searchParams.get("incluirOcultos") === "true";
    const abaixo = u.searchParams.get("somenteAbaixoDoMinimo") === "true";
    if (!q && !abaixo) return json({ type: "about:blank", title: "Informe query ou somenteAbaixoDoMinimo", status: 400 }, 400);
    const items = cat.filter((i) => (ocultos || !i.oculto) && (!abaixo || i.abaixoDoMinimo) && (!q || [i.nome, i.apresentacao, i.marca].some((c) => sem(c).includes(q))));
    return json({ items, page: { hasMore: false } });
  }
  if (p === "/estoque/lotes") {
    const id = Number(u.searchParams.get("itemId"));
    if (id === 9104) return json({ items: [{ itemId: 9104, item: "Soro fisiológico 250 ml (teste)", lote: "SF1", validade: "12/27", vencimento: dia(360), saldo: 50, vencido: false, sugeridoFefo: true }], page: { hasMore: false } });
    if (id === 9106) return json({ items: [{ itemId: 9106, item: "Agulha 30G (teste)", lote: "AG1", validade: "06/28", vencimento: dia(540), saldo: 300, vencido: false, sugeridoFefo: true }], page: { hasMore: false } });
    return json({ items: [], page: { hasMore: false } });
  }
  if (p.startsWith("/usuarios") || p.includes("/me")) return json({ id: 1, nome: "Teste", escopos: ["financas:read"] });
  return json({ items: [], page: { hasMore: false } });
}).listen(4555, () => console.log("mock medx :4555"));
