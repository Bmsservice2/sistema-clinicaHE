import { describe, expect, it } from "vitest";
import { fraseDoLembrete, lerResposta, perfilDoAgendamento } from "./lembretes.js";
import { cruzarOrcamentos } from "./posvenda.js";
import { etapaDoContato, origemPelaMensagem } from "./primeiroContato.js";

describe("A1 · origem do primeiro contato", () => {
  it("anúncio clique para o WhatsApp vem do referral da Meta", () => {
    const o = origemPelaMensagem({ texto: "Oi, quero saber mais", referral: { source_type: "ad", source_id: "123", headline: "Emagrecimento com acompanhamento" } });
    expect(o?.origem).toBe("anuncio");
    expect(o?.detalhe).toMatchObject({ como: "referral", anuncio: "123", titulo: "Emagrecimento com acompanhamento" });
  });
  it("lê a origem do texto da 1ª mensagem", () => {
    expect(origemPelaMensagem({ texto: "Oi! Vi vocês no Instagram" })?.origem).toBe("instagram");
    expect(origemPelaMensagem({ texto: "Fui indicada pela Carla Souza" })?.detalhe).toMatchObject({ indicadoPor: "Carla Souza" });
    expect(origemPelaMensagem({ texto: "achei no google" })?.origem).toBe("google");
    expect(origemPelaMensagem({ texto: "Já sou paciente, queria meu retorno" })?.origem).toBe("paciente_da_casa");
  });
  it("sem pista, não chuta", () => {
    expect(origemPelaMensagem({ texto: "Quanto custa a consulta?" })).toBeNull();
    expect(origemPelaMensagem({ texto: null })).toBeNull();
  });
  it("etapa do funil", () => {
    const base = { sinal: null, veio: false, faltouOuDesmarcou: false, consultaFutura: false };
    expect(etapaDoContato(base)).toBe("conversou");
    expect(etapaDoContato({ ...base, sinal: "aguardando" })).toBe("pre_reserva");
    expect(etapaDoContato({ ...base, sinal: "paga" })).toBe("sinal_pago");
    expect(etapaDoContato({ ...base, sinal: "expirada", faltouOuDesmarcou: true })).toBe("perdeu");
    expect(etapaDoContato({ ...base, sinal: "paga", veio: true })).toBe("veio");
  });
});

describe("A3 · lembretes", () => {
  it("resposta ao lembrete", () => {
    expect(lerResposta("Sim")).toBe("confirmou");
    expect(lerResposta("sim, estarei aí")).toBe("confirmou");
    expect(lerResposta("Confirmado!")).toBe("confirmou");
    expect(lerResposta("👍")).toBe("confirmou");
    expect(lerResposta("Preciso remarcar")).toBe("remarcar");
    expect(lerResposta("sim, mas não vou conseguir nesse horário")).toBe("remarcar");
    expect(lerResposta("Qual o endereço mesmo?")).toBeNull();
  });
  it("perfil do agendamento", () => {
    expect(perfilDoAgendamento({ status: 6, tipoNome: null })).toBe("primeira");
    expect(perfilDoAgendamento({ status: 1, tipoNome: "1ª consulta" })).toBe("primeira");
    expect(perfilDoAgendamento({ status: 7, tipoNome: "Retorno" })).toBe("casa");
  });
  it("frase do lembrete cabe numa linha (regra da Meta)", () => {
    const com = fraseDoLembrete({ valor: 140, pix: "00020126PIX", expiraEm: new Date("2026-12-10T18:00:00Z") });
    expect(com).toMatch(/R\$\s140,00/);
    expect(com).toContain("00020126PIX");
    expect(com).not.toMatch(/\n/);
    expect(fraseDoLembrete({ valor: null, pix: null, expiraEm: null })).toMatch(/SIM/);
  });
});

describe("P4 · indicado × fechado", () => {
  const orc = (id: number, extra: object = {}) => ({ id, data: "2026-11-20T10:00:00-03:00", tipo: "Orçamento", status: "Aberto", valor: 3000, convertido: false, ...extra });
  it("fechado pela fatura que aponta para o orçamento ou pelo convertido", () => {
    const r = cruzarOrcamentos([
      orc(1),
      orc(2, { convertido: true }),
      orc(3, { status: "Cancelado" }),
      { id: 10, data: "2026-11-25T10:00:00-03:00", tipo: "Fatura", status: "Paga", valor: 2800, convertido: false, orcamentoOrigemId: 1 },
      orc(4),
    ]);
    const por = Object.fromEntries(r.map((x) => [x.orcamento.id, x]));
    expect(por[1]!.situacao).toBe("fechado");
    expect(por[1]!.fatura?.valor).toBe(2800);
    expect(por[2]!.situacao).toBe("fechado");
    expect(por[3]!.situacao).toBe("perdido");
    expect(por[4]!.situacao).toBe("indicado");
    expect(r).toHaveLength(4);
  });
});
