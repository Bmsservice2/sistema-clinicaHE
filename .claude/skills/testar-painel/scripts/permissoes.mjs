// Matriz de acesso: cada rota GET da API × cada perfil, conferida contra a MATRIZ de permissões do código.
// Local: cria uma conta de teste por perfil (…@teste.local), confere e apaga. Produção: só a conta admin, só leitura.
// Rodar da raiz do repositório, depois de `npm run build`.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { LOCAL, entrar, entrarAdmin, cliente, etapa, confere, aviso, fim, ORDEM_PERFIS } from "./comum.mjs";

const raiz = process.cwd();
const { pode, telasDoPerfil } = await import(pathToFileURL(path.join(raiz, "dist/server/auth/permissoes.js")).href);

// Rotas que o código restringe à conta admin dentro da própria rota (além da permissão).
const SO_ADMIN = new Set(["/api/auditoria/minhas", "/api/modulos"]);
// Em produção não chamamos rotas que gravam registro de acesso a dados de paciente (LGPD).
const PULAR_EM_PRODUCAO = new Set(["/api/lgpd/titular", "/api/lgpd/titular/exportar"]);

/** Lê os arquivos de rotas e devolve [{ rota, perm|null }] das rotas GET sem parâmetro. */
function rotasGet() {
  const pasta = path.join(raiz, "src/server/web/routes");
  const lista = [];
  for (const arq of fs.readdirSync(pasta).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    const src = fs.readFileSync(path.join(pasta, arq), "utf8");
    const consts = {};
    for (const m of src.matchAll(/const (\w+) = \{ preHandler: exigir\((?:"([^"]+)")?\) \}/g)) consts[m[1]] = m[2] ?? null;
    for (const m of src.matchAll(/app\.get\("(\/api\/[^"]+)",\s*(\{ preHandler: exigir\((?:"([^"]+)")?\) \}|(\w+)|async)/g)) {
      const rota = m[1];
      if (rota.includes("/:")) continue;
      let perm;
      if (m[2].startsWith("{")) perm = m[3] ?? null;
      else if (m[4] && m[4] in consts) perm = consts[m[4]];
      else perm = "sessao-livre"; // sem exigir(): rota pública ou que confere a sessão por conta própria
      lista.push({ rota, perm, arq });
    }
  }
  return lista;
}

const rotas = rotasGet();
etapa(`Rotas GET encontradas no código: ${rotas.length}`);
confere("achou as rotas principais", ["/api/inicio", "/api/usuarios", "/api/auditoria", "/api/ia/uso"].every((r) => rotas.some((x) => x.rota === r)));

async function conferePerfil(perfil, chama) {
  etapa(`Perfil ${perfil}`);
  let erros = 0;
  for (const { rota, perm } of rotas) {
    if (!LOCAL && PULAR_EM_PRODUCAO.has(rota)) continue;
    if (perm === "sessao-livre") continue;
    const [st, j] = await chama("GET", rota);
    const deve = (perm === null || pode(perfil, perm)) && (!SO_ADMIN.has(rota) || perfil === "admin");
    const certo = deve ? st !== 401 && st !== 403 && st < 500 : st === 403;
    if (!certo) erros++;
    if (!certo || st >= 500) confere(`${rota} (${perm ?? "só sessão"}) → ${st}, esperado ${deve ? "acesso" : "403"}`, certo, j?.erro);
  }
  confere(`${perfil}: todas as rotas com o acesso certo`, erros === 0);
}

// Botão "Agendar e cobrar sinal" (ficha da conversa): só para quem marca consulta e abre a Agenda.
etapa('Botão "Agendar e cobrar sinal"');
const veBotao = (p) => pode(p, "cobranca:criar") && pode(p, "agenda:gravar");
const conversasSrc = fs.readFileSync(path.join(raiz, "web/src/pages/Conversas.tsx"), "utf8");
confere("a tela exige cobranca:criar e agenda:gravar para mostrar o botão", /pode\("cobranca:criar"\) && pode\("agenda:gravar"\)/.test(conversasSrc));
confere("recepção e direção veem o botão", veBotao("recepcao") && veBotao("direcao"));
confere("comercial e enfermagem não veem o botão", !veBotao("comercial") && !veBotao("enfermagem"));
confere("todo perfil que vê o botão abre a tela Agenda", ORDEM_PERFIS.filter(veBotao).every((p) => p === "admin" || telasDoPerfil(p).includes("agenda")));

const adm = await entrarAdmin();
await conferePerfil("admin", adm.chama);

if (LOCAL) {
  const criados = [];
  try {
    for (const perfil of ORDEM_PERFIS.filter((p) => p !== "admin")) {
      const email = `perm.${perfil}.${Date.now()}@teste.local`;
      const [st, u] = await adm.chama("POST", "/api/usuarios", { nome: `Teste ${perfil}`, email, perfil, senha: "senhainicial123" });
      if (st !== 200) { confere(`criar conta ${perfil}`, false, u); continue; }
      criados.push(u.id);
      const s0 = await entrar(email, "senhainicial123");
      // Conta nova é obrigada a trocar a senha antes de usar qualquer tela.
      const [bloq] = await cliente(s0.cookie)("GET", "/api/inicio");
      confere(`${perfil}: conta nova bloqueada até trocar a senha (403)`, bloq === 403, bloq);
      await cliente(s0.cookie)("POST", "/api/auth/senha", { atual: "senhainicial123", nova: "TrocaTeste2026" });
      const s = await entrar(email, "TrocaTeste2026");
      await conferePerfil(perfil, cliente(s.cookie));
      // O menu só lista as telas do perfil.
      const [, menu] = await cliente(s.cookie)("GET", "/api/menu");
      if (menu) confere(`${perfil}: /api/menu respondeu`, Array.isArray(menu) || typeof menu === "object", menu);
    }
  } finally {
    for (const id of criados) await adm.chama("DELETE", `/api/usuarios/${id}`);
  }
} else {
  aviso("Produção: só a conta admin foi conferida (não criamos contas de teste em produção).");
}

fim("Permissões");
