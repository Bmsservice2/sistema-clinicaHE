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
// O botão fica em Conversas: quem abre Conversas e vê o botão precisa abrir a Agenda (com a trava de 28/12, só o admin).
confere("todo perfil que vê o botão (e abre Conversas) abre a tela Agenda", ORDEM_PERFIS.filter((p) => veBotao(p) && telasDoPerfil(p).includes("conversas")).every((p) => p === "admin" || telasDoPerfil(p).includes("agenda")));

// Trava de 28/12 (pedido do usuário): fora do admin BMS, só Financeiro, Aplicações e Estoque.
etapa("Trava de telas fora do admin BMS (28/12)");
const LIBERADAS = ["financeiro", "aplicacoes", "estoque"];
for (const p of ORDEM_PERFIS.filter((x) => x !== "admin"))
  confere(`${p}: só telas entre Financeiro, Aplicações e Estoque (${telasDoPerfil(p).join(", ") || "nenhuma"})`, telasDoPerfil(p).every((t) => LIBERADAS.includes(t)));
confere("direção vê Financeiro, Aplicações e Estoque", LIBERADAS.every((t) => telasDoPerfil("direcao").includes(t)));
confere("admin continua vendo todas as telas", telasDoPerfil("admin").length >= 12);

/**
 * Enfermagem (HE-01/02/04, reunião de 25/11): só Aplicações e Estoque. Confere as telas do /api/auth/eu e que
 * as escritas da direção e das outras áreas dão 403. Todas estas rotas recusam no exigir() (ou logo no começo
 * da rota), antes de ler o corpo ou o banco: nada é gravado.
 */
async function confereEnfermagem(chama) {
  etapa("Enfermagem: só Aplicações e Estoque");
  const [, eu] = await chama("GET", "/api/auth/eu");
  const telas = (eu?.telas ?? []).map((t) => t.chave);
  confere("/api/auth/eu: telas = exatamente aplicacoes e estoque", JSON.stringify(telas) === JSON.stringify(["aplicacoes", "estoque"]), telas);
  confere("/api/auth/eu: sem estoque:aprovar_pedido nem agenda", !(eu?.permissoes ?? []).some((p) => p === "estoque:aprovar_pedido" || p.startsWith("agenda:")), eu?.permissoes);
  for (const rota of ["/api/aplicacoes", "/api/aplicacoes/baixas", "/api/estoque", "/api/compras"]) {
    const [st, j] = await chama("GET", rota);
    confere(`GET ${rota} → 200`, st === 200, j?.erro ?? st);
    if (rota === "/api/compras" && st === 200) confere("Pedidos de compra: podeAprovar = false (sem botão Aprovar/Devolver)", j.podeAprovar === false, j.podeAprovar);
  }
  const uuid = "00000000-0000-4000-8000-000000000000";
  const proibidas = [
    // Estoque: o que é da direção.
    ["POST", `/api/compras/${uuid}/aprovar`],
    ["POST", `/api/compras/${uuid}/devolver`],
    ["GET", `/api/compras/${uuid}/receita`],
    ["POST", "/api/fornecedores"],
    ["POST", "/api/estoque/itens/1"],
    ["POST", "/api/estoque/itens/1/deixar"],
    ["POST", "/api/estoque/itens/1/compra"],
    // Aplicações: cadastro de protocolo e dose é da direção; mensagem ao paciente é da recepção.
    ["POST", "/api/aplicacoes/protocolos"],
    ["POST", "/api/aplicacoes/insumos"],
    ["POST", `/api/aplicacoes/tratamentos/${uuid}/avisar-fim`],
    // Outras áreas.
    ["POST", "/api/agenda/conferir"],
    ["GET", "/api/agenda/sinal"],
    ["GET", "/api/confirmacoes"],
    ["GET", "/api/vagas"],
    ["GET", "/api/retornos"],
    ["POST", `/api/conversas/${uuid}/enviar`],
    ["POST", "/api/financeiro/contas"],
    ["GET", "/api/financeiro/a-receber"],
    ["PUT", "/api/regras/consulta.valor"],
    ["POST", "/api/usuarios"],
    ["GET", "/api/auditoria"],
    ["POST", "/api/reativacao/lotes"],
    ["PUT", "/api/modulos/financeiro"],
    ["GET", "/api/direcao"],
    ["GET", "/api/integracoes"],
  ];
  for (const [m, rota] of proibidas) {
    const [st] = await chama(m, rota, m === "GET" ? undefined : {});
    confere(`${m} ${rota} → 403`, st === 403, st);
  }
}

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
      if (perfil === "enfermagem") await confereEnfermagem(cliente(s.cookie));
      // O menu só lista as telas do perfil.
      const [, menu] = await cliente(s.cookie)("GET", "/api/menu");
      if (menu) confere(`${perfil}: /api/menu respondeu`, Array.isArray(menu) || typeof menu === "object", menu);
      // Sino e menu: só contadores das telas do perfil (ex.: comercial lê a agenda, mas não tem a tela Agenda).
      const fora = Object.keys(menu?.contadores ?? {}).filter((k) => !telasDoPerfil(perfil).includes(k));
      confere(`${perfil}: /api/menu só conta telas do perfil`, fora.length === 0, fora);
    }
  } finally {
    for (const id of criados) await adm.chama("DELETE", `/api/usuarios/${id}`);
  }
} else {
  aviso("Produção: só a conta admin foi conferida (não criamos contas de teste em produção).");
}

fim("Permissões");
