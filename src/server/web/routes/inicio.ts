import { and, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { contadoresDoPerfil, pode } from "../../auth/permissoes.js";
import { cobrancas, contasPagar, conversas, objecaoOcorrencias, lembretes, objecoes, reabordagens, sincronizacoes } from "../../db/schema.js";
import { diaNaClinica } from "../../lib/datas.js";
import { filasDoUsuario } from "../../services/conversas.js";
import { filaEnfermagem } from "../../services/aplicacao.js";
import { pedidosParaAprovar } from "../../services/compras.js";
import { itensParaRepor } from "../../services/estoque.js";
import { carregarInicio } from "../../services/inicio.js";
import { moduloDaTela, modulosDesligados } from "../../services/modulos.js";
import { exigir, type Contexto } from "../contexto.js";

const conta = (n: { n: number }[]) => n[0]?.n ?? 0;
const contar = sql<number>`count(*)::int`;

export function rotasInicio(app: FastifyInstance, ctx: Contexto) {
  const { db } = ctx;
  app.get("/api/inicio", { preHandler: exigir("conversas:ler") }, async (req) => {
    const r = await carregarInicio(db, { aprovaObjecoes: pode(req.usuario!.perfil, "objecoes:aprovar"), financeiro: pode(req.usuario!.perfil, "financeiro:ler") });
    // Itens de módulo desligado saem da fila do dia (o destino diz de que tela é o item).
    const desligados = await modulosDesligados(db);
    if (!desligados.size) return r;
    const fila = r.fila.filter((i) => {
      const m = moduloDaTela(i.acao.destino.replace(/^\//, "").split(/[/?#]/)[0] ?? "");
      return !m || !desligados.has(m);
    });
    return { ...r, fila, contagens: { ...r.contagens, atrasados: fila.filter((i) => i.atrasado).length } };
  });

  /** Contadores do menu lateral (o que pede ação em cada tela) e status do MedX. */
  app.get("/api/menu", { preHandler: exigir() }, async (req) => {
    const u = req.usuario!;
    const p = (perm: Parameters<typeof pode>[1]) => pode(u.perfil, perm);
    const filas = filasDoUsuario(u);
    const em7 = diaNaClinica(new Date(Date.now() + 7 * 86400_000));
    const [conv, sinal, obj, reab, fin, sinc, lemb, est, apl] = await Promise.all([
      p("conversas:ler") && filas.length
        ? db.select({ n: contar }).from(conversas).where(and(eq(conversas.status, "aberta"), sql`${conversas.naoLidas} > 0`, inArray(conversas.fila, filas)))
        : [],
      p("agenda:ler") ? db.select({ n: contar }).from(cobrancas).where(inArray(cobrancas.status, ["criada", "aguardando"])) : [],
      p("objecoes:aprovar")
        ? db.select({ n: contar }).from(objecoes).where(eq(objecoes.status, "aguarda_aprovacao"))
        : p("objecoes:editar")
          ? db.select({ n: contar }).from(objecaoOcorrencias).where(eq(objecaoOcorrencias.situacao, "nova"))
          : [],
      p("reabordagem:aprovar") ? db.select({ n: contar }).from(reabordagens).where(eq(reabordagens.status, "aguarda_aprovacao")) : [],
      p("financeiro:ler")
        ? db
            .select({ n: contar })
            .from(contasPagar)
            .where(and(inArray(contasPagar.status, ["a_pagar", "aprovada"]), sql`${contasPagar.vencimento} <= ${em7}::date`))
        : [],
      db.select().from(sincronizacoes).where(eq(sincronizacoes.chave, "medx.agenda")),
      // Lote de lembretes para aprovar e quem pediu para remarcar.
      p("agenda:ler")
        ? db.execute<{ n: number }>(sql`
            select ((select count(*) from lembretes where situacao in ('no_lote','remarcar') and inicio >= now())
              + (select count(*) from lista_espera where situacao = 'aceitou')
              + (select count(*) from retornos where situacao = 'respondeu'))::int as n`)
        : [],
      p("estoque:ler") ? Promise.all([itensParaRepor(db), p("estoque:aprovar_pedido") ? pedidosParaAprovar(db) : 0]).then(([a, b]) => [{ n: a + b }]) : [],
      // Aplicação: sessões de hoje + tratamentos atrasados.
      p("aplicacoes:registrar") ? filaEnfermagem(db).then((f) => [{ n: f.resumo.atrasados + f.resumo.hoje }]) : [],
    ]);
    return {
      contadores: contadoresDoPerfil(u.perfil, { conversas: conta(conv), agenda: conta(sinal), objecoes: conta(obj), reabordagem: conta(reab), financeiro: conta(fin), confirmacoes: conta(lemb), estoque: conta(est), aplicacoes: conta(apl) }),
      medx: sinc[0] ? { em: sinc[0].executadaEm, ok: sinc[0].ok } : null,
    };
  });
}
