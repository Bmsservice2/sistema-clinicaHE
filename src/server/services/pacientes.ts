import { eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { conversas, pacientes } from "../db/schema.js";
import type { MedxCliente } from "../connectors/medx/cliente.js";
import { normalizarTelefone, variacoesTelefone } from "../lib/telefone.js";

/** Celular primeiro (13 dígitos com o 9): é o que tem WhatsApp. */
export const melhorTelefone = (tels: string[]) => tels.find((t) => t.length === 13) ?? tels[0] ?? null;

/**
 * Paciente do espelho local com telefone; se faltar, lê a ficha no MedX (sem dados de saúde)
 * e grava. Devolve null se o MedX não estiver disponível e não houver nada local.
 */
export async function pacienteComTelefone(db: Db, medx: MedxCliente | null, medxId: number, nome: string) {
  const [pac] = await db.select().from(pacientes).where(eq(pacientes.medxId, medxId));
  if (pac && pac.telefones.length) return pac;
  if (!medx) return pac ?? null;
  const f = await medx.ficha(medxId);
  const d = f.dados as Record<string, string | null | undefined>;
  const tels = [...new Set([d.celular, d.telefoneResidencial, d.telefoneResidencialAlternativo, d.telefoneComercial].map(normalizarTelefone).filter((t): t is string => !!t))];
  const [gravado] = await db
    .insert(pacientes)
    .values({ medxId, nome: (d.nome as string) ?? nome, nomeSocial: d.nomeSocial ?? null, telefones: tels, email: d.email ?? null, origem: "medx", sincronizadoEm: new Date() })
    .onConflictDoUpdate({ target: pacientes.medxId, set: { telefones: tels, sincronizadoEm: new Date() } })
    .returning();
  return gravado ?? null;
}

/** Conversa do telefone (cria se não existir), para mensagens que a clínica inicia. */
export async function conversaDoTelefone(db: Db, a: { telefone: string; nome: string; pacienteId: string | null; fila: "recepcao" | "comercial" }) {
  const [ja] = await db.select().from(conversas).where(inArray(conversas.telefone, variacoesTelefone(a.telefone))).limit(1);
  if (ja) {
    if (!ja.pacienteId && a.pacienteId) await db.update(conversas).set({ pacienteId: a.pacienteId }).where(eq(conversas.id, ja.id));
    return ja;
  }
  const [nova] = await db
    .insert(conversas)
    .values({ telefone: a.telefone, nomeWhatsapp: a.nome, pacienteId: a.pacienteId, fila: a.fila, status: "aguardando_paciente" })
    .onConflictDoNothing()
    .returning();
  return nova ?? (await db.select().from(conversas).where(eq(conversas.telefone, a.telefone)))[0]!;
}
