import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { montarFila, situacaoNaAgenda } = await import("./inicio.js");
const { inicioDoDia, diaNaClinica } = await import("../lib/datas.js");

const agora = new Date("2026-12-03T14:30:00-03:00");
const min = (m: number) => new Date(agora.getTime() + m * 60_000);
const vazio = { conversas: [], cobrancas: [], reabordagens: [], confirmacoesAmanha: 0, excecoes: [] };
const conversa = (id: string, entradaHaMin: number, classificacao: string | null, extra = {}) => ({
  id,
  nome: `Paciente ${id}`,
  classificacao,
  fila: "recepcao",
  ultimaEntradaEm: min(-entradaHaMin),
  janelaAte: min(-entradaHaMin + 24 * 60),
  ultimoTexto: "Oi",
  rascunhoPronto: false,
  ...extra,
});

describe("fila do dia (S1)", () => {
  it("ordena por prazo e marca atrasados", () => {
    const f = montarFila(
      {
        ...vazio,
        conversas: [conversa("a", 5, "objecao"), conversa("b", 40, "agendamento")],
        cobrancas: [{ id: "s", nome: "Paulo", valor: "150.00", status: "aguardando", expiraEm: min(3) }],
      },
      agora,
      15,
    );
    expect(f.map((i) => i.id)).toEqual(["conversa:b", "sinal:s", "conversa:a"]);
    expect(f[0]).toMatchObject({ tipo: "agendar", atrasado: true });
    expect(f[2]).toMatchObject({ tipo: "objecao", atrasado: false, acao: { rotulo: "Abrir", destino: "/conversas?c=a" } });
  });

  it("caso clínico vai como 'encaminhada ao Dr. João' e mostra rascunho pronto", () => {
    const [i] = montarFila({ ...vazio, conversas: [conversa("c", 1, "caso_clinico", { rascunhoPronto: true })] }, agora, 15);
    expect(i!.tipo).toBe("clinico");
    expect(i!.detalhe).toContain("encaminhada ao Dr. João");
    expect(i!.detalhe).toContain("rascunho pronto");
  });

  it("avisa quando a janela de 24 h está fechando", () => {
    const [i] = montarFila({ ...vazio, conversas: [conversa("d", 23 * 60 + 30, null)] }, agora, 15);
    expect(i!.detalhe).toContain("janela de 24 h fecha às 15:00");
    expect(i!.atrasado).toBe(true);
    const [j] = montarFila({ ...vazio, conversas: [conversa("e", 10, null)] }, agora, 15);
    expect(j!.detalhe).not.toContain("janela");
  });

  it("avisa opt-out", () => {
    const [i] = montarFila({ ...vazio, conversas: [conversa("f", 1, null, { optOut: true })] }, agora, 15);
    expect(i!.detalhe).toContain("pediu para não receber mensagens");
  });

  it("sinal expirado vira item de reabordagem", () => {
    const [i] = montarFila({ ...vazio, cobrancas: [{ id: "x", nome: "Lia", valor: "200", status: "expirada", expiraEm: min(-60) }] }, agora, 15);
    expect(i!.acao).toEqual({ rotulo: "Reabordar", destino: "/reabordagem" });
    expect(i!.detalhe).toMatch(/R\$\s?200,00 expirou às 13:30/);
  });

  it("lote de confirmações vence às 17h e só aparece se houver pendência", () => {
    expect(montarFila(vazio, agora, 15)).toEqual([]);
    const [i] = montarFila({ ...vazio, confirmacoesAmanha: 8 }, agora, 15);
    expect(i!.prazo).toBe(new Date("2026-12-03T17:00:00-03:00").toISOString());
    expect(i!.detalhe).toBe("8 consultas ainda sem confirmação");
  });
});

describe("situação na agenda", () => {
  const base = { status: 1, confirmacao: null, tipoNome: null, sinal: null };
  it("sinal pago ou campo confirmação = confirmada", () => {
    expect(situacaoNaAgenda({ ...base, sinal: "paga" })).toBe("confirmada");
    expect(situacaoNaAgenda({ ...base, confirmacao: "Confirmado pelo painel" })).toBe("confirmada");
  });
  it("status do MedX tem precedência", () => {
    expect(situacaoNaAgenda({ ...base, status: 0, sinal: "paga" })).toBe("desmarcada");
    expect(situacaoNaAgenda({ ...base, status: 3 })).toBe("faltou");
    expect(situacaoNaAgenda({ ...base, status: 2 })).toBe("chegou");
  });
  it("Pix aberto = aguardando sinal; status 6 = 1ª consulta", () => {
    expect(situacaoNaAgenda({ ...base, sinal: "aguardando" })).toBe("aguardando_sinal");
    expect(situacaoNaAgenda({ ...base, status: 6 })).toBe("primeira");
    expect(situacaoNaAgenda(base)).toBe("agendada");
  });
});

describe("datas no fuso da clínica", () => {
  it("23h30 no Rio ainda é o mesmo dia", () => {
    const d = new Date("2026-12-03T23:30:00-03:00");
    expect(diaNaClinica(d)).toBe("2026-12-03");
    expect(inicioDoDia(d).toISOString()).toBe("2026-12-03T03:00:00.000Z");
    expect(inicioDoDia(d, 1).toISOString()).toBe("2026-12-04T03:00:00.000Z");
  });
});
