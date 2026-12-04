import { and, asc, eq } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { templatesWhatsapp, usuarios } from "../db/schema.js";
import type { WhatsappCliente } from "../connectors/whatsapp/cliente.js";

/**
 * Modelos de mensagem (templates) da Meta. Fora da janela de 24 h só eles podem ser
 * enviados. Para uso no painel precisam de duas aprovações: a da Meta (statusMeta =
 * APPROVED, sincronizado ou informado) e a do Dr. João (o texto fala em nome dele).
 */

export const USOS = ["reabordagem", "lembrete", "vaga", "retorno", "aplicacao", "fim_tratamento", "reativacao", "outro"] as const;

/** Preenche {{1}}, {{2}}… com os parâmetros; o que faltar fica visível como [1], [2]. */
export function renderizarTemplate(corpo: string, parametros: string[]): string {
  return corpo.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n: string) => parametros[Number(n) - 1] || `[${n}]`);
}

export const quantosParametros = (corpo: string) =>
  Math.max(0, ...[...corpo.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1])));

export const templatePronto = (t: { statusMeta: string | null; aprovadoDrJoao: boolean }) => t.statusMeta === "APPROVED" && t.aprovadoDrJoao;

export async function listarTemplates(db: Db, uso?: string) {
  return db
    .select({
      nome: templatesWhatsapp.nome,
      idioma: templatesWhatsapp.idioma,
      categoria: templatesWhatsapp.categoria,
      corpo: templatesWhatsapp.corpo,
      statusMeta: templatesWhatsapp.statusMeta,
      aprovadoDrJoao: templatesWhatsapp.aprovadoDrJoao,
      aprovadoPor: usuarios.nome,
      uso: templatesWhatsapp.uso,
      atualizadoEm: templatesWhatsapp.atualizadoEm,
    })
    .from(templatesWhatsapp)
    .leftJoin(usuarios, eq(usuarios.id, templatesWhatsapp.aprovadoPor))
    .where(uso ? eq(templatesWhatsapp.uso, uso) : undefined)
    .orderBy(asc(templatesWhatsapp.uso), asc(templatesWhatsapp.nome));
}

/** Templates prontos para um uso (aprovados pela Meta e pelo Dr. João). */
export async function templatesProntos(db: Db, uso: string) {
  return db
    .select()
    .from(templatesWhatsapp)
    .where(and(eq(templatesWhatsapp.uso, uso), eq(templatesWhatsapp.statusMeta, "APPROVED"), eq(templatesWhatsapp.aprovadoDrJoao, true)))
    .orderBy(asc(templatesWhatsapp.nome));
}

export async function salvarTemplate(
  db: Db,
  ator: Ator,
  d: { nome: string; idioma?: string; categoria: string; corpo: string; uso: string; statusMeta?: string | null },
) {
  const [atual] = await db.select().from(templatesWhatsapp).where(eq(templatesWhatsapp.nome, d.nome));
  const mudouTexto = !atual || atual.corpo.trim() !== d.corpo.trim();
  await db
    .insert(templatesWhatsapp)
    .values({ nome: d.nome, idioma: d.idioma ?? "pt_BR", categoria: d.categoria, corpo: d.corpo.trim(), uso: d.uso, statusMeta: d.statusMeta ?? null })
    .onConflictDoUpdate({
      target: templatesWhatsapp.nome,
      set: {
        idioma: d.idioma ?? "pt_BR",
        categoria: d.categoria,
        corpo: d.corpo.trim(),
        uso: d.uso,
        ...(d.statusMeta !== undefined ? { statusMeta: d.statusMeta } : {}),
        // Texto novo precisa de nova aprovação do Dr. João.
        ...(mudouTexto ? { aprovadoDrJoao: false, aprovadoPor: null } : {}),
        atualizadoEm: new Date(),
      },
    });
  await auditar(db, ator, "template.salvo", { entidade: "template", entidadeId: d.nome, dados: { mudouTexto } });
}

export async function aprovarTemplate(db: Db, ator: Ator & { tipo: "usuario" }, nome: string, aprovar: boolean) {
  const r = await db
    .update(templatesWhatsapp)
    .set({ aprovadoDrJoao: aprovar, aprovadoPor: aprovar ? ator.usuarioId : null, atualizadoEm: new Date() })
    .where(eq(templatesWhatsapp.nome, nome))
    .returning({ nome: templatesWhatsapp.nome });
  if (!r.length) throw new Error("Modelo não encontrado.");
  await auditar(db, ator, aprovar ? "template.aprovado" : "template.reprovado", { entidade: "template", entidadeId: nome });
}

/** Traz da Meta o status (e o texto) dos templates da conta. */
export async function sincronizarTemplates(db: Db, wa: WhatsappCliente, wabaId: string) {
  const lista = await wa.templates(wabaId);
  let atualizados = 0;
  for (const t of lista) {
    const corpo = t.components?.find((c) => c.type === "BODY")?.text;
    if (!corpo) continue;
    const [atual] = await db.select().from(templatesWhatsapp).where(eq(templatesWhatsapp.nome, t.name));
    if (atual) {
      await db
        .update(templatesWhatsapp)
        .set({
          statusMeta: t.status,
          categoria: t.category.toLowerCase(),
          idioma: t.language,
          ...(atual.corpo.trim() !== corpo.trim() ? { corpo, aprovadoDrJoao: false, aprovadoPor: null } : {}),
          atualizadoEm: new Date(),
        })
        .where(eq(templatesWhatsapp.nome, t.name));
    } else {
      await db.insert(templatesWhatsapp).values({ nome: t.name, idioma: t.language, categoria: t.category.toLowerCase(), corpo, statusMeta: t.status, uso: "outro" });
    }
    atualizados++;
  }
  return { atualizados };
}
