import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Db } from "./client.js";

// dist/server/db -> raiz do projeto; src/server/db (tsx) idem.
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

export async function migrar(db: Db) {
  await db.execute("create extension if not exists pgcrypto");
  await migrate(db, { migrationsFolder: path.join(raiz, "drizzle") });
}
