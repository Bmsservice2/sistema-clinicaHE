import { eq } from "drizzle-orm";
import { auditar, type Ator } from "../../auditoria.js";
import type { Db } from "../../db/client.js";
import { medxOperacoes } from "../../db/schema.js";
import { MedxCliente, MedxErro } from "./cliente.js";
import type { AreaEscrita, Previa } from "./tipos.js";

export type ModoEscrita = "desligado" | "somente_teste" | "liberado";

export class EscritaBloqueada extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "EscritaBloqueada";
  }
}

/**
 * Toda gravação no MedX passa por aqui. A MedX não tem ambiente de testes, então:
 * - modo "desligado": nada é gravado;
 * - modo "somente_teste": só paciente da lista MEDX_PACIENTES_TESTE;
 * - modo "liberado": produção (depois de 22/12, por etapa).
 * Prévia e execução ficam registradas em medx_operacoes e na auditoria.
 */
export class EscritaMedx {
  constructor(
    private db: Db,
    private medx: MedxCliente,
    private modo: ModoEscrita,
    private pacientesTeste: string[],
  ) {}

  private async pacienteDoPedido(pedido: Record<string, unknown>, declarado?: number): Promise<number | undefined> {
    // Remarcar/cancelar/atualizar trazem só o agendamento: o paciente é lido do MedX.
    const agId =
      (pedido.agendamentoId as number | undefined) ??
      ((pedido.agendamento as Record<string, unknown> | undefined)?.id as number | undefined);
    if (agId != null) {
      const ag = await this.medx.agendamento(agId);
      return ag.paciente?.id;
    }
    return declarado;
  }

  private async conferirModo(pedido: Record<string, unknown>, pacienteId?: number, liberadoPorRegra = false) {
    if (this.modo === "liberado") return;
    // Baixa de insumos da sessão (estoque/saidas) liberada pela regra estoque.baixa_pelo_painel (pedido do
    // usuário, 28/12): só essa área, sem abrir as outras gravações no MedX.
    if (liberadoPorRegra) return;
    if (this.modo === "desligado") throw new EscritaBloqueada("Gravação no MedX desligada neste ambiente (MEDX_ESCRITA=desligado).");
    const p = await this.pacienteDoPedido(pedido, pacienteId);
    if (p == null || !this.pacientesTeste.includes(String(p))) {
      throw new EscritaBloqueada(`Somente pacientes de teste podem ser gravados agora (paciente ${p ?? "não identificado"}).`);
    }
  }

  /** Prepara a prévia (não grava). Devolve o id local para executar depois, após aprovação. */
  async preparar(args: { area: AreaEscrita; pedido: Record<string, unknown>; pacienteId?: number; ator: Ator; motivo?: string; liberadoPorRegra?: boolean }) {
    const solicitadoPor = args.ator.tipo === "usuario" ? args.ator.usuarioId : null;
    try {
      await this.conferirModo(args.pedido, args.pacienteId, args.liberadoPorRegra === true && args.area === "estoque/saidas");
    } catch (e) {
      if (e instanceof EscritaBloqueada) {
        await this.db.insert(medxOperacoes).values({
          area: args.area,
          acao: String(args.pedido.acao ?? ""),
          pedido: args.pedido,
          status: "bloqueada",
          erro: e.message,
          solicitadoPor,
          motivo: args.motivo,
        });
      }
      throw e;
    }
    let previa: Previa;
    try {
      previa = await this.medx.preparar(args.area, args.pedido);
    } catch (e) {
      await this.db.insert(medxOperacoes).values({
        area: args.area,
        acao: String(args.pedido.acao ?? ""),
        pedido: args.pedido,
        status: "falhou",
        erro: e instanceof Error ? e.message : String(e),
        solicitadoPor,
        motivo: args.motivo,
      });
      throw e;
    }
    const [op] = await this.db
      .insert(medxOperacoes)
      .values({
        area: args.area,
        acao: previa.acao ?? String(args.pedido.acao ?? ""),
        pedido: args.pedido,
        operationId: previa.operationId,
        previa: previa as unknown as Record<string, unknown>,
        expiraEm: new Date(previa.expiraEm),
        status: "previa",
        solicitadoPor,
        motivo: args.motivo,
      })
      .returning();
    await auditar(this.db, args.ator, "medx.previa", { entidade: "medx_operacao", entidadeId: op!.id, dados: { area: args.area, acao: op!.acao } });
    return { operacao: op!, previa };
  }

  /** Executa uma prévia já registrada. Repetir com o mesmo operationId não duplica. */
  async executar(operacaoId: string, ator: Ator, liberadoPorRegra = false) {
    const [op] = await this.db.select().from(medxOperacoes).where(eq(medxOperacoes.id, operacaoId));
    if (!op || !op.operationId) throw new Error("Operação não encontrada.");
    if (op.status === "executada") return op;
    if (op.expiraEm && op.expiraEm.getTime() < Date.now()) {
      await this.db.update(medxOperacoes).set({ status: "expirada" }).where(eq(medxOperacoes.id, op.id));
      throw new Error("A prévia expirou (vale 10 minutos). Gere outra.");
    }
    await this.conferirModo(op.pedido as Record<string, unknown>, undefined, liberadoPorRegra && op.area === "estoque/saidas");
    await this.db.update(medxOperacoes).set({ status: "executando" }).where(eq(medxOperacoes.id, op.id));
    try {
      const r = await this.medx.executar(op.area as AreaEscrita, op.operationId);
      const [feito] = await this.db
        .update(medxOperacoes)
        .set({ status: "executada", resultado: r as Record<string, unknown>, executadaEm: new Date(), erro: null })
        .where(eq(medxOperacoes.id, op.id))
        .returning();
      await auditar(this.db, ator, "medx.executada", { entidade: "medx_operacao", entidadeId: op.id, dados: { area: op.area, acao: op.acao } });
      return feito!;
    } catch (e) {
      // 409/timeout: resultado pode ser incerto. Fica "falhou" com o erro; conferir no MedX antes de nova prévia.
      const msg = e instanceof MedxErro ? `${e.message}${e.traceId ? ` · traceId ${e.traceId}` : ""}` : String(e);
      await this.db.update(medxOperacoes).set({ status: "falhou", erro: msg }).where(eq(medxOperacoes.id, op.id));
      throw e;
    }
  }
}
