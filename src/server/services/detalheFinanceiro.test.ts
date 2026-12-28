import { describe, expect, it } from "vitest";
import type { Lancamento } from "../connectors/medx/tipos.js";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { agregarAReceber, agregarDespesas, agregarReceitas, receitasDasFaturas, calcularVisao, montarDetalhe } = await import("./visaoFinanceira.js");
type FotoMedx = import("./visaoFinanceira.js").FotoMedx;
const { contaNoFiltro, kpisDasContas, colunaDoMes } = await import("./financeiro.js");

const lanc = (p: Partial<Lancamento> & { id: number }): Lancamento => ({ vencimento: "2026-12-01", valorOriginal: 0, valorPago: 0, saldo: 0, ...p });
const HOJE = "2026-12-14";

function fotoCom(fonte: "faturas" | "recebimentos"): FotoMedx {
  const receitas =
    fonte === "faturas"
      ? receitasDasFaturas([
          { id: 1, data: "2026-12-02T10:00:00-03:00", valor: 1500.1, status: "fechada", paciente: { id: 9, nome: "Ana" }, profissional: { id: 1, nome: "Dra. A" }, convertido: false },
          { id: 2, data: "2026-12-10", valor: 300.2, status: "aberta", paciente: { id: 7, nome: "Bia" }, profissional: { id: 1, nome: "Dra. A" }, convertido: false },
          { id: 3, data: "2026-12-20", valor: 999, status: "aberta", paciente: { id: 7, nome: "Bia" }, convertido: false }, // depois de hoje: fora do cartão
          { id: 4, data: "2026-12-05", valor: 50, status: "cancelada", paciente: { id: 7, nome: "Bia" }, convertido: false },
          { id: 5, data: "2026-11-05", valor: 800, status: "fechada", paciente: { id: 7, nome: "Bia" }, convertido: false },
          { id: 6, data: "2026-09-05", valor: 3000, status: "fechada", paciente: { id: 7, nome: "Bia" }, convertido: false },
        ])
      : agregarReceitas([
          lanc({ id: 11, pagamento: "2026-12-03", valorPago: 700.33, paciente: { id: 9, nome: "Ana" }, conta: { id: 1, nome: "Mercado Pago" }, subgrupo: { id: 1, nome: "Consultas" } }),
          lanc({ id: 12, pagamento: "2026-12-04", valorPago: 0, valorOriginal: 120.5, paciente: { id: 7, nome: "Bia" } }),
          lanc({ id: 13, pagamento: "2026-11-20", valorPago: 100 }),
        ]);
  const despesas = agregarDespesas(
    [
      lanc({ id: 21, pagamento: "2026-12-04", valorPago: -3000, subgrupo: { id: 101, nome: "Locação" }, descricao: "Aluguel dezembro" }),
      lanc({ id: 22, pagamento: "2026-12-06", valorPago: -412.37, subgrupo: { id: 200, nome: "Medicamentos" } }),
      lanc({ id: 23, pagamento: "2026-11-06", valorPago: -4000, subgrupo: { id: 101, nome: "Locação" } }),
      lanc({ id: 24, pagamento: "2026-10-06", valorPago: -900, subgrupo: { id: 200, nome: "Medicamentos" } }),
    ],
    { aluguel: 101 },
  );
  const { parcelas, ...aReceber } = agregarAReceber(
    [
      lanc({ id: 31, vencimento: "2026-12-04", saldo: 200, paciente: { id: 1, nome: "Caio" } }),
      lanc({ id: 32, vencimento: "2026-10-01", saldo: 300.45, paciente: { id: 1, nome: "Caio" } }),
      lanc({ id: 33, vencimento: "2026-08-01", saldo: 1000, paciente: { id: 2, nome: "Dora" } }),
      lanc({ id: 34, vencimento: "2026-12-20", saldo: 700, paciente: { id: 3, nome: "Eva" } }),
      lanc({ id: 35, vencimento: "2027-03-20", saldo: 999, paciente: { id: 3, nome: "Eva" } }), // além dos 30 dias
    ],
    HOJE,
  );
  return {
    geradoEm: "",
    hoje: HOJE,
    ...receitas,
    ...despesas,
    fonteEntradas: fonte,
    aReceber,
    parcelasAbertas: parcelas,
    profissionais: null,
    procedimentos: null,
    periodos: { receitas: "", aReceber: "", profissionais: "", procedimentos: "" },
    avisos: [],
  } as FotoMedx;
}

const painel = [
  { id: "a", dia: "2026-12-08", valor: 250.25, categoria: "insumos" as const, fornecedor: "Farma", descricao: null, centro: "clinica" },
  { id: "b", dia: "2026-12-15", valor: 80, categoria: "aluguel" as const, fornecedor: "Condomínio", descricao: null, centro: "clinica" }, // depois de hoje
];
const abertas = [{ id: "c", vencimento: "2026-12-10", valor: 4500, categoria: "aluguel" as const, fornecedor: "Imobiliária", descricao: "Aluguel", centro: "clinica" }];

describe("detalhe: a lista por trás de cada número soma o número do cartão", () => {
  for (const fonte of ["faturas", "recebimentos"] as const) {
    it(`entradas, saídas, categorias, saúde e a receber (${fonte})`, () => {
      const foto = fotoCom(fonte);
      const v = calcularVisao({ hoje: HOJE, centro: "clinica", foto, painel, abertas, fixasMensal: 0 });
      const pedido = { hoje: HOJE, centro: "clinica" as const, foto, painel, abertas, mes: "2026-12", ateDia: 14 };
      const ent = montarDetalhe({ ...pedido, tipo: "entradas" });
      expect(ent.semLista).toBe(false);
      expect(ent.total).toBe(v.blocos.entradas.valor);
      const sai = montarDetalhe({ ...pedido, tipo: "saidas" });
      expect(sai.total).toBe(v.blocos.saidas.valor);
      expect(sai.linhas.some((l) => l.origem === "Painel") && sai.linhas.some((l) => l.origem === "MedX")).toBe(true);
      for (const c of v.categorias) {
        if (!c.atual) continue;
        expect(montarDetalhe({ ...pedido, ateDia: undefined, tipo: "categoria", chave: c.categoria }).total, c.categoria).toBe(c.atual);
      }
      const aluguel = montarDetalhe({ ...pedido, tipo: "categoria", chave: "aluguel" });
      expect(aluguel.linhas.find((l) => l.contaId === "c")?.situacao).toBe("Vencida");
      // A receber (pelo dia da leitura).
      const ar = foto.aReceber!;
      expect(montarDetalhe({ ...pedido, tipo: "parcelas", chave: "vencidas" }).total).toBe(ar.totalVencido);
      expect(montarDetalhe({ ...pedido, tipo: "parcelas", chave: "avencer" }).total).toBe(ar.aVencer30);
      for (const d of ar.devedores) {
        const p = montarDetalhe({ ...pedido, tipo: "paciente", chave: d.chave });
        expect(p.total).toBe(d.valor);
        expect(p.linhas).toHaveLength(d.parcelas);
      }
      // Saúde: insumos dos 3 meses ÷ receita = o indicador.
      const ins = montarDetalhe({ ...pedido, tipo: "saude", chave: "insumos" });
      const receita3 = ins.subtotais.find((s) => s.rotulo.startsWith("Receita"))!.valor;
      if (receita3) expect(Math.round((ins.total / receita3) * 10000) / 100).toBe(v.saude!.insumosPct);
      const pac = montarDetalhe({ ...pedido, tipo: "saude", chave: "pacientes" });
      expect(pac.subtotais[0]!.valor).toBe(v.saude!.pacientesMes);
    });
  }

  it("sócia: sem entradas; saídas só do painel", () => {
    const foto = fotoCom("faturas");
    const p2 = [{ ...painel[0]!, centro: "socia" }];
    const v = calcularVisao({ hoje: HOJE, centro: "socia", foto, painel: p2, abertas: [], fixasMensal: 0 });
    const pedido = { hoje: HOJE, centro: "socia" as const, foto, painel: p2, abertas: [], mes: "2026-12", ateDia: 14 };
    expect(montarDetalhe({ ...pedido, tipo: "entradas" }).total).toBe(0);
    expect(montarDetalhe({ ...pedido, tipo: "saidas" }).total).toBe(v.blocos.saidas.valor);
  });

  it("foto antiga sem as listas: avisa em vez de quebrar", () => {
    const foto = fotoCom("faturas");
    delete foto.entradasLista;
    delete foto.despesasLista;
    delete foto.parcelasAbertas;
    const pedido = { hoje: HOJE, centro: "clinica" as const, foto, painel, abertas, mes: "2026-12", ateDia: 14 };
    for (const tipo of ["entradas", "saidas", "parcelas", "paciente"] as const) {
      const d = montarDetalhe({ ...pedido, tipo, chave: "vencidas" });
      expect(d.semLista, tipo).toBe(true);
    }
    // As contas do painel continuam aparecendo.
    expect(montarDetalhe({ ...pedido, tipo: "saidas" }).linhas.map((l) => l.contaId)).toEqual(["a"]);
    // Sem foto nenhuma: nada do MedX, sem aviso de lista.
    expect(montarDetalhe({ ...pedido, foto: null, tipo: "entradas" })).toMatchObject({ semLista: false, total: 0 });
  });
});

describe("Contas a pagar: cartões e filtros com a mesma regra", () => {
  const hoje = "2026-12-14";
  const em7 = "2026-12-21";
  const c = (p: Partial<Parameters<typeof contaNoFiltro>[0]>) => ({ status: "a_pagar", vencimento: "2026-12-15", leitura: "conferida", centro: "clinica", medxStatus: null, valor: 100, ...p });
  const contas = [
    c({}),
    c({ vencimento: "2026-12-21", status: "aprovada", valor: 50, centro: "socia" }),
    c({ vencimento: "2026-12-22" }),
    c({ vencimento: "2026-12-01" }),
    c({ vencimento: "2026-11-01", leitura: "revisar", centro: "socia" }),
    c({ status: "duplicada" }),
    c({ status: "paga", medxStatus: "lancada" }),
    c({ status: "paga", medxStatus: null }),
    c({ status: "paga", medxStatus: "falhou", centro: "socia" }),
    c({ status: "cancelada", vencimento: "2026-12-01", leitura: "revisar" }),
  ];
  it("o número do cartão é o tamanho da lista filtrada, em cada centro", () => {
    for (const centro of ["clinica", "socia", "tudo"]) {
      const doCentro = contas.filter((x) => centro === "tudo" || x.centro === centro);
      const k = kpisDasContas(doCentro, hoje, em7);
      expect(k.vencem7).toBe(doCentro.filter((x) => contaNoFiltro(x, "vencem7", hoje, em7)).length);
      expect(k.vencidas).toBe(doCentro.filter((x) => contaNoFiltro(x, "vencidas", hoje, em7)).length);
    }
    const tudo = kpisDasContas(contas, hoje, em7);
    expect(tudo).toMatchObject({ vencem7: 2, valor7: 150, vencidas: 2, revisar: 2, pagasSemBaixa: 1 });
    expect(kpisDasContas(contas.filter((x) => x.centro === "socia"), hoje, em7)).toMatchObject({ vencem7: 1, vencidas: 1, revisar: 1, pagasSemBaixa: 0 });
  });
  it("Para onde vai o dinheiro: coluna da conta no mês", () => {
    const ini = "2026-12-01";
    const fim = "2026-12-31";
    expect(colunaDoMes({ status: "paga", centro: "clinica", pagaEm: "2026-12-03", vencimento: "2026-11-28" }, ini, fim)).toBe("pago");
    expect(colunaDoMes({ status: "aprovada", centro: "clinica", pagaEm: null, vencimento: "2026-12-28" }, ini, fim)).toBe("aberto");
    expect(colunaDoMes({ status: "a_pagar", centro: "socia", pagaEm: null, vencimento: "2026-12-28" }, ini, fim)).toBe("socia");
    expect(colunaDoMes({ status: "paga", centro: "clinica", pagaEm: "2026-11-30", vencimento: "2026-12-05" }, ini, fim)).toBeNull();
  });
});
