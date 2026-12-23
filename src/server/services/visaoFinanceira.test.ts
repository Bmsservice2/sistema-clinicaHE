import { describe, expect, it } from "vitest";
import type { Lancamento } from "../connectors/medx/tipos.js";
import { agregarAReceber, agregarDespesas, agregarReceitas, receitasDasFaturas, usarFaturado, calcularVisao, janelas, mesAnterior, type FotoMedx } from "./visaoFinanceira.js";

const lanc = (p: Partial<Lancamento> & { id: number }): Lancamento => ({ vencimento: "2026-12-01", valorOriginal: 0, valorPago: 0, saldo: 0, ...p });

describe("visão geral do financeiro", () => {
  it("janelas de até 89 dias cobrem o período sem buraco", () => {
    const j = janelas("2025-12-01", "2026-12-14");
    expect(j[0]![0]).toBe("2025-12-01");
    expect(j.at(-1)![1]).toBe("2026-12-14");
    for (let i = 1; i < j.length; i++) expect(Date.parse(j[i]![0]) - Date.parse(j[i - 1]![1])).toBe(86400_000);
    expect(mesAnterior("2026-01", 1)).toBe("2025-12");
    expect(mesAnterior("2026-12", 12)).toBe("2025-12");
  });

  it("recebimentos contam pela data do pagamento, uma vez só, por paciente e por conta", () => {
    const r = agregarReceitas([
      lanc({ id: 1, pagamento: "2026-11-03T10:00:00", valorPago: 500, paciente: { id: 9, nome: "Ana" }, conta: { id: 1, nome: "Mercado Pago" }, subgrupo: { id: 1, nome: "Consultas" } }),
      lanc({ id: 1, pagamento: "2026-11-03T10:00:00", valorPago: 500, paciente: { id: 9, nome: "Ana" } }), // repetido na janela vizinha
      lanc({ id: 2, pagamento: "2026-12-02", valorPago: 1500, paciente: { id: 9, nome: "Ana" }, conta: { id: 2, nome: "Caixa" } }),
      lanc({ id: 3, pagamento: "2026-12-05", valorPago: 300, paciente: { id: 7, nome: "Bia" } }),
      lanc({ id: 4, pagamento: null, valorPago: 0 }),
    ]);
    expect(r.receitasDia).toEqual({ "2026-11-03": 500, "2026-12-02": 1500, "2026-12-05": 300 });
    expect(r.pacientesMes).toEqual({ "2026-11": 1, "2026-12": 2 });
    expect(r.receitasMesConta["2026-11"]).toEqual({ "Mercado Pago": 500 });
    expect(r.ranking[0]).toMatchObject({ nome: "Ana", total: 2000, pagamentos: 2, ultimo: "2026-12-02" });
  });

  it("despesas do MedX caem na categoria pelo de-para, senão pelo nome do subgrupo", () => {
    const d = agregarDespesas(
      [
        lanc({ id: 1, pagamento: "2026-11-10", valorPago: -4500, subgrupo: { id: 101, nome: "Locação" } }),
        lanc({ id: 2, pagamento: "2026-11-12", valorPago: -800, subgrupo: { id: 200, nome: "Medicamentos" } }),
        lanc({ id: 3, pagamento: "2026-11-12", valorPago: -50, subgrupo: { id: 300, nome: "Diversos" } }),
      ],
      { aluguel: 101 },
    );
    expect(d.despesasMesCat["2026-11"]).toEqual({ aluguel: 4500, insumos: 800, outros: 50 });
    expect(d.despesasDia["2026-11-12"]).toBe(850);
  });

  it("contas a receber: faixas de atraso, devedores e o que vence em 30 dias", () => {
    const r = agregarAReceber(
      [
        lanc({ id: 1, vencimento: "2026-12-04", saldo: 200, paciente: { id: 1, nome: "Caio" } }),
        lanc({ id: 2, vencimento: "2026-10-01", saldo: 300, paciente: { id: 1, nome: "Caio" } }),
        lanc({ id: 3, vencimento: "2026-08-01", saldo: 1000, paciente: { id: 2, nome: "Dora" } }),
        lanc({ id: 4, vencimento: "2026-12-20", saldo: 700, paciente: { id: 3, nome: "Eva" } }),
        lanc({ id: 5, vencimento: "2026-12-01", saldo: 90, pagamento: "2026-12-02" }),
      ],
      "2026-12-14",
    );
    expect(r.totalVencido).toBe(1500);
    expect(r.aVencer30).toBe(700);
    expect(r.faixas.map((f) => f.valor)).toEqual([200, 0, 300, 1000]);
    expect(r.devedores[0]).toMatchObject({ nome: "Dora", valor: 1000 });
    expect(r.devedores[1]).toMatchObject({ nome: "Caio", valor: 500, parcelas: 2, maisAntigo: "2026-10-01", dias: 74 });
    expect(r.totalDevedores).toBe(2);
  });

  it("contas a receber: a lista de quem deve não corta em 50 pacientes", () => {
    const lancs = Array.from({ length: 120 }, (_, i) => lanc({ id: i + 1, vencimento: "2026-11-01", saldo: 100 + i, paciente: { id: i + 1, nome: `P${i + 1}` } }));
    const r = agregarAReceber(lancs, "2026-12-14");
    expect(r.devedores).toHaveLength(120);
    expect(r.totalDevedores).toBe(120);
    expect(r.devedores[0]).toMatchObject({ nome: "P120", valor: 219 });
  });

  it("compara o mês até hoje com o mesmo período do mês anterior e junta MedX e painel sem duplicar", () => {
    const foto = {
      receitasDia: { "2026-11-05": 10000, "2026-11-20": 9000, "2026-12-03": 12000, "2026-09-10": 30000, "2026-10-10": 30000 },
      despesasDia: { "2026-11-06": 4000, "2026-12-04": 3000, "2026-09-10": 15000, "2026-10-10": 15000 },
      despesasMesCat: { "2026-11": { aluguel: 4000 }, "2026-12": { aluguel: 3000 }, "2026-09": { insumos: 3000, pessoal: 12000 }, "2026-10": { insumos: 3000, pessoal: 12000 } },
      receitasMesConta: {},
      receitasMesTipo: {},
      pacientesMes: { "2026-09": 20, "2026-10": 20, "2026-11": 20, "2026-12": 8 },
      pagamentosMes: {},
      ranking: [],
      aReceber: null,
      profissionais: null,
      procedimentos: null,
      geradoEm: "",
      hoje: "2026-12-14",
      periodos: { receitas: "", aReceber: "", profissionais: "", procedimentos: "" },
      avisos: [],
    } as FotoMedx;
    const v = calcularVisao({
      hoje: "2026-12-14",
      centro: "clinica",
      foto,
      painel: [{ dia: "2026-12-10", valor: 1000, categoria: "insumos" }],
      abertas: [{ valor: 4500, categoria: "aluguel" }],
      fixasMensal: 9000,
    });
    // Dezembro até dia 14 × novembro até dia 14 (o recebimento de 20/11 fica de fora).
    expect(v.blocos.entradas).toMatchObject({ valor: 12000, anterior: 10000, variacao: 20 });
    expect(v.blocos.saidas).toMatchObject({ valor: 4000, anterior: 4000, variacao: 0 });
    expect(v.blocos.resultado.valor).toBe(8000);
    expect(v.blocos.margem.valor).toBe(66.67);
    expect(v.mesAMes).toHaveLength(12);
    expect(v.mesAMes.at(-1)).toMatchObject({ mes: "2026-12", entradas: 12000, saidas: 4000, parcial: true });
    expect(v.mesAMes.find((m) => m.mes === "2026-11")).toMatchObject({ entradas: 19000, saidas: 4000, resultado: 15000 });
    // Aluguel deste mês: 3000 pago + 4500 em aberto, contra a média de (0 + 0 + 4000) / 3.
    const aluguel = v.categorias.find((c) => c.categoria === "aluguel")!;
    expect(aluguel).toMatchObject({ atual: 7500, media: 1333.33, estourou: true });
    // Saúde: 3 meses fechados (set, out, nov): receita 79 000; variáveis 6 000; fixos 28 000.
    expect(v.saude).toMatchObject({ receitaMedia: 26333.33, custoFixoMedio: 9333.33, insumosPct: 7.59, ticketMedio: 1316.67, pacientesMes: 8 });
    expect(v.saude!.pontoEquilibrio).toBeCloseTo(9333.33 / (1 - 6000 / 79000), 0);

    const socia = calcularVisao({ hoje: "2026-12-14", centro: "socia", foto, painel: [{ dia: "2026-12-10", valor: 500, categoria: "outros" }], abertas: [], fixasMensal: 0 });
    expect(socia.blocos.entradas.valor).toBe(0);
    expect(socia.blocos.saidas.valor).toBe(500);
    expect(socia.saude).toBeNull();
    expect(socia.origem).toBeNull();
  });

  it("sem recebimentos baixados, as entradas vêm das faturas (sem canceladas nem repetidas)", () => {
    const f = (id: number, data: string, valor: number, pac: number, status = "fechada") =>
      ({ id, data, valor, status, tipo: "fatura", paciente: { id: pac, nome: `P${pac}` }, profissional: { id: 1, nome: "Dra. A" } }) as never;
    const r = receitasDasFaturas([f(1, "2026-11-03T10:00:00-03:00", 500, 9), f(1, "2026-11-03T10:00:00-03:00", 500, 9), f(2, "2026-12-02", 1500, 9), f(3, "2026-12-05", 300, 7, "cancelada")]);
    expect(r.receitasDia).toEqual({ "2026-11-03": 500, "2026-12-02": 1500 });
    expect(r.receitasMesTipo["2026-12"]).toEqual({ "Dra. A": 1500 });
    expect(r.pagamentosMes).toEqual({ "2026-11": 1, "2026-12": 1 });
    expect(r.ranking[0]).toMatchObject({ nome: "P9", total: 2000, pagamentos: 2, ultimo: "2026-12-02" });
  });

  it("recebimento com valor pago zerado usa o valor original", () => {
    const r = agregarReceitas([lanc({ id: 5, pagamento: "2026-12-01", valorPago: 0, valorOriginal: 250 })]);
    expect(r.receitasDia).toEqual({ "2026-12-01": 250 });
  });

  it("usa o faturado quando o recebido baixado é menos de 20% do faturado", () => {
    const f = (id: number, valor: number) => ({ id, data: "2026-11-03", valor, status: "fechada", tipo: "fatura" }) as never;
    const faturas = [f(1, 1000), f(2, 1000)];
    expect(usarFaturado({}, faturas)).toBe(true);
    expect(usarFaturado({ "2026-11-03": 300 }, faturas)).toBe(true);
    expect(usarFaturado({ "2026-11-03": 500 }, faturas)).toBe(false);
    expect(usarFaturado({}, [])).toBe(false);
  });
});
