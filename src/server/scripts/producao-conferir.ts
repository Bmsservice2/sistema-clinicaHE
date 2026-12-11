/**
 * Prontidão para a produção (virada de 22/12). No terminal do container web no Coolify:
 *   npm run producao:conferir
 * Só lê. "falta" bloqueia a virada; "aviso" é de etapa posterior. Também em Integrações.
 */
import { db, sqlClient } from "../db/client.js";
import { env } from "../env.js";
import { prontidao } from "../services/prontidao.js";

const r = await prontidao(db, env);
const marca = { ok: "✔", falta: "✘", aviso: "!" } as const;
let grupo = "";
for (const i of r.itens) {
  if (i.grupo !== grupo) console.log(`\n${(grupo = i.grupo)}`);
  console.log(`  ${marca[i.situacao]} ${i.item} — ${i.detalhe}`);
}
console.log(r.faltas ? `\n✘ ${r.faltas} item(ns) impedem a virada · ${r.avisos} aviso(s).` : `\n✔ Pronto para a virada · ${r.avisos} aviso(s).`);
process.exitCode = r.faltas ? 1 : 0;
await sqlClient.end();
