import { describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { estoqueItens, fornecedores, fornecedorOcorrencias, pedidoItens, pedidosCompra, type Usuario } from "../db/schema.js";
import { diaNaClinica } from "../lib/datas.js";
import { alterarPedido, moverItem, mudarStatus, receber } from "./compras.js";
import { atrasoMedio, avisosDoPedido, escolherFornecedor, ocorrenciasAutomaticas, prazoDoItem, previsaoDeEntrega, type FornecedorUso } from "./fornecedorRegras.js";

/** Exceções por fornecedor (23/12): prazo, dias de entrega, bloqueio, alternativo, avisos e ocorrências. */

describe("prazo do item", () => {
  it("usa o prazo do item, depois o do fornecedor, depois o padrão", () => {
    expect(prazoDoItem({ prazoEntregaDias: 3 }, { prazoEntregaDias: 10 }, 7)).toBe(3);
    expect(prazoDoItem({ prazoEntregaDias: null }, { prazoEntregaDias: 10 }, 7)).toBe(10);
    expect(prazoDoItem({ prazoEntregaDias: null }, { prazoEntregaDias: null }, 7)).toBe(7);
    expect(prazoDoItem(null, null, 7)).toBe(7);
  });
});

describe("previsão de entrega", () => {
  // 23/12/2026 é quarta-feira.
  it("sem dias de entrega: hoje + prazo", () => {
    expect(previsaoDeEntrega("2026-12-23", 2, null)).toBe("2026-12-25");
    expect(previsaoDeEntrega("2026-12-23", 10, [])).toBe("2027-01-02");
  });
  it("pula para o próximo dia em que o fornecedor entrega", () => {
    // Sexta (25) não é dia de entrega; segunda e quarta são → segunda 28.
    expect(previsaoDeEntrega("2026-12-23", 2, [1, 3])).toBe("2026-12-28");
    // Cai num dia de entrega: fica.
    expect(previsaoDeEntrega("2026-12-23", 2, [5])).toBe("2026-12-25");
    // Só sábado.
    expect(previsaoDeEntrega("2026-12-23", 0, [6])).toBe("2026-12-26");
  });
});

describe("pedido sugerido com fornecedor bloqueado", () => {
  const f = (id: string, x: Partial<FornecedorUso> = {}): [string, FornecedorUso] => [id, { id, nome: id, ativo: true, bloqueado: false, ...x }];
  const mapa = new Map([f("A", { bloqueado: true, motivoBloqueio: "qualidade" }), f("B"), f("C", { bloqueado: true }), f("D", { ativo: false })]);
  it("principal livre fica com ele", () => {
    expect(escolherFornecedor({ fornecedorId: "B", fornecedorAlternativoId: "A" }, mapa)).toEqual({ fornecedorId: "B", alternativo: false });
  });
  it("principal bloqueado vai para o alternativo", () => {
    expect(escolherFornecedor({ fornecedorId: "A", fornecedorAlternativoId: "B" }, mapa)).toEqual({ fornecedorId: "B", alternativo: true });
  });
  it("sem alternativo usável entra em sem fornecedor com o motivo", () => {
    expect(escolherFornecedor({ fornecedorId: "A", fornecedorAlternativoId: null }, mapa)).toEqual({ motivo: "fornecedor bloqueado" });
    expect(escolherFornecedor({ fornecedorId: "A", fornecedorAlternativoId: "C" }, mapa)).toEqual({ motivo: "fornecedor bloqueado" });
    expect(escolherFornecedor({ fornecedorId: "D", fornecedorAlternativoId: null }, mapa)).toEqual({ motivo: "fornecedor inativo" });
    expect(escolherFornecedor({ fornecedorId: null }, mapa)).toEqual({ motivo: "sem fornecedor cadastrado" });
  });
});

describe("avisos do pedido", () => {
  const forn = { nome: "Dist", bloqueado: false, motivoBloqueio: null, pedidoMinimo: 500, receitaNoPedido: false };
  it("abaixo do pedido mínimo", () => {
    const a = avisosDoPedido(forn, [{ quantidade: 2, custoUnitario: 100, controlado: false }], null);
    expect(a.map((x) => x.tipo)).toEqual(["pedido_minimo"]);
    expect(a[0]!.texto).toMatch(/500,00/);
    expect(avisosDoPedido(forn, [{ quantidade: 5, custoUnitario: 100, controlado: false }], null)).toEqual([]);
  });
  it("receita junto do pedido e histórico de atraso", () => {
    const a = avisosDoPedido({ ...forn, pedidoMinimo: null, receitaNoPedido: true }, [{ quantidade: 1, custoUnitario: null, controlado: true }], 3.4);
    expect(a.map((x) => x.tipo)).toEqual(["receita_no_pedido", "atraso"]);
    expect(a[1]!.texto).toBe("Este fornecedor costuma atrasar 3 dias.");
    expect(avisosDoPedido({ ...forn, pedidoMinimo: null }, [{ quantidade: 1, custoUnitario: 1, controlado: false }], 0.6)).toEqual([]);
  });
});

describe("atraso médio", () => {
  it("média só das entregas que atrasaram", () => {
    expect(
      atrasoMedio([
        { previsao: "2026-12-01", entregue: "2026-12-03" },
        { previsao: "2026-12-10", entregue: "2026-12-14" },
        { previsao: "2026-12-15", entregue: "2026-12-14" },
        { previsao: null, entregue: "2026-12-14" },
      ]),
    ).toEqual({ media: 3, atrasadas: 2 });
    expect(atrasoMedio([{ previsao: "2026-12-15", entregue: "2026-12-15" }])).toEqual({ media: null, atrasadas: 0 });
  });
});

describe("ocorrências automáticas", () => {
  it("atraso com N dias e entrega parcial, sem duplicar", () => {
    const r = ocorrenciasAutomaticas({ previsao: "2026-12-20", hoje: "2026-12-23", completo: false, existentes: [] });
    expect(r.map((o) => o.tipo)).toEqual(["atraso", "entrega_parcial"]);
    expect(r[0]!.descricao).toMatch(/3 dias/);
    expect(ocorrenciasAutomaticas({ previsao: "2026-12-20", hoje: "2026-12-23", completo: false, existentes: ["atraso", "entrega_parcial"] })).toEqual([]);
    expect(ocorrenciasAutomaticas({ previsao: "2026-12-23", hoje: "2026-12-23", completo: true, existentes: [] })).toEqual([]);
  });
});

/** Banco em memória: select devolve as linhas da tabela; insert e update ficam anotados. */
function banco(o: { status: string; fornecedor?: Record<string, unknown>; previsao?: string | null; recebido?: string; ocorrencias?: { tipo: string }[] }) {
  const pedido = { id: "p1", numero: 9, status: o.status, fornecedorId: "f1", receita: null, previsaoEntrega: o.previsao ?? null };
  const itens = [{ id: "i1", pedidoId: "p1", itemId: 10, quantidade: "4", recebido: o.recebido ?? "0", controlado: false }];
  const ocorrencias = [...(o.ocorrencias ?? [])];
  const inseridas: Record<string, unknown>[] = [];
  const updates: { tabela: unknown; set: Record<string, unknown> }[] = [];
  const linhas = (t: unknown) =>
    t === pedidosCompra ? [pedido] : t === pedidoItens ? itens : t === fornecedores ? (o.fornecedor ? [{ id: "f1", nome: "Dist", ativo: true, bloqueado: false, ...o.fornecedor }] : []) : t === fornecedorOcorrencias ? ocorrencias : [];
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
    insert: (t: unknown) => ({
      values: (v: Record<string, unknown>) => {
        const feito = (async () => {
          if (t === fornecedorOcorrencias) {
            inseridas.push(v);
            ocorrencias.push({ tipo: String(v.tipo) });
          }
        })();
        return Object.assign(feito, { onConflictDoNothing: () => feito });
      },
    }),
  } as unknown as Db;
  return { db, pedido, inseridas, status: () => updates.filter((u) => u.tabela === pedidosCompra).at(-1)?.set.status };
}

const direcao = { id: "u-dir", perfil: "direcao" } as Usuario;

describe("aprovação com fornecedor bloqueado", () => {
  it("recusa aprovar (409) com a mensagem do bloqueio", async () => {
    const b = banco({ status: "aguarda_aprovacao", fornecedor: { bloqueado: true, motivoBloqueio: "lote com problema" } });
    await expect(mudarStatus(b.db, direcao, "p1", "aprovar", { podeAprovar: true })).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/bloqueado.*lote com problema/) });
    expect(b.status()).toBeUndefined();
  });
  it("recusa mandar para aprovação e enviar", async () => {
    await expect(mudarStatus(banco({ status: "rascunho", fornecedor: { bloqueado: true } }).db, direcao, "p1", "pedir_aprovacao", { podeAprovar: true })).rejects.toMatchObject({ status: 409 });
    await expect(mudarStatus(banco({ status: "aprovado", fornecedor: { bloqueado: true } }).db, direcao, "p1", "enviado", { podeAprovar: true })).rejects.toMatchObject({ status: 409 });
  });
  it("aprova quando o fornecedor está livre", async () => {
    const b = banco({ status: "aguarda_aprovacao", fornecedor: {} });
    await mudarStatus(b.db, direcao, "p1", "aprovar", { podeAprovar: true });
    expect(b.status()).toBe("aprovado");
  });
});

describe("entrega gera ocorrência automática", () => {
  it("parcial e atrasada: grava atraso e entrega parcial uma vez só", async () => {
    const b = banco({ status: "enviado", previsao: "2020-01-01" });
    const r = await receber(b.db, direcao, "p1", [{ itemId: 10, quantidade: 1 }]);
    expect(r).toMatchObject({ completo: false, ocorrencias: ["atraso", "entrega_parcial"] });
    expect(b.inseridas.every((o) => o.automatica === true && o.pedidoId === "p1" && o.fornecedorId === "f1")).toBe(true);
    // Segunda entrega do mesmo pedido: já tem as duas, não duplica.
    const r2 = await receber(b.db, direcao, "p1", [{ itemId: 10, quantidade: 2 }]);
    expect(r2.ocorrencias).toEqual([]);
    expect(b.inseridas).toHaveLength(2);
  });
  it("no prazo e completa: nenhuma", async () => {
    const b = banco({ status: "enviado", previsao: "2999-01-01" });
    expect(await receber(b.db, direcao, "p1", [{ itemId: 10, quantidade: 4 }])).toEqual({ completo: true, ocorrencias: [] });
  });
});

describe("entrega parcial no prazo e depois total atrasada", () => {
  it("grava a parcial na primeira e um atraso só, na última", async () => {
    const b = banco({ status: "enviado", previsao: "2999-01-01" });
    expect((await receber(b.db, direcao, "p1", [{ itemId: 10, quantidade: 1 }])).ocorrencias).toEqual(["entrega_parcial"]);
    b.pedido.status = "parcial";
    b.pedido.previsaoEntrega = "2020-01-01";
    expect((await receber(b.db, direcao, "p1", [{ itemId: 10, quantidade: 4 }])).ocorrencias).toEqual(["atraso"]);
    expect(b.inseridas.map((o) => o.tipo)).toEqual(["entrega_parcial", "atraso"]);
  });
});

/**
 * Banco com respostas em fila por tabela: cada select da tabela devolve a próxima resposta da fila (ou a última).
 * insert, update e delete ficam anotados.
 */
function bancoFila(filas: Map<unknown, unknown[][]>) {
  const pos = new Map<unknown, number>();
  const prox = (t: unknown) => {
    const f = filas.get(t) ?? [[]];
    const i = pos.get(t) ?? 0;
    pos.set(t, i + 1);
    return f[Math.min(i, f.length - 1)]!;
  };
  const ops: { op: string; tabela: unknown; dados?: Record<string, unknown> }[] = [];
  const resultado = (linhas: unknown[]) => Object.assign(Promise.resolve(linhas), { limit: async () => linhas });
  const db = {
    select: () => ({ from: (t: unknown) => ({ where: () => resultado(prox(t)) }) }),
    update: (t: unknown) => ({ set: (dados: Record<string, unknown>) => ({ where: async () => void ops.push({ op: "update", tabela: t, dados }) }) }),
    delete: (t: unknown) => ({ where: async () => void ops.push({ op: "delete", tabela: t }) }),
    insert: (t: unknown) => ({
      values: (dados: Record<string, unknown>) => {
        ops.push({ op: "insert", tabela: t, dados });
        const feito = Promise.resolve(undefined);
        return Object.assign(feito, { returning: async () => [{ id: "novo", numero: 50, ...dados }], onConflictDoNothing: () => feito });
      },
    }),
  } as unknown as Db;
  return { db, ops };
}

const FB = { id: "fB", nome: "Outro", ativo: true, bloqueado: false };
const origem = (status = "rascunho") => ({ id: "p1", numero: 9, status, fornecedorId: "fA" });
const itemOrigem = { id: "i1", pedidoId: "p1", itemId: 10, nome: "Soro", quantidade: "4" };
const enfermeira = { id: "u-enf", perfil: "enfermagem" } as Usuario;

describe("mover item para outro fornecedor", () => {
  it("leva o item para o rascunho do outro fornecedor", async () => {
    const b = bancoFila(new Map<unknown, unknown[][]>([[pedidosCompra, [[origem()], [{ id: "p2", numero: 12 }]]], [fornecedores, [[FB]]], [pedidoItens, [[itemOrigem], []]]]));
    expect(await moverItem(b.db, enfermeira, "p1", 10, "fB", false)).toEqual({ pedidoId: "p2", numero: 12 });
    expect(b.ops.find((o) => o.op === "update" && o.tabela === pedidoItens)?.dados).toEqual({ pedidoId: "p2" });
    expect(b.ops.some((o) => o.op === "delete")).toBe(false);
  });
  it("soma quando o destino já tem o item", async () => {
    const b = bancoFila(new Map<unknown, unknown[][]>([[pedidosCompra, [[origem()], [{ id: "p2", numero: 12 }]]], [fornecedores, [[FB]]], [pedidoItens, [[itemOrigem], [{ id: "i9", pedidoId: "p2", itemId: 10, quantidade: "3" }]]]]));
    await moverItem(b.db, enfermeira, "p1", 10, "fB", false);
    expect(b.ops.find((o) => o.op === "update" && o.tabela === pedidoItens)?.dados).toEqual({ quantidade: "7" });
    expect(b.ops.filter((o) => o.op === "delete" && o.tabela === pedidoItens)).toHaveLength(1);
  });
  it("cria o rascunho do destino se não houver", async () => {
    const b = bancoFila(new Map<unknown, unknown[][]>([[pedidosCompra, [[origem()], []]], [fornecedores, [[FB]]], [pedidoItens, [[itemOrigem], []]]]));
    expect(await moverItem(b.db, enfermeira, "p1", 10, "fB", false)).toMatchObject({ pedidoId: "novo" });
    expect(b.ops.some((o) => o.op === "insert" && o.tabela === pedidosCompra)).toBe(true);
  });
  it("aguardando aprovação: só a direção move (403); destino bloqueado: 409", async () => {
    const fila = () => new Map<unknown, unknown[][]>([[pedidosCompra, [[origem("aguarda_aprovacao")], [{ id: "p2", numero: 12 }]]], [fornecedores, [[FB]]], [pedidoItens, [[itemOrigem], []]]]);
    await expect(moverItem(bancoFila(fila()).db, enfermeira, "p1", 10, "fB", false)).rejects.toMatchObject({ status: 403 });
    await expect(moverItem(bancoFila(fila()).db, direcao, "p1", 10, "fB", true)).resolves.toMatchObject({ pedidoId: "p2" });
    const bloq = new Map<unknown, unknown[][]>([[pedidosCompra, [[origem()]]], [fornecedores, [[{ ...FB, bloqueado: true }]]]]);
    await expect(moverItem(bancoFila(bloq).db, enfermeira, "p1", 10, "fB", false)).rejects.toMatchObject({ status: 409 });
  });
});

describe("trocar o fornecedor do pedido", () => {
  it("para um bloqueado é recusado (409)", async () => {
    const b = bancoFila(new Map<unknown, unknown[][]>([[pedidosCompra, [[origem()]]], [fornecedores, [[{ ...FB, bloqueado: true, motivoBloqueio: "qualidade" }]]]]));
    await expect(alterarPedido(b.db, enfermeira, "p1", { fornecedorId: "fB" })).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/bloqueado/) });
    expect(b.ops.some((o) => o.op === "update")).toBe(false);
  });
});

describe("enviado: previsão de entrega", () => {
  it("usa o maior prazo dos itens e pula para o próximo dia de entrega", async () => {
    const forn = { id: "fA", nome: "Dist", ativo: true, bloqueado: false, prazoEntregaDias: 2, diasEntrega: [1], canalPedido: "email" };
    const itens = [
      { id: "i1", pedidoId: "p1", itemId: 10, quantidade: "1", controlado: false },
      { id: "i2", pedidoId: "p1", itemId: 11, quantidade: "1", controlado: false },
    ];
    // Item 10 tem prazo próprio de 9 dias; o 11 usa o do fornecedor (2).
    const b = bancoFila(new Map<unknown, unknown[][]>([[pedidosCompra, [[{ ...origem("aprovado"), receita: null }]]], [pedidoItens, [itens]], [fornecedores, [[forn]]], [estoqueItens, [[{ saldo: "1", prazoEntregaDias: 9 }], [{ saldo: "2", prazoEntregaDias: null }]]]]));
    await mudarStatus(b.db, direcao, "p1", "enviado", { podeAprovar: true });
    const set = b.ops.filter((o) => o.op === "update" && o.tabela === pedidosCompra).at(-1)!.dados!;
    expect(set.previsaoEntrega).toBe(previsaoDeEntrega(diaNaClinica(new Date()), 9, [1]));
    expect(new Date(`${set.previsaoEntrega}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(set.enviadoComo).toBe("email");
  });
});

describe("texto do bloqueio", () => {
  it("depois de aprovado manda cancelar e refazer", async () => {
    const { bloqueioDoFornecedor } = await import("./fornecedorRegras.js");
    expect(bloqueioDoFornecedor({ nome: "X", bloqueado: true }, "enviar", "aprovado")).toMatch(/Cancele este pedido e refaça com outro fornecedor/);
    expect(bloqueioDoFornecedor({ nome: "X", bloqueado: true }, "aprovar", "aguarda_aprovacao")).toMatch(/Troque o fornecedor/);
    expect(avisosDoPedido({ nome: "X", bloqueado: true, motivoBloqueio: null, pedidoMinimo: null, receitaNoPedido: false }, [], null, "aprovado")[0]!.texto).toMatch(/Cancele/);
  });
  it("origem do prazo", async () => {
    const { origemDoPrazo } = await import("./fornecedorRegras.js");
    expect(origemDoPrazo({ prazoEntregaDias: 3 }, { prazoEntregaDias: 5 })).toBe("item");
    expect(origemDoPrazo({ prazoEntregaDias: null }, { prazoEntregaDias: 5 })).toBe("fornecedor");
    expect(origemDoPrazo({ prazoEntregaDias: null }, null)).toBe("padrao");
  });
});

describe("costuma atrasar: só a partir de 2 atrasos", () => {
  it("1 atraso não avisa; 2 ou mais avisam com a média", async () => {
    const { atrasoParaAviso, ATRASOS_PARA_AVISO } = await import("./fornecedorRegras.js");
    expect(ATRASOS_PARA_AVISO).toBe(2);
    expect(atrasoParaAviso({ atrasoMedioDias: 5, entregasAtrasadas: 1 })).toBeNull();
    expect(atrasoParaAviso({ atrasoMedioDias: 4.5, entregasAtrasadas: 2 })).toBe(4.5);
    expect(atrasoParaAviso(null)).toBeNull();
  });
});
