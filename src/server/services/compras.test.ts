import { describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { pedidoItens, pedidosCompra, type Usuario } from "../db/schema.js";
import { mudarStatus, receber } from "./compras.js";

/**
 * Pedido de compra com o perfil da enfermagem (podeAprovar = false, HE-01/02/04): ela monta e manda para
 * aprovação, marca o envio, registra a entrega e cancela o que ainda não foi aprovado. Aprovar, devolver e
 * cancelar depois de aprovado são da direção.
 * Banco simulado em memória: cada select devolve as linhas da tabela; update e insert ficam anotados.
 */
function bancoSimulado(status: string) {
  const pedido = { id: "p1", numero: 7, status, fornecedorId: "f1", receita: null };
  const itens = [{ id: "i1", pedidoId: "p1", itemId: 10, quantidade: "2", recebido: "0", controlado: false }];
  const updates: { tabela: unknown; set: Record<string, unknown> }[] = [];
  const linhas = (t: unknown) => (t === pedidosCompra ? [pedido] : t === pedidoItens ? itens : []);
  const db = {
    select: () => ({ from: (t: unknown) => ({ where: async () => linhas(t) }) }),
    update: (t: unknown) => ({
      set: (set: Record<string, unknown>) => ({
        where: async () => {
          updates.push({ tabela: t, set });
          if (t === pedidoItens && "recebido" in set) itens[0]!.recebido = String(set.recebido);
        },
      }),
    }),
    insert: () => ({ values: async () => undefined }),
  } as unknown as Db;
  const statusGravado = () => updates.filter((u) => u.tabela === pedidosCompra).at(-1)?.set.status;
  return { db, statusGravado };
}

const enfermeira = { id: "u-enf", perfil: "enfermagem" } as Usuario;
const semAprovar = { podeAprovar: false };

describe("pedido de compra · enfermagem", () => {
  it("manda o rascunho para aprovação", async () => {
    const b = bancoSimulado("rascunho");
    await mudarStatus(b.db, enfermeira, "p1", "pedir_aprovacao", semAprovar);
    expect(b.statusGravado()).toBe("aguarda_aprovacao");
  });
  it("marca o pedido aprovado como enviado", async () => {
    const b = bancoSimulado("aprovado");
    await mudarStatus(b.db, enfermeira, "p1", "enviado", { ...semAprovar, como: "whatsapp" });
    expect(b.statusGravado()).toBe("enviado");
  });
  it("registra a entrega", async () => {
    const b = bancoSimulado("enviado");
    expect(await receber(b.db, enfermeira, "p1", [{ itemId: 10, quantidade: 2 }])).toEqual({ completo: true, ocorrencias: [] });
    expect(b.statusGravado()).toBe("entregue");
  });
  it("cancela o que ainda não foi aprovado", async () => {
    for (const st of ["rascunho", "aguarda_aprovacao"]) {
      const b = bancoSimulado(st);
      await mudarStatus(b.db, enfermeira, "p1", "cancelar", { ...semAprovar, motivo: "teste" });
      expect(b.statusGravado()).toBe("cancelado");
    }
  });
  it("não aprova, não devolve e não cancela depois de aprovado", async () => {
    await expect(mudarStatus(bancoSimulado("aguarda_aprovacao").db, enfermeira, "p1", "aprovar", semAprovar)).rejects.toMatchObject({ status: 403 });
    await expect(mudarStatus(bancoSimulado("aguarda_aprovacao").db, enfermeira, "p1", "devolver", semAprovar)).rejects.toMatchObject({ status: 403 });
    for (const st of ["aprovado", "enviado", "parcial"]) {
      await expect(mudarStatus(bancoSimulado(st).db, enfermeira, "p1", "cancelar", semAprovar)).rejects.toMatchObject({ status: 403 });
    }
  });
});
