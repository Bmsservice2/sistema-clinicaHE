// Passa por todas as telas no computador (1440), no tablet (em pé 810 e deitado 1080) e no celular (390), SÓ LENDO: abre cada "?" e fecha.
// Confere: erro de JavaScript, erro no console, resposta da API com erro (5xx) ou acesso negado (401/403),
// título da tela, todos os "?" abrindo o balão, e no celular se a tela não "vaza" para o lado.
// Uso (da raiz do repositório): PAINEL_URL=… PAINEL_EMAIL=… PAINEL_SENHA=… node .claude/skills/testar-painel/scripts/telas.cjs [pasta-das-fotos]
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = (process.env.PAINEL_URL || "http://localhost:3999").replace(/\/$/, "");
const PASTA = process.argv[2] || "testes-telas";
// Telas que, pelo desenho, não têm título (h1).
const SEM_TITULO = new Set(["conversas"]);
// As telas são lidas das rotas do código (web/src/main.tsx). Dentro de cada tela, cada aba também é aberta.
const VIEWPORTS = [
  { nome: "computador", width: 1440, height: 900 },
  // A equipe usa o painel principalmente no tablet (iPad: 810 × 1080 em pé, 1080 × 810 deitado).
  { nome: "tablet-em-pe", width: 810, height: 1080 },
  { nome: "tablet-deitado", width: 1080, height: 810 },
  { nome: "celular", width: 390, height: 844 },
];

(async () => {
  if (!process.env.PAINEL_EMAIL || !process.env.PAINEL_SENHA) throw new Error("Defina PAINEL_EMAIL e PAINEL_SENHA.");
  fs.mkdirSync(PASTA, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: VIEWPORTS[0], deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  let rota = "entrar";
  const problemas = [];
  const anota = (vp, r, t) => problemas.push(`[${vp}] /${r}: ${t}`);
  let vpAtual = VIEWPORTS[0].nome;
  p.on("pageerror", (e) => anota(vpAtual, rota, `erro de JavaScript: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && anota(vpAtual, rota, `console: ${m.text().slice(0, 200)}`));
  p.on("response", (r) => {
    const u = new URL(r.url());
    if (!u.pathname.startsWith("/api/")) return;
    if (r.status() >= 500) anota(vpAtual, rota, `API ${r.status()} em ${u.pathname}`);
    else if ((r.status() === 401 || r.status() === 403) && rota !== "entrar") anota(vpAtual, rota, `API ${r.status()} em ${u.pathname} (acesso negado)`);
  });

  // Entra uma vez só (o login tem limite de 10 por minuto).
  await p.goto(BASE + "/");
  await p.fill("#email", process.env.PAINEL_EMAIL);
  await p.fill("#senha", process.env.PAINEL_SENHA);
  await p.click("button.primario");
  await p.waitForSelector("nav.lateral", { timeout: 15000 });
  await p.waitForTimeout(800);
  const main = fs.readFileSync(path.join(process.cwd(), "web/src/main.tsx"), "utf8");
  const rotas = [...new Set([...main.matchAll(/<Route path="\/([a-z0-9-]+)"/g)].map((m) => m[1]))];
  // Telas com abas em botões (.chip) que a passada de abas não abre: entram como rotas próprias, com a ?aba=.
  if (rotas.includes("estoque")) rotas.splice(rotas.indexOf("estoque") + 1, 0, "estoque?aba=pedidos", "estoque?aba=fornecedores");
  const arquivo = (r) => r.replace(/[?=&]/g, "-");
  console.log(`Telas: ${rotas.length} (${rotas.join(", ")})`);

  /** Abre e fecha cada "?" que está dentro da tela (pula os do menu lateral fechado no celular). */
  async function conferirAjudas(vp, r, rotulo) {
    const botoes = p.locator(".ajuda-botao:visible");
    const n = await botoes.count();
    let abriu = 0, conferidos = 0;
    for (let i = 0; i < n; i++) {
      const bt = botoes.nth(i);
      try {
        await bt.scrollIntoViewIfNeeded({ timeout: 2000 });
        const bb = await bt.boundingBox();
        if (!bb || bb.x + bb.width <= 0 || bb.x >= vp.width) continue; // fora da tela (menu lateral fechado)
        conferidos++;
        await bt.click({ timeout: 2000 });
        const balao = p.locator(".ajuda-balao");
        await balao.waitFor({ timeout: 1500 });
        const txt = (await balao.textContent()) || "";
        if (txt.trim().length > 10) abriu++;
        else anota(vp.nome, r, `${rotulo}: "?" nº ${i + 1} abriu balão vazio`);
        await p.keyboard.press("Escape");
        await balao.waitFor({ state: "detached", timeout: 1000 }).catch(() => anota(vp.nome, r, `${rotulo}: "?" nº ${i + 1} não fechou com Esc`));
      } catch (e) {
        anota(vp.nome, r, `${rotulo}: "?" nº ${i + 1} não abriu (${String(e.message).split("\n")[0]})`);
      }
    }
    return { conferidos, abriu };
  }

  let totalAjuda = 0;
  const resumo = [];
  for (const vp of VIEWPORTS) {
    vpAtual = vp.nome;
    await p.setViewportSize({ width: vp.width, height: vp.height });
    for (const r of rotas) {
      rota = r;
      await p.goto(`${BASE}/${r}`);
      // A tela atualiza sozinha de tempos em tempos, então não dá para esperar a rede parar: espera o título.
      await p.locator("main h1, main .vazio").first().waitFor({ timeout: 10000 }).catch(() => {});
      await p.waitForTimeout(600);
      const u = new URL(p.url());
      const final = u.pathname.slice(1) + (r.includes("?") ? u.search : "");
      if (final !== r) {
        resumo.push(`[${vp.nome}] /${r} → abriu /${final} (sem acesso para este perfil)`);
        continue;
      }
      const titulo = (await p.locator("main h1").first().textContent({ timeout: 1000 }).catch(() => "")) || "";
      if (!titulo.trim() && !SEM_TITULO.has(r)) anota(vp.nome, r, "tela sem título (h1)");
      let { conferidos: n, abriu } = await conferirAjudas(vp, r, "tela");
      if (!n) anota(vp.nome, r, 'tela sem nenhum "?"');
      // Cada aba da tela (só troca o que aparece; não grava nada).
      // Só a primeira fileira de abas da tela (sub-abas aparecem e somem conforme a aba escolhida).
      const abas = p.locator("main .abas").first().locator(".aba:visible");
      const nAbas = await abas.count();
      const nomesAbas = [];
      for (let a = 1; a < nAbas; a++) {
        if (a >= (await abas.count())) break;
        const aba = abas.nth(a);
        const nome = ((await aba.textContent({ timeout: 2000 }).catch(() => "")) || "").trim();
        nomesAbas.push(nome);
        await aba.click({ timeout: 2000 }).catch(() => anota(vp.nome, r, `aba ${nome} não abriu`));
        await p.waitForTimeout(700);
        const x = await conferirAjudas(vp, r, `aba ${nome}`);
        n += x.conferidos;
        abriu += x.abriu;
      }
      if (nAbas > 1) {
        await p.screenshot({ path: path.join(PASTA, `${vp.nome}-${arquivo(r)}-ultima-aba.png`), fullPage: true });
        await abas.first().click({ timeout: 2000 }).catch(() => {});
        await p.waitForTimeout(400);
      }
      totalAjuda += n;
      // Etiquetas que passam da borda do cartão e blocos empilhados colados (sem espaço entre eles).
      const visual = await p.evaluate(() => {
        const out = [];
        for (const e of document.querySelectorAll("main .pilula")) {
          if (!e.offsetParent) continue;
          const pai = e.closest(".cartao, .cartao-sinal, .kpi, .lateral-bloco");
          if (!pai) continue;
          // Dentro de uma tabela que rola para o lado, passar da borda é o esperado.
          let rola = false;
          for (let x = e.parentElement; x && x !== pai; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX)) rola = true;
          if (rola) continue;
          const r = e.getBoundingClientRect(), q = pai.getBoundingClientRect();
          if (r.right > q.right + 1) out.push(`etiqueta "${(e.textContent || "").trim().slice(0, 30)}" passa da borda do bloco`);
        }
        for (const g of document.querySelectorAll("main :is(.g2, .g3, .g-larga, .g-inicio, .grade)")) {
          const k = [...g.children].filter((e) => e.offsetParent && e.matches(".cartao, section"));
          for (let i = 1; i < k.length; i++) {
            const a = k[i - 1].getBoundingClientRect(), b = k[i].getBoundingClientRect();
            if (b.top >= a.bottom - 1 && b.top - a.bottom < 10) out.push(`blocos colados (${Math.round(b.top - a.bottom)}px entre eles)`);
          }
        }
        // O cartão que pede atenção mostra a bolinha (um CSS de design já a escondeu sem querer).
        for (const k of document.querySelectorAll("main .kpi.destaque")) {
          const d = getComputedStyle(k, "::after");
          if (!k.offsetParent) continue;
          if (d.display === "none" || d.content === "none" || parseFloat(d.width) < 4) out.push("cartão em destaque sem a bolinha de atenção");
        }
        // Cores de aviso que um CSS de design já anulou sem querer (28/12): faixa vermelha do atrasado,
        // texto vermelho de negativo/vencido e laranja de urgência diferente do amarelo.
        const rgb = (c) => (c.match(/\d+(\.\d+)?/g) || []).map(Number);
        for (const li of document.querySelectorAll("main .fila li.atrasado")) {
          if (!li.offsetParent) continue;
          const s = getComputedStyle(li);
          const [r, g] = rgb(s.borderTopColor);
          const [sr, sg] = rgb(s.boxShadow || "");
          if (!(s.boxShadow && s.boxShadow !== "none" && sr > sg + 40) && !(r > g + 40)) out.push("linha atrasada da fila sem a faixa/borda vermelha");
        }
        for (const e of document.querySelectorAll("main .texto-vermelho")) {
          if (!e.offsetParent || !(e.textContent || "").trim() || e.closest(".escuro")) continue;
          const [r, g] = rgb(getComputedStyle(e).color);
          if (!(r > g + 40)) out.push(`texto vermelho sem cor vermelha ("${(e.textContent || "").trim().slice(0, 30)}")`);
        }
        const laranja = [...document.querySelectorAll("main .pilula.p-laranja")].find((e) => e.offsetParent);
        const amarelo = [...document.querySelectorAll("main .pilula.p-amarelo")].find((e) => e.offsetParent);
        if (laranja && amarelo && !laranja.closest(".escuro") && !amarelo.closest(".escuro") && getComputedStyle(laranja).color === getComputedStyle(amarelo).color)
          out.push("etiqueta laranja (urgente) com a mesma cor da amarela");
        return [...new Set(out)];
      });
      for (const v of visual) anota(vp.nome, r, v);
      const vaza = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (vp.nome !== "computador" && vaza > 1) anota(vp.nome, r, `a tela vaza ${vaza}px para o lado no ${vp.nome}`);
      // No tablet a tabela ocupa a largura do bloco (não fica estreita com o fundo acabando no meio).
      if (vp.nome.startsWith("tablet")) {
        const estreitas = await p.evaluate(() =>
          [...document.querySelectorAll("main table.tabela")].filter((t) => t.offsetParent && getComputedStyle(t).display !== "table" && t.parentElement && t.getBoundingClientRect().width < t.parentElement.getBoundingClientRect().width - 60).length,
        );
        if (estreitas) anota(vp.nome, r, `${estreitas} tabela(s) não ocupam a largura do bloco`);
      }
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({ path: path.join(PASTA, `${vp.nome}-${arquivo(r)}.png`), fullPage: true });
      resumo.push(`[${vp.nome}] /${r}: "${titulo.replace("?", "").trim().slice(0, 40)}" · ${n} "?" (${abriu} abriram)${nomesAbas.length ? ` · abas: ${nomesAbas.join(", ")}` : ""}`);
    }
  }
  // Conversas (só lendo): com o menu aberto em 1370 px a ficha vira gaveta (botão Ficha) e o nome não quebra;
  // em 1700 px as três colunas aparecem.
  rota = "conversas";
  for (const [w, gaveta] of [[1370, true], [1700, false]]) {
    vpAtual = `${w}px`;
    await p.setViewportSize({ width: w, height: 850 });
    await p.evaluate(() => localStorage.removeItem("conversas-larguras"));
    await p.goto(`${BASE}/conversas`);
    await p.locator(".conv").first().click({ timeout: 10000 }).catch(() => anota(vpAtual, rota, "nenhuma conversa para abrir"));
    await p.locator(".conversa-quem b").waitFor({ timeout: 10000 }).catch(() => {});
    const altNome = await p.locator(".conversa-quem b").evaluate((e) => e.getBoundingClientRect().height).catch(() => 0);
    if (!altNome || altNome > 30) anota(vpAtual, rota, `nome no topo da conversa quebrou em mais de uma linha (${altNome}px)`);
    const botao = p.getByRole("button", { name: "Ficha", exact: true });
    const fichaVisivel = await p.locator(".caixa-lateral").isVisible();
    if (gaveta) {
      if (fichaVisivel) anota(vpAtual, rota, "a ficha deveria estar guardada (gaveta) com o menu aberto");
      await botao.click({ timeout: 3000 }).catch(() => anota(vpAtual, rota, "botão Ficha não apareceu"));
      await p.waitForTimeout(400);
      if (!(await p.locator(".caixa-lateral.aberta").isVisible())) anota(vpAtual, rota, "a gaveta da ficha não abriu");
      await p.screenshot({ path: path.join(PASTA, `conversas-${w}-gaveta.png`) });
      await p.getByRole("button", { name: "Fechar", exact: true }).click({ timeout: 3000 }).catch(() => anota(vpAtual, rota, "botão Fechar da ficha não apareceu"));
    } else {
      if (!fichaVisivel) anota(vpAtual, rota, "a ficha deveria aparecer como terceira coluna");
      if (await botao.isVisible()) anota(vpAtual, rota, "o botão Ficha não deveria aparecer com espaço sobrando");
      await p.screenshot({ path: path.join(PASTA, `conversas-${w}.png`) });
    }
    resumo.push(`[${w}px] /conversas: ficha ${gaveta ? "em gaveta" : "em coluna"} conferida`);
  }
  // Formulários no celular (só abre, não salva): Agenda › Nova pré-reserva, Aplicações › Programar sessões
  // (com um tratamento simulado só no navegador) e Aplicações › Protocolos. Cada campo com pelo menos 120 px
  // e tudo (campos e botões) dentro do bloco.
  const conversaId = new URL(p.url()).searchParams.get("c");
  vpAtual = "celular";
  await p.setViewportSize({ width: 390, height: 844 });
  await p.route(/\/api\/aplicacoes$/, async (rt) => {
    const r = await rt.fetch();
    const j = await r.json();
    j.tratamentos = [{ id: "simulado", pacienteNome: "Paciente simulado", procedimento: "SORO SIMULADO", data: new Date().toISOString(), sessoes: 4, sessoesRealizadas: 0, intervaloDias: 7, restantes: 4, programadas: 0, aProgramar: 4, ultimaAplicacao: null, proximaAgendada: null, proximaEsperada: null, atrasado: false, semBaixa: 0, fim: false, fimAvisadoEm: null, conversaId: null, feitas: 0, faltouEm: null, ambiguo: false, sessoesFuturas: [] }, ...(j.tratamentos || [])];
    await rt.fulfill({ response: r, json: j });
  });
  for (const [nome, url, abrir, seletor] of [
    ["agenda (nova pré-reserva)", conversaId ? `/agenda?c=${conversaId}` : null, null, ".form-4"],
    ["aplicacoes (programar sessões)", "/aplicacoes?aba=tratamentos", "Programar", ".form-programar"],
    ["aplicacoes (protocolos)", "/aplicacoes?aba=protocolos", null, ".form-protocolo"],
  ]) {
    rota = nome;
    if (!url) { anota(vpAtual, rota, "sem conversa para abrir o formulário"); continue; }
    await p.goto(BASE + url);
    if (abrir) await p.getByRole("button", { name: abrir, exact: true }).first().click({ timeout: 10000 }).catch(() => anota(vpAtual, rota, `botão ${abrir} não apareceu`));
    const f = p.locator(seletor).first();
    if (!(await f.waitFor({ timeout: 10000 }).then(() => true, () => false))) { anota(vpAtual, rota, "formulário não abriu (pode faltar o MedX ou a permissão)"); continue; }
    const r = await f.evaluate((el) => {
      const c = el.closest(".cartao").getBoundingClientRect();
      const campos = [...el.children].map((x) => x.getBoundingClientRect());
      const botoes = [...el.querySelectorAll("button, input, select")].map((x) => x.getBoundingClientRect());
      return { estreito: campos.filter((x) => x.width < 120).length, fora: [...campos, ...botoes].filter((x) => x.left < c.left - 1 || x.right > c.right + 1).length };
    });
    if (r.estreito) anota(vpAtual, rota, `${r.estreito} campo(s) com menos de 120 px no celular`);
    if (r.fora) anota(vpAtual, rota, `${r.fora} campo(s) ou botão(ões) passam da borda do bloco`);
    await f.screenshot({ path: path.join(PASTA, `celular-form-${nome.split(" ")[0]}-${seletor.slice(6)}.png`) });
    resumo.push(`[celular] ${nome}: formulário conferido`);
  }
  await p.unroute(/\/api\/aplicacoes$/);
  // Financeiro (só lendo): Contas a pagar e Caixa de cobranças mostram no máximo 6 linhas antes de "Ver mais";
  // "Ver mais" acrescenta e "Ver menos" volta a 6. A receber › Quem deve tem cabeçalho e filtros.
  rota = "financeiro";
  vpAtual = "computador";
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`${BASE}/financeiro`);
  if (new URL(p.url()).pathname === "/financeiro") {
    await p.getByRole("tab", { name: "Contas a pagar", exact: true }).click({ timeout: 10000 }).catch(() => anota(vpAtual, rota, "aba Contas a pagar não abriu"));
    // "Todas" (inclui pagas e canceladas) para ter mais de 6 contas; só troca o que aparece.
    await p.getByRole("tab", { name: "Todas", exact: true }).first().click({ timeout: 10000 }).catch(() => anota(vpAtual, rota, "filtro Todas das contas não apareceu"));
    for (const [nome, cartao, linha] of [
      ["Contas a pagar", p.locator(".cartao", { has: p.locator("h2", { hasText: "Contas a pagar" }) }).first(), "tbody tr.clicavel"],
      ["Caixa de cobranças", p.locator(".cartao", { has: p.locator("h3", { hasText: "Caixa de cobranças" }) }).first(), "tbody tr"],
    ]) {
      if (!(await cartao.waitFor({ timeout: 10000 }).then(() => true, () => false))) { resumo.push(`[computador] /financeiro › ${nome}: lista não apareceu (sem dados)`); continue; }
      await p.waitForTimeout(500);
      const antes = await cartao.locator(linha).count();
      if (antes > 6) anota(vpAtual, rota, `${nome}: ${antes} linhas antes de "Ver mais" (máximo 6)`);
      const mais = cartao.getByRole("button", { name: "Ver mais", exact: true });
      if (await mais.isVisible()) {
        if (antes !== 6) anota(vpAtual, rota, `${nome}: "Ver mais" aparece com ${antes} linhas (devia haver 6)`);
        await mais.click();
        const depois = await cartao.locator(linha).count();
        if (depois <= antes || depois > 12) anota(vpAtual, rota, `${nome}: "Ver mais" foi de ${antes} para ${depois} linhas (esperado de 7 a 12)`);
        await cartao.getByRole("button", { name: "Ver menos", exact: true }).click({ timeout: 2000 }).catch(() => anota(vpAtual, rota, `${nome}: "Ver menos" não apareceu`));
        const volta = await cartao.locator(linha).count();
        if (volta !== 6) anota(vpAtual, rota, `${nome}: "Ver menos" deixou ${volta} linhas (esperado 6)`);
        resumo.push(`[computador] /financeiro › ${nome}: 6 linhas, Ver mais → ${depois}, Ver menos → ${volta}`);
      } else resumo.push(`[computador] /financeiro › ${nome}: ${antes} linha(s), sem "Ver mais" (cabe tudo)`);
    }
    await p.getByRole("tab", { name: "A receber", exact: true }).click({ timeout: 10000 }).catch(() => anota(vpAtual, rota, "aba A receber não abriu"));
    const deve = p.locator(".cartao", { has: p.locator("h2", { hasText: "Quem deve" }) }).first();
    if (await deve.waitFor({ timeout: 10000 }).then(() => true, () => false)) {
      if (await deve.locator("table").count()) {
        const cab = ((await deve.locator("thead").textContent()) || "").toLowerCase();
        for (const c of ["paciente", "valor", "parcelas", "vencido desde"]) if (!cab.includes(c)) anota(vpAtual, rota, `Quem deve: cabeçalho sem a coluna "${c}"`);
        const total = await deve.locator("tbody tr").count();
        await deve.getByRole("searchbox", { name: "Buscar paciente" }).fill("zzzz-ninguem");
        if (!(await deve.getByText("Ninguém encontrado com esse filtro.").isVisible())) anota(vpAtual, rota, "Quem deve: busca sem resultado não mostrou o aviso");
        await deve.getByRole("searchbox", { name: "Buscar paciente" }).fill("");
        await deve.getByRole("combobox", { name: "Atraso" }).selectOption("mais");
        const dias = (await deve.locator("tbody tr td:last-child").allTextContents()).map((x) => parseInt(x.match(/há (\d+)/)?.[1] ?? "0", 10));
        if (dias.some((x) => x <= 90)) anota(vpAtual, rota, "Quem deve: filtro mais de 90 dias mostrou atraso menor");
        // As colunas cabem no bloco em 1440 px (sem precisar rolar para o lado).
        const sobra = await deve.locator("table").evaluate((t) => t.scrollWidth - (t.parentElement?.clientWidth ?? t.scrollWidth));
        if (sobra > 2) anota(vpAtual, rota, `Quem deve: a tabela passa ${sobra}px da largura do bloco (precisa rolar para o lado)`);
        await deve.getByRole("combobox", { name: "Atraso" }).selectOption("todas");
        // Parcelas: "1 parcela" só mostra quem tem 1 parcela vencida.
        await deve.getByRole("combobox", { name: "Parcelas" }).selectOption("1");
        const parc = (await deve.locator("tbody tr td:nth-child(3)").allTextContents()).map((x) => parseInt(x, 10));
        if (parc.some((x) => x !== 1)) anota(vpAtual, rota, "Quem deve: filtro 1 parcela mostrou quem tem mais parcelas");
        await deve.getByRole("combobox", { name: "Parcelas" }).selectOption("todas");
        // Vencimento "Há mais de 3 meses": só parcelas mais antigas que o início do mês de 3 meses atrás.
        await deve.getByRole("combobox", { name: "Vencimento" }).selectOption("mais3");
        const hj = new Date(); const lim = new Date(hj.getFullYear(), hj.getMonth() - 3, 1);
        const datas = (await deve.locator("tbody tr td:last-child").allTextContents()).map((x) => { const m = x.match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; });
        if (datas.some((d) => !d || d >= lim)) anota(vpAtual, rota, "Quem deve: filtro Há mais de 3 meses mostrou vencimento mais recente");
        // Filtros numa linha só, sem quebrar, no computador.
        const tops = await deve.locator(".filtros-linha > input, .filtros-linha > select").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
        if (new Set(tops).size > 1) anota(vpAtual, rota, "Quem deve: os filtros quebraram em mais de uma linha");
        const vazou = await deve.locator(".filtros-linha").evaluate((el) => el.scrollWidth - el.clientWidth);
        if (vazou > 2) anota(vpAtual, rota, `Quem deve: os filtros passam ${vazou}px da largura do bloco`);
        await deve.getByRole("button", { name: "Limpar filtros" }).click();
        if ((await deve.locator("tbody tr").count()) !== total) anota(vpAtual, rota, "Quem deve: Limpar filtros não voltou a mostrar todos");
        resumo.push(`[computador] /financeiro › Quem deve: ${total} paciente(s), cabeçalho e filtros conferidos (${dias.length} com mais de 90 dias, ${parc.length} com 1 parcela)`);
      } else resumo.push("[computador] /financeiro › Quem deve: sem parcela vencida (nada para filtrar)");
      await deve.screenshot({ path: path.join(PASTA, "financeiro-quem-deve.png") });
    } else resumo.push("[computador] /financeiro › Quem deve: sem dados do MedX");
  }
  // Reunião de 29/12 (só lendo), no computador e no tablet em pé e deitado:
  // 1) "buracos": em cada grade de blocos, nenhum bloco fica mais de 120 px mais baixo que o vizinho da mesma linha
  //    e nenhuma linha de quadrados fica pela metade (sobra > 200 px à direita);
  // 2) listas longas: depois do "Ver mais"/"Ver tudo" (Contas a pagar, Estoque, Início) e na lista de Tratamentos,
  //    a lista fica numa caixa de no máximo 60% da altura da tela, que rola, com os títulos das colunas parados no alto
  //    (fundo opaco) e que rola com o dedo (toque simulado);
  // 3) botão "Excel" com o "?" ao lado do título de Contas a pagar, Quem deve, Estoque, Pedidos e Tratamentos.
  {
    const medirBuracos = () =>
      p.evaluate(() => {
        const out = [];
        const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 2 && r.height > 2 && !["absolute", "fixed"].includes(s.position) && s.display !== "none"; };
        const fundo = (e) => {
          if (e.matches(".cartao, .kpi, section, table")) return e.getBoundingClientRect().bottom;
          let bot = e.getBoundingClientRect().top;
          for (const c of e.children) if (vis(c)) bot = Math.max(bot, c.getBoundingClientRect().bottom);
          return Math.min(bot, e.getBoundingClientRect().bottom);
        };
        const nome = (e) => (e.querySelector("h2, h3, b")?.textContent || e.className || e.tagName).replace(/\s+/g, " ").replace("?", "").trim().slice(0, 40);
        for (const g of document.querySelectorAll("main *")) {
          const s = getComputedStyle(g);
          const grade = s.display === "grid", flex = s.display === "flex" && s.flexWrap === "wrap" && s.flexDirection === "row";
          if (!grade && !flex) continue;
          if (g.closest(".suspenso, table, .calendario-barras, .grafico") || g.matches(".calendario-barras")) continue;
          const filhos = [...g.children].filter(vis);
          if (filhos.filter((f) => f.matches(".cartao, .kpi, .indicador, section") || f.querySelector(":scope > .cartao")).length < 2) continue;
          // blocos que ocupam duas linhas de propósito (ex.: Quem deve em A receber) não contam
          if (filhos.some((f) => getComputedStyle(f).gridRowEnd.includes("span"))) continue;
          const linhas = [];
          for (const f of filhos) { const t = f.getBoundingClientRect().top; let l = linhas.find((x) => Math.abs(x.t - t) < 6); if (!l) linhas.push((l = { t, i: [] })); l.i.push(f); }
          const gr = g.getBoundingClientRect();
          for (const l of linhas) {
            const baixo = Math.max(...l.i.map((f) => f.getBoundingClientRect().bottom));
            if (l.i.length > 1) for (const f of l.i) { const v = Math.round(baixo - fundo(f)); if (v > 120) out.push(`"${nome(f)}" com ${v}px vazios embaixo`); }
            const sobra = Math.round(gr.right - Math.max(...l.i.map((f) => f.getBoundingClientRect().right)));
            if (linhas.length > 1 && sobra > 200 && l.i.every((f) => f.matches(".kpi, .indicador"))) out.push(`linha de quadrados pela metade (${sobra}px vazios à direita de "${nome(l.i[0])}")`);
          }
          // Quadrados divididos por igual (30/12, fora do celular): as linhas diferem em no máximo 1 quadrado
          // (5 = 3 + 2, 7 = 4 + 3) e linhas com o mesmo número de quadrados têm a mesma largura.
          if (innerWidth > 700 && g.matches(".kpis, .indicadores") && linhas.length > 1) {
            const qtd = linhas.map((l) => l.i.length);
            if (Math.max(...qtd) - Math.min(...qtd) > 1) out.push(`quadrados divididos desiguais (${qtd.join(" + ")}) em "${nome(filhos[0])}"`);
            const larg = {};
            for (const l of linhas) for (const f of l.i) (larg[l.i.length] ??= []).push(f.getBoundingClientRect().width);
            for (const [k, ws] of Object.entries(larg)) if (Math.max(...ws) - Math.min(...ws) > 2) out.push(`linhas de ${k} quadrados com larguras diferentes em "${nome(filhos[0])}"`);
          }
        }
        return out;
      });
    const telasBuraco = [
      ...["Visão geral", "Contas a pagar", "A receber", "Caixa", "Relatórios", "Ajustes"].map((a) => ["financeiro", a]),
      ["aplicacoes"], ["aplicacoes?aba=tratamentos"], ["aplicacoes?aba=baixas"], ["aplicacoes?aba=protocolos"],
      ["estoque"], ["estoque?aba=pedidos"], ["estoque?aba=fornecedores"], ["integracoes"], ["inicio"],
    ];
    for (const [nomeVp, w, h] of [["computador", 1440, 900], ["tablet-deitado", 1080, 810], ["tablet-em-pe", 810, 1080]]) {
      vpAtual = nomeVp;
      await p.setViewportSize({ width: w, height: h });
      let nBuracos = 0;
      for (const [tela, aba] of telasBuraco) {
        rota = tela + (aba ? ` › ${aba}` : "");
        await p.goto(`${BASE}/${tela}`);
        if (new URL(p.url()).pathname !== `/${tela.split("?")[0]}`) continue;
        await p.locator("main .cartao").first().waitFor({ timeout: 10000 }).catch(() => {});
        if (aba) await p.getByRole("tab", { name: aba, exact: true }).first().click({ timeout: 5000 }).catch(() => anota(nomeVp, rota, "aba não abriu"));
        await p.waitForTimeout(1200);
        for (const b of await medirBuracos()) { nBuracos++; anota(nomeVp, rota, `buraco: ${b}`); }
      }
      resumo.push(`[${nomeVp}] buracos (vazio > 120 px ao lado de um bloco ou linha de quadrados pela metade): ${nBuracos}`);

      // Listas longas com barra de rolagem e cabeçalho fixo; botão Excel.
      const conferirCaixa = async (nome, caixa) => {
        const c = await caixa.evaluate((e) => {
          const r = e.getBoundingClientRect();
          e.scrollTop = 0;
          const max = parseFloat(getComputedStyle(e).maxHeight);
          const rola = e.scrollHeight > e.clientHeight + 2;
          e.scrollTop = Math.min(300, e.scrollHeight);
          const th = e.querySelector("thead th");
          const colado = th ? Math.abs(th.getBoundingClientRect().top - e.getBoundingClientRect().top) <= 1 : null;
          const opaco = th ? getComputedStyle(th).backgroundColor !== "rgba(0, 0, 0, 0)" : null;
          e.scrollTop = 0;
          return { altura: Math.round(r.height), max, rola, colado, opaco, vh: innerHeight };
        });
        if (!(c.max <= c.vh * 0.6 + 1) || c.altura > c.vh * 0.6 + 1) anota(nomeVp, rota, `${nome}: a caixa da lista tem ${c.altura}px (máximo 60% da tela = ${Math.round(c.vh * 0.6)}px)`);
        if (c.rola && c.colado === false) anota(nomeVp, rota, `${nome}: o título das colunas não ficou parado no alto ao rolar a lista`);
        if (c.rola && c.opaco === false) anota(nomeVp, rota, `${nome}: o título das colunas fixo está transparente (as linhas aparecem por trás)`);
        let toque = null;
        if (c.rola) {
          await caixa.scrollIntoViewIfNeeded();
          const bb = await caixa.boundingBox();
          const cdp = await ctx.newCDPSession(p);
          const x = bb.x + bb.width / 2, y0 = bb.y + bb.height * 0.8;
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
          for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 - i * 15 }] });
          await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          await cdp.detach();
          await p.waitForTimeout(300);
          toque = await caixa.evaluate((e) => e.scrollTop);
          if (!(toque > 0)) anota(nomeVp, rota, `${nome}: a lista não rolou com o dedo (toque)`);
        }
        resumo.push(`[${nomeVp}] ${rota} › ${nome}: caixa de ${c.altura}px${c.rola ? `, rola (título fixo: ${c.colado ? "sim" : "não"}, toque rolou ${toque}px)` : ", cabe sem rolar"}`);
      };
      const conferirExcel = async (nome, onde) => {
        const n = await onde.locator(".botao-excel").count();
        const ajuda = await onde.locator(".botao-excel-grupo .ajuda-botao").count();
        if (n !== 1 || ajuda !== 1) anota(nomeVp, rota, `${nome}: botão "Excel" com o "?" não apareceu (${n} botão, ${ajuda} "?")`);
        else {
          const sai = await onde.locator(".botao-excel-grupo").evaluate((g) => { const c = g.closest(".cartao") ?? g.parentElement; return Math.round(g.getBoundingClientRect().right - c.getBoundingClientRect().right); });
          if (sai > 0) anota(nomeVp, rota, `${nome}: o botão "Excel" passa ${sai}px da borda do bloco`);
        }
      };
      rota = "financeiro › Contas a pagar";
      await p.goto(`${BASE}/financeiro`);
      if (new URL(p.url()).pathname === "/financeiro") {
        await p.getByRole("tab", { name: "Contas a pagar", exact: true }).click({ timeout: 10000 }).catch(() => {});
        await p.getByRole("tab", { name: "Todas", exact: true }).first().click({ timeout: 10000 }).catch(() => {});
        await p.waitForTimeout(800);
        const contas = p.locator("#lista-contas");
        await conferirExcel("Contas a pagar", contas.locator("h2"));
        const mais = contas.getByRole("button", { name: "Ver mais", exact: true });
        if (await mais.isVisible().catch(() => false)) {
          if (await contas.locator(".rolagem-lista").count()) anota(nomeVp, rota, "Contas a pagar: a caixa com barra de rolagem já aparece antes do Ver mais");
          await mais.click();
          await p.waitForTimeout(300);
          if (await contas.locator(".rolagem-lista").count()) await conferirCaixa("Contas a pagar depois do Ver mais", contas.locator(".rolagem-lista"));
          else anota(nomeVp, rota, "Contas a pagar: depois do Ver mais a lista não ficou na caixa com barra de rolagem");
        } else resumo.push(`[${nomeVp}] ${rota}: sem "Ver mais" (6 contas ou menos)`);
        rota = "financeiro › A receber";
        await p.getByRole("tab", { name: "A receber", exact: true }).click({ timeout: 10000 }).catch(() => {});
        await p.waitForTimeout(800);
        const deve = p.locator("#quem-deve");
        if (await deve.locator("table").count()) await conferirExcel("Quem deve", deve.locator("h2"));
      }
      rota = "estoque";
      await p.goto(`${BASE}/estoque`);
      if (new URL(p.url()).pathname === "/estoque") {
        await p.locator("#lista-estoque").waitFor({ timeout: 10000 }).catch(() => {});
        const est = p.locator("#lista-estoque");
        if (await est.locator("table").count()) await conferirExcel("Estoque", est);
        const tudo = est.getByRole("button", { name: /^Ver tudo \(/ });
        if (await tudo.isVisible().catch(() => false)) {
          await tudo.click();
          if (await est.locator(".rolagem-lista").count()) await conferirCaixa("Estoque depois do Ver tudo", est.locator(".rolagem-lista"));
          else anota(nomeVp, rota, "Estoque: depois do Ver tudo a lista não ficou na caixa com barra de rolagem");
        }
        rota = "estoque?aba=pedidos";
        await p.goto(`${BASE}/estoque?aba=pedidos`);
        await p.locator("main .barra-lote").first().waitFor({ timeout: 10000 }).catch(() => {});
        await conferirExcel("Pedidos", p.locator("main .barra-lote").first());
      }
      rota = "aplicacoes?aba=tratamentos";
      await p.goto(`${BASE}/aplicacoes?aba=tratamentos`);
      if (new URL(p.url()).pathname === "/aplicacoes") {
        await p.locator("main .barra-lote").first().waitFor({ timeout: 10000 }).catch(() => {});
        await p.getByRole("button", { name: "Todos em andamento", exact: true }).click({ timeout: 5000 }).catch(() => {});
        await p.waitForTimeout(300);
        await conferirExcel("Tratamentos", p.locator("main .barra-lote").first());
        const caixa = p.locator("main .rolagem-lista").first();
        if (await caixa.count()) await conferirCaixa("Tratamentos", caixa);
        else if (await p.locator("main table").count()) anota(nomeVp, rota, "Tratamentos: a lista não está na caixa com barra de rolagem");
      }
      rota = "inicio";
      await p.goto(`${BASE}/inicio`);
      if (new URL(p.url()).pathname === "/inicio") {
        await p.locator("main .fila, main .vazio").first().waitFor({ timeout: 10000 }).catch(() => {});
        const tudo = p.getByRole("button", { name: /^Ver tudo \(/ }).first();
        if (await tudo.isVisible().catch(() => false)) {
          await tudo.click();
          if (await p.locator("main .fila.lista-rolavel").count()) await conferirCaixa("Fila depois do Ver tudo", p.locator("main .fila.lista-rolavel"));
          else anota(nomeVp, rota, "Início: depois do Ver tudo a fila não ficou na caixa com barra de rolagem");
        }
      }
      // Botão "Excel" nas tabelas menores do Financeiro (30/12): aparece com o "?" quando a lista tem linhas.
      await p.goto(`${BASE}/financeiro`);
      if (new URL(p.url()).pathname === "/financeiro") {
        const aba = async (nome) => { rota = `financeiro › ${nome}`; await p.getByRole("tab", { name: nome, exact: true }).first().click({ timeout: 10000 }).catch(() => {}); await p.waitForTimeout(1000); };
        const bloco = (titulo) => p.locator("main .cartao", { has: p.locator(":scope > h2, :scope > h3", { hasText: titulo }) }).first();
        const tabelasExcel = [
          ["Contas a pagar", "Caixa de cobranças", "tbody tr"],
          ["Contas a pagar", "Próximos 30 dias", ".linha-kv"],
          ["A receber", /^Pacientes (com mais faturas|que mais pagaram)/, "tbody tr"],
          ["Caixa", "Conciliação Mercado Pago", ".linha-kv"],
          ["Caixa", "Previsão de caixa", "tbody tr"],
          ["Relatórios", "Para onde vai o dinheiro", "tbody tr"],
          ["Ajustes", "Contas fixas do mês", "tbody tr"],
        ];
        let abaAtual = "";
        for (const [nomeAba, titulo, linhasSel] of tabelasExcel) {
          if (abaAtual !== nomeAba) { await aba(nomeAba); abaAtual = nomeAba; }
          const c = bloco(titulo);
          if (!(await c.count()) || !(await c.locator(linhasSel).count())) { resumo.push(`[${nomeVp}] ${rota} › ${titulo}: lista vazia (sem botão Excel)`); continue; }
          await conferirExcel(String(titulo), c.locator(":scope > h2, :scope > h3").first());
          if (nomeAba === "Caixa" && titulo === "Conciliação Mercado Pago" && (await p.locator("#divergencias").count())) await conferirExcel("Divergências", p.locator("#divergencias").locator("xpath=.."));
        }
        // No computador, baixa duas das planilhas novas e confere o conteúdo (cabeçalho, números e a linha de total).
        if (nomeVp === "computador") {
          const ExcelJS = require("exceljs");
          for (const [nomeAba, titulo, cab, totalCol] of [["Relatórios", "Para onde vai o dinheiro", "Categoria", 2], ["Caixa", "Previsão de caixa", "De", 3]]) {
            await aba(nomeAba);
            const bt = bloco(titulo).locator(".botao-excel");
            if (!(await bt.count()) || (await bt.isDisabled())) continue;
            const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), bt.click()]);
            const wb = new ExcelJS.Workbook();
            await wb.xlsx.load(fs.readFileSync(await dl.path()));
            const ws = wb.worksheets[0];
            const linhasX = [];
            ws.eachRow((r) => linhasX.push(r.values.slice(1)));
            const iCab = linhasX.findIndex((r) => r[0] === cab);
            const total = linhasX.at(-1);
            const ok = /\.xlsx$/.test(dl.suggestedFilename()) && iCab >= 0 && linhasX.length > iCab + 2 && /^Total/.test(String(total[0])) && typeof total[totalCol - 1] === "number";
            if (!ok) anota(nomeVp, rota, `${titulo}: a planilha "${dl.suggestedFilename()}" veio sem o cabeçalho, sem linhas ou sem a linha de total em número`);
            else resumo.push(`[${nomeVp}] ${rota} › ${titulo}: planilha "${dl.suggestedFilename()}" com ${linhasX.length - iCab - 2} linha(s) e total ${total[totalCol - 1]}`);
          }
        }
      }
    }
  }
  // Estoque › Fornecedores (só lendo): colunas do histórico e das ações, painel de Ocorrências (só abre e fecha)
  // e, para quem edita, o cadastro com os campos novos e os dias de entrega fáceis de tocar (abre e cancela, não salva).
  rota = "estoque?aba=fornecedores";
  for (const [nomeVp, w, h] of [["computador", 1440, 900], ["tablet-em-pe", 810, 1080], ["tablet-deitado", 1080, 810]]) {
    vpAtual = nomeVp;
    await p.setViewportSize({ width: w, height: h });
    await p.goto(`${BASE}/estoque?aba=fornecedores`);
    if (new URL(p.url()).pathname !== "/estoque") { resumo.push(`[${nomeVp}] /estoque › Fornecedores: sem acesso para este perfil`); break; }
    const lista = p.locator(".cartao", { has: p.locator("h3", { hasText: /^Fornecedores/ }) }).first();
    if (!(await lista.waitFor({ timeout: 10000 }).then(() => true, () => false))) { anota(nomeVp, rota, "lista de fornecedores não apareceu"); continue; }
    if (!(await lista.locator("table").count())) { resumo.push(`[${nomeVp}] /estoque › Fornecedores: nenhum fornecedor cadastrado`); continue; }
    const cab = ((await lista.locator("thead").textContent()) || "").toLowerCase();
    for (const c of ["6 meses", "ações"]) if (!cab.includes(c)) anota(nomeVp, rota, `Fornecedores: cabeçalho sem a coluna "${c}"`);
    const linha = lista.locator("tbody tr").first();
    await linha.getByRole("button", { name: "Ocorrências", exact: true }).click({ timeout: 3000 }).catch(() => anota(nomeVp, rota, 'Fornecedores: botão "Ocorrências" não apareceu'));
    const painel = p.locator(".cartao", { has: p.locator("h3", { hasText: "Ocorrências ·" }) }).first();
    if (!(await painel.waitFor({ timeout: 5000 }).then(() => true, () => false))) anota(nomeVp, rota, "Fornecedores: o painel de Ocorrências não abriu");
    else {
      await painel.locator("table, .vazio").first().waitFor({ timeout: 5000 }).catch(() => anota(nomeVp, rota, "Ocorrências: a lista não carregou"));
      if (!(await painel.getByRole("button", { name: "+ Registrar ocorrência", exact: true }).isVisible())) anota(nomeVp, rota, 'Ocorrências: sem o botão "+ Registrar ocorrência"');
      await painel.getByRole("button", { name: "Fechar", exact: true }).click({ timeout: 2000 }).catch(() => anota(nomeVp, rota, "Ocorrências: botão Fechar não apareceu"));
    }
    const editar = linha.getByRole("button", { name: "Editar", exact: true });
    let extra = "sem Editar (perfil sem permissão)";
    if (await editar.isVisible()) {
      await editar.click();
      const form = p.locator(".cartao", { has: p.locator("h3", { hasText: "Editar fornecedor" }) }).first();
      await form.waitFor({ timeout: 3000 }).catch(() => anota(nomeVp, rota, "Fornecedores: o cadastro não abriu"));
      for (const c of ["Canal do pedido", "Pedido mínimo", "Receita junto do pedido", "Dias de entrega"]) if (!(await form.getByText(c, { exact: false }).first().isVisible())) anota(nomeVp, rota, `Cadastro do fornecedor: sem o campo "${c}"`);
      const dias = await form.locator(".dias-semana .chip").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      if (dias.length !== 7) anota(nomeVp, rota, `Dias de entrega: ${dias.length} botões (esperado 7)`);
      if (dias.some((x) => x < 40)) anota(nomeVp, rota, "Dias de entrega: botão com menos de 40 px de altura (difícil de tocar)");
      const fora = await form.evaluate((el) => {
        const c = el.getBoundingClientRect();
        return [...el.querySelectorAll("input, select, button")].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.left < c.left - 1 || r.right > c.right + 1); }).length;
      });
      if (fora) anota(nomeVp, rota, `Cadastro do fornecedor: ${fora} campo(s) ou botão(ões) passam da borda do bloco`);
      await form.screenshot({ path: path.join(PASTA, `${nomeVp}-fornecedor-cadastro.png`) });
      await form.getByRole("button", { name: "Cancelar", exact: true }).click();
      extra = "cadastro com canal, mínimo, receita e 7 dias de entrega";
    }
    resumo.push(`[${nomeVp}] /estoque › Fornecedores: histórico, ações e Ocorrências conferidos · ${extra}`);
  }
  // Tablet (só lendo): a lista de Fornecedores e cada cartão de pedido não podem rolar para o lado dentro do bloco.
  for (const [nomeVp, w, h] of [["tablet-em-pe", 810, 1080], ["tablet-deitado", 1080, 810]]) {
    vpAtual = nomeVp;
    await p.setViewportSize({ width: w, height: h });
    for (const [aba, rotulo] of [["fornecedores", "lista de Fornecedores"], ["pedidos", "cartão de pedido"]]) {
      rota = `estoque?aba=${aba}`;
      await p.goto(`${BASE}/${rota}`);
      if (new URL(p.url()).pathname !== "/estoque") break;
      await p.locator("main .cartao").first().waitFor({ timeout: 10000 }).catch(() => {});
      await p.waitForTimeout(800);
      const sel = aba === "fornecedores" ? "main .cartao:has(> .barra-lote h3)" : "main .cartao:has(> .barra-lote h3):has(table)";
      const rolam = await p.locator(sel).evaluateAll((els) =>
        els.filter((e) => e.querySelector("table")).map((e) => ({ titulo: (e.querySelector("h3")?.textContent || "").replace("?", "").trim().slice(0, 50), sobra: Math.max(e.scrollWidth - e.clientWidth, ...[...e.querySelectorAll(".rolagem")].map((r) => r.scrollWidth - r.clientWidth)) })).filter((x) => x.sobra > 2),
      );
      for (const x of rolam) anota(nomeVp, rota, `${rotulo} "${x.titulo}" rola ${x.sobra}px para o lado`);
      await p.screenshot({ path: path.join(PASTA, `${nomeVp}-estoque-${aba}-largura.png`), fullPage: true });
      resumo.push(`[${nomeVp}] /estoque › ${aba}: ${rolam.length ? `${rolam.length} bloco(s) rolam para o lado` : "nada rola para o lado"}`);
    }
  }
  await b.close();
  console.log(resumo.join("\n"));
  console.log(`\nTotal de "?" conferidos: ${totalAjuda}. Fotos em ${PASTA}/`);
  if (problemas.length) {
    console.log(`\n❌ ${problemas.length} problema(s):`);
    for (const x of [...new Set(problemas)]) console.log("  - " + x);
    process.exit(1);
  }
  console.log("✅ Nenhum problema nas telas.");
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
