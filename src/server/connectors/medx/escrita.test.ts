import { describe, expect, it } from "vitest";
import { EscritaBloqueada, EscritaMedx } from "./escrita.js";

/** Trava da gravação no MedX: desligada bloqueia tudo, exceto a baixa de insumos liberada pela regra (28/12). */
describe("EscritaMedx: trava da gravação", () => {
  const nova = (modo: "desligado" | "somente_teste" | "liberado") =>
    new EscritaMedx({} as never, { agendamento: async () => ({ paciente: { id: 1 } }) } as never, modo, ["99"]);
  const conferir = (e: EscritaMedx, liberadoPorRegra: boolean) =>
    (e as unknown as { conferirModo: (p: object, pac?: number, l?: boolean) => Promise<void> }).conferirModo({}, 1, liberadoPorRegra);

  it("desligada bloqueia sem a regra", async () => {
    await expect(conferir(nova("desligado"), false)).rejects.toBeInstanceOf(EscritaBloqueada);
  });
  it("desligada deixa passar a baixa liberada pela regra", async () => {
    await expect(conferir(nova("desligado"), true)).resolves.toBeUndefined();
  });
  it("somente_teste continua barrando paciente real sem a regra", async () => {
    await expect(conferir(nova("somente_teste"), false)).rejects.toBeInstanceOf(EscritaBloqueada);
  });
  it("preparar só libera pela regra a área estoque/saidas", async () => {
    const e = nova("desligado");
    const vistos: boolean[] = [];
    (e as unknown as { conferirModo: (p: object, pac?: number, l?: boolean) => Promise<void> }).conferirModo = async (_p, _pac, l) => {
      vistos.push(!!l);
      throw new EscritaBloqueada("parou aqui");
    };
    const db = { insert: () => ({ values: async () => undefined }) };
    (e as unknown as { db: unknown }).db = db;
    const ator = { tipo: "sistema" } as never;
    await e.preparar({ area: "estoque/saidas", pedido: {}, pacienteId: 1, ator, liberadoPorRegra: true }).catch(() => {});
    await e.preparar({ area: "agenda/remarcar" as never, pedido: {}, pacienteId: 1, ator, liberadoPorRegra: true }).catch(() => {});
    expect(vistos).toEqual([true, false]);
  });
});
