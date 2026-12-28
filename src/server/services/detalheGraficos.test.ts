import { describe, expect, it } from "vitest";
import type { FaturaResumo, ItemFatura, Lancamento } from "../connectors/medx/tipos.js";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { agregarAReceber, agregarDespesas, agregarFaturas, agregarItens, agregarReceitas, calcularVisao, listarFaturas, listarItens, montarDetalhe, receitasDasFaturas } = await import("./visaoFinanceira.js");
const { montarDetalheCaixa, montarSerie } = await import("./previsaoCaixa.js");
const { contaVenceNoDia } = await import("./financeiro.js");
type FotoMedx = import("./visaoFinanceira.js").FotoMedx;

/** Segunda leva: os gráficos e as tabelas do Financeiro também abrem a lista, e o total bate com o número clicado. */

const HOJE = "2026-12-14";
const lanc = (p: Partial<Lancamento> & { id: number }): Lancamento => ({ vencimento: "2026-12-01", valorOriginal: 0, valorPago: 0, saldo: 0, ...p });
const fat = (id: number, data: string, valor: number, prof: string | null, status = "fechada"): FaturaResumo => ({ id, data, valor, status, paciente: { id: id % 4, nome: `Pac ${id % 4}` }, profissional: prof ? { id: 1, nome: prof } : null, convertido: false });

const FATURAS = [
  fat(1, "2026-12-02T10:00:00-03:00", 1500.1, "Dra. A"),
  fat(2, "2026-12-10", 300.2, "Dra. A"),
  fat(3, "2026-11-20", 999.99, "Dr. B"),
  fat(4, "2026-11-05", 50, "Dr. B", "cancelada"),
  fat(5, "2026-10-01", 800, null),
  fat(6, "2026-08-01", 3000, "Dr. C"), // fora dos 90 dias
  ...Array.from({ length: 10 }, (_, i) => fat(10 + i, "2026-12-0" + ((i % 9) + 1), 100 + i, `Prof ${i}`)), // mais de 8 profissionais: barra "Outros"
];
const ITENS: { fatura: FaturaResumo; itens: ItemFatura[] }[] = FATURAS.filter((f) => f.data >= "2026-11-15" && f.status !== "cancelada").map((f, i) => ({
  fatura: f,
  itens: [
    { id: f.id * 10, procedimentoId: 70 + (i % 12), procedimento: i % 12 === 3 ? null : `Proc ${i % 12}`, quantidade: 1 + (i % 2), valorUnitario: 0, valorTotal: 200 + i * 10.15 },
    { id: f.id * 10 + 1, procedimentoId: 99, procedimento: "Consulta", quantidade: 1, valorUnitario: 0, valorTotal: -350 },
  ],
}));

function foto(fonte: "faturas" | "recebimentos", antiga = false): FotoMedx {
  const receitas =
    fonte === "faturas"
      ? receitasDasFaturas(FATURAS)
      : agregarReceitas([
          lanc({ id: 11, pagamento: "2026-12-03", valorPago: 700.33, paciente: { id: 9, nome: "Ana" }, conta: { id: 1, nome: "Mercado Pago" }, subgrupo: { id: 1, nome: "Consultas" } }),
          lanc({ id: 12, pagamento: "2026-12-04", valorOriginal: 120.5, paciente: { id: 7, nome: "Bia" }, conta: { id: 2, nome: "Banco" }, subgrupo: { id: 2, nome: "Exames" } }),
          lanc({ id: 13, pagamento: "2026-11-20", valorPago: 100, conta: { id: 1, nome: "Mercado Pago" } }),
          lanc({ id: 14, pagamento: "2026-09-02", valorPago: 450.45, conta: { id: 2, nome: "Banco" }, subgrupo: { id: 1, nome: "Consultas" } }),
          lanc({ id: 15, pagamento: "2026-07-02", valorPago: 999, subgrupo: { id: 1, nome: "Consultas" } }), // fora dos 3 meses
          ...Array.from({ length: 11 }, (_, i) => lanc({ id: 100 + i, pagamento: `2026-12-0${(i % 9) + 1}`, valorPago: 10 + i, subgrupo: { id: 50 + i, nome: `Tipo ${i}` } })),
        ]);
  const despesas = agregarDespesas(
    [
      lanc({ id: 21, pagamento: "2026-12-04", valorPago: -3000, subgrupo: { id: 101, nome: "Locação" } }),
      lanc({ id: 22, pagamento: "2026-11-06", valorPago: -412.37, subgrupo: { id: 200, nome: "Medicamentos" } }),
      lanc({ id: 23, pagamento: "2026-10-06", valorPago: -900, subgrupo: { id: 200, nome: "Medicamentos" } }),
    ],
    { aluguel: 101 },
  );
  const { parcelas, ...aReceber } = agregarAReceber(
    [
      lanc({ id: 31, vencimento: "2026-12-04", saldo: 200, paciente: { id: 1, nome: "Caio" } }),
      lanc({ id: 32, vencimento: "2026-12-16", saldo: 300.45, paciente: { id: 1, nome: "Caio" } }),
      lanc({ id: 33, vencimento: "2026-12-16", saldo: 99.55, paciente: { id: 2, nome: "Dora" } }),
      lanc({ id: 34, vencimento: "2027-01-30", saldo: 700, paciente: { id: 3, nome: "Eva" } }), // entre 30 e 60 dias: só na lista
      lanc({ id: 35, vencimento: "2027-03-20", saldo: 999, paciente: { id: 3, nome: "Eva" } }), // além dos 60 dias
    ],
    HOJE,
  );
  const ini90 = "2026-09-16";
  const f: FotoMedx = {
    geradoEm: "",
    hoje: HOJE,
    ...receitas,
    ...despesas,
    fonteEntradas: fonte,
    aReceber,
    parcelasAbertas: parcelas,
    profissionais: agregarFaturas(FATURAS.filter((x) => x.data.slice(0, 10) >= ini90)),
    procedimentos: agregarItens(ITENS.flatMap((p) => p.itens)),
    faturasLista: listarFaturas(FATURAS.filter((x) => x.data.slice(0, 10) >= ini90)),
    itensLista: listarItens(ITENS),
    periodos: { receitas: "", aReceber: "", profissionais: "", procedimentos: "" },
    avisos: [],
  } as FotoMedx;
  if (antiga) {
    delete f.faturasLista;
    delete f.itensLista;
  }
  return f;
}

const painel = [
  { id: "a", dia: "2026-12-08", valor: 250.25, categoria: "insumos" as const, fornecedor: "Farma", descricao: null, centro: "clinica" },
  { id: "b", dia: "2026-11-15", valor: 80.1, categoria: "aluguel" as const, fornecedor: "Condomínio", descricao: null, centro: "clinica" },
];

describe("gráfico mês a mês: a lista do mês soma as barras", () => {
  for (const fonte of ["faturas", "recebimentos"] as const)
    it(`entradas e saídas de cada mês (${fonte})`, () => {
      const fo = foto(fonte);
      const v = calcularVisao({ hoje: HOJE, centro: "clinica", foto: fo, painel, abertas: [], fixasMensal: 0 });
      for (const m of v.mesAMes) {
        // O menu do mês pede o mês inteiro (sem ateDia), como a barra.
        const p = { hoje: HOJE, centro: "clinica" as const, foto: fo, painel, abertas: [], mes: m.mes };
        expect(montarDetalhe({ ...p, tipo: "entradas" }).total, `entradas ${m.mes}`).toBe(m.entradas);
        expect(montarDetalhe({ ...p, tipo: "saidas" }).total, `saídas ${m.mes}`).toBe(m.saidas);
      }
    });
});

describe("De onde veio o dinheiro: cada barra abre as entradas e soma o valor", () => {
  for (const fonte of ["faturas", "recebimentos"] as const)
    it(`tipo, conta, profissional, procedimento e "Outros" (${fonte})`, () => {
      const fo = foto(fonte);
      const v = calcularVisao({ hoje: HOJE, centro: "clinica", foto: fo, painel, abertas: [], fixasMensal: 0 });
      const o = v.origem!;
      const p = { hoje: HOJE, centro: "clinica" as const, foto: fo, painel: [], abertas: [], mes: "2026-12" };
      const conferir = (grupo: string, itens: { nome: string; total: number }[], max: number) => {
        expect(itens.length, grupo).toBeGreaterThan(0);
        for (const i of itens.slice(0, max)) {
          const d = montarDetalhe({ ...p, tipo: "origem", chave: `${grupo}|${i.nome}` });
          expect(d.semLista).toBe(false);
          expect(d.total, `${grupo} ${i.nome}`).toBe(i.total);
        }
        if (itens.length > max) {
          const resto = Math.round(itens.slice(max).reduce((s, i) => s + i.total, 0) * 100) / 100;
          expect(montarDetalhe({ ...p, tipo: "origem", chave: `${grupo}|*outros*` }).total, `${grupo} outros`).toBe(resto);
        }
      };
      conferir("tipo", o.porTipo, 8);
      if (fonte === "recebimentos") conferir("conta", o.porConta, 8);
      conferir("profissional", o.porProfissional!, 8);
      conferir("procedimento", o.porProcedimento!, 10);
      expect(o.porProfissional!.length).toBeGreaterThan(8);
      // A quantidade vendida da lista bate com a da barra.
      const c = montarDetalhe({ ...p, tipo: "origem", chave: `procedimento|${o.porProcedimento![0]!.nome}` });
      expect(c.linhas.reduce((s, l) => s + Number(/^\d+/.exec(l.extra ?? "")?.[0]), 0)).toBe(o.porProcedimento![0]!.quantidade);
    });

  it("foto antiga: procedimento e profissional avisam (sem quebrar); faturas viram a lista do profissional", () => {
    const rec = foto("recebimentos", true);
    const p = { hoje: HOJE, centro: "clinica" as const, foto: rec, painel: [], abertas: [], mes: "2026-12" };
    expect(montarDetalhe({ ...p, tipo: "origem", chave: "procedimento|Consulta" })).toMatchObject({ semLista: true, total: 0 });
    expect(montarDetalhe({ ...p, tipo: "origem", chave: "profissional|Dra. A" })).toMatchObject({ semLista: true, total: 0 });
    // Com as entradas já sendo as faturas, o profissional sai delas (mesmo total da barra).
    const fat = foto("faturas", true);
    const v = calcularVisao({ hoje: HOJE, centro: "clinica", foto: fat, painel: [], abertas: [], fixasMensal: 0 });
    const a = v.origem!.porProfissional!.find((x) => x.nome === "Dra. A")!;
    expect(montarDetalhe({ ...p, foto: fat, tipo: "origem", chave: "profissional|Dra. A" })).toMatchObject({ semLista: false, total: a.total });
    // Sócia não tem entradas; chave sem grupo não quebra.
    expect(montarDetalhe({ ...p, centro: "socia", tipo: "origem", chave: "tipo|Consultas" }).total).toBe(0);
    expect(montarDetalhe({ ...p, tipo: "origem", chave: "inventado" }).linhas).toEqual([]);
  });
});

describe("previsão de caixa: o menu do dia e da semana soma a linha da tabela", () => {
  const hoje = "2026-12-14";
  const itens = [
    { dia: "2026-12-01", tipo: "contas" as const, valor: 300.1, id: "c1", nome: "Luz", contaId: "1" }, // vencida: conta hoje
    { dia: "2026-12-16", tipo: "medx" as const, valor: 400, quantidade: 2, id: "medx-2026-12-16" }, // bate com as parcelas da foto
    { dia: "2026-12-18", tipo: "medx" as const, valor: 1500, quantidade: 3, id: "medx-2026-12-18" }, // não bate: total do dia
    { dia: "2026-12-15", tipo: "fixas" as const, valor: 1500, id: "f1", nome: "Aluguel" },
    { dia: "2026-12-19", tipo: "consultas" as const, valor: 1050.5, id: "ag1", nome: "Ana" },
    { dia: "2027-01-20", tipo: "contas" as const, valor: 77, id: "c2", nome: "Água", contaId: "2" },
    { dia: "2027-05-01", tipo: "contas" as const, valor: 999, id: "c3", nome: "Fora", contaId: "3" }, // fora do horizonte
  ];
  const parcelas = foto("faturas").parcelasAbertas;
  it("cada semana: subtotais = colunas da tabela e saldo no fim = linha", () => {
    const serie = montarSerie(hoje, 60, 1000, itens).serie;
    for (let i = 0; i < serie.length; i += 7) {
      const s = serie.slice(i, i + 7);
      const d = montarDetalheCaixa({ hoje, dias: 60, saldoInicial: 1000, itens, parcelas, de: s[0]!.dia, ate: s[s.length - 1]!.dia });
      for (const k of ["medx", "consultas", "contas", "fixas"] as const) expect(d.totais[k], `${s[0]!.dia} ${k}`).toBe(Math.round(s.reduce((a, x) => a + x[k], 0) * 100) / 100);
      expect(d.saldoFim).toBe(s[s.length - 1]!.saldo);
    }
    const sem1 = montarDetalheCaixa({ hoje, dias: 60, saldoInicial: 1000, itens, parcelas, de: hoje, ate: "2026-12-20" });
    expect(sem1.grupos.contas[0]).toMatchObject({ data: hoje, vencimento: "2026-12-01", contaId: "1" });
    // 16/12: as duas parcelas da foto somam o total do MedX → aparecem uma a uma.
    expect(sem1.grupos.medx.filter((l) => l.data === "2026-12-16").map((l) => l.nome)).toEqual(["Caio", "Dora"]);
    // 18/12: a foto não tem as parcelas → uma linha com o total do dia.
    expect(sem1.grupos.medx.find((l) => l.data === "2026-12-18")).toMatchObject({ nome: "Parcelas a receber no MedX", valor: 1500 });
    expect(sem1.saldoAntes).toBe(1000);
  });
  it("30 e 60 dias: entradas, saídas e saldo = os quadrados", () => {
    const r = montarSerie(hoje, 60, 1000, itens);
    const d30 = montarDetalheCaixa({ hoje, dias: 60, saldoInicial: 1000, itens, parcelas, de: hoje, ate: r.serie[29]!.dia });
    expect([d30.entradas, d30.saidas, d30.saldoFim]).toEqual([r.em30.entradas, r.em30.saidas, r.em30.saldoFinal]);
    const d60 = montarDetalheCaixa({ hoje, dias: 60, saldoInicial: 1000, itens, parcelas, de: hoje, ate: "2027-12-31" });
    expect([d60.entradas, d60.saidas, d60.saldoFim]).toEqual([r.em60.entradas, r.em60.saidas, r.em60.saldoFinal]);
    // Um dia só (a curva da Visão geral e o menor saldo): os números do dia.
    const dia = r.serie.find((x) => x.dia === r.menorSaldo.dia)!;
    const d1 = montarDetalheCaixa({ hoje, dias: 60, saldoInicial: 1000, itens, parcelas, de: dia.dia, ate: dia.dia });
    expect([d1.entradas, d1.saidas, d1.saldoFim]).toEqual([dia.entradas, dia.saidas, dia.saldo]);
  });
  it("foto antiga sem as parcelas: avisa e mostra o total do dia (o total continua batendo)", () => {
    const d = montarDetalheCaixa({ hoje, dias: 60, saldoInicial: 0, itens, parcelas: undefined, de: hoje, ate: "2026-12-20" });
    expect(d.semLista).toBe(true);
    expect(d.totais.medx).toBe(1900);
    expect(d.grupos.medx.every((l) => l.nome === "Parcelas a receber no MedX")).toBe(true);
  });
  it("a foto guarda as parcelas até 60 dias, mas o cartão soma só 30", () => {
    const f = foto("faturas");
    expect(f.parcelasAbertas!.map((p) => p.vencimento)).toContain("2027-01-30");
    expect(f.parcelasAbertas!.map((p) => p.vencimento)).not.toContain("2027-03-20");
    expect(f.aReceber!.aVencer30).toBe(400);
    expect(montarDetalhe({ hoje: HOJE, centro: "clinica", foto: f, painel: [], abertas: [], mes: "2026-12", tipo: "parcelas", chave: "avencer" }).total).toBe(400);
  });
});

describe("A receber › Há quanto tempo está vencido: a faixa abre as parcelas dela", () => {
  it("cada faixa soma o valor da barra, pela idade de cada parcela", () => {
    const f = foto("faturas");
    f.parcelasAbertas = agregarAReceber(
      [
        lanc({ id: 41, vencimento: "2026-12-13", saldo: 10.1, paciente: { id: 1, nome: "Caio" } }), // 1 dia
        lanc({ id: 42, vencimento: "2026-11-14", saldo: 20, paciente: { id: 1, nome: "Caio" } }), // 30 dias
        lanc({ id: 43, vencimento: "2026-11-13", saldo: 30.3, paciente: { id: 1, nome: "Caio" } }), // 31 dias
        lanc({ id: 44, vencimento: "2026-09-15", saldo: 40, paciente: { id: 2, nome: "Dora" } }), // 90 dias
        lanc({ id: 45, vencimento: "2026-09-14", saldo: 50, paciente: { id: 2, nome: "Dora" } }), // 91 dias
        lanc({ id: 46, vencimento: "2026-03-01", saldo: 60, paciente: { id: 3, nome: "Eva" } }),
      ],
      HOJE,
    ).parcelas;
    const ar = agregarAReceber(
      f.parcelasAbertas.map((p) => lanc({ id: p.id, vencimento: p.vencimento, saldo: p.valor, paciente: { id: Number(p.chave.slice(1)), nome: p.paciente } })),
      HOJE,
    );
    const p = { hoje: HOJE, centro: "clinica" as const, foto: f, painel: [], abertas: [], mes: "2026-12" };
    ar.faixas.forEach((fx, i) => {
      const d = montarDetalhe({ ...p, tipo: "parcelas", chave: `faixa${i + 1}` });
      expect(d.total, fx.faixa).toBe(fx.valor);
      expect(new Set(d.linhas.map((l) => l.nome)).size, fx.faixa).toBe(fx.pacientes);
    });
    expect(montarDetalhe({ ...p, tipo: "parcelas", chave: "faixa1" }).linhas.map((l) => l.dias)).toEqual([30, 1]);
    // A soma das faixas é o total vencido.
    expect(Math.round([1, 2, 3, 4].reduce((s, i) => s + montarDetalhe({ ...p, tipo: "parcelas", chave: `faixa${i}` }).total, 0) * 100) / 100).toBe(ar.totalVencido);
    // Foto antiga sem a lista: avisa (a tela esconde o rodapé em vez de mostrar R$ 0,00).
    const antiga = { ...f, parcelasAbertas: undefined };
    expect(montarDetalhe({ ...p, foto: antiga, tipo: "parcelas", chave: "faixa2" })).toMatchObject({ semLista: true, total: 0 });
  });
});

describe("calendário de Contas a pagar: as contas do dia", () => {
  it("só as abertas que vencem no dia", () => {
    expect(contaVenceNoDia({ status: "a_pagar", vencimento: "2026-12-20" }, "2026-12-20")).toBe(true);
    expect(contaVenceNoDia({ status: "aprovada", vencimento: "2026-12-20" }, "2026-12-20")).toBe(true);
    expect(contaVenceNoDia({ status: "paga", vencimento: "2026-12-20" }, "2026-12-20")).toBe(false);
    expect(contaVenceNoDia({ status: "duplicada", vencimento: "2026-12-20" }, "2026-12-20")).toBe(false);
    expect(contaVenceNoDia({ status: "a_pagar", vencimento: "2026-12-21" }, "2026-12-20")).toBe(false);
  });
});
