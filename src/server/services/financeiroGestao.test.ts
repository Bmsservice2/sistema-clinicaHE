import { describe, expect, it } from "vitest";
import { categoriaDoSubgrupo, categoriaPorTexto } from "./categorias.js";
import { mesesDevidos, mesSeguinte, vencimentoNoMes } from "./contasFixas.js";
import { limitesDoMes, nomeArquivo } from "./fechamento.js";
import { maisUsados, sugerirCategorias } from "./medxFinanceiro.js";
import { diaDaChave, montarSerie } from "./previsaoCaixa.js";
import { diaDeEnviar } from "./resumoFinanceiro.js";

describe("categorias das despesas", () => {
  it("reconhece pelas palavras do fornecedor", () => {
    expect(categoriaPorTexto("ENEL DISTRIBUIÇÃO SÃO PAULO")).toBe("consumo");
    expect(categoriaPorTexto("Vivo Fibra")).toBe("consumo");
    expect(categoriaPorTexto("Imobiliária Lopes", "aluguel dezembro")).toBe("aluguel");
    expect(categoriaPorTexto("Escritório Contábil Silva")).toBe("servicos");
    expect(categoriaPorTexto("Receita Federal", "DARF IRPJ")).toBe("impostos");
    expect(categoriaPorTexto("Folha de pagamento")).toBe("pessoal");
    expect(categoriaPorTexto("Cristália Produtos Químicos Farmacêuticos")).toBe("insumos");
    expect(categoriaPorTexto("Fornecedor qualquer")).toBeNull();
  });
  it("'das' como palavra comum não vira imposto", () => {
    expect(categoriaPorTexto("Associação das Clínicas")).toBeNull();
    expect(categoriaPorTexto("DAS do Simples Nacional")).toBe("impostos");
  });
  it("sugere a categoria de um subgrupo do MedX pelo nome", () => {
    expect(categoriaDoSubgrupo("Despesas com Pessoal")).toBe("pessoal");
    expect(categoriaDoSubgrupo("Aluguel")).toBe("aluguel");
    expect(categoriaDoSubgrupo("Energia Elétrica")).toBe("consumo");
    expect(categoriaDoSubgrupo("Impostos e Taxas")).toBe("impostos");
  });
});

describe("contas fixas", () => {
  it("dia 31 vira o último dia de meses curtos", () => {
    expect(vencimentoNoMes("2027-02", 31)).toBe("2027-02-28");
    expect(vencimentoNoMes("2028-02", 30)).toBe("2028-02-29");
    expect(vencimentoNoMes("2026-12", 5)).toBe("2026-12-05");
    expect(mesSeguinte("2026-12")).toBe("2027-01");
  });
  it("gera o mês quando o vencimento entra na antecedência, incluindo o mês seguinte", () => {
    // Hoje 11/12, vence dia 20, antecedência 10: dezembro já entra; janeiro ainda não.
    expect(mesesDevidos("2026-12-11", 20, 10, "2026-12-01")).toEqual([{ competencia: "2026-12", vencimento: "2026-12-20" }]);
    // Vence dia 5 com 30 dias de antecedência: dezembro (cadastro anterior) e janeiro (05/01 está a 25 dias) entram.
    expect(mesesDevidos("2026-12-11", 5, 30, "2026-11-01").map((m) => m.competencia)).toEqual(["2026-12", "2027-01"]);
  });
  it("não cria conta de vencimento anterior ao cadastro da fixa", () => {
    expect(mesesDevidos("2026-12-11", 5, 10, "2026-12-11")).toEqual([]);
  });
});

describe("previsão de caixa", () => {
  it("lê a chave do dia em ISO ou dd/mm/aaaa", () => {
    expect(diaDaChave("2026-12-15T00:00:00")).toBe("2026-12-15");
    expect(diaDaChave("15/12/2026")).toBe("2026-12-15");
    expect(diaDaChave("dezembro")).toBeNull();
  });
  it("acumula o saldo dia a dia, joga vencidos para hoje e acha o menor saldo", () => {
    const r = montarSerie("2026-12-11", 5, 1000, [
      { dia: "2026-12-01", tipo: "contas", valor: 300 }, // vencida: conta hoje
      { dia: "2026-12-12", tipo: "medx", valor: 200 },
      { dia: "2026-12-13", tipo: "fixas", valor: 1500 },
      { dia: "2026-12-14", tipo: "consultas", valor: 1200 },
      { dia: "2027-02-01", tipo: "contas", valor: 999 }, // fora do horizonte
    ]);
    expect(r.serie.map((d) => d.saldo)).toEqual([700, 900, -600, 600, 600]);
    expect(r.menorSaldo).toEqual({ dia: "2026-12-13", saldo: -600 });
    expect(r.em30).toEqual({ entradas: 1400, saidas: 1800, saldoFinal: 600 });
  });
});

describe("MedX: sugestão de conta e subgrupo", () => {
  it("ordena pelos mais usados nas despesas pagas", () => {
    expect(maisUsados([3, 1, 3, null, 2, 3, 1])).toEqual([
      { id: 3, vezes: 3 },
      { id: 1, vezes: 2 },
      { id: 2, vezes: 1 },
    ]);
  });
  it("de-para inicial prefere o subgrupo já usado", () => {
    const s = sugerirCategorias(
      [
        { id: 10, nome: "Aluguel (antigo)" },
        { id: 11, nome: "Aluguel" },
        { id: 12, nome: "Salários" },
      ],
      [{ id: 11, vezes: 5 }],
    );
    expect(s).toEqual({ aluguel: 11, pessoal: 12 });
  });
});

describe("fechamento e resumo", () => {
  it("nome de arquivo seguro", () => {
    expect(nomeArquivo("Énel / Distribuição: SP", "pdf")).toBe("Enel-Distribuicao-SP.pdf");
    expect(nomeArquivo("***", "jpg")).toBe("documento.jpg");
  });
  it("limites do mês", () => {
    expect(limitesDoMes("2027-02")).toEqual({ ini: "2027-02-01", fim: "2027-02-28" });
    expect(() => limitesDoMes("2027-13")).toThrow();
  });
  it("resumo: diário só em dia útil, semanal na segunda", () => {
    const seg = new Date("2026-12-14T12:00:00-03:00");
    const sab = new Date("2026-12-12T12:00:00-03:00");
    const qua = new Date("2026-12-16T12:00:00-03:00");
    expect(diaDeEnviar("diario", seg)).toBe(true);
    expect(diaDeEnviar("diario", sab)).toBe(false);
    expect(diaDeEnviar("semanal", seg)).toBe(true);
    expect(diaDeEnviar("semanal", qua)).toBe(false);
    expect(diaDeEnviar("desligado", seg)).toBe(false);
  });
});
