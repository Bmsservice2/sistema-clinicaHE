/**
 * Teste de instalação da Claude API. No terminal do container web no Coolify:
 *   npm run ia:teste              → grátis: confere a chave, os dois modelos e estima o custo
 *   npm run ia:teste -- --chamar  → 1 classificação + 1 rascunho numa conversa fictícia (≈ US$ 0,01; precisa de crédito)
 * Nenhum dado de paciente entra: a conversa é inventada. A chamada paga fica em ia_chamadas (finalidade "teste").
 */
import Anthropic from "@anthropic-ai/sdk";
import { custoUsd, type UsoIa } from "../connectors/claude/cliente.js";
import { db, sqlClient } from "../db/client.js";
import { iaChamadas } from "../db/schema.js";
import { env } from "../env.js";
import { criarConectores } from "../services/conectores.js";
import { montarBase } from "../services/ia.js";
import { gastoIaHoje } from "../services/iaOrcamento.js";
import { lerRegra } from "../services/regras.js";

const chamar = process.argv.includes("--chamar");
const claude = criarConectores(env, db).claude;
if (!claude) {
  console.error("ANTHROPIC_API_KEY vazia. Coloque a chave nas variáveis do Coolify (web e worker) e faça o redeploy.");
  process.exit(1);
}

const turnos = [
  { quem: "paciente" as const, texto: "Oi, boa tarde! Vi o anúncio de vocês. Quanto custa a consulta com o Dr. João?" },
  { quem: "clinica" as const, texto: "Oi! Tudo bem? A consulta é conjunta, endocrinologia e nutrição no mesmo dia." },
  { quem: "paciente" as const, texto: "Achei um pouco caro, vou pensar. Vocês têm horário em janeiro?" },
];

try {
  const s = await claude.saude();
  console.log(`✔ Chave válida. Modelos: rascunho ${s.rascunho} · classificação ${s.classificacao}`);
  const base = await montarBase(db);
  const tokensBase = await claude.contarTokens(base);
  const est = custoUsd(env.CLAUDE_MODELO_RASCUNHO, { input_tokens: tokensBase + 600, output_tokens: 250 });
  console.log(`✔ Base da clínica: ${tokensBase} tokens. Rascunho estimado: ~US$ ${est.toFixed(4)} (menos com o cache).`);
  console.log(`  Gasto hoje: US$ ${(await gastoIaHoje(db)).toFixed(4)} · limite diário: US$ ${await lerRegra(db, "ia.limite_diario_usd")}`);

  if (!chamar) {
    console.log("\nNada foi cobrado. Com crédito na conta, rode: npm run ia:teste -- --chamar");
  } else {
    const registrar = (finalidade: string, u: UsoIa) =>
      db.insert(iaChamadas).values({
        finalidade,
        modelo: u.modelo,
        tokensEntrada: u.tokensEntrada,
        tokensSaida: u.tokensSaida,
        tokensCacheLidos: u.tokensCacheLidos,
        tokensCacheGravados: u.tokensCacheGravados,
        custoUsd: String(u.custoUsd),
        duracaoMs: u.duracaoMs,
        stopReason: u.stopReason,
      });
    const c = await claude.classificar({ turnos });
    await registrar("teste", c.uso);
    console.log(`\n✔ Classificação (${c.uso.modelo}, ${c.uso.duracaoMs} ms, US$ ${c.uso.custoUsd}):`, c.resultado);
    const r = await claude.rascunhar({ base, ficha: { primeiro_nome: "Teste" }, turnos, classificacao: c.resultado });
    await registrar("teste", r.uso);
    console.log(`✔ Rascunho (${r.uso.modelo}, ${r.uso.duracaoMs} ms, US$ ${r.uso.custoUsd}):\n  ${r.resultado.texto}`);
    console.log(`  Trechos da base: ${r.resultado.trechos_usados.join(", ") || "—"} · encaminhar ao Dr. João: ${r.resultado.encaminhar_dr_joao}`);
  }
} catch (e) {
  if (e instanceof Anthropic.AuthenticationError) console.error("✘ Chave recusada (401). Confira se copiou a chave inteira, sem espaço.");
  else if (e instanceof Anthropic.PermissionDeniedError) console.error("✘ A chave não tem permissão (403). Confira o workspace da chave no Console.");
  else if (e instanceof Anthropic.NotFoundError) console.error("✘ Modelo não encontrado (404). Confira CLAUDE_MODELO_* nas variáveis.");
  else if (e instanceof Anthropic.RateLimitError) console.error("✘ Limite de uso (429). Espere um minuto e tente de novo.");
  else if (e instanceof Anthropic.BadRequestError) console.error(`✘ Pedido recusado (400) — sem crédito costuma cair aqui: ${e.message}`);
  else console.error("✘", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await sqlClient.end();
}
