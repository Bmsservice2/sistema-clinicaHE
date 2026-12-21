// Conferência SÓ DE LEITURA de um painel no ar (produção). Não cria, não altera e não apaga nada.
// Entrar gera um registro "entrou no painel" da conta admin (fica escondido; dá para apagar em Meus registros).
// Uso (da raiz do repositório, depois de `npm run build`): PAINEL_URL=… PAINEL_EMAIL=… PAINEL_SENHA=… node .claude/skills/testar-painel/scripts/producao.mjs
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { BASE, entrarAdmin, etapa, confere, aviso, fim, ORDEM_PERFIS } from "./comum.mjs";

const raiz = process.cwd();

// ───── 1. No ar ─────
etapa(`Servidor ${BASE}`);
const saude = await fetch(BASE + "/api/saude").then((r) => r.json()).catch((e) => ({ erro: String(e) }));
confere("/api/saude responde ok (banco ligado)", saude.ok === true, saude);

// ───── 2. Versão publicada = versão do código ─────
etapa("Versão publicada");
const html = await fetch(BASE + "/").then((r) => r.text());
const scripts = [...html.matchAll(/src="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
confere("a página aponta para o pacote do painel", scripts.length > 0, html.slice(0, 200));
const bundle = (await Promise.all(scripts.map((s) => fetch(BASE + s).then((r) => r.text())))).join("\n");
const novidades = fs.readFileSync(path.join(raiz, "web/src/novidades.ts"), "utf8");
const ultimaNovidade = novidades.match(/id: "([^"]+)"/)?.[1];
const commit = execSync("git log -1 --format='%h %s'", { cwd: raiz }).toString().trim();
confere(`a novidade mais nova do código ("${ultimaNovidade}") está no ar`, !!ultimaNovidade && bundle.includes(ultimaNovidade), "o Redeploy ainda não pegou a última versão");
const local = path.join(raiz, "dist/web/index.html");
if (fs.existsSync(local)) {
  const locais = [...fs.readFileSync(local, "utf8").matchAll(/src="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  if (locais.join() === scripts.join()) console.log(`  ✅ o pacote no ar é idêntico ao build local (${commit})`);
  else console.log(`  ℹ️  o nome do pacote no ar difere do build local: é normal (o servidor compila em outro ambiente). A conferência que vale é a da novidade acima.`);
}

// Política de privacidade pública (link usado na autorização do Google para o Gmail da clínica).
const priv = await fetch(BASE + "/privacidade").then(async (r) => ({ status: r.status, tipo: r.headers.get("content-type") || "", corpo: await r.text() })).catch((e) => ({ status: 0, tipo: "", corpo: String(e) }));
confere("/privacidade abre sem login (política de privacidade)", priv.status === 200 && priv.tipo.includes("text/html") && priv.corpo.includes("Política de Privacidade"), `${priv.status} ${priv.tipo}`);

// ───── 3. Conta admin ─────
etapa("Entrar como admin BMS");
const { chama, eu } = await entrarAdmin();
confere("entrou e o perfil é admin", eu.perfil === "admin", eu.perfil);
const [, euJ] = await chama("GET", "/api/auth/eu");
confere("/api/auth/eu traz novidadeVista e dispensa2fa", euJ && "novidadeVista" in euJ && "dispensa2fa" in euJ, Object.keys(euJ || {}));

// ───── 4. Usuários ─────
etapa("Usuários e perfis");
const [stU, usuarios] = await chama("GET", "/api/usuarios");
confere("lista de usuários abre", stU === 200 && Array.isArray(usuarios), stU);
if (Array.isArray(usuarios)) {
  const ok = usuarios.every((x, i) => {
    if (!i) return true;
    const a = usuarios[i - 1];
    const pa = ORDEM_PERFIS.indexOf(a.perfil), pb = ORDEM_PERFIS.indexOf(x.perfil);
    return pa < pb || (pa === pb && a.nome.localeCompare(x.nome, "pt-BR") <= 0);
  });
  confere("ordem: nível do perfil, depois alfabética", ok, usuarios.map((x) => `${x.perfil}:${x.nome}`));
  confere("cada conta traz o estado do 2FA", usuarios.every((x) => "dispensa2fa" in x));
  const admins = usuarios.filter((x) => x.perfil === "admin" && x.ativo !== false).length;
  confere("existe ao menos um admin ativo", admins >= 1, admins);
  const teste = usuarios.filter((x) => x.email?.endsWith("@teste.local"));
  confere("nenhuma conta de teste (@teste.local) em produção", teste.length === 0, teste.map((x) => x.email));
}

// ───── 5. Auditoria ─────
etapa("Auditoria");
const [stA, ev] = await chama("GET", "/api/auditoria?limite=500");
confere("auditoria abre", stA === 200 && Array.isArray(ev), stA);
if (Array.isArray(ev)) confere("não mostra registros de conta admin", ev.every((e) => e.perfil !== "admin"), ev.filter((e) => e.perfil === "admin").length);
const [stF, evF] = await chama("GET", "/api/auditoria?limite=50&acao=auth.");
confere("filtro por área (Acessos) funciona", stF === 200 && evF.every((e) => e.acao.startsWith("auth.")), stF);
const [stM, minhas] = await chama("GET", "/api/auditoria/minhas?limite=5");
confere("'Meus registros' existe e lista os da própria conta", stM === 200 && Array.isArray(minhas), stM);
const [stP] = await chama("GET", "/api/auditoria/pessoas");
confere("lista de pessoas da auditoria abre", stP === 200, stP);

// ───── 6. Barra da IA ─────
etapa("Barra de uso da IA");
const [stI, uso] = await chama("GET", "/api/ia/uso");
confere("/api/ia/uso responde", stI === 200, stI);
const [, regras] = await chama("GET", "/api/regras");
const lista = Array.isArray(regras) ? regras : regras?.regras ?? [];
const regraMes = lista.find((r) => r.chave === "ia.limite_mensal_usd");
confere("a regra ia.limite_mensal_usd existe", !!regraMes, lista.map((r) => r.chave));
if (uso && regraMes) {
  confere("limite da barra = valor da regra", Number(regraMes.valor) === uso.limiteMensalUsd, { regra: regraMes.valor, barra: uso.limiteMensalUsd });
  if (uso.limiteMensalUsd !== 27.1) aviso(`limite do mês em US$ ${uso.limiteMensalUsd} (o previsto na cotação é US$ 27,10): alguém mudou na Base de regras?`);
  confere("gasto ≥ 0 e gasto de hoje ≤ gasto do mês", uso.gastoUsd >= 0 && uso.gastoHojeUsd <= uso.gastoUsd + 1e-9, uso);
  const somaFin = uso.porFinalidade.reduce((t, f) => t + f.custoUsd, 0);
  confere("a tabela por tarefa soma o gasto do mês", Math.abs(somaFin - uso.gastoUsd) < 1e-4, { somaFin, gasto: uso.gastoUsd });
  if (uso.projecaoUsd != null) confere("estimativa = gasto ÷ dias corridos × dias do mês", Math.abs(uso.projecaoUsd - (uso.gastoUsd / uso.diasCorridos) * uso.diasNoMes) < 1e-3, uso);
  const pct = uso.limiteMensalUsd > 0 ? (uso.gastoUsd / uso.limiteMensalUsd) * 100 : 100;
  console.log(`  ℹ️  uso do mês: ${pct.toFixed(2)}% · ${uso.chamadas} chamadas · ${uso.tokens.total} tokens`);
}

// ───── 7. Integrações e prontidão ─────
etapa("Integrações e prontidão");
const [stPr, pr] = await chama("GET", "/api/integracoes/prontidao");
confere("prontidão abre", stPr === 200, stPr);
if (pr) console.log(`  ℹ️  prontidão: ${JSON.stringify(pr).slice(0, 400)}`);
const [stIn, integ] = await chama("GET", "/api/integracoes");
confere("integrações abre", stIn === 200, stIn);

// ───── 8. Caixa de cobranças (e-mail) ─────
etapa("Caixa de cobranças (e-mail)");
const conector = (nome) => integ?.conectores?.find((c) => c.conector === nome);
const sinc = (chave) => integ?.sincronizacoes?.find((x) => x.chave === chave);
const horasDesde = (d) => (d ? (Date.now() - new Date(d).getTime()) / 3600_000 : Infinity);
const [, caixa] = await chama("GET", "/api/financeiro/emails");
const email = conector("email");
if (!email?.detalhes?.configurado) aviso("caixa de cobranças sem credencial (Gmail ou Microsoft 365)");
else {
  confere("acesso à caixa funcionando (conector e-mail verde)", email.ok === true, email.ultimoErro);
  confere("a caixa lida é a da regra financeiro.email_caixa", caixa?.conectado === true && !!caixa?.caixa, caixa?.caixa);
  if (caixa?.caixa?.endsWith("@bmsservice.com.br")) aviso(`a caixa ainda é a de teste da BMS (${caixa.caixa})`);
  const le = sinc("financeiro.email");
  confere("última leitura da caixa sem erro", le?.ok === true, le?.resumo);
  confere("a caixa foi lida nas últimas 2 h (lê a cada 30 min)", horasDesde(le?.executadaEm) < 2, le?.executadaEm);
  confere("nenhum e-mail lido com erro", (caixa?.resumo?.erros ?? 0) === 0, caixa?.resumo);
  const resumo = sinc("financeiro.resumo");
  if (resumo) confere("último resumo da direção enviado", resumo.ok === true || /desligado|fim de semana|nada/i.test(resumo.resumo ?? ""), resumo.resumo);
  else aviso("o resumo da direção ainda não rodou");
}
const privacidade = await fetch(BASE + "/privacidade").then((r) => r.text()).catch(() => "");
confere("a política de privacidade cita o e-mail de contato e o Uso Limitado do Google", privacidade.includes("Uso Limitado") && privacidade.includes("@"));

// ───── 9. WhatsApp ─────
etapa("WhatsApp (Meta)");
const vt = await fetch(BASE + "/webhooks/meta?hub.mode=subscribe&hub.verify_token=codigo-errado-de-teste&hub.challenge=1").then((r) => r.status).catch(() => 0);
confere("webhook da Meta recusa código de verificação errado (403)", vt === 403, vt);
const wa = conector("whatsapp");
if (!wa?.detalhes?.configurado) aviso("WhatsApp ainda sem credenciais do número real (WA_*): conferências do número puladas");
else {
  confere("conector do WhatsApp verde (token e número)", wa.ok === true, wa.ultimoErro);
  confere("número conectado informado pela Meta", !!wa.detalhes?.display_phone_number, wa.detalhes);
  console.log(`  ℹ️  número ${wa.detalhes?.display_phone_number} · nome "${wa.detalhes?.verified_name}" · qualidade ${wa.detalhes?.quality_rating ?? "?"} · limite ${wa.detalhes?.messaging_limit_tier ?? "?"}`);
  if (wa.detalhes?.quality_rating && wa.detalhes.quality_rating !== "GREEN") aviso(`qualidade do número na Meta: ${wa.detalhes.quality_rating}`);
}
console.log(`  ℹ️  envio pelo WhatsApp: ${integ?.modos?.whatsappEnvio ?? "?"}`);
{
}

fim("Produção (só leitura)");
