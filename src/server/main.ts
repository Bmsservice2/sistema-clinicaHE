import { Totp } from "./auth/credenciais.js";
import { db, sqlClient } from "./db/client.js";
import { migrar } from "./db/migrate.js";
import { env } from "./env.js";
import { iniciarFila } from "./queue/fila.js";
import { criarConectores } from "./services/conectores.js";
import { criarApp } from "./web/app.js";
import { iniciarWorker } from "./worker/index.js";

process.env.TZ ??= env.TZ_CLINICA;

const papel = env.APP_ROLE;

// Migrações rodam no web (ou "all"); o worker espera o banco já migrado.
if (papel !== "worker") await migrar(db);

const fila = await iniciarFila(env.DATABASE_URL, papel === "web" ? "web" : "worker");
const ctx = { db, env, fila, totp: new Totp(env.APP_SECRET), conectores: criarConectores(env, db) };

let app: Awaited<ReturnType<typeof criarApp>> | null = null;
if (papel !== "worker") {
  app = await criarApp(ctx);
  await app.listen({ port: env.PORT, host: env.HOST });
}
if (papel !== "web") await iniciarWorker(ctx);

console.log(`[painel] papel=${papel} · MedX escrita=${env.MEDX_ESCRITA} · WhatsApp envio=${env.WA_ENVIO} · Pix=${env.MP_COBRANCA}`);

async function encerrar(sinal: string) {
  console.log(`[painel] ${sinal}: encerrando`);
  await app?.close();
  await fila.stop({ graceful: true, timeout: 20_000 });
  await sqlClient.end({ timeout: 5 });
  process.exit(0);
}
process.on("SIGTERM", () => void encerrar("SIGTERM"));
process.on("SIGINT", () => void encerrar("SIGINT"));
