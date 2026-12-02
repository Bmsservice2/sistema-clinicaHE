import { db, sqlClient } from "./client.js";
import { migrar } from "./migrate.js";

await migrar(db);
console.log("migrações aplicadas");
await sqlClient.end();
