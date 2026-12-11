/**
 * npm run demo -- carregar     (em produção só com DEMO_PERMITIDO=1)
 * npm run demo -- limpar       (apaga só o que é demonstração)
 * O mesmo pela tela: Integrações › Dados de demonstração (admin).
 */
import { db, sqlClient } from "../db/client.js";
import { migrar } from "../db/migrate.js";
import { carregarDemo, limparDemo } from "../services/demo.js";

const acao = process.argv[2];
if (acao !== "carregar" && acao !== "limpar") {
  console.error("Uso: npm run demo -- carregar | limpar");
  process.exit(1);
}
if (acao === "carregar" && process.env.NODE_ENV === "production" && process.env.DEMO_PERMITIDO !== "1") {
  console.error("Em produção, rode com DEMO_PERMITIDO=1 (ou use a tela Integrações › Dados de demonstração).");
  process.exit(1);
}
await migrar(db);
if (acao === "carregar") console.log(await carregarDemo(db));
else {
  await limparDemo(db);
  console.log("Dados de demonstração apagados.");
}
await sqlClient.end();
