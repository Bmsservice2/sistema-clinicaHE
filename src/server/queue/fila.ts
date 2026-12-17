import { PgBoss } from "pg-boss";

/**
 * B4 · Fila de tarefas no próprio Postgres (pg-boss): retentativa com espera
 * crescente e, ao esgotar, a tarefa cai em "falhas" e vira exceção no S12.
 */
export const FILAS = {
  waProcessar: "wa.processar-webhook",
  waEnviar: "wa.enviar",
  iaClassificar: "ia.classificar",
  iaRascunhar: "ia.rascunhar",
  mpProcessar: "mp.processar-webhook",
  medxSincAgenda: "medx.sinc-agenda",
  medxSincContatos: "medx.sinc-contatos",
  reabordagemRotina: "reabordagem.rotina",
  reativacaoBase: "reativacao.base",
  reativacaoRotina: "reativacao.rotina",
  agendaSinal: "agenda.sinal",
  lembretesLote: "lembretes.lote",
  posvendaRotina: "posvenda.rotina",
  estoqueSinc: "medx.sinc-estoque",
  aplicacaoSinc: "medx.sinc-tratamentos",
  financeiroEmail: "financeiro.email",
  financeiroMedx: "financeiro.lancar-medx",
  financeiroRelatorioMp: "financeiro.relatorio-mp",
  financeiroPayouts: "financeiro.payouts",
  financeiroFixas: "financeiro.fixas",
  financeiroResumo: "financeiro.resumo",
  financeiroVisao: "financeiro.visao",
  saudeConectores: "sistema.saude-conectores",
  limpeza: "sistema.limpeza",
  falhas: "sistema.falhas",
} as const;
export type NomeFila = (typeof FILAS)[keyof typeof FILAS];

// expireInSeconds: tempo máximo de um trabalho (padrão do pg-boss: 15 min). As leituras longas do MedX
// (limitadas a 60 chamadas por minuto) ganham mais tempo; a dos tratamentos também guarda o progresso.
const OPCOES: Partial<Record<NomeFila, { retryLimit: number; retryDelay: number; expireInSeconds?: number }>> = {
  [FILAS.waEnviar]: { retryLimit: 5, retryDelay: 15 },
  [FILAS.waProcessar]: { retryLimit: 5, retryDelay: 10 },
  [FILAS.mpProcessar]: { retryLimit: 5, retryDelay: 30 },
  [FILAS.iaClassificar]: { retryLimit: 3, retryDelay: 10 },
  [FILAS.iaRascunhar]: { retryLimit: 3, retryDelay: 10 },
  [FILAS.medxSincAgenda]: { retryLimit: 2, retryDelay: 60 },
  [FILAS.medxSincContatos]: { retryLimit: 2, retryDelay: 120 },
  [FILAS.reativacaoBase]: { retryLimit: 1, retryDelay: 300 },
  [FILAS.lembretesLote]: { retryLimit: 2, retryDelay: 300 },
  [FILAS.posvendaRotina]: { retryLimit: 1, retryDelay: 600 },
  [FILAS.estoqueSinc]: { retryLimit: 2, retryDelay: 300, expireInSeconds: 1800 },
  [FILAS.aplicacaoSinc]: { retryLimit: 2, retryDelay: 600, expireInSeconds: 3600 },
  [FILAS.financeiroMedx]: { retryLimit: 3, retryDelay: 120 },
  [FILAS.financeiroEmail]: { retryLimit: 1, retryDelay: 300 },
  [FILAS.financeiroRelatorioMp]: { retryLimit: 1, retryDelay: 600 },
  [FILAS.financeiroFixas]: { retryLimit: 2, retryDelay: 600 },
  [FILAS.financeiroResumo]: { retryLimit: 2, retryDelay: 900 },
};

/** O web só enfileira; manutenção e agendamentos (cron) rodam no worker. */
export async function iniciarFila(connectionString: string, papel: "web" | "worker") {
  const boss = new PgBoss({
    connectionString,
    schema: "pgboss",
    supervise: papel === "worker",
    schedule: papel === "worker",
  });
  boss.on("error", (e) => console.error("[fila]", e));
  await boss.start();
  await boss.createQueue(FILAS.falhas);
  for (const nome of Object.values(FILAS)) {
    if (nome === FILAS.falhas) continue;
    const o = OPCOES[nome] ?? { retryLimit: 1, retryDelay: 30 };
    await boss.createQueue(nome, { ...o, retryBackoff: true, deadLetter: FILAS.falhas });
    // createQueue não altera uma fila que já existe: o tempo máximo novo é aplicado à parte.
    if (o.expireInSeconds) await boss.updateQueue(nome, { expireInSeconds: o.expireInSeconds });
  }
  return boss;
}

export type Fila = PgBoss;
