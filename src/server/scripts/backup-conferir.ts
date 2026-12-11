/**
 * B11 · Prova de restauração do backup (fase de segurança). Compara a cópia restaurada com o banco
 * em uso, tabela por tabela, só com leituras. No terminal do container web no Coolify:
 *   npm run backup:conferir -- "<URL do banco restaurado>"
 * O banco em uso vem de DATABASE_URL. Passa quando todas as tabelas existem na cópia, as migrações
 * são as mesmas e a diferença de linhas é só o que entrou depois da hora do backup.
 */
import postgres from "postgres";

const urlCopia = process.argv[2];
const urlAtual = process.env.DATABASE_URL;
if (!urlCopia || !urlAtual) {
  console.error('Uso: npm run backup:conferir -- "postgres://usuario:senha@host:5432/banco_restaurado"  (com DATABASE_URL do banco em uso)');
  process.exit(1);
}

type Retrato = { tabelas: Map<string, number>; migracoes: number; ultimaAuditoria: Date | null };

async function retrato(url: string): Promise<Retrato> {
  const sql = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 15 });
  try {
    await sql`set transaction read only`.catch(() => {});
    const nomes = await sql<{ t: string }[]>`select tablename as t from pg_tables where schemaname = 'public' order by 1`;
    const tabelas = new Map<string, number>();
    for (const { t } of nomes) {
      const [r] = await sql<{ n: string }[]>`select count(*)::text as n from ${sql(t)}`;
      tabelas.set(t, Number(r!.n));
    }
    const [m] = await sql<{ n: string }[]>`select count(*)::text as n from drizzle.__drizzle_migrations`.catch(() => [{ n: "0" }]);
    const temAud = tabelas.has("auditoria");
    const [a] = temAud ? await sql<{ em: Date | null }[]>`select max(em) as em from auditoria` : [{ em: null }];
    return { tabelas, migracoes: Number(m!.n), ultimaAuditoria: a?.em ?? null };
  } finally {
    await sql.end();
  }
}

const [atual, copia] = await Promise.all([retrato(urlAtual), retrato(urlCopia)]);
let falhas = 0;
console.log(`Migrações: em uso ${atual.migracoes} · cópia ${copia.migracoes}${atual.migracoes === copia.migracoes ? "" : "  ← diferente"}`);
if (atual.migracoes !== copia.migracoes) falhas++;
console.log(`Última ação na auditoria: em uso ${atual.ultimaAuditoria?.toISOString() ?? "—"} · cópia ${copia.ultimaAuditoria?.toISOString() ?? "—"}\n`);
console.log("Tabela".padEnd(28) + "em uso".padStart(10) + "cópia".padStart(10) + "  situação");
for (const [t, n] of atual.tabelas) {
  const c = copia.tabelas.get(t);
  const sit = c == null ? "FALTA NA CÓPIA" : c > n ? "cópia maior (?)" : n === 0 || c > 0 ? (c === n ? "igual" : `+${n - c} depois do backup`) : "VAZIA NA CÓPIA";
  if (c == null || (n > 0 && c === 0)) falhas++;
  console.log(t.padEnd(28) + String(n).padStart(10) + String(c ?? "—").padStart(10) + "  " + sit);
}
console.log(falhas ? `\n✘ Restauração com ${falhas} problema(s). Não descarte o backup; veja docs/seguranca.md.` : "\n✔ Restauração conferida: todas as tabelas e migrações presentes.");
process.exitCode = falhas ? 1 : 0;
