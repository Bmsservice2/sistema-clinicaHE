import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { aoVencer, avancar, dataDoPasso, primeiroNome } = await import("./reabordagem.js");
const { quantosParametros, renderizarTemplate, templatePronto } = await import("./templates.js");

const base = new Date("2026-12-03T15:40:00-03:00");

describe("cadência da reabordagem (S6)", () => {
  it("cada passo cai às 10h do dia, contado a partir do envio anterior", () => {
    expect(dataDoPasso(base, [2, 5, 15], 0).toISOString()).toBe(new Date("2026-12-05T10:00:00-03:00").toISOString());
    expect(dataDoPasso(base, [2, 5, 15], 2).toISOString()).toBe(new Date("2026-12-18T10:00:00-03:00").toISOString());
  });
  it("avança passo a passo e, no fim, espera a resposta", () => {
    const r = { passo: 0, totalPassos: 3, cadenciaDias: [2, 5, 15] };
    expect(avancar(r, base, 5)).toMatchObject({ passo: 1, status: "ativa" });
    expect(avancar(r, base, 5).proximoEnvioEm.toISOString()).toBe(new Date("2026-12-08T10:00:00-03:00").toISOString());
    const fim = avancar({ ...r, passo: 2 }, base, 5);
    expect(fim.passo).toBe(3);
    expect(fim.proximoEnvioEm.getTime() - base.getTime()).toBe(5 * 86400_000);
  });
  it("ao vencer: passo pronto para aprovar ou encerra sem resposta", () => {
    expect(aoVencer({ passo: 1, totalPassos: 3 })).toBe("aguarda_aprovacao");
    expect(aoVencer({ passo: 3, totalPassos: 3 })).toBe("encerrada");
  });
  it("primeiro nome limpo para o template", () => {
    expect(primeiroNome("  Ana Rita Souza")).toBe("Ana");
    expect(primeiroNome("Dra. Lúcia")).toBe("Dra");
    expect(primeiroNome(null)).toBe("");
  });
});

describe("modelos de mensagem", () => {
  it("preenche os parâmetros e mostra o que falta", () => {
    expect(renderizarTemplate("Oi, {{1}}! Sua consulta é {{2}}.", ["Ana"])).toBe("Oi, Ana! Sua consulta é [2].");
    expect(quantosParametros("Oi, {{1}}! {{ 2 }}")).toBe(2);
    expect(quantosParametros("Sem parâmetros")).toBe(0);
  });
  it("só envia com as duas aprovações (Meta e Dr. João)", () => {
    expect(templatePronto({ statusMeta: "APPROVED", aprovadoDrJoao: true })).toBe(true);
    expect(templatePronto({ statusMeta: "APPROVED", aprovadoDrJoao: false })).toBe(false);
    expect(templatePronto({ statusMeta: "PENDING", aprovadoDrJoao: true })).toBe(false);
  });
});
