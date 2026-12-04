import { eq, sql } from "drizzle-orm";
import { auditar, type Ator } from "../auditoria.js";
import type { Db } from "../db/client.js";
import { conversas } from "../db/schema.js";
import type { MensagemRecebida } from "../connectors/whatsapp/cliente.js";

/**
 * A1 · Primeiro contato registrado desde a 1ª mensagem (T2): de onde a pessoa veio e em
 * que etapa está (conversou → pré-reserva → sinal pago → veio à consulta). A origem sai do
 * anúncio "clique para o WhatsApp" (referral da Meta), do texto da 1ª mensagem ou da atendente.
 */

export const ORIGENS = {
  anuncio: "Anúncio",
  instagram: "Instagram",
  google: "Google",
  site: "Site",
  indicacao: "Indicação",
  paciente_da_casa: "Paciente da casa",
  reativacao: "Reativação",
  outro: "Outro",
} as const;
export type Origem = keyof typeof ORIGENS;

const sem = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Origem pela 1ª mensagem. Pura: devolve null quando não dá para saber. */
export function origemPelaMensagem(m: Pick<MensagemRecebida, "texto" | "referral">): { origem: Origem; detalhe: Record<string, unknown> } | null {
  const r = m.referral;
  if (r && (r.source_type || r.source_id || r.ctwa_clid)) {
    const url = r.source_url ?? "";
    const origem: Origem = r.source_type === "ad" || r.ctwa_clid ? "anuncio" : /instagram/i.test(url) ? "instagram" : "anuncio";
    return { origem, detalhe: { como: "referral", tipo: r.source_type ?? null, anuncio: r.source_id ?? null, titulo: r.headline ?? null, url: url || null } };
  }
  const t = sem(m.texto ?? "");
  if (!t) return null;
  const trecho = (m.texto ?? "").slice(0, 160);
  const ind = t.match(/indica(?:cao|do|da|ram|ou)\b(?:\s+(?:pel[ao]|por|da|do|de)\s+(?:(?:dr|dra|doutora?)\.?\s+)?([a-z]+(?:\s+[a-z]{3,})?))?/);
  if (ind) return { origem: "indicacao", detalhe: { como: "texto", indicadoPor: ind[1] ? ind[1].replace(/\b\w/g, (l) => l.toUpperCase()) : null, trecho } };
  if (/\b(instagram|insta|reels|stories|story)\b/.test(t)) return { origem: "instagram", detalhe: { como: "texto", trecho } };
  if (/\b(anuncio|propaganda|patrocinad)/.test(t)) return { origem: "anuncio", detalhe: { como: "texto", trecho } };
  if (/\b(google|pesquis(ei|ando)|maps)\b/.test(t)) return { origem: "google", detalhe: { como: "texto", trecho } };
  if (/\b(site|pagina de voces|seu site)\b/.test(t)) return { origem: "site", detalhe: { como: "texto", trecho } };
  if (/\b(ja sou paciente|sou paciente|ja consultei|minha consulta|meu retorno)\b/.test(t)) return { origem: "paciente_da_casa", detalhe: { como: "texto", trecho } };
  return null;
}

/** Chamado a cada mensagem recebida: grava o 1º contato e, se ainda não houver, a origem. */
export async function registrarPrimeiroContato(db: Db, conv: typeof conversas.$inferSelect, m: MensagemRecebida, novaConversa: boolean) {
  const set: Partial<typeof conversas.$inferInsert> = {};
  if (!conv.primeiroContatoEm) set.primeiroContatoEm = m.em;
  if (!conv.origem) {
    const o = origemPelaMensagem(m);
    if (o) {
      set.origem = o.origem;
      set.origemDetalhe = o.detalhe;
    } else if (novaConversa && conv.pacienteId) {
      // Telefone já estava no MedX: é paciente da casa.
      set.origem = "paciente_da_casa";
      set.origemDetalhe = { como: "medx" };
    }
  }
  if (Object.keys(set).length) await db.update(conversas).set(set).where(eq(conversas.id, conv.id));
}

export async function definirOrigem(db: Db, ator: Ator, conversaId: string, origem: Origem, indicadoPor?: string | null) {
  if (!(origem in ORIGENS)) throw new Error("Origem inválida.");
  const [c] = await db
    .update(conversas)
    .set({ origem, origemDetalhe: { como: "atendente", ...(indicadoPor ? { indicadoPor: indicadoPor.slice(0, 120) } : {}) } })
    .where(eq(conversas.id, conversaId))
    .returning({ id: conversas.id });
  if (!c) throw new Error("Conversa não encontrada.");
  await auditar(db, ator, "conversa.origem", { entidade: "conversa", entidadeId: conversaId, dados: { origem } });
}

export type EtapaContato = "conversou" | "pre_reserva" | "sinal_pago" | "veio" | "perdeu";

/** Etapa do funil (pura). */
export function etapaDoContato(c: { sinal: string | null; veio: boolean; faltouOuDesmarcou: boolean; consultaFutura: boolean }): EtapaContato {
  if (c.veio) return "veio";
  if (c.sinal === "paga" || c.consultaFutura) return "sinal_pago";
  if (c.sinal === "aguardando" || c.sinal === "criada") return "pre_reserva";
  if (c.faltouOuDesmarcou) return "perdeu";
  return "conversou";
}

/** Primeiros contatos do período com a etapa de cada um e o funil por origem. */
export async function painelPrimeiroContato(db: Db, dias = 30, agora = new Date()) {
  const desde = new Date(agora.getTime() - dias * 86400_000);
  const linhas = await db.execute<{
    id: string;
    nome: string;
    telefone: string;
    origem: string | null;
    origem_detalhe: Record<string, unknown> | null;
    primeiro_contato_em: string;
    classificacao: string | null;
    sinal: string | null;
    veio: boolean;
    faltou: boolean;
    futura: boolean;
    respondida: boolean;
    primeira_resposta_em: string | null;
  }>(sql`
    select c.id, coalesce(p.nome_social, p.nome, c.nome_whatsapp, c.telefone) as nome, c.telefone, c.origem, c.origem_detalhe,
           c.primeiro_contato_em, c.classificacao,
           (select q.status from cobrancas q where q.conversa_id = c.id order by (q.status = 'paga') desc, q.criada_em desc limit 1) as sinal,
           exists (select 1 from agendamentos a where a.paciente_medx_id = p.medx_id and a.status in (2,10,11) and a.inicio >= c.primeiro_contato_em) as veio,
           exists (select 1 from agendamentos a where a.paciente_medx_id = p.medx_id and a.status in (0,3) and a.inicio >= c.primeiro_contato_em) as faltou,
           exists (select 1 from agendamentos a where a.paciente_medx_id = p.medx_id and a.status not in (0,3) and a.inicio > now()) as futura,
           exists (select 1 from mensagens m where m.conversa_id = c.id and m.direcao = 'saida') as respondida,
           (select min(m.em) from mensagens m where m.conversa_id = c.id and m.direcao = 'saida' and m.em >= c.primeiro_contato_em) as primeira_resposta_em
    from conversas c left join pacientes p on p.id = c.paciente_id
    where c.primeiro_contato_em >= ${desde.toISOString()}::timestamptz
    order by c.primeiro_contato_em desc
    limit 1000`);

  const contatos = linhas.map((l) => ({
    id: l.id,
    nome: l.nome,
    telefoneFinal: l.telefone.slice(-4),
    origem: (l.origem as Origem | null) ?? null,
    origemDetalhe: l.origem_detalhe,
    primeiroContatoEm: l.primeiro_contato_em,
    classificacao: l.classificacao,
    respondida: l.respondida,
    minutosParaResponder: l.primeira_resposta_em ? Math.round((new Date(l.primeira_resposta_em).getTime() - new Date(l.primeiro_contato_em).getTime()) / 60_000) : null,
    etapa: etapaDoContato({ sinal: l.sinal, veio: l.veio, faltouOuDesmarcou: l.faltou, consultaFutura: l.futura }),
  }));

  const ordem: EtapaContato[] = ["conversou", "pre_reserva", "sinal_pago", "veio"];
  const funil = new Map<string, { origem: string; contatos: number; pre_reserva: number; sinal_pago: number; veio: number; perdeu: number }>();
  for (const c of contatos) {
    const k = c.origem ?? "sem_origem";
    const f = funil.get(k) ?? { origem: k, contatos: 0, pre_reserva: 0, sinal_pago: 0, veio: 0, perdeu: 0 };
    f.contatos++;
    const i = ordem.indexOf(c.etapa);
    // Funil acumulado: quem pagou também passou pela pré-reserva.
    if (i >= 1) f.pre_reserva++;
    if (i >= 2) f.sinal_pago++;
    if (i >= 3) f.veio++;
    if (c.etapa === "perdeu") f.perdeu++;
    funil.set(k, f);
  }
  const tempos = contatos.map((c) => c.minutosParaResponder).filter((m): m is number => m != null).sort((a, b) => a - b);
  return {
    dias,
    origens: ORIGENS,
    total: contatos.length,
    semOrigem: contatos.filter((c) => !c.origem).length,
    medianaMinutosResposta: tempos.length ? tempos[Math.floor(tempos.length / 2)]! : null,
    funil: [...funil.values()].sort((a, b) => b.contatos - a.contatos),
    contatos: contatos.slice(0, 300),
  };
}

