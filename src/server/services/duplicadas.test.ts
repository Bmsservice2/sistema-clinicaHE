import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";

const { acharDuplicada, fornecedorParecido, normalizarNumero, planejarDuplicadas } = await import("./financeiro.js");
const { compararComMedx, marcarDesatualizada, somaPorVencimento } = await import("./visaoFinanceira.js");

type C = Parameters<typeof acharDuplicada>[0];
const conta = (id: string, x: Partial<C>): C => ({ id, fornecedor: "Fornecedor", valor: null, vencimento: null, linhaDigitavel: null, pixCopiaECola: null, numeroDocumento: null, parcela: null, tipoDocumento: null, ...x });

// As 5 faturas da Light de 29/12 (uma por instalação, mesmo vencimento, valores diferentes).
const light = [
  conta("L52", { fornecedor: "Light", valor: 174.72, vencimento: "2027-01-11", numeroDocumento: "662005716752", tipoDocumento: "fatura" }),
  conta("L53", { fornecedor: "Light", valor: 169.32, vencimento: "2027-01-11", numeroDocumento: "662005716753", tipoDocumento: "fatura" }),
  conta("L54", { fornecedor: "Light", valor: 440.13, vencimento: "2027-01-11", numeroDocumento: "662005716754", tipoDocumento: "fatura" }),
  conta("L55", { fornecedor: "Light", valor: 282.64, vencimento: "2027-01-11", numeroDocumento: "662005716755", tipoDocumento: "fatura" }),
  conta("L56", { fornecedor: "Light", valor: 505.61, vencimento: "2027-01-11", numeroDocumento: "662005716756", tipoDocumento: "fatura" }),
];

describe("duplicadas: casos dos dados reais (29/12)", () => {
  it("as 5 faturas diferentes da Light não casam entre si", () => {
    for (const l of light) expect(acharDuplicada(l, light)).toBeNull();
  });
  it("duas faturas da Light de mesmo valor e vencimento, mas números diferentes, não casam", () => {
    const a = conta("a", { fornecedor: "Light", valor: 200, vencimento: "2027-01-11", numeroDocumento: "662005716757" });
    const b = conta("b", { fornecedor: "Light", valor: 200, vencimento: "2027-01-11", numeroDocumento: "662005716758" });
    expect(acharDuplicada(b, [a])).toBeNull();
  });
  it("o Fwd da Light enviado pela própria clínica casa com a original", () => {
    const fwd = conta("fwd", { fornecedor: "Light", valor: 440.13, vencimento: "2027-01-11", numeroDocumento: "662005716754" });
    expect(acharDuplicada(fwd, light)).toEqual({ id: "L54", criterio: "numero_valor" });
  });
  it("Tecnoponto Tecnologia × Tecnoponto com a mesma nota casa", () => {
    const a = conta("a", { fornecedor: "Tecnoponto Tecnologia", valor: 104.32, vencimento: "2026-12-15", numeroDocumento: "230120" });
    const b = conta("b", { fornecedor: "Tecnoponto", valor: 104.32, vencimento: "2026-12-15", numeroDocumento: "230120", parcela: "1/1" });
    expect(acharDuplicada(b, [a])).toEqual({ id: "a", criterio: "numero_valor" });
  });
  it('"457594" × "0457594" casa (zeros à esquerda)', () => {
    const a = conta("a", { fornecedor: "SND Distribuição", valor: 103.06, vencimento: "2026-12-04", numeroDocumento: "457594" });
    const b = conta("b", { fornecedor: "SND Distribuição", valor: 103.06, vencimento: "2026-12-05", numeroDocumento: "0457594" });
    expect(acharDuplicada(b, [a])).toEqual({ id: "a", criterio: "numero_valor" });
    expect(normalizarNumero("NF 0457594")).toBe("457594");
    expect(normalizarNumero("00000053981")).toBe("53981");
  });
  it("mesma nota com valor diferente não casa", () => {
    const a = conta("a", { fornecedor: "Tecnoponto", valor: 104.32, vencimento: "2026-12-15", numeroDocumento: "230120" });
    const b = conta("b", { fornecedor: "Tecnoponto", valor: 98, vencimento: "2027-01-15", numeroDocumento: "230120" });
    expect(acharDuplicada(b, [a])).toBeNull();
  });
  it("linha digitável idêntica basta", () => {
    const a = conta("a", { fornecedor: "Realess Cobranças Empresariais (R.M Cobranças Empresariais Ltda)", valor: 461.11, linhaDigitavel: "260007464400000000000000297229" });
    const b = conta("b", { fornecedor: "Outro nome", valor: 461.11, linhaDigitavel: "2600074644.00000000000000 297229" });
    expect(acharDuplicada(b, [a])).toEqual({ id: "a", criterio: "linha" });
  });
  it("Provedor da Barra (nº 00000053981) × Provedor do Brasil (Raro Fibra) (nº 53981): número, valor e vencimento iguais", () => {
    const a = conta("a", { fornecedor: "Provedor do Brasil (Raro Fibra)", valor: 110.88, vencimento: "2026-12-01", numeroDocumento: "53981" });
    const b = conta("b", { fornecedor: "Provedor da Barra", valor: 110.88, vencimento: "2026-12-01", numeroDocumento: "00000053981" });
    expect(acharDuplicada(b, [a])).toEqual({ id: "a", criterio: "numero_valor" });
    const raro = conta("c", { fornecedor: "Raro Fibra", valor: 110.88, vencimento: "2026-12-01" });
    expect(acharDuplicada(raro, [a])).toEqual({ id: "a", criterio: "valor_vencimento" });
  });
  it("nota fiscal sem boleto, Pix e vencimento casa com o boleto do mesmo fornecedor e valor", () => {
    const boleto = conta("boleto", { fornecedor: "SND Distribuição de Produtos", valor: 103.06, vencimento: "2027-01-04", numeroDocumento: "473961", linhaDigitavel: "1" });
    const nota = conta("nota", { fornecedor: "SND Distribuição de Produtos de Informática S/A", valor: 103.06, numeroDocumento: "99", tipoDocumento: "nota_fiscal" });
    expect(acharDuplicada(nota, [boleto])).toEqual({ id: "boleto", criterio: "nota_fiscal" });
    // Nota de outro fornecedor ou de outro valor não casa.
    expect(acharDuplicada({ ...nota, valor: 50 }, [boleto])).toBeNull();
    expect(acharDuplicada({ ...nota, fornecedor: "Tecnoponto" }, [boleto])).toBeNull();
  });
});

describe("fornecedor parecido: sem casar só pela palavra do ramo", () => {
  it("nomes do mesmo fornecedor", () => {
    expect(fornecedorParecido("Tecnoponto", "Tecnoponto Tecnologia")).toBe(true);
    expect(fornecedorParecido("Raro Fibra", "Provedor do Brasil (Raro Fibra)")).toBe(true);
    expect(fornecedorParecido("Vivo (Telefônica Brasil)", "Telefônica")).toBe(true);
    expect(fornecedorParecido("R.M Cobranças Empresariais Ltda", "Realess Cobranças Empresariais (R.M Cobranças Empresariais Ltda)")).toBe(true);
  });
  it("palavra de ramo igual não basta", () => {
    expect(fornecedorParecido("Provedor da Barra", "Provedor do Brasil")).toBe(false);
    expect(fornecedorParecido("Aluguel – Imobiliária X", "Aluguel – Imobiliária Y")).toBe(false);
    expect(fornecedorParecido("Distribuidora Alfa", "Distribuidora Beta")).toBe(false);
  });
});

describe("reconferir duplicadas (plano)", () => {
  type R = Parameters<typeof planejarDuplicadas>[0][number];
  const r = (id: string, status: string, criadaEm: string, x: Partial<R>): R => ({ ...conta(id, x), status, criadaEm, ...x });
  it("marca a 2ª a pagar da mesma nota, devolve a falsa, não mexe em paga e respeita 'não é duplicada'", () => {
    const { mudancas } = planejarDuplicadas([
      r("t1", "a_pagar", "2026-12-10", { fornecedor: "Tecnoponto Tecnologia", valor: 104.32, vencimento: "2026-12-15", numeroDocumento: "230120" }),
      r("t2", "a_pagar", "2026-12-11", { fornecedor: "Tecnoponto", valor: 104.32, vencimento: "2026-12-15", numeroDocumento: "230120" }),
      r("t3", "duplicada", "2026-12-12", { fornecedor: "Tecnoponto", valor: 104.32, vencimento: "2026-12-15", numeroDocumento: "230120", duplicadaDe: "t1" }),
      // Duplicada antiga pela 1ª palavra ("Provedor"): outro fornecedor, volta para a fila.
      r("p1", "a_pagar", "2026-12-01", { fornecedor: "Provedor do Brasil", valor: 80, vencimento: "2026-12-20" }),
      r("p2", "duplicada", "2026-12-02", { fornecedor: "Provedor da Barra", valor: 80, vencimento: "2026-12-20", duplicadaDe: "p1" }),
      // Paga é a original preferida e nunca muda.
      r("v1", "a_pagar", "2026-12-01", { fornecedor: "Vivo", valor: 134.41, vencimento: "2026-12-25", numeroDocumento: "0464861961" }),
      r("v2", "paga", "2026-12-03", { fornecedor: "Vivo (Telefônica Brasil)", valor: 134.41, vencimento: "2026-12-25", numeroDocumento: "464861961" }),
      // A equipe já disse que não é duplicada: não marca de novo.
      r("n1", "a_pagar", "2026-12-01", { fornecedor: "Adobe", valor: 50, vencimento: "2026-12-28" }),
      r("n2", "a_pagar", "2026-12-02", { fornecedor: "Adobe", valor: 50, vencimento: "2026-12-28", naoDuplicadaDe: ["n1"] }),
      ...light.map((l, i) => r(l.id, "a_pagar", `2026-12-2${i}`, l)),
    ]);
    const por = Object.fromEntries(mudancas.map((m) => [m.id, m]));
    expect(por.t2).toMatchObject({ acao: "marcar", duplicadaDe: "t1", criterio: "numero_valor" });
    expect(por.t3).toMatchObject({ acao: "criterio", duplicadaDe: "t1" });
    expect(por.p2).toMatchObject({ acao: "devolver" });
    expect(por.v1).toMatchObject({ acao: "marcar", duplicadaDe: "v2" });
    expect(por.v2).toBeUndefined();
    expect(por.n2).toBeUndefined();
    for (const l of light) expect(por[l.id]).toBeUndefined();
  });
});

describe("conferência do a receber com o MedX", () => {
  it("bate quando os totais do MedX são iguais (até R$ 1,00 de arredondamento)", () => {
    const c = compararComMedx({ vencido: 1000.4, vencidoQtd: 3, aVencer30: 500, aVencer30Qtd: 2 }, { vencido: -1000, vencidoQtd: 3, aVencer30: 500, aVencer30Qtd: 2 });
    expect(c.situacao).toBe("ok");
  });
  it("aponta a diferença e o item", () => {
    const c = compararComMedx({ vencido: 1000, vencidoQtd: 3, aVencer30: 500, aVencer30Qtd: 2 }, { vencido: 1800, vencidoQtd: 4, aVencer30: 500, aVencer30Qtd: 2 });
    expect(c.situacao).toBe("divergente");
    expect(c.itens.find((i) => i.chave === "vencido")).toMatchObject({ diferenca: -800, ok: false });
  });
  it("sem resposta do MedX fica incompleta", () => {
    expect(compararComMedx({ vencido: 0, vencidoQtd: 0, aVencer30: 0, aVencer30Qtd: 0 }, { vencido: null, vencidoQtd: null, aVencer30: 0, aVencer30Qtd: 0 }).situacao).toBe("incompleta");
  });
  // 30/12: entradas e despesas pagas do mês também conferidas com o resumo do MedX.
  const base = { vencido: 1000, vencidoQtd: 3, aVencer30: 500, aVencer30Qtd: 2 };
  it("entradas e despesas do mês: bate (despesa negativa no MedX e R$ 0,80 de arredondamento)", () => {
    const c = compararComMedx({ ...base, entradas: 12000.8, entradasQtd: 30, despesas: 4500, despesasQtd: 4 }, { ...base, entradas: 12000, entradasQtd: 30, despesas: -4500, despesasQtd: 4 });
    expect(c.situacao).toBe("ok");
    expect(c.itens).toHaveLength(8);
    expect(c.itens.filter((i) => i.grupo === "visao").map((i) => i.chave)).toEqual(["entradas", "entradasQtd", "despesas", "despesasQtd"]);
    expect(c.itens.filter((i) => i.grupo === "aReceber")).toHaveLength(4);
  });
  it("despesa a mais no MedX: divergente no item de despesas, o resto bate", () => {
    const c = compararComMedx({ ...base, entradas: 100, entradasQtd: 1, despesas: 300, despesasQtd: 3 }, { ...base, entradas: 100, entradasQtd: 1, despesas: 450, despesasQtd: 4 });
    expect(c.situacao).toBe("divergente");
    expect(c.itens.find((i) => i.chave === "despesas")).toMatchObject({ painel: 300, medx: 450, diferenca: -150, ok: false });
    expect(c.itens.find((i) => i.chave === "despesasQtd")).toMatchObject({ diferenca: -1, ok: false });
    expect(c.itens.find((i) => i.chave === "entradas")?.ok).toBe(true);
  });
  it("entradas pelo faturado: o item de entradas não entra (o resumo não traz faturas)", () => {
    const c = compararComMedx({ ...base, despesas: 10, despesasQtd: 1 }, { ...base, entradas: 999, entradasQtd: 9, despesas: 10, despesasQtd: 1 });
    expect(c.itens.some((i) => i.chave.startsWith("entradas"))).toBe(false);
    expect(c.situacao).toBe("ok");
  });
  it("foto sem os dados do painel (null): incompleta, nunca 'bate'", () => {
    const c = compararComMedx({ vencido: null, vencidoQtd: null, aVencer30: null, aVencer30Qtd: null, despesas: 10, despesasQtd: 1 }, { ...base, despesas: 10, despesasQtd: 1 });
    expect(c.situacao).toBe("incompleta");
    expect(c.itens.find((i) => i.chave === "vencido")).toMatchObject({ painel: null, ok: null });
  });
  it("soma por vencimento: só o período, sem repetir o mesmo lançamento", () => {
    const l = (id: number, vencimento: string, valorPago: number, valorOriginal = valorPago) => ({ id, vencimento, valorPago, valorOriginal, saldo: 0 });
    const r = somaPorVencimento([l(1, "2026-12-01", 100), l(1, "2026-12-01", 100), l(2, "2026-12-30T00:00:00", -50), l(3, "2026-11-30", 999), l(4, "2026-12-31", 999), l(5, "2026-12-10", 0, 70)], "2026-12-01", "2026-12-30", (x) => x.valorPago || x.valorOriginal);
    expect(r).toEqual({ valor: 220, qtd: 3 });
  });
  it("conferência de outra foto (a última falhou) fica desatualizada; a da foto atual não", () => {
    const c = { ...compararComMedx(base, base), fotoEm: "2026-12-30T10:00:00.000Z" };
    expect(marcarDesatualizada(c, "2026-12-30T13:00:00.000Z")?.desatualizada).toBe(true);
    expect(marcarDesatualizada(c, null)?.desatualizada).toBe(true);
    expect(marcarDesatualizada({ ...c, fotoEm: undefined }, "2026-12-30T10:00:00.000Z")?.desatualizada).toBe(true);
    expect(marcarDesatualizada(c, "2026-12-30T10:00:00.000Z")?.desatualizada).toBe(false);
    // Conferência gravada antes dos grupos: os itens vão para o A receber.
    const antiga = { ...c, itens: c.itens.map(({ grupo: _g, ...i }) => i) } as unknown as typeof c;
    expect(marcarDesatualizada(antiga, c.fotoEm)?.itens.every((i) => i.grupo === "aReceber")).toBe(true);
  });
});

// Juiz, 29/12: a fatura do mês seguinte de valor fixo não pode sumir como "duplicada".
describe("duplicadas: mês seguinte e nota fiscal antiga", () => {
  const hoje = new Date();
  const iso = (dias: number) => new Date(hoje.getTime() + dias * 86400_000).toISOString().slice(0, 10);
  it("mesmo número e valor, vencimento no mês seguinte: não casa", () => {
    const dez = conta("dez", { fornecedor: "Vivo", valor: 134.41, vencimento: "2026-12-25", numeroDocumento: "0464861961", status: "paga" });
    const jan = conta("jan", { fornecedor: "Vivo", valor: 134.41, vencimento: "2027-01-25", numeroDocumento: "0464861961" });
    expect(acharDuplicada(jan, [dez])).toBeNull();
  });
  it("mesmo número e valor, vencimento a poucos dias: casa", () => {
    const a = conta("a", { fornecedor: "Vivo", valor: 134.41, vencimento: "2026-12-25", numeroDocumento: "0464861961" });
    const b = conta("b", { fornecedor: "Vivo", valor: 134.41, vencimento: "2026-12-27", numeroDocumento: "464861961" });
    expect(acharDuplicada(b, [a])).toEqual({ id: "a", criterio: "numero_valor" });
  });
  it("nota fiscal sem boleto não casa com o boleto já pago", () => {
    const pago = conta("pago", { fornecedor: "SND Distribuição", valor: 103.06, vencimento: iso(-5), linhaDigitavel: "23790000000000000000000000000000000000000000000", status: "paga" });
    const nota = conta("nota", { fornecedor: "SND Distribuição", valor: 103.06, numeroDocumento: "999", tipoDocumento: "nota_fiscal" });
    expect(acharDuplicada(nota, [pago])).toBeNull();
  });
  it("nota fiscal sem boleto não casa com boleto em aberto de vencimento distante (meses atrás)", () => {
    const velho = conta("velho", { fornecedor: "SND Distribuição", valor: 103.06, vencimento: iso(-120), linhaDigitavel: "23790000000000000000000000000000000000000000001", status: "a_pagar" });
    const nota = conta("nota", { fornecedor: "SND Distribuição", valor: 103.06, numeroDocumento: "999", tipoDocumento: "nota_fiscal" });
    expect(acharDuplicada(nota, [velho])).toBeNull();
  });
  it("nota fiscal sem boleto casa com o boleto em aberto desta cobrança", () => {
    const boleto = conta("boleto", { fornecedor: "SND Distribuição", valor: 103.06, vencimento: iso(6), linhaDigitavel: "23790000000000000000000000000000000000000000002", status: "a_pagar" });
    const nota = conta("nota", { fornecedor: "SND Distribuição de Produtos de Informática S/A", valor: 103.06, numeroDocumento: "473961", tipoDocumento: "nota_fiscal" });
    expect(acharDuplicada(nota, [boleto])).toEqual({ id: "boleto", criterio: "nota_fiscal" });
  });
});
