// Testes funcionais que GRAVAM dados: só rodam no servidor local (recusam produção).
// Precisa de DATABASE_URL (o mesmo banco do servidor local) para as conferências direto no banco.
// Tudo o que é criado usa e-mail @teste.local ou erro='teste-skill' e é apagado no fim.
import crypto from "node:crypto";
import pg from "pg";
import { BASE, LOCAL, entrar, entrarAdmin, cliente, etapa, confere, aviso, fim, ORDEM_PERFIS } from "./comum.mjs";

if (!LOCAL) {
  console.error(`Recusado: ${BASE} não é local. Em produção use producao.mjs (só leitura).`);
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL (banco do servidor local).");
  process.exit(2);
}
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const { chama: A, eu, cookie: admCookie } = await entrarAdmin();
const marca = Date.now();
const criados = [];
let modulosAntes = [];

/** Cria uma conta (senha senhainicial123), troca a senha e devolve { id, email, chama }. */
async function conta(perfil, nome) {
  const email = `${perfil}.${marca}.${criados.length}@teste.local`;
  const [st, u] = await A("POST", "/api/usuarios", { nome, email, perfil, senha: "senhainicial123" });
  if (st !== 200) throw new Error(`criar ${perfil}: ${st} ${JSON.stringify(u)}`);
  criados.push(u.id);
  const s0 = await entrar(email, "senhainicial123");
  await cliente(s0.cookie)("POST", "/api/auth/senha", { atual: "senhainicial123", nova: "TrocaTeste2026" });
  const s = await entrar(email, "TrocaTeste2026");
  return { id: u.id, email, chama: cliente(s.cookie) };
}

try {
  // ───── 1. Senhas e primeiro acesso ─────
  etapa("Senhas e primeiro acesso");
  const email = `senha.${marca}@teste.local`;
  let [st, u] = await A("POST", "/api/usuarios", { nome: "Pessoa Senha", email, perfil: "recepcao", senha: "senhainicial123" });
  confere("admin cria conta com a senha sugerida senhainicial123", st === 200, u);
  criados.push(u.id);
  [st, u] = await A("GET", `/api/usuarios/${criados.at(-1)}/senha`);
  confere("admin vê a senha atual", st === 200 && JSON.stringify(u).includes("senhainicial123"), u);
  [st] = await A("POST", `/api/usuarios/${criados.at(-1)}/redefinir`, { senha: "abc" });
  confere("senha fraca é recusada (400)", st === 400, st);
  [st] = await A("POST", `/api/usuarios/${criados.at(-1)}/redefinir`, { senha: "OutraSenha2026" });
  confere("admin redefine com senha escolhida", st === 200, st);
  let s = await entrar(email, "OutraSenha2026");
  confere("entra com a senha nova e é obrigado a trocar", s.status === 200 && s.corpo?.usuario?.trocarSenha === true, s.corpo);
  [st] = await cliente(s.cookie)("GET", "/api/inicio");
  confere("antes de trocar, as telas ficam bloqueadas (403)", st === 403, st);
  [st] = await cliente(s.cookie)("POST", "/api/auth/senha", { atual: "OutraSenha2026", nova: "MinhaPropria99" });
  confere("troca a própria senha", st === 200, st);
  [, u] = await A("GET", `/api/usuarios/${criados.at(-1)}/senha`);
  confere("admin vê a senha nova depois da troca", JSON.stringify(u).includes("MinhaPropria99"), u);
  s = await entrar(email, "MinhaPropria99");
  const P = cliente(s.cookie);
  [st] = await P("GET", "/api/inicio");
  confere("depois de trocar, a tela abre", st === 200, st);
  [st] = await A("POST", `/api/usuarios/${criados.at(-1)}/redefinir`, {});
  confere("redefinir com senha aleatória funciona", st === 200, st);

  // ───── 2. Bloqueio por senha errada ─────
  etapa("Bloqueio por tentativas erradas");
  let ultimo;
  for (let i = 0; i < 5; i++) ultimo = await entrar(email, "SenhaErrada000");
  confere("depois de 5 erros a conta fica bloqueada", [423, 401].includes(ultimo.status), ultimo.corpo);
  const seis = await entrar(email, "SenhaErrada000");
  confere("a 6ª tentativa recebe 'acesso bloqueado' (423)", seis.status === 423, seis.corpo);

  // ───── 3. Novidades por conta ─────
  etapa("Novidades vistas por conta");
  const D = await conta("direcao", "Dir Skill");
  const [, antes] = await A("GET", "/api/auth/eu");
  [st] = await D.chama("PUT", "/api/auth/novidades", { vista: "skill-x1" });
  const [, euD] = await D.chama("GET", "/api/auth/eu");
  const [, depois] = await A("GET", "/api/auth/eu");
  confere("marcar como vista grava só na conta que viu", st === 200 && euD.novidadeVista === "skill-x1" && depois.novidadeVista === antes.novidadeVista, { euD: euD.novidadeVista, admin: depois.novidadeVista });

  // ───── 4. Direção x admin ─────
  etapa("O que a direção NÃO pode");
  [st] = await D.chama("GET", `/api/usuarios/${criados[0]}/senha`);
  confere("direção não vê senha (403)", st === 403, st);
  [st] = await D.chama("POST", `/api/usuarios/${criados[0]}/redefinir`, { senha: "Escolhida2026" });
  confere("direção não escolhe senha (403)", st === 403, st);
  [st] = await D.chama("GET", `/api/usuarios/${eu.id}/senha`);
  confere("direção não vê a senha do admin (403)", st === 403, st);
  [st] = await D.chama("POST", `/api/usuarios/${criados[0]}/2fa`, { ativo: false });
  confere("direção não mexe no 2FA (403)", st === 403, st);
  [st] = await D.chama("POST", "/api/demo/carregar");
  confere("direção não carrega a demonstração (403)", st === 403, st);
  [st] = await D.chama("POST", "/api/demo/limpar");
  confere("direção não remove a demonstração (403)", st === 403, st);
  [st] = await D.chama("GET", "/api/auditoria/minhas");
  confere("direção não abre 'Meus registros' (403)", st === 403, st);
  const [, listaDir] = await D.chama("GET", "/api/usuarios");
  confere("direção vê a lista de usuários", Array.isArray(listaDir), listaDir);

  // ───── 5. Contas admin iguais ─────
  etapa("Contas admin BMS iguais");
  const [, todos] = await A("GET", "/api/usuarios");
  const admins = todos.filter((x) => x.perfil === "admin" && x.ativo !== false);
  if (admins.length === 1) {
    [st, u] = await A("DELETE", `/api/usuarios/${eu.id}`);
    confere("não exclui o último admin ativo (400)", st === 400, u);
    [st] = await A("PATCH", `/api/usuarios/${eu.id}`, { ativo: false });
    confere("não desativa o último admin ativo (400)", st === 400, st);
    [st] = await A("PATCH", `/api/usuarios/${eu.id}`, { perfil: "direcao" });
    confere("não rebaixa o último admin ativo (400)", st === 400, st);
  } else aviso(`Há ${admins.length} admins ativos: pulei a trava do último admin.`);
  const A2 = await conta("admin", "Admin Skill");
  [st] = await A2.chama("PATCH", `/api/usuarios/${A2.id}`, { nome: "Admin Skill Editado" });
  confere("admin edita a própria conta", st === 200, st);
  [st] = await A2.chama("POST", `/api/usuarios/${A2.id}/2fa`, { ativo: false });
  confere("admin desliga o próprio 2FA", st === 200, st);
  [st] = await A2.chama("POST", `/api/usuarios/${A2.id}/2fa`, { ativo: true });
  confere("admin religa o próprio 2FA", st === 200, st);
  [st] = await A("POST", `/api/usuarios/${A2.id}/2fa`, { ativo: false });
  confere("admin desliga o 2FA de outro admin", st === 200, st);
  [st] = await A2.chama("GET", `/api/usuarios/${eu.id}/senha`);
  confere("um admin pode ver a senha do outro (200 ou 404 se não guardada)", st === 200 || st === 404, st);

  // ───── 6. Ordem da lista ─────
  etapa("Ordem da lista de usuários");
  await conta("enfermagem", "Ana Enf Skill");
  await conta("recepcao", "Zé Rec Skill");
  await conta("recepcao", "Bia Rec Skill");
  const [, lista] = await A("GET", "/api/usuarios");
  const chave = (x) => [ORDEM_PERFIS.indexOf(x.perfil), x.nome];
  const ordenada = lista.every((x, i) => {
    if (!i) return true;
    const [pa, na] = chave(lista[i - 1]);
    const [pb, nb] = chave(x);
    return pa < pb || (pa === pb && na.localeCompare(nb, "pt-BR") <= 0);
  });
  confere("por nível do perfil e, dentro dele, em ordem alfabética", ordenada, lista.map((x) => `${x.perfil}:${x.nome}`));

  // ───── 7. Auditoria ─────
  etapa("Auditoria");
  const [, ev] = await A("GET", "/api/auditoria?limite=500");
  confere("a tela não mostra registros de conta admin", ev.every((e) => e.perfil !== "admin"), ev.filter((e) => e.perfil === "admin").slice(0, 2));
  const [, evUsu] = await A("GET", "/api/auditoria?limite=50&acao=usuario.");
  confere("filtro por área (usuario.) só traz ações dessa área", evUsu.every((e) => e.acao.startsWith("usuario.")), evUsu.map((e) => e.acao));
  const [, evBusca] = await A("GET", "/api/auditoria?limite=50&texto=senha");
  confere("busca por palavra responde", Array.isArray(evBusca), evBusca);
  const [stM, minhas] = await A("GET", "/api/auditoria/minhas?limite=5");
  confere("admin lista os próprios registros", stM === 200 && minhas.length > 0, minhas);
  if (minhas?.length) {
    [st] = await A("DELETE", `/api/auditoria/minhas/${minhas[0].id}`);
    confere("admin remove um registro próprio", st === 200, st);
    [st] = await A("DELETE", `/api/auditoria/minhas/${minhas[0].id}`);
    confere("o mesmo registro não existe mais (404)", st === 404, st);
  }
  const outro = ev.find((e) => e.perfil && e.perfil !== "admin");
  if (outro) {
    [st] = await A("DELETE", `/api/auditoria/minhas/${outro.id}`);
    confere("admin NÃO remove registro de outro perfil pela API (404)", st === 404, st);
    let erroBanco = null;
    try { await db.query("delete from auditoria where id = $1", [outro.id]); } catch (e) { erroBanco = e.message; }
    confere("o banco recusa apagar registro de outro perfil", !!erroBanco, erroBanco);
  } else aviso("Sem registro de outro perfil para testar a trava do banco.");
  const meu = (await A("GET", "/api/auditoria/minhas?limite=1"))[1]?.[0];
  if (meu) {
    let erroBanco = null;
    try { await db.query("update auditoria set acao = acao where id = $1", [meu.id]); } catch (e) { erroBanco = e.message; }
    confere("o banco recusa ALTERAR até registro de admin", !!erroBanco, erroBanco);
  }
  let erroTrunc = null;
  try { await db.query("truncate auditoria"); } catch (e) { erroTrunc = e.message; }
  confere("o banco recusa esvaziar a auditoria (truncate)", !!erroTrunc, erroTrunc);

  // ───── 8. Uso da IA ─────
  etapa("Barra de uso da IA");
  const [, uso0] = await A("GET", "/api/ia/uso");
  const [, regras] = await A("GET", "/api/regras");
  const regraMes = (Array.isArray(regras) ? regras : regras?.regras ?? []).find((r) => r.chave === "ia.limite_mensal_usd");
  confere("limite da barra = regra ia.limite_mensal_usd", regraMes && Number(regraMes.valor) === uso0.limiteMensalUsd, { regra: regraMes?.valor, barra: uso0.limiteMensalUsd });
  await db.query(
    `insert into ia_chamadas (finalidade, modelo, tokens_entrada, tokens_saida, tokens_cache_lidos, tokens_cache_gravados, custo_usd, erro, em)
     values ('rascunhar','claude-sonnet-5-5',1000,100,0,0,0.25,'teste-skill',now()), ('classificar','claude-haiku-4-5',500,10,0,0,0.05,'teste-skill',now())`,
  );
  const [, uso1] = await A("GET", "/api/ia/uso");
  confere("gasto do mês sobe exatamente o que foi gravado (+0,30)", Math.abs(uso1.gastoUsd - uso0.gastoUsd - 0.3) < 1e-6, { antes: uso0.gastoUsd, depois: uso1.gastoUsd });
  confere("gasto de hoje sobe junto (+0,30)", Math.abs(uso1.gastoHojeUsd - uso0.gastoHojeUsd - 0.3) < 1e-6);
  confere("chamadas +2 e tokens +1.610", uso1.chamadas - uso0.chamadas === 2 && uso1.tokens.total - uso0.tokens.total === 1610, { c: uso1.chamadas - uso0.chamadas, t: uso1.tokens.total - uso0.tokens.total });
  if (uso1.projecaoUsd != null) {
    const esperado = (uso1.gastoUsd / uso1.diasCorridos) * uso1.diasNoMes;
    confere("estimativa = gasto ÷ dias corridos × dias do mês", Math.abs(uso1.projecaoUsd - esperado) < 1e-3, { api: uso1.projecaoUsd, esperado });
  } else confere("sem estimativa só no 1º dia do mês", uso1.diasCorridos < 1, uso1.diasCorridos);
  const somaFin = uso1.porFinalidade.reduce((t, f) => t + f.custoUsd, 0);
  confere("a tabela por tarefa soma o gasto do mês", Math.abs(somaFin - uso1.gastoUsd) < 1e-6, { somaFin, gasto: uso1.gastoUsd });

  // ───── 9. Módulos (ligar e desligar) ─────
  etapa("Módulos");
  const [stM0, mods0] = await A("GET", "/api/modulos");
  confere("admin lista os módulos", stM0 === 200 && Array.isArray(mods0) && mods0.some((m) => m.chave === "financeiro"), mods0);
  modulosAntes = Array.isArray(mods0) ? mods0 : [];
  [st] = await D.chama("GET", "/api/modulos");
  confere("direção não abre a tela Módulos (403)", st === 403, st);
  [st] = await D.chama("PUT", "/api/modulos/financeiro", { ativo: false });
  confere("direção não desliga módulo (403)", st === 403, st);
  [st] = await A("PUT", "/api/modulos/financeiro", { ativo: false });
  confere("admin desliga o Financeiro", st === 200, st);
  const [stF, rF] = await D.chama("GET", "/api/financeiro");
  confere("com o módulo desligado, a API do Financeiro recusa a direção (403 modulo_desligado)", stF === 403 && rF?.codigo === "modulo_desligado", { stF, rF });
  const [, euD2] = await D.chama("GET", "/api/auth/eu");
  confere("o Financeiro fica no menu da direção, marcado (tela \"Em atualização\")", euD2.telas.some((t) => t.chave === "financeiro" && t.desligada === true), euD2.telas.map((t) => t.chave));
  const [, euA2] = await A("GET", "/api/auth/eu");
  confere("o admin ainda vê o Financeiro, marcado como desligado", euA2.telas.some((t) => t.chave === "financeiro" && t.desligada === true));
  [st] = await A("GET", "/api/financeiro");
  confere("o admin ainda abre a API do Financeiro (para testar)", st === 200, st);
  [st] = await D.chama("GET", "/api/regras");
  confere("as telas da base seguem abertas (Regras)", st === 200, st);
  const [, inicioD] = await D.chama("GET", "/api/inicio");
  confere("a fila do Início não traz itens do Financeiro", !(inicioD.fila ?? []).some((i) => i.acao?.destino?.startsWith("/financeiro")));
  const [, mods1] = await A("GET", "/api/modulos");
  const fin1 = mods1.find((m) => m.chave === "financeiro");
  confere("a tela Módulos mostra quem desligou e quando", fin1 && fin1.ativo === false && !!fin1.alteradoEm && !!fin1.alteradoPor, fin1);
  const { rows: aud } = await db.query("select acao from auditoria where acao = 'modulo.desligado' and entidade_id = 'financeiro' order by em desc limit 1");
  confere("a mudança vai para a auditoria", aud.length === 1, aud);
  [st] = await A("PUT", "/api/modulos/financeiro", { ativo: true });
  const [stF2] = await D.chama("GET", "/api/financeiro");
  confere("ligado de novo, a direção volta a abrir o Financeiro", st === 200 && stF2 === 200, { st, stF2 });
  [st] = await A("PUT", "/api/modulos/nao-existe", { ativo: false });
  confere("módulo inexistente (404)", st === 404, st);

  // ───── 10. Financeiro: visão geral e a receber ─────
  etapa("Financeiro: visão geral e a receber");
  const R = await conta("recepcao", "Rec Fin Skill");
  [st] = await R.chama("GET", "/api/financeiro/visao");
  confere("recepção não abre a visão geral (403)", st === 403, st);
  [st] = await R.chama("POST", "/api/financeiro/visao/atualizar", {});
  confere("recepção não pede a leitura do MedX (403)", st === 403, st);
  const [stAt, at] = await D.chama("POST", "/api/financeiro/visao/atualizar", {});
  confere("direção pede a leitura do MedX (Atualizar agora)", stAt === 200 && at?.ok === true, { stAt, at });
  const [stC, vc] = await D.chama("GET", "/api/financeiro/visao?centro=clinica");
  confere("visão da clínica responde", stC === 200 && vc?.blocos && Array.isArray(vc.mesAMes), { stC, vc });
  if (stC === 200 && vc?.blocos) {
    const b = vc.blocos;
    confere("resultado = entradas − saídas", Math.abs(b.resultado.valor - (b.entradas.valor - b.saidas.valor)) < 0.01, b);
    confere("12 meses: 11 fechados + o mês atual (parcial)", vc.mesAMes.length === 12 && vc.mesAMes.at(-1).parcial === true, vc.mesAMes.map((m) => m.mes));
    confere("cada mês: resultado = entradas − saídas", vc.mesAMes.every((m) => Math.abs(m.resultado - (m.entradas - m.saidas)) < 0.01));
    if (vc.medx) confere("com a leitura do MedX há receitas no ano", vc.mesAMes.some((m) => m.entradas > 0), vc.medx);
    else aviso("sem leitura do MedX ainda: rode o worker ou foto-medx para conferir as receitas");
  }
  const [stS, vs] = await D.chama("GET", "/api/financeiro/visao?centro=socia");
  confere("visão da sócia não mostra receitas da clínica", stS === 200 && vs.blocos.entradas.valor === 0 && vs.saude == null, { stS, entradas: vs?.blocos?.entradas, saude: vs?.saude });
  const [stT, vt] = await D.chama("GET", "/api/financeiro/visao?centro=tudo");
  confere("visão de tudo: saídas ≥ saídas da clínica", stT === 200 && vt.blocos.saidas.valor >= (vc?.blocos?.saidas.valor ?? 0) - 0.01, { tudo: vt?.blocos?.saidas, clinica: vc?.blocos?.saidas });
  [st] = await D.chama("GET", "/api/financeiro/visao?centro=xyz");
  confere("centro inválido é recusado (400)", st === 400, st);
  const [stR, ar] = await D.chama("GET", "/api/financeiro/a-receber");
  confere("a receber responde", stR === 200 && Array.isArray(ar?.ranking), { stR, ar });
  if (ar?.aReceber) {
    const somaFaixas = ar.aReceber.faixas.reduce((t, f) => t + f.valor, 0);
    confere("as faixas de atraso somam o total vencido", Math.abs(somaFaixas - ar.aReceber.totalVencido) < 0.01, { somaFaixas, vencido: ar.aReceber.totalVencido });
    const r = ar.ranking.map((x) => x.total);
    confere("ranking em ordem do maior para o menor", r.every((v, i) => i === 0 || r[i - 1] >= v), r);
  }

  // ───── 10b. Estoque: leitura completa, zerado parado e saldo negativo ─────
  etapa("Estoque: leitura completa, zerado parado e saldo negativo");
  {
    // Precisa do worker (APP_ROLE=all) e do simulador do MedX com o catálogo de teste (itens 9101–9106).
    const ids = [9101, 9102, 9103, 9104, 9105, 9106];
    await db.query("delete from estoque_lotes where item_id = any($1)", [ids]);
    await db.query("delete from estoque_saldos where item_id = any($1)", [ids]);
    await db.query("delete from estoque_itens where item_id = any($1)", [ids]);
    // Ipamorelin teve saída antes (2 → 0): é zerado em uso. Colagentek sempre zero: é parado.
    await db.query("insert into estoque_saldos (item_id, dia, saldo) values (9103, current_date - 3, 2), (9103, current_date - 2, 0), (9102, current_date - 3, 0), (9102, current_date - 2, 0)");
    const ler = async () => {
      const [, a] = await A("GET", "/api/estoque");
      const antes = a?.leitura?.em ?? null;
      const [stL] = await A("POST", "/api/estoque/ler", {});
      for (let t = 0; t < 240; t++) {
        await new Promise((r) => setTimeout(r, 1500));
        const [, d] = await A("GET", "/api/estoque");
        if (d?.leitura?.em && d.leitura.em !== antes) return [stL, d];
      }
      return [stL, null];
    };
    let [stL, est] = await ler();
    confere("leitura do estoque pedida e feita pelo worker", stL === 200 && est != null, { stL, leitura: est?.leitura });
    if (est) {
      const sit = (id) => est.itens.find((i) => i.itemId === id)?.situacao ?? null;
      confere("leitura completa: item acima do mínimo entra sozinho (só a varredura acha)", sit(9104) === "ok" || sit(9104) === "sem_consumo", sit(9104));
      confere("item oculto no MedX fica de fora", sit(9105) === null, sit(9105));
      confere("saldo negativo vira \"negativo\"", sit(9101) === "negativo", sit(9101));
      confere("zerado com saída no histórico continua \"zerado\"", sit(9103) === "zerado", sit(9103));
      confere("zerado sem nenhuma saída vira \"parado\"", sit(9102) === "parado", sit(9102));
      confere("o resumo conta negativos e parados", est.resumo.negativos >= 1 && est.resumo.parados >= 1, est.resumo);
      confere("a leitura registra as buscas no catálogo", /buscas no catálogo/.test(est.leitura?.resumo ?? ""), est.leitura);
      confere("itens de demonstração não gastam busca no MedX (sem \"não encontrados pelo nome\")", !/não encontrados pelo nome/.test(est.leitura?.resumo ?? ""), est.leitura);
      // O número do menu não conta o parado: dar uma saída ao Colagentek faz o número subir 1.
      const [, m1] = await A("GET", "/api/menu");
      await db.query("update estoque_saldos set saldo = 3 where item_id = 9102 and dia = current_date - 3");
      const [, m2] = await A("GET", "/api/menu");
      confere("número do menu ignora o zerado parado", m2.contadores.estoque === m1.contadores.estoque + 1, { antes: m1.contadores.estoque, depois: m2.contadores.estoque });
      // Deixar de acompanhar fica guardado: a leitura seguinte não traz o item de volta.
      [st] = await A("POST", "/api/estoque/itens/9106/deixar", {});
      await new Promise((r) => setTimeout(r, 31_000)); // o "Ler agora" ignora um segundo pedido dentro de 30 s
      [stL, est] = await ler();
      confere("deixar de acompanhar vale depois de uma nova leitura", st === 200 && est && !est.itens.some((i) => i.itemId === 9106), { st, volta: est?.itens.some((i) => i.itemId === 9106) });
      [st] = await A("POST", "/api/estoque/acompanhar", { itens: [{ itemId: 9106, nome: "Agulha 30G (teste)" }] });
      const [, est2] = await A("GET", "/api/estoque");
      confere("incluir pela busca traz o item de volta", st === 200 && est2.itens.some((i) => i.itemId === 9106), st);
    }
    await db.query("delete from estoque_lotes where item_id = any($1)", [ids]);
    await db.query("delete from estoque_saldos where item_id = any($1)", [ids]);
    await db.query("delete from estoque_itens where item_id = any($1)", [ids]);
  }

  // ───── 10b2. Estoque: exceções por fornecedor (bloqueado, alternativo, ocorrências, avisos) ─────
  etapa("Estoque: exceções por fornecedor");
  {
    const ids = [9201, 9202];
    const forn = [];
    // "Gerar sugeridos" completa rascunhos que já existiam: guarda pedidos e itens de pedido de antes para apagar só o que o teste criou.
    const pedidosAntes = new Set((await db.query("select id from pedidos_compra")).rows.map((r) => r.id));
    const itensPedidoAntes = new Set((await db.query("select id from pedido_itens")).rows.map((r) => r.id));
    try {
      await db.query("delete from estoque_itens where item_id = any($1)", [ids]);
      // Dois itens com saldo negativo (pedem compra): 9201 tem alternativo, 9202 não.
      await db.query(
        `insert into estoque_itens (item_id, nome, saldo, minimo_medx, lido_em, controlado, custo_unitario)
         values (9201, 'Item A (teste skill)', -1, 5, now(), true, 10), (9202, 'Item B (teste skill)', -1, 5, now(), false, 10)`,
      );
      let [st, r] = await A("POST", "/api/fornecedores", { nome: `Fornecedor bloqueado skill ${marca}`, prazoEntregaDias: 3, canalPedido: "email", receitaNoPedido: true, pedidoMinimo: 1000, diasEntrega: [1, 3] });
      confere("cadastra fornecedor com canal, pedido mínimo, dias de entrega e receita junto", st === 200, r);
      forn.push(r.id);
      [st, r] = await A("POST", "/api/fornecedores", { nome: `Fornecedor alternativo skill ${marca}`, receitaNoPedido: true, pedidoMinimo: 1000 });
      forn.push(r.id);
      [st, r] = await A("POST", "/api/fornecedores", { nome: `Fornecedor terceiro skill ${marca}` });
      forn.push(r.id);
      const [FA, FB, FC] = forn;
      [st] = await A("POST", `/api/fornecedores/${FA}/bloqueio`, { bloqueado: true });
      confere("bloquear sem motivo é recusado (400)", st === 400, st);
      [st] = await A("POST", `/api/fornecedores/${FA}/bloqueio`, { bloqueado: true, motivo: "qualidade (teste)" });
      confere("bloqueia o fornecedor com motivo", st === 200, st);
      [st] = await A("POST", "/api/estoque/itens/9201/compra", { fornecedorId: FA, fornecedorAlternativoId: FA });
      confere("alternativo igual ao principal é recusado (409)", st === 409, st);
      [st] = await A("POST", "/api/estoque/itens/9201/compra", { fornecedorId: FA, fornecedorAlternativoId: FB });
      const [st2] = await A("POST", "/api/estoque/itens/9202/compra", { fornecedorId: FA });
      confere("define principal e alternativo do item", st === 200 && st2 === 200, { st, st2 });
      [st] = await A("POST", "/api/compras", { fornecedorId: FA });
      confere("não abre pedido para fornecedor bloqueado (409)", st === 409, st);
      [st, r] = await A("POST", "/api/compras/sugerir", {});
      const gB = r?.grupos?.find((g) => g.fornecedorId === FB);
      confere("sugerido: item do bloqueado vai para o alternativo", st === 200 && !!gB?.viaAlternativo?.includes("Item A (teste skill)") && !r.grupos.some((g) => g.fornecedorId === FA), r?.grupos);
      confere("sugerido: sem alternativo entra em \"sem fornecedor\" com o motivo", r?.semFornecedorDetalhe?.some((x) => x.itemId === 9202 && x.motivo === "fornecedor bloqueado"), r?.semFornecedorDetalhe);
      confere("sugerido avisa pedido mínimo e receita junto", ["pedido_minimo", "receita_no_pedido"].every((t) => gB?.avisos?.some((a) => a.tipo === t)), gB?.avisos);
      if (gB) {
        [st] = await A("POST", `/api/compras/${gB.pedidoId}/mover`, { itemId: 9201, fornecedorId: FA });
        confere("não move item para fornecedor bloqueado (409)", st === 409, st);
        [st, r] = await A("POST", `/api/compras/${gB.pedidoId}/mover`, { itemId: 9201, fornecedorId: FC });
        const noC = r?.pedidoId ? (await db.query("select 1 from pedido_itens where pedido_id = $1 and item_id = 9201", [r.pedidoId])).rowCount : 0;
        confere("move o item para outro fornecedor livre (vai para o rascunho dele)", st === 200 && noC === 1, { st, r });
        [st, r] = await A("POST", `/api/compras/${r?.pedidoId}/mover`, { itemId: 9201, fornecedorId: FB });
        confere("e traz de volta para o rascunho de antes", st === 200 && r?.pedidoId === gB.pedidoId, { st, r });
        await A("POST", `/api/compras/${gB.pedidoId}/dados`, { receita: { nome: "receita.pdf", tipo: "application/pdf", base64: "JVBERi0xLjQK" } });
        await db.query("update fornecedores set bloqueado = true, motivo_bloqueio = 'teste' where id = $1", [FB]);
        [st, r] = await A("POST", `/api/compras/${gB.pedidoId}/aprovar`, {});
        confere("recusa aprovar pedido de fornecedor bloqueado (409)", st === 409 && /bloqueado/.test(r?.erro ?? ""), r);
        await db.query("update fornecedores set bloqueado = false, motivo_bloqueio = null where id = $1", [FB]);
      }
      const E = await conta("enfermagem", "Enf Fornecedor Skill");
      [st, r] = await E.chama("POST", `/api/fornecedores/${FB}/ocorrencias`, { tipo: "validade_curta", descricao: "Veio com validade de 2 meses (teste)" });
      confere("enfermagem registra ocorrência manual", st === 200 && !!r?.id, r);
      const ocId = r?.id;
      const [, comp] = await A("GET", "/api/compras");
      const fb = comp?.fornecedores?.find((f) => f.id === FB);
      confere("fornecedor traz o resumo das ocorrências e os itens alternativos", fb?.historico?.ocorrencias?.porTipo?.validade_curta === 1 && fb?.itensAlternativos?.some((i) => i.itemId === 9201), fb);
      [st] = await E.chama("DELETE", `/api/fornecedores/${FB}/ocorrencias/${ocId}`);
      confere("enfermagem não apaga ocorrência (403)", st === 403, st);
      [st] = await A("DELETE", `/api/fornecedores/${FB}/ocorrencias/${ocId}`);
      const [, lista] = await A("GET", `/api/fornecedores/${FB}/ocorrencias`);
      confere("direção apaga a ocorrência manual", st === 200 && Array.isArray(lista) && !lista.some((o) => o.id === ocId), { st, lista });
    } finally {
      const itensNovos = (await db.query("select id from pedido_itens")).rows.map((r) => r.id).filter((id) => !itensPedidoAntes.has(id));
      await db.query("delete from pedido_itens where id = any($1)", [itensNovos]);
      const novos = (await db.query("select id from pedidos_compra")).rows.map((r) => r.id).filter((id) => !pedidosAntes.has(id));
      await db.query("delete from pedidos_compra where id = any($1)", [novos]);
      await db.query("delete from fornecedor_ocorrencias where fornecedor_id = any($1)", [forn]);
      await db.query("delete from fornecedores where id = any($1)", [forn]);
      await db.query("delete from estoque_itens where item_id = any($1)", [ids]);
    }
  }

  // ───── 10c. Aplicações: fatura que sumiu do MedX não para a leitura ─────
  etapa("Aplicações: fatura que não existe mais no MedX");
  {
    // Precisa do worker (APP_ROLE=all) e do simulador do MedX (a fatura 9990001 responde 404, como a da demonstração em produção).
    await db.query("insert into protocolos (procedimento_id, nome, sessoes_padrao, intervalo_dias) values (999001, 'Protocolo teste-skill', 4, 7) on conflict do nothing");
    await db.query("delete from tratamentos where fatura_medx_id = 9990001");
    await db.query("insert into tratamentos (fatura_medx_id, fatura_item_id, procedimento_id, data, sessoes) values (9990001, 1, 999001, now() - interval '10 days', 4)");
    const inicio = new Date();
    const [, a0] = await A("GET", "/api/aplicacoes");
    const antes = a0?.leitura?.em ?? null;
    const [stL] = await A("POST", "/api/aplicacoes/ler", {});
    let ap = null;
    for (let t = 0; t < 240 && !ap; t++) {
      await new Promise((r) => setTimeout(r, 1500));
      const [, d] = await A("GET", "/api/aplicacoes");
      if (d?.leitura?.em && d.leitura.em !== antes) ap = d;
    }
    confere("leitura dos tratamentos termina mesmo com a fatura sumida", stL === 200 && !!ap, { stL, leitura: ap?.leitura });
    confere("o resumo conta a fatura pulada", /faturas não encontradas no MedX \(puladas\)/.test(ap?.leitura?.resumo ?? ""), ap?.leitura);
    const { rows: exc } = await db.query("select count(*)::int n from excecoes where fila = 'medx.sinc-tratamentos' and criada_em >= $1", [inicio]);
    confere("nenhuma exceção aberta pela leitura", exc[0].n === 0, exc[0]);
    await db.query("delete from tratamentos where fatura_medx_id = 9990001");
    await db.query("delete from protocolos where procedimento_id = 999001");
  }

  // ───── 10d. Aplicações: cadastro dos protocolos em lote ─────
  etapa("Aplicações: protocolos sugeridos cadastrados em lote");
  {
    const ids = [999101, 999102];
    await db.query("delete from protocolos where procedimento_id = any($1)", [ids]);
    const lote = [
      { procedimentoId: 999101, nome: "PROTOCOLO SEMANAL teste-skill (8 SEMANAS)", sessoesPadrao: 8, intervaloDias: 7, duracaoMinutos: 15, ativo: true, tiposAgenda: ["Injetável"] },
      { procedimentoId: 999102, nome: "SORO teste-skill", sessoesPadrao: 10, intervaloDias: 7, duracaoMinutos: 60, ativo: true, tiposAgenda: ["Soroterapia"] },
    ];
    let [st, r] = await A("POST", "/api/aplicacoes/protocolos/lote", { protocolos: lote });
    const { rows } = await db.query("select procedimento_id, sessoes_padrao, tipos_agenda from protocolos where procedimento_id = any($1) order by procedimento_id", [ids]);
    confere("lote salva todos os protocolos com sessões e tipo da agenda", st === 200 && r?.salvos === 2 && rows.length === 2 && rows[0].sessoes_padrao === 8 && rows[1].tipos_agenda[0] === "Soroterapia", { st, r, rows });
    [st] = await A("POST", "/api/aplicacoes/protocolos/lote", { protocolos: [lote[0], lote[0]] });
    confere("lote com procedimento repetido é recusado (400)", st === 400, st);
    await db.query("delete from protocolos where procedimento_id = any($1)", [ids]);
    [st] = await A("POST", "/api/aplicacoes/protocolos/lote", { protocolos: [lote[0], { ...lote[1], intervaloDias: 0 }] });
    const { rows: nada } = await db.query("select 1 from protocolos where procedimento_id = any($1)", [ids]);
    confere("lote com uma linha inválida não salva nenhuma", st === 400 && nada.length === 0, { st, salvos: nada.length });
    await db.query("delete from protocolos where procedimento_id = any($1)", [ids]);
  }

  // ───── 10e. Aplicações: leitura guarda o progresso e relê tudo quando os protocolos mudam ─────
  etapa("Aplicações: leitura dos tratamentos continua de onde parou");
  {
    // Precisa do worker (APP_ROLE=all) e do simulador do MedX: 40 faturas; a cada 5, uma de "Soroterapia" (procedimento 71).
    const lerAplic = async () => {
      const [, a0] = await A("GET", "/api/aplicacoes");
      const antes = a0?.leitura?.em ?? null;
      await A("POST", "/api/aplicacoes/ler", {});
      for (let t = 0; t < 240; t++) {
        await new Promise((r) => setTimeout(r, 1500));
        const [, d] = await A("GET", "/api/aplicacoes");
        if (d?.leitura?.em && d.leitura.em !== antes) return d;
      }
      return null;
    };
    const espera30 = () => new Promise((r) => setTimeout(r, 31_000)); // o "ler agora" ignora um 2º pedido em 30 s
    await db.query("delete from tratamentos where procedimento_id in (71, 999201)");
    await db.query("delete from protocolos where procedimento_id in (71, 999201)");
    await db.query("insert into protocolos (procedimento_id, nome, sessoes_padrao, intervalo_dias, tipos_agenda) values (71, 'Soroterapia teste-skill', 4, 7, '{Soroterapia}')");
    // Exceções antigas: a da rotina (dados {}) se resolve sozinha quando a leitura funciona; a de outros dados fica.
    const { rows: exc } = await db.query(
      "insert into excecoes (origem, titulo, detalhe, fila, dados_job, tentativas) values ('medx', 'teste-skill', 'teste-skill antiga', 'medx.sinc-tratamentos', '{}', 3), ('medx', 'teste-skill', 'teste-skill outra', 'medx.sinc-tratamentos', '{\"x\": 1}', 3) returning id",
    );
    await espera30();
    let d = await lerAplic();
    const { rows: excDepois } = await db.query("select detalhe, status from excecoes where id = any($1) order by detalhe", [exc.map((e) => e.id)]);
    confere("exceção antiga da rotina se resolve sozinha quando ela volta a funcionar", excDepois[0]?.status === "resolvida" && excDepois[1]?.status === "aberta", excDepois);
    await db.query("delete from excecoes where id = any($1)", [exc.map((e) => e.id)]);
    const { rows: tr } = await db.query("select count(*)::int n from tratamentos where procedimento_id = 71");
    const { rows: st } = await db.query("select valor from sincronizacoes where chave = 'aplicacao.tratamentos'");
    confere("protocolo novo: a leitura acha as vendas antigas dele", !!d && tr[0].n > 0 && !/já lidas antes/.test(d.leitura.resumo), { resumo: d?.leitura?.resumo, tratamentos: tr[0].n });
    confere("a leitura guarda as faturas já lidas", (st[0]?.valor?.lidas?.length ?? 0) >= 40, st[0]?.valor?.lidas?.length);
    // Simula uma leitura interrompida: só 20 faturas lidas e sem data de término (as 4 em andamento entre elas são relidas).
    const v = st[0].valor;
    await db.query("update sincronizacoes set valor = $1 where chave = 'aplicacao.tratamentos'", [{ protocolos: v.protocolos, lidas: v.lidas.filter((id) => id >= 3020) }]);
    await espera30();
    d = await lerAplic();
    const m = /(\d+) já lidas antes/.exec(d?.leitura?.resumo ?? "");
    confere("leitura interrompida continua de onde parou (pula as já lidas)", !!m && Number(m[1]) >= 14, d?.leitura?.resumo);
    // Mais um protocolo: a lista mudou, então a janela toda é lida de novo.
    await db.query("insert into protocolos (procedimento_id, nome, sessoes_padrao, intervalo_dias) values (999201, 'Outro teste-skill', 4, 7)");
    await espera30();
    d = await lerAplic();
    confere("lista de protocolos mudou: lê a janela toda de novo", !!d && !/já lidas antes/.test(d.leitura.resumo) && /40 faturas lidas/.test(d.leitura.resumo), d?.leitura?.resumo);
    await db.query("delete from tratamentos where procedimento_id in (71, 999201)");
    await db.query("delete from protocolos where procedimento_id in (71, 999201)");
  }

  // ───── 11. Busca que tolera erros (conversas e auditoria) ─────
  etapa("Busca que tolera erros de digitação");
  const [, todas] = await A("GET", "/api/conversas?estado=todas");
  const alvoConv = (todas ?? []).find((c) => /[a-zA-ZÀ-ú]{6,}/.test(c.nome ?? ""));
  if (!alvoConv) aviso("sem conversa com nome para testar a busca (carregue a demonstração)");
  else {
    const palavra = alvoConv.nome.match(/[a-zA-ZÀ-ú]{6,}/)[0];
    const semAcento = palavra.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    const [, r1] = await A("GET", `/api/conversas?estado=todas&busca=${encodeURIComponent(semAcento)}`);
    confere(`sem acento e em maiúsculas acha (“${semAcento}” → ${alvoConv.nome})`, r1.some((c) => c.id === alvoConv.id && !c.parecido), r1.map((c) => c.nome));
    const comErro = semAcento.slice(0, 2) + semAcento[3] + semAcento[2] + semAcento.slice(4); // troca duas letras de lugar
    const [, r2] = await A("GET", `/api/conversas?estado=todas&busca=${encodeURIComponent(comErro)}`);
    const achada = r2.find((c) => c.id === alvoConv.id);
    confere(`com uma letra trocada acha e marca como parecido (“${comErro}”)`, !!achada && achada.parecido === true, r2.map((c) => [c.nome, c.parecido]));
    confere("os achados sem erro vêm antes dos parecidos", r2.every((c, i) => i === 0 || !(r2[i - 1].parecido && !c.parecido)));
    const [, r3] = await A("GET", "/api/conversas?estado=todas&busca=xqzwyk");
    confere("nome que não existe não acha nada", Array.isArray(r3) && r3.length === 0, r3);
  }
  const [, aud1] = await A("GET", `/api/auditoria?texto=${encodeURIComponent("Dir Skkill")}&limite=50`);
  confere("auditoria acha pelo nome de quem fez com uma letra errada (“Dir Skkill”)", (aud1.itens ?? aud1).some?.((x) => x.usuario === "Dir Skill"), aud1);
  const [, aud2] = await A("GET", `/api/auditoria?texto=${encodeURIComponent("trocou a propria senha")}&limite=50`);
  confere("auditoria acha a ação sem acento (“propria” → “própria”)", (aud2.itens ?? aud2).length > 0, aud2);

  // ───── Estoque: excluir fornecedor cadastrado por engano ─────
  etapa("Estoque: excluir fornecedor cadastrado por engano");
  {
    const nome = `Fornecedor teste-skill ${marca}`;
    let [st, f] = await A("POST", "/api/fornecedores", { nome });
    confere("fornecedor de teste criado", st === 200 && f?.id, f);
    let p1;
    [st, p1] = await A("POST", "/api/compras", { fornecedorId: f.id });
    confere("pedido em rascunho para ele", st === 200 && p1?.id, p1);
    let r;
    [st, r] = await A("DELETE", `/api/fornecedores/${f.id}`);
    confere("excluir fornecedor só com rascunho → 200 e o rascunho sai junto", st === 200 && r?.pedidosApagados === 1, r);
    confere("fornecedor e rascunho sumiram", Number((await db.query("select count(*)::int as n from fornecedores where id = $1", [f.id])).rows[0].n) === 0 && Number((await db.query("select count(*)::int as n from pedidos_compra where id = $1", [p1.id])).rows[0].n) === 0);
    // Com pedido aprovado: recusa (histórico de compras não se apaga).
    [st, f] = await A("POST", "/api/fornecedores", { nome: nome + " B" });
    let p2;
    [st, p2] = await A("POST", "/api/compras", { fornecedorId: f.id });
    await db.query("update pedidos_compra set status = 'aprovado' where id = $1", [p2.id]);
    [st, r] = await A("DELETE", `/api/fornecedores/${f.id}`);
    confere("fornecedor com pedido aprovado não é excluído (409, use Bloquear)", st === 409 && /Bloquear/.test(r?.erro ?? ""), r);
    confere("excluir fornecedor fica na auditoria", Number((await db.query("select count(*)::int as n from auditoria where acao = 'fornecedor.excluido'")).rows[0].n) > 0);
    await db.query("delete from pedido_itens where pedido_id = $1", [p2.id]);
    await db.query("delete from pedidos_compra where id = $1", [p2.id]);
    await db.query("delete from fornecedores where id = $1", [f.id]);
  }

  // ───── Demonstração: remover só os fornecedores "(demo)" ─────
  etapa("Demonstração: remover só os fornecedores e só as contas fixas de demonstração");
  {
    const conta = async (q) => Number((await db.query(q)).rows[0].n);
    const tinhaDemo = (await conta("select count(*)::int as n from pacientes where origem = 'demo'")) > 0;
    let [st] = await A("POST", "/api/demo/carregar");
    confere("demonstração carregada", st === 200, st);
    const fAntes = await conta("select count(*)::int as n from fornecedores where nome like '(demo)%'");
    confere("há fornecedor de demonstração", fAntes > 0, fAntes);
    let r;
    [st, r] = await A("POST", "/api/demo/limpar-fornecedores");
    confere("remover fornecedores de demonstração → 200", st === 200 && r?.fornecedores === fAntes, r);
    confere("nenhum fornecedor (demo) sobrou", (await conta("select count(*)::int as n from fornecedores where nome like '(demo)%'")) === 0);
    confere("nenhum pedido sem fornecedor sobrou", (await conta("select count(*)::int as n from pedidos_compra where fornecedor_id is null")) === 0);
    confere("o resto da demonstração continua (pacientes e itens)", (await conta("select count(*)::int as n from pacientes where origem = 'demo'")) > 0 && (await conta("select count(*)::int as n from estoque_itens where nome like '%(demo)%'")) > 0);
    const d = await conta("select count(*)::int as n from auditoria where acao = 'demo.fornecedores_removidos'");
    confere("ação registrada na auditoria", d > 0, d);
    // Só as contas fixas "(demo)" e as contas a pagar ainda não pagas que elas geraram.
    [st] = await A("POST", "/api/financeiro/fixas/gerar");
    const fxAntes = await conta("select count(*)::int as n from contas_fixas where fornecedor like '(demo)%'");
    confere("há conta fixa de demonstração", fxAntes > 0, fxAntes);
    [st, r] = await A("POST", "/api/demo/limpar-fixas");
    confere("remover contas fixas de demonstração → 200", st === 200 && r?.fixas === fxAntes, r);
    confere("nenhuma conta fixa (demo) sobrou", (await conta("select count(*)::int as n from contas_fixas where fornecedor like '(demo)%'")) === 0);
    confere("nenhuma conta a pagar ficou ligada a fixa apagada", (await conta("select count(*)::int as n from contas_pagar c where c.fixa_id is not null and not exists (select 1 from contas_fixas f where f.id = c.fixa_id)")) === 0);
    confere("o resto da demonstração continua (pacientes e contas)", (await conta("select count(*)::int as n from pacientes where origem = 'demo'")) > 0 && (await conta("select count(*)::int as n from contas_pagar where fornecedor like '(demo)%'")) > 0);
    confere("remover fixas registrado na auditoria", (await conta("select count(*)::int as n from auditoria where acao = 'demo.fixas_removidas'")) > 0);
    [st] = await A("POST", tinhaDemo ? "/api/demo/carregar" : "/api/demo/limpar");
    confere(tinhaDemo ? "demonstração recarregada como estava" : "demonstração removida como estava", st === 200, st);
  }

  // ───── WhatsApp: webhook da Meta e coexistência (número também no app do celular) ─────
  etapa("WhatsApp: mensagem do paciente e resposta pelo celular (coexistência)");
  {
    const SEGREDO = process.env.WA_APP_SECRET_TESTE || "segredo-local-wa";
    const espera = async (sql, args, ok, seg = 60) => {
      for (let k = 0; k < seg; k++) {
        const r = await db.query(sql, args);
        if (ok(r.rows)) return r.rows;
        await new Promise((x) => setTimeout(x, 1000));
      }
      return (await db.query(sql, args)).rows;
    };
    const posta = (obj, segredo = SEGREDO) => {
      const corpo = JSON.stringify(obj);
      const sig = "sha256=" + crypto.createHmac("sha256", segredo).update(corpo).digest("hex");
      return fetch(BASE + "/webhooks/meta", { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": sig }, body: corpo }).then((r) => r.status);
    };
    const tel = "55219" + String(marca).slice(-8);
    const tel2 = "55218" + String(marca).slice(-8);
    const agora = Math.floor(Date.now() / 1000);
    const valor = (v, field = "messages") => ({ object: "whatsapp_business_account", entry: [{ id: "WABA", changes: [{ field, value: { messaging_product: "whatsapp", metadata: { phone_number_id: "PNID" }, ...v } }] }] });
    const msgPaciente = valor({ contacts: [{ wa_id: tel, profile: { name: "Paciente Skill" } }], messages: [{ id: `wamid.skill.${marca}.1`, from: tel, timestamp: String(agora), type: "text", text: { body: "Oi, quero remarcar" } }] });
    const eco = valor({ message_echoes: [{ id: `wamid.skill.${marca}.eco`, from: "5521984606091", to: tel, timestamp: String(agora + 30), type: "text", text: { body: "Claro! Qual dia fica melhor?" } }] }, "smb_message_echoes");

    const st0 = await posta(msgPaciente);
    if (st0 === 401) {
      aviso("servidor local sem WA_APP_SECRET=segredo-local-wa: etapa do WhatsApp pulada (veja o comando do servidor na skill)");
    } else {
      confere("webhook com assinatura certa → 200", st0 === 200, st0);
      const [conv] = await espera("select id, nao_lidas, status from conversas where telefone = $1", [tel], (r) => r.length > 0);
      confere("mensagem do paciente abre a conversa com 1 não lida", conv && conv.nao_lidas === 1, conv);
      if (conv) {
        await db.query("insert into rascunhos (conversa_id, modelo, texto_ia, status, criado_em) values ($1, 'teste-skill', 'rascunho antigo', 'pendente', now() - interval '1 minute')", [conv.id]);
        confere("eco do celular → 200", (await posta(eco)) === 200);
        const saida = await espera("select texto, status, payload->>'origem' as origem from mensagens where wa_message_id = $1", [`wamid.skill.${marca}.eco`], (r) => r.length > 0);
        confere("a resposta mandada pelo celular entra na conversa como saída", saida[0]?.texto === "Claro! Qual dia fica melhor?" && saida[0]?.origem === "celular" && saida[0]?.status === "enviada", saida);
        const [c2] = (await db.query("select nao_lidas, status from conversas where id = $1", [conv.id])).rows;
        confere("conversa respondida pelo celular sai de Aguardando (0 não lidas, aguardando paciente)", c2.nao_lidas === 0 && c2.status === "aguardando_paciente", c2);
        const [rz] = (await db.query("select status from rascunhos where conversa_id = $1 and modelo = 'teste-skill'", [conv.id])).rows;
        confere("rascunho da IA que ficou sem sentido é descartado (substituído)", rz?.status === "substituido", rz);
        const [, det] = await A("GET", `/api/conversas/${conv.id}`);
        const m = (det?.mensagens ?? []).find((x) => x.texto === "Claro! Qual dia fica melhor?");
        confere('na tela, a mensagem aparece "celular da clínica"', m?.enviadaPor === "celular da clínica", m);

        // Reentrega da Meta (acontece): nada duplica.
        await posta(eco);
        await posta(msgPaciente);
        await new Promise((x) => setTimeout(x, 6000));
        const [{ n }] = (await db.query("select count(*)::int as n from mensagens where conversa_id = $1", [conv.id])).rows;
        const [c3] = (await db.query("select nao_lidas from conversas where id = $1", [conv.id])).rows;
        confere("reentrega da mesma mensagem e do mesmo eco não duplica nem volta a marcar não lida", n === 2 && c3.nao_lidas === 0, { n, c3 });
      }
      // Eco para um número que ainda não tinha conversa (a recepção puxou assunto pelo celular).
      await posta(valor({ message_echoes: [{ id: `wamid.skill.${marca}.eco2`, from: "5521984606091", to: tel2, timestamp: String(agora), type: "text", text: { body: "Olá, aqui é a Clínica HE" } }] }, "smb_message_echoes"));
      const nova = await espera("select c.nao_lidas, m.direcao from conversas c join mensagens m on m.conversa_id = c.id where c.telefone = $1", [tel2], (r) => r.length > 0);
      confere("eco para número novo cria a conversa com a mensagem de saída e 0 não lidas", nova[0]?.direcao === "saida" && nova[0]?.nao_lidas === 0, nova);

      confere("assinatura errada → 401", (await posta(msgPaciente, "segredo-errado")) === 401);
      const [{ ruins }] = (await db.query("select count(*)::int as ruins from webhook_eventos where assinatura_ok = false and payload::text like $1", [`%skill.${marca}%`])).rows;
      confere("evento com assinatura errada fica gravado para investigar", ruins >= 1, ruins);

      await db.query("delete from conversas where telefone = any($1)", [[tel, tel2]]);
      await db.query("delete from webhook_eventos where payload::text like $1", [`%skill.${marca}%`]);
    }
  }

  // ───── Financeiro: cada número abre a lista do que o compõe, e o total bate ─────
  {
    etapa("Financeiro: quadrados clicáveis (menu suspenso com a lista)");
    const igual = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 0.011;
    for (const centro of ["clinica", "socia", "tudo"]) {
      const [stV, v] = await A("GET", `/api/financeiro/visao?centro=${centro}`);
      if (stV !== 200) {
        confere(`visão geral (${centro}) abre`, false, stV);
        continue;
      }
      const per = `mes=${v.blocos.periodo.mes}&ateDia=${v.blocos.periodo.ateDia}&centro=${centro}`;
      const [, ent] = await A("GET", `/api/financeiro/detalhe?tipo=entradas&${per}`);
      const [, sai] = await A("GET", `/api/financeiro/detalhe?tipo=saidas&${per}`);
      if (ent?.semLista || sai?.semLista) aviso(`foto do MedX sem as listas (${centro}): clique em "Atualizar agora" e rode de novo`);
      else {
        confere(`entradas (${centro}): total da lista = cartão`, igual(ent.total, v.blocos.entradas.valor), { lista: ent?.total, cartao: v.blocos.entradas.valor });
        confere(`saídas (${centro}): total da lista = cartão`, igual(sai.total, v.blocos.saidas.valor), { lista: sai?.total, cartao: v.blocos.saidas.valor });
        for (const c of v.categorias.filter((x) => x.atual > 0)) {
          const [, cat] = await A("GET", `/api/financeiro/detalhe?tipo=categoria&mes=${v.blocos.periodo.mes}&chave=${c.categoria}&centro=${centro}`);
          confere(`categoria ${c.nome} (${centro}): total da lista = barra`, igual(cat?.total, c.atual), { lista: cat?.total, barra: c.atual });
        }
      }
      // Contas a pagar: cada cartão filtra a lista e o número bate (o filtro Clínica/Sócia/Tudo vale para os dois).
      const cq = centro === "tudo" ? "" : `&centro=${centro}`;
      const [, painel] = await A("GET", `/api/financeiro?status=abertas${cq}`);
      for (const [f, k] of [["vencem7", "vencem7"], ["vencidas", "vencidas"], ["revisar", "revisar"], ["semMedx", "pagasSemBaixa"]]) {
        const [, lista] = await A("GET", `/api/financeiro?status=abertas${cq}&filtro=${f}`);
        confere(`contas a pagar · ${f} (${centro}): lista = cartão (${painel.kpis[k]})`, lista?.filtro === f && lista.contas.length === Math.min(painel.kpis[k], 300), { lista: lista?.contas?.length, cartao: painel.kpis[k] });
      }
    }
    const [, ar] = await A("GET", "/api/financeiro/a-receber");
    if (ar?.aReceber) {
      const [, venc] = await A("GET", "/api/financeiro/detalhe?tipo=parcelas&chave=vencidas");
      if (venc?.semLista) aviso("foto do MedX sem as parcelas: clique em Atualizar agora");
      else {
        confere("a receber: parcelas vencidas somam o cartão", igual(venc.total, ar.aReceber.totalVencido), { lista: venc.total, cartao: ar.aReceber.totalVencido });
        const [, av] = await A("GET", "/api/financeiro/detalhe?tipo=parcelas&chave=avencer");
        confere("a receber: próximos 30 dias somam o cartão", igual(av.total, ar.aReceber.aVencer30), { lista: av.total, cartao: ar.aReceber.aVencer30 });
        const dev = ar.aReceber.devedores[0];
        if (dev) {
          const [, pac] = await A("GET", `/api/financeiro/detalhe?tipo=paciente&chave=${encodeURIComponent(dev.chave ?? `p${dev.id}`)}`);
          confere(`a receber: parcelas de ${dev.nome} somam a linha de Quem deve`, igual(pac?.total, dev.valor) && pac.linhas.length === dev.parcelas, { lista: pac?.total, linha: dev.valor });
        }
      }
    }
    const [, gastos] = await A("GET", "/api/financeiro/categorias");
    const [, todas] = await A("GET", `/api/financeiro/categorias/contas?mes=${gastos.mes}`);
    confere("relatórios: Total do mês = soma das contas da lista", igual(todas?.total?.pago, gastos.total.pago) && igual(todas?.total?.aberto, gastos.total.aberto) && igual(todas?.total?.socia, gastos.total.socia), { lista: todas?.total, tabela: gastos.total });
    for (const i of gastos.itens.slice(0, 4)) {
      const [, x] = await A("GET", `/api/financeiro/categorias/contas?mes=${gastos.mes}&categoria=${i.categoria}&coluna=pago`);
      confere(`relatórios: ${i.nome} · Pago = lista`, igual(x?.total?.geral, i.pago), { lista: x?.total?.geral, tabela: i.pago });
    }

    // Na tela (navegador): clica nos quadrados, o menu suspenso abre logo abaixo e o total do rodapé é o número do quadrado.
    let chromium = null;
    try {
      // O playwright costuma estar instalado global (o mesmo do telas.cjs): procura no projeto e na pasta global.
      const { createRequire } = await import("node:module");
      const { execSync } = await import("node:child_process");
      const req = createRequire(import.meta.url);
      let pw;
      try {
        pw = req("playwright");
      } catch {
        pw = req(`${execSync("npm root -g").toString().trim()}/playwright`);
      }
      chromium = pw.chromium;
    } catch {
      aviso("playwright não instalado: a parte da tela da etapa do Financeiro foi pulada");
    }
    if (chromium) {
      const b = await chromium.launch();
      try {
        for (const vp of [{ width: 1440, height: 900 }, { width: 810, height: 1080 }]) {
          const ctx = await b.newContext({ viewport: vp });
          const url = new URL(BASE);
          await ctx.addCookies(admCookie.split("; ").map((c) => ({ name: c.split("=")[0], value: c.slice(c.indexOf("=") + 1), domain: url.hostname, path: "/" })));
          const p = await ctx.newPage();
          await p.goto(BASE + "/financeiro");
          await p.waitForSelector(".kpis-dinheiro .kpi[role=button]", { timeout: 20000 });
          const numero = (t) => Number(t.replace(/[^\d,-]/g, "").replace(",", "."));
          for (const [i, rotulo] of [[0, "entradas"], [1, "saídas"]]) {
            const cartao = p.locator(".kpis-dinheiro .kpi[role=button]").nth(i);
            const valor = numero(await cartao.locator("b").first().innerText());
            await cartao.click();
            await p.waitForSelector(".suspenso .suspenso-totais .forte b", { timeout: 15000 });
            const total = numero(await p.locator(".suspenso .suspenso-totais .forte b").innerText());
            const caixa = await p.locator(".suspenso").boundingBox();
            const doCartao = await cartao.boundingBox();
            confere(`[${vp.width}] tela: quadrado ${rotulo} abre o menu e o total (${total}) = quadrado (${valor})`, igual(total, valor), { total, valor });
            confere(`[${vp.width}] o menu desce logo abaixo do quadrado e cabe na tela`, caixa && doCartao && caixa.y >= doCartao.y + doCartao.height - 1 && caixa.y - (doCartao.y + doCartao.height) < 30 && caixa.x >= 0 && caixa.x + caixa.width <= vp.width + 1, { caixa, doCartao });
            await cartao.click();
            confere(`[${vp.width}] clicar de novo no mesmo quadrado fecha o menu`, (await p.locator(".suspenso").count()) === 0);
            await cartao.click();
            await p.waitForSelector(".suspenso");
            await p.keyboard.press("Escape");
            confere(`[${vp.width}] Esc fecha o menu`, (await p.locator(".suspenso").count()) === 0);
          }
          // Contas a pagar: o quadrado "vencidas" abre o menu com as contas; "Ver na lista" filtra a lista de baixo.
          await p.getByRole("tab", { name: "Contas a pagar" }).click();
          const vencidas = p.locator(".kpi[role=button]", { hasText: "vencidas" }).first();
          await vencidas.waitFor({ timeout: 15000 });
          const n = Number((await vencidas.locator("b").innerText()).trim());
          await vencidas.click();
          await p.waitForSelector(".suspenso .suspenso-totais", { timeout: 15000 });
          const linhas = await p.locator(".suspenso tbody tr").count();
          confere(`[${vp.width}] tela: menu de vencidas mostra ${n} conta(s)`, linhas === Math.min(n, 300), linhas);
          await p.getByRole("button", { name: "Ver na lista" }).click();
          await p.waitForFunction(() => /\d+ conta\(s\)/.test(document.querySelector(".filtro-cartao")?.textContent ?? ""), null, { timeout: 15000 });
          const txt = await p.locator(".filtro-cartao").innerText();
          confere(`[${vp.width}] tela: "Ver na lista" filtra a lista (${n})`, txt.includes(`${Math.min(n, 300)} conta(s)`), txt);
          await ctx.close();
        }
      } finally {
        await b.close();
      }
    }
  }
  // ───── Financeiro (segunda leva): gráficos e tabelas abrem o menu, e o total bate ─────
  {
    etapa("Financeiro: gráficos e tabelas clicáveis (segunda leva)");
    const igual = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 0.011;
    const soma = (xs, f) => Math.round(xs.reduce((s, x) => s + (f(x) ?? 0), 0) * 100) / 100;
    const [, v] = await A("GET", "/api/financeiro/visao?centro=clinica");
    // 10 · mês a mês: o menu do mês (mês inteiro) soma as barras.
    let semLista = false;
    for (const m of v.mesAMes) {
      const [, ent] = await A("GET", `/api/financeiro/detalhe?tipo=entradas&mes=${m.mes}&centro=clinica`);
      const [, sai] = await A("GET", `/api/financeiro/detalhe?tipo=saidas&mes=${m.mes}&centro=clinica`);
      if (ent?.semLista || sai?.semLista) {
        semLista = true;
        continue;
      }
      confere(`mês a mês ${m.rotulo}: entradas da lista = barra`, igual(ent.total, m.entradas), { lista: ent?.total, barra: m.entradas });
      confere(`mês a mês ${m.rotulo}: saídas da lista = barra`, igual(sai.total, m.saidas), { lista: sai?.total, barra: m.saidas });
    }
    if (semLista) aviso('foto do MedX sem as listas: clique em "Atualizar agora" e rode de novo');
    // 12 · De onde veio o dinheiro: cada barra (e "Outros") soma o valor.
    if (v.origem) {
      const grupos = [["tipo", v.origem.porTipo, 8], ["conta", v.origem.porConta, 8], ["profissional", v.origem.porProfissional ?? [], 8], ["procedimento", v.origem.porProcedimento ?? [], 10]];
      for (const [g, itens, max] of grupos) {
        for (const i of itens.slice(0, max)) {
          const [, d] = await A("GET", `/api/financeiro/detalhe?tipo=origem&centro=clinica&chave=${encodeURIComponent(`${g}|${i.nome}`)}`);
          if (d?.semLista) {
            aviso(`origem › ${g}: lista aparece depois da próxima leitura do MedX`);
            break;
          }
          confere(`de onde veio › ${g} › ${i.nome}: lista = barra`, igual(d?.total, i.total), { lista: d?.total, barra: i.total });
        }
        if (itens.length > max) {
          const [, d] = await A("GET", `/api/financeiro/detalhe?tipo=origem&centro=clinica&chave=${encodeURIComponent(`${g}|*outros*`)}`);
          if (!d?.semLista) confere(`de onde veio › ${g} › Outros: lista = barra`, igual(d?.total, soma(itens.slice(max), (x) => x.total)), d?.total);
        }
      }
    }
    // 11 e 14 · previsão: cada semana, os quadrados de 30/60 dias e um dia da curva.
    const [, prev] = await A("GET", "/api/financeiro/previsao");
    for (let i = 0; i < prev.serie.length; i += 7) {
      const s = prev.serie.slice(i, i + 7);
      const [, d] = await A("GET", `/api/financeiro/previsao/detalhe?de=${s[0].dia}&ate=${s[s.length - 1].dia}`);
      const ok = ["medx", "consultas", "contas", "fixas"].every((k) => igual(d?.totais?.[k], soma(s, (x) => x[k]))) && igual(d?.saldoFim, s[s.length - 1].saldo);
      confere(`previsão: semana de ${s[0].dia.slice(5)} soma a linha da tabela`, ok, { menu: d?.totais, saldo: d?.saldoFim });
    }
    {
      const [, d30] = await A("GET", `/api/financeiro/previsao/detalhe?de=${prev.hoje}&ate=${prev.serie[29].dia}`);
      confere("previsão: 30 dias = quadros (entradas, saídas, saldo)", igual(d30?.entradas, prev.em30.entradas) && igual(d30?.saidas, prev.em30.saidas) && igual(d30?.saldoFim, prev.em30.saldoFinal), d30 && { e: d30.entradas, s: d30.saidas, f: d30.saldoFim });
      const dia = prev.serie.find((x) => x.dia === prev.menorSaldo.dia);
      const [, d1] = await A("GET", `/api/financeiro/previsao/detalhe?de=${dia.dia}&ate=${dia.dia}`);
      confere("curva/menor saldo: o dia soma entradas, saídas e saldo", igual(d1?.entradas, dia.entradas) && igual(d1?.saidas, dia.saidas) && igual(d1?.saldoFim, dia.saldo), d1 && { e: d1.entradas, s: d1.saidas });
    }
    // 13 · calendário: as contas do dia somam o dia.
    const [, painel] = await A("GET", "/api/financeiro?status=abertas");
    const dias = [...new Set(painel.calendario.map((c) => c.dia))];
    for (const dia of dias.slice(0, 6)) {
      const [, l] = await A("GET", `/api/financeiro?status=abertas&dia=${dia}`);
      const total = soma(painel.calendario.filter((c) => c.dia === dia), (c) => c.total);
      confere(`calendário ${dia}: contas do dia = barra`, l?.dia === dia && igual(soma(l.contas, (c) => c.valor), total), { lista: l && soma(l.contas, (c) => c.valor), barra: total });
    }
    if (!dias.length) aviso("nenhum vencimento nos próximos 30 dias: calendário sem dia para conferir");
    // 15 · conciliação: cada tipo soma a linha.
    const tipos = [...new Set(painel.conciliacao.map((c) => c.tipo))];
    for (const t of tipos) {
      const [, m] = await A("GET", `/api/financeiro/movimentos?tipo=${t}`);
      const linha = soma(painel.conciliacao.filter((c) => c.tipo === t), (c) => c.total);
      confere(`conciliação ${t}: movimentos = linha`, igual(m?.total, linha) && m.movimentos.length === painel.conciliacao.filter((c) => c.tipo === t).reduce((s, c) => s + c.n, 0), { lista: m?.total, linha });
    }
    if (!tipos.length) aviso("nenhum movimento do Mercado Pago no mês: conciliação sem tipo para conferir");
    // 16 · contas fixas: a conta do mês existe em Contas a pagar.
    const [, fixas] = await A("GET", "/api/financeiro/fixas");
    const [, todas] = await A("GET", "/api/financeiro?status=todas");
    const comConta = fixas.fixas.filter((f) => f.ativa && f.contaDoMes);
    for (const f of comConta.slice(0, 3)) confere(`conta fixa ${f.fornecedor}: a conta do mês está em Contas a pagar`, todas.contas.some((c) => c.id === f.contaDoMes.id));

    let chromium = null;
    try {
      const { createRequire } = await import("node:module");
      const { execSync } = await import("node:child_process");
      const req = createRequire(import.meta.url);
      let pw;
      try {
        pw = req("playwright");
      } catch {
        pw = req(`${execSync("npm root -g").toString().trim()}/playwright`);
      }
      chromium = pw.chromium;
    } catch {
      aviso("playwright não instalado: a parte da tela da segunda leva foi pulada");
    }
    if (chromium) {
      const b = await chromium.launch();
      const numero = (t) => Number(t.replace(/[^\d,-]/g, "").replace(",", "."));
      const forte = async (p) => {
        await p.waitForSelector(".suspenso .suspenso-totais .forte b", { timeout: 20000 }).catch(async (e) => {
          const onde = `${process.env.TMPDIR || "/tmp"}/funcional-menu-${Date.now()}.png`;
          await p.screenshot({ path: onde }).catch(() => {});
          throw new Error(`${e.message} (foto da tela: ${onde}; menu: ${await p.evaluate(() => document.querySelector(".suspenso")?.getAttribute("style") ?? "nenhum")})`);
        });
        return numero(await p.locator(".suspenso .suspenso-totais .forte b").last().innerText());
      };
      const fechar = async (p) => {
        await p.keyboard.press("Escape");
        await p.waitForFunction(() => !document.querySelector(".suspenso"), null, { timeout: 5000 });
      };
      try {
        for (const vp of [{ width: 1440, height: 900 }, { width: 1080, height: 810 }, { width: 810, height: 1080 }]) {
          const ctx = await b.newContext({ viewport: vp, hasTouch: vp.width <= 1080 });
          const url = new URL(BASE);
          await ctx.addCookies(admCookie.split("; ").map((c) => ({ name: c.split("=")[0], value: c.slice(c.indexOf("=") + 1), domain: url.hostname, path: "/" })));
          const p = await ctx.newPage();
          await p.goto(BASE + "/financeiro");
          // 10 · um mês do gráfico abre o menu; o resultado do rodapé é o do mês.
          const alvos = p.locator(".grafico-alvo[aria-label^='Ver as entradas e saídas']");
          await alvos.first().waitFor({ timeout: 20000 });
          const k = v.mesAMes.length - 2;
          await alvos.nth(k).click();
          const r = await forte(p);
          confere(`[${vp.width}] gráfico mês a mês: o menu de ${v.mesAMes[k].rotulo} abre e o resultado (${r}) = ${v.mesAMes[k].resultado}`, igual(r, v.mesAMes[k].resultado), r);
          const caixa = await p.locator(".suspenso").boundingBox();
          confere(`[${vp.width}] o menu do mês cabe na tela`, caixa && caixa.x >= 0 && caixa.x + caixa.width <= vp.width + 1, caixa);
          await fechar(p);
          // "Ver em tabela": a linha também abre.
          await p.getByRole("button", { name: "Ver em tabela" }).click();
          await p.locator(".grafico ~ .rolagem tbody tr[role=button]").nth(k).click();
          confere(`[${vp.width}] linha de "Ver em tabela" abre o mesmo menu`, igual(await forte(p), v.mesAMes[k].resultado));
          await fechar(p);
          // 11 · um dia da curva de caixa.
          const dias60 = p.locator(".grafico-alvo[aria-label^='Ver o que entra e sai']");
          const iDia = prev.serie.findIndex((x) => x.dia === prev.menorSaldo.dia);
          await dias60.nth(iDia).scrollIntoViewIfNeeded();
          await p.waitForTimeout(500);
          await dias60.nth(iDia).click();
          const sd = await forte(p);
          confere(`[${vp.width}] curva de caixa: o dia ${prev.menorSaldo.dia} abre o menu e o saldo (${sd}) bate`, igual(sd, prev.serie[iDia].saldo), sd);
          await fechar(p);
          // 12 · uma barra de "De onde veio o dinheiro".
          if (v.origem?.porTipo?.length) {
            const barra = p.locator(".barras-h.compacta .barra-h[role=button]").first();
            await barra.click();
            await p.waitForSelector(".suspenso .suspenso-totais", { timeout: 20000 });
            if (await p.locator(".suspenso .aviso.info").count()) aviso(`[${vp.width}] origem: lista aparece depois da próxima leitura`);
            else confere(`[${vp.width}] de onde veio: a barra abre o menu e o total bate`, igual(await forte(p), v.origem.porTipo[0].total));
            await fechar(p);
          }
          // Ressalva 1 · os últimos indicadores da Saúde financeira (pé da tela): o menu abre em cima e o Total aparece.
          const verNumeros = p.getByRole("button", { name: "ver os números" });
          if (await verNumeros.count()) {
            await verNumeros.last().scrollIntoViewIfNeeded();
            await verNumeros.last().click();
            await forte(p);
            await p.waitForTimeout(800);
            const cx = await p.locator(".suspenso").boundingBox();
            const tot = await p.locator(".suspenso .suspenso-totais .forte").last().boundingBox();
            confere(`[${vp.width}] saúde › pacientes: o menu cabe na tela e o Total aparece`, cx && tot && cx.y >= 0 && cx.y + cx.height <= vp.height + 1 && tot.y + tot.height <= vp.height + 1, { cx, tot });
            confere(`[${vp.width}] o foco está no Fechar do menu`, await p.evaluate(() => document.activeElement?.classList.contains("suspenso-fechar")));
            await fechar(p);
          }
          // Ressalva 5 · foto antiga (sem a lista): o menu avisa e não mostra "Total R$ 0,00".
          if (vp.width === 1440) {
            await p.route("**/api/financeiro/detalhe?tipo=entradas*", (rota) =>
              rota.fulfill({ contentType: "application/json", body: JSON.stringify({ tipo: "entradas", chave: null, mes: v.blocos.periodo.mes, fonteEntradas: "recebimentos", semLista: true, linhas: [], total: 0, subtotais: [] }) }),
            );
            await p.evaluate(() => window.scrollTo(0, 0));
            await p.locator(".kpis-dinheiro .kpi[role=button]").first().click();
            await p.waitForSelector(".suspenso .aviso.info", { timeout: 15000 });
            confere(`[${vp.width}] foto antiga: menu sem rodapé de total`, (await p.locator(".suspenso .suspenso-rodape").count()) === 0);
            await fechar(p);
            await p.unroute("**/api/financeiro/detalhe?tipo=entradas*");
          }
          // Ressalva 2 · A receber › faixa de atraso: abre as parcelas da faixa e o total = barra.
          {
            const [, arr] = await A("GET", "/api/financeiro/a-receber");
            const i = arr?.aReceber?.faixas.findIndex((f) => f.valor > 0) ?? -1;
            if (i >= 0) {
              await p.getByRole("tab", { name: "A receber" }).click();
              const fx = p.locator(".barra-h[role=button]", { hasText: arr.aReceber.faixas[i].faixa }).first();
              await fx.waitFor({ timeout: 15000 });
              await fx.click();
              await p.waitForSelector(".suspenso .suspenso-totais, .suspenso .aviso.info", { timeout: 15000 });
              if (await p.locator(".suspenso .aviso.info").count()) aviso(`[${vp.width}] faixa: foto sem as parcelas`);
              else confere(`[${vp.width}] faixa ${arr.aReceber.faixas[i].faixa}: parcelas somam a barra`, igual(await forte(p), arr.aReceber.faixas[i].valor));
              await fechar(p);
            }
          }
          // 14 · aba Caixa: uma semana da tabela.
          await p.getByRole("tab", { name: "Caixa" }).click();
          const semana = p.locator("#previsao-semanas tbody tr[role=button]").nth(1);
          await semana.waitFor({ timeout: 20000 });
          const saldoLinha = numero(await semana.locator("td").last().innerText());
          await semana.click();
          confere(`[${vp.width}] caixa: a semana abre o menu e o saldo no fim (${saldoLinha}) bate`, igual(await forte(p), saldoLinha));
          await fechar(p);
          // 15 · conciliação (se houver movimentos).
          const tipo = p.locator("#conciliacao .linha-kv[role=button]").first();
          if (await tipo.count()) {
            const val = numero(await tipo.locator("b").innerText());
            await tipo.click();
            confere(`[${vp.width}] conciliação: o tipo abre os movimentos e o total bate`, igual(await forte(p), val));
            await fechar(p);
          }
          // 13 · Contas a pagar › Próximos 30 dias: um dia abre as contas e "Ver na lista" filtra.
          await p.getByRole("tab", { name: "Contas a pagar" }).click();
          const diaKv = p.locator(".cartao:has(h2:has-text('Próximos 30 dias')) .linha-kv[role=button]").first();
          if (await diaKv.count()) {
            await diaKv.waitFor({ timeout: 15000 });
            const val = numero(await diaKv.locator("b").innerText());
            await diaKv.click();
            confere(`[${vp.width}] calendário: o dia abre as contas e o total bate`, igual(await forte(p), val));
            const n = await p.locator(".suspenso tbody tr").count();
            await p.getByRole("button", { name: "Ver na lista" }).click();
            await p.waitForFunction(() => /vencem em .*\d+ conta\(s\)/.test(document.querySelector(".filtro-cartao")?.textContent ?? ""), null, { timeout: 15000 });
            const txt = await p.locator(".filtro-cartao").innerText();
            confere(`[${vp.width}] calendário: "Ver na lista" filtra a lista pelo dia (${n})`, txt.includes(`${n} conta(s)`), txt);
          }
          await ctx.close();
        }
      } finally {
        await b.close();
      }
    }
  }
  // ───── Financeiro: duplicadas (regra nova, ações, reconferência), resumo da direção e conferência com o MedX (29/12) ─────
  {
    etapa("Financeiro: duplicadas, resumo da direção e conferência com o MedX");
    const tag = `Skill${marca}`;
    const nova = async (d) => {
      const [s, r] = await A("POST", "/api/financeiro/contas", d);
      if (s !== 200) throw new Error(`criar conta: ${s} ${JSON.stringify(r)}`);
      return r;
    };
    const linhaDe = async (id) => (await db.query("select status, leitura, leitura_detalhe as d from contas_pagar where id = $1", [id])).rows[0];
    // As 5 faturas diferentes da Light (uma por instalação, mesmo vencimento, valores diferentes): nenhuma é duplicada.
    const valoresLight = [174.72, 169.32, 440.13, 282.64, 505.61];
    const light = [];
    for (const [i, valor] of valoresLight.entries()) light.push(await nova({ fornecedor: `Light ${tag}`, valor, vencimento: "2027-01-11", numeroDocumento: `66200571675${2 + i}` }));
    confere("as 5 faturas diferentes da Light entram como a pagar (nenhuma duplicada)", light.every((c) => c.status === "a_pagar"), light.map((c) => c.status));
    const fwd = await nova({ fornecedor: `Light ${tag}`, valor: 440.13, vencimento: "2027-01-11", numeroDocumento: "662005716754", descricao: "Fwd: Sua fatura digital Light chegou!" });
    const fwdL = await linhaDe(fwd.id);
    confere("o Fwd da fatura da Light vira duplicada da original (mesmo número e valor)", fwd.status === "duplicada" && fwdL.d?.duplicadaDe === light[2].id && fwdL.d?.duplicadaCriterio === "numero_valor", fwdL);
    // Tecnoponto Tecnologia × Tecnoponto, "0230120" × "230120": casa; a mesma nota com outro valor, não.
    const t1 = await nova({ fornecedor: `Tec${tag} Tecnologia`, valor: 104.32, vencimento: "2026-12-15", numeroDocumento: "230120" });
    const t2 = await nova({ fornecedor: `Tec${tag}`, valor: 104.32, vencimento: "2026-12-15", numeroDocumento: "0230120" });
    const t3 = await nova({ fornecedor: `Tec${tag}`, valor: 98, vencimento: "2027-01-15", numeroDocumento: "230120" });
    confere('nome escrito de outro jeito e "0230120" × "230120": duplicada', t1.status === "a_pagar" && t2.status === "duplicada", [t1.status, t2.status]);
    confere("a mesma nota com valor diferente não é duplicada", t3.status === "a_pagar", t3.status);
    // Ações bloqueadas na duplicada.
    let [s, r] = await D.chama("POST", `/api/financeiro/contas/${t2.id}/aprovar`, {});
    confere("aprovar uma duplicada é recusado com mensagem clara (409)", s === 409 && /duplicada/i.test(r?.erro ?? ""), [s, r]);
    [s, r] = await D.chama("POST", `/api/financeiro/contas/${t2.id}/paga`, { pagaEm: "2026-12-29" });
    confere("marcar paga uma duplicada é recusado (409)", s === 409 && /duplicada/i.test(r?.erro ?? ""), [s, r]);
    [s] = await A("PATCH", `/api/financeiro/contas/${t2.id}`, { descricao: "editada pelo teste" });
    confere("salvar a conta não tira a marca de duplicada (continua com a original)", s === 200 && (await linhaDe(t2.id)).status === "duplicada" && (await linhaDe(t2.id)).d?.duplicadaDe === t1.id, await linhaDe(t2.id));
    // A lista mostra a original e o critério.
    const [, painel] = await A("GET", "/api/financeiro?status=abertas");
    const naLista = painel?.contas?.find((c) => c.id === fwd.id);
    confere("a lista traz \"Duplicada de\" (fornecedor, valor, vencimento) e o critério em palavras", naLista?.duplicada?.original?.id === light[2].id && naLista.duplicada.original.valor === 440.13 && /número/.test(naLista.duplicada.criterio ?? ""), naLista?.duplicada);
    // "Não é duplicada": volta para a pagar e fica na auditoria.
    [s] = await A("POST", `/api/financeiro/contas/${fwd.id}/nao-duplicada`, {});
    const aud = await db.query("select acao from auditoria where entidade_id = $1 and acao = 'financeiro.nao_duplicada'", [fwd.id]);
    confere('"Não é duplicada" devolve a conta para a pagar e registra na auditoria', s === 200 && (await linhaDe(fwd.id)).status === "a_pagar" && aud.rowCount === 1, { s, aud: aud.rowCount });
    [s] = await A("POST", `/api/financeiro/contas/${t1.id}/nao-duplicada`, {});
    confere('"Não é duplicada" numa conta que não é duplicada é recusado (409)', s === 409, s);
    // Cancelar a original: a duplicada volta para a fila, para revisar.
    [s] = await A("POST", `/api/financeiro/contas/${t1.id}/cancelar`, {});
    const t2L = await linhaDe(t2.id);
    confere("cancelar a original devolve a duplicada para a pagar, em revisar, com o aviso", s === 200 && t2L.status === "a_pagar" && t2L.leitura === "revisar" && /original foi cancelada/.test((t2L.d?.avisos ?? []).join(" ")) && !t2L.d?.duplicadaDe, t2L);
    // Reconferir duplicadas (só admin): falso negativo antigo (duas a pagar da mesma nota) e falsa duplicada antiga (1ª palavra).
    const ins = async (fornecedor, valor, venc, num, status, detalhe) =>
      (await db.query("insert into contas_pagar (origem, fornecedor, valor, vencimento, numero_documento, status, leitura, leitura_detalhe) values ('manual', $1, $2, $3, $4, $5, 'manual', $6) returning id", [fornecedor, valor, venc, num, status, detalhe])).rows[0].id;
    const r1 = await ins(`Rec${tag} Tecnologia`, 77.7, "2026-12-20", "555001", "a_pagar", {});
    const r2 = await ins(`Rec${tag}`, 77.7, "2026-12-20", "555001", "a_pagar", {});
    const p1 = await ins(`Provedor do Brasil ${tag}A`, 80, "2026-12-21", null, "a_pagar", {});
    const p2 = await ins(`Provedor da Barra ${tag}B`, 80, "2026-12-21", null, "duplicada", { duplicadaDe: p1 });
    [s] = await D.chama("POST", "/api/financeiro/reconferir-duplicadas?simular=1", {});
    confere("reconferir duplicadas é só da conta admin (direção 403)", s === 403, s);
    const [sS, sim] = await A("POST", "/api/financeiro/reconferir-duplicadas?simular=1", {});
    confere("simular mostra o que mudaria sem mudar nada", sS === 200 && sim.simulado && sim.mudancas.some((m) => m.id === r2 && m.acao === "marcar") && (await linhaDe(r2)).status === "a_pagar", { sS, sim: sim?.mudancas?.filter((m) => [r1, r2, p1, p2].includes(m.id)) });
    const [sR, rec] = await A("POST", "/api/financeiro/reconferir-duplicadas", {});
    const [r2L, p2L] = [await linhaDe(r2), await linhaDe(p2)];
    const lightL = [];
    for (const c of light) lightL.push(await linhaDe(c.id));
    confere("reconferir: a 2ª a pagar da mesma nota vira duplicada", sR === 200 && r2L.status === "duplicada" && r2L.d?.duplicadaDe === r1, r2L);
    confere("reconferir: a falsa duplicada (\"Provedor\" × \"Provedor\") volta para a pagar, em revisar", p2L.status === "a_pagar" && p2L.leitura === "revisar", p2L);
    confere("reconferir: as faturas diferentes da Light continuam a pagar", lightL.every((l) => l.status === "a_pagar"), lightL.map((l) => l.status));
    const audR = await db.query("select dados from auditoria where acao = 'financeiro.duplicadas_reconferidas' order by id desc limit 1");
    confere(`reconferir: resumo (${rec?.marcadas} marcada(s), ${rec?.devolvidas} devolvida(s)) e registro na auditoria`, rec?.mudancas?.every((m) => typeof m.texto === "string") && audR.rowCount === 1, rec);
    const pagasAntes = (await db.query("select count(*)::int n from contas_pagar where status = 'paga'")).rows[0].n;
    await A("POST", "/api/financeiro/reconferir-duplicadas", {});
    confere("reconferir não mexe em contas pagas", (await db.query("select count(*)::int n from contas_pagar where status = 'paga'")).rows[0].n === pagasAntes);
    // Resumo da direção: "a revisar" separado de "esperando aprovação"; duplicada nunca aparece.
    await db.query("update contas_pagar set leitura = 'revisar' where id = any($1)", [light.map((c) => c.id)]);
    await db.query("update contas_pagar set status = 'duplicada', leitura_detalhe = $2 where id = $1", [fwd.id, { duplicadaDe: light[2].id, duplicadaCriterio: "numero_valor" }]);
    const [sRes, res] = await A("GET", "/api/financeiro/resumo");
    const html = res?.html ?? "";
    const [, depoisRevisar = ""] = html.split("A revisar antes de aprovar");
    const [secRevisar = "", secAprovar = ""] = depoisRevisar.split("Esperando aprovação do pagamento");
    confere("e-mail da direção: as faturas da Light em revisar ficam em \"A revisar\", não em \"Esperando aprovação\"", sRes === 200 && secRevisar.includes(`Light ${tag}`) && !secAprovar.split("<h3")[0].includes(`Light ${tag}`), { contagem: res?.contagem });
    confere("e-mail da direção: a contagem separa a revisar de para aprovar", typeof res?.contagem?.revisar === "number" && res.contagem.revisar >= 5, res?.contagem);
    const ocorrencias = (html.match(new RegExp(`440,13`, "g")) ?? []).length;
    confere("e-mail da direção: a duplicada (Fwd) não aparece (o valor 440,13 da Light só nas listas da original)", ocorrencias <= 2, ocorrencias);
    // Conferência do a receber com o MedX (feita a cada leitura da foto).
    await A("POST", "/api/financeiro/visao/atualizar", {});
    let conf = null;
    for (let i = 0; i < 40 && !conf; i++) {
      const [, c] = await A("GET", "/api/financeiro/conferencia-medx");
      if (c?.conferencia && Date.parse(c.conferencia.em) > Date.now() - 10 * 60_000) conf = c.conferencia;
      else await new Promise((ok) => setTimeout(ok, 5000));
    }
    if (!conf) aviso("a leitura do MedX não terminou em 200 s: conferência com o MedX não conferida");
    else {
      confere(`conferência com o MedX guardada (${conf.situacao}) com os 4 itens do A receber e a hora`, ["ok", "divergente", "incompleta"].includes(conf.situacao) && conf.itens.filter((i) => (i.grupo ?? "aReceber") === "aReceber").length === 4 && conf.itens.every((i) => "painel" in i && "medx" in i), conf);
      const [, ar2] = await A("GET", "/api/financeiro/a-receber");
      const [, vc2] = await A("GET", "/api/financeiro/visao?centro=clinica");
      confere("a aba A receber e a Visão geral trazem a conferência", ar2?.conferenciaMedx?.em === conf.em && vc2?.conferenciaMedx?.em === conf.em);
      const [stRc] = await R.chama("GET", "/api/financeiro/conferencia-medx");
      confere("recepção não lê a conferência (403)", stRc === 403, stRc);
    }
    // Tela: a duplicada mostra "Duplicada de", o critério, o link e o botão; e o rodapé do A receber mostra a conferência.
    let chromium = null;
    try {
      const { createRequire } = await import("node:module");
      const { execSync } = await import("node:child_process");
      const req = createRequire(import.meta.url);
      try {
        chromium = req("playwright").chromium;
      } catch {
        chromium = req(`${execSync("npm root -g").toString().trim()}/playwright`).chromium;
      }
    } catch {
      aviso("playwright não instalado: parte da tela das duplicadas pulada");
    }
    if (chromium) {
      const b = await chromium.launch();
      try {
        const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
        const url = new URL(BASE);
        await ctx.addCookies(admCookie.split("; ").map((c) => ({ name: c.split("=")[0], value: c.slice(c.indexOf("=") + 1), domain: url.hostname, path: "/" })));
        const p = await ctx.newPage();
        await p.goto(BASE + "/financeiro");
        await p.getByRole("tab", { name: "Contas a pagar" }).click();
        const linha = p.locator(`#conta-${fwd.id}`);
        await p.locator("tr[id^=conta-]").first().waitFor({ timeout: 20000 }).catch(() => null);
        // A lista mostra 6 de cada vez: "Ver mais" até a duplicada de teste aparecer.
        for (let i = 0; i < 40 && !(await linha.count()); i++) {
          const mais = p.getByRole("button", { name: "Ver mais" }).first();
          if (!(await mais.count())) break;
          await mais.click();
          await p.waitForTimeout(150);
        }
        if (!(await linha.count())) aviso("a duplicada de teste não apareceu nas primeiras linhas da lista: tela não conferida");
        else {
          confere('a linha da duplicada mostra "Duplicada de: fornecedor · valor · vencimento"', /Duplicada de: Light .* R\$\s?440,13 · 11\/01\/2027/.test(await linha.innerText()), await linha.innerText());
          await linha.click();
          const aviso2 = p.locator(".aviso.atencao", { hasText: "Duplicada de" });
          await aviso2.waitFor({ timeout: 5000 });
          const txt = await aviso2.innerText();
          confere("ao abrir: link para a original, o critério em palavras e o botão \"Não é duplicada\" com o ?", /Por quê: mesmo número/.test(txt) && (await aviso2.locator("a").count()) === 1 && (await aviso2.getByRole("button", { name: "Não é duplicada", exact: true }).count()) === 1 && (await aviso2.locator(".ajuda-botao").count()) === 1, txt);
          if (process.env.FOTOS_DIR) await p.screenshot({ path: `${process.env.FOTOS_DIR}/duplicada-aberta.png`, fullPage: false });
          await aviso2.locator("a").click();
          await p.waitForTimeout(800);
          confere("o link abre a conta original na lista", (await p.locator(`#conta-${light[2].id}.sel`).count()) === 1);
        }
        await p.getByRole("tab", { name: "A receber" }).click();
        const rod = p.getByText(/Conferido com o MedX às \d{2}:\d{2}:/);
        if (conf) {
          confere("o rodapé do A receber mostra \"Conferido com o MedX às HH:MM\"", await rod.waitFor({ timeout: 15000 }).then(() => true, () => false));
          if (process.env.FOTOS_DIR) await p.screenshot({ path: `${process.env.FOTOS_DIR}/a-receber-conferido.png`, fullPage: true });
        }
        await ctx.close();
      } finally {
        await b.close();
      }
    }
    await db.query("delete from contas_pagar where fornecedor like $1", [`%${tag}%`]);
  }
  // ───── Menu suspenso: cabeçalho das colunas fixo e "Baixar em Excel" (Financeiro, Estoque) e A receber sem espaço vazio ─────
  {
    etapa("Menu suspenso: cabeçalho fixo, Baixar em Excel e A receber sem espaço vazio");
    let chromium = null;
    try {
      const { createRequire } = await import("node:module");
      const { execSync } = await import("node:child_process");
      const req = createRequire(import.meta.url);
      try {
        chromium = req("playwright").chromium;
      } catch {
        chromium = req(`${execSync("npm root -g").toString().trim()}/playwright`).chromium;
      }
    } catch {
      aviso("playwright não instalado: etapa do menu suspenso pulada");
    }
    if (chromium) {
      const { default: ExcelJS } = await import("exceljs");
      const numero = (t) => Number(t.replace(/[^\d,-]/g, "").replace(",", "."));
      const b = await chromium.launch();
      try {
        for (const vp of [{ width: 810, height: 1080 }, { width: 1440, height: 900 }]) {
          const ctx = await b.newContext({ viewport: vp, acceptDownloads: true });
          const url = new URL(BASE);
          await ctx.addCookies(admCookie.split("; ").map((c) => ({ name: c.split("=")[0], value: c.slice(c.indexOf("=") + 1), domain: url.hostname, path: "/" })));
          const p = await ctx.newPage();
          // Menu das entradas: o cabeçalho fica fixo ao rolar a lista e o Excel traz as mesmas linhas e o total.
          await p.goto(BASE + "/financeiro");
          await p.waitForSelector(".kpis-dinheiro .kpi[role=button]", { timeout: 20000 });
          await p.locator(".kpis-dinheiro .kpi[role=button]").first().click();
          await p.waitForSelector(".suspenso .suspenso-totais .forte b", { timeout: 20000 });
          const linhasTela = await p.locator(".suspenso .suspenso-lista tbody tr").count();
          const fixo = await p.evaluate(() => {
            const l = document.querySelector(".suspenso .suspenso-lista");
            const th = l?.querySelector("thead th");
            if (!l || !th || l.scrollHeight <= l.clientHeight + 40) return { rola: false };
            l.scrollTop = Math.min(400, l.scrollHeight - l.clientHeight);
            const a = l.getBoundingClientRect();
            const t = th.getBoundingClientRect();
            return { rola: true, dif: Math.round(t.top - a.top), fundo: getComputedStyle(th).backgroundColor };
          });
          if (!fixo.rola) aviso(`[${vp.width}] lista das entradas curta demais para rolar: cabeçalho fixo não conferido`);
          else confere(`[${vp.width}] o cabeçalho das colunas fica fixo no topo ao rolar a lista (fundo opaco)`, Math.abs(fixo.dif) <= 2 && !/rgba\(.*, 0\)|transparent/.test(fixo.fundo), fixo);
          const botaoExcel = p.locator(".suspenso .suspenso-excel");
          confere(`[${vp.width}] o menu tem o botão "Baixar em Excel" com o ?`, (await botaoExcel.count()) === 1 && (await p.locator(".suspenso .suspenso-acoes .ajuda-botao").count()) === 1);
          const cx = await p.locator(".suspenso").boundingBox();
          const bx = await botaoExcel.boundingBox();
          confere(`[${vp.width}] o botão cabe dentro do menu`, cx && bx && bx.x >= cx.x && bx.x + bx.width <= cx.x + cx.width + 1, { cx, bx });
          const totalTela = numero(await p.locator(".suspenso .suspenso-totais .forte b").last().innerText());
          const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), botaoExcel.click()]);
          const nome = dl.suggestedFilename();
          confere(`[${vp.width}] o arquivo tem o nome do menu e a data (${nome})`, /^Entradas-[a-z]+-ate-\d+-\d{4}-\d{2}-\d{2}\.xlsx$/.test(nome), nome);
          const wb = new ExcelJS.Workbook();
          await wb.xlsx.readFile(await dl.path());
          const ws = wb.worksheets[0];
          const cab = [];
          ws.eachRow((r, i) => cab.push({ i, v: r.values.slice(1) }));
          const iCab = cab.find((r) => String(r.v[0] ?? "").toLowerCase().startsWith("data"))?.i ?? 0;
          // As linhas da tabela vêm logo abaixo do cabeçalho, seguidas, até a linha em branco antes dos totais.
          const dados = [];
          for (let i = iCab + 1; cab.some((r) => r.i === i); i++) dados.push(cab.find((r) => r.i === i));
          const ultimo = cab.filter((r) => String(r.v[0] ?? "").startsWith("Total")).at(-1);
          const valorTotal = ultimo?.v.find((x) => typeof x === "number");
          const temNumero = dados.some((r) => r.v.some((x) => typeof x === "number"));
          const temData = dados.some((r) => r.v.some((x) => x instanceof Date));
          confere(`[${vp.width}] Excel: ${linhasTela} linha(s) como na tela, valores como número e datas como data`, iCab > 0 && dados.length === linhasTela && (linhasTela === 0 || (temNumero && temData)), { iCab, dados: dados.length, linhasTela, temNumero, temData });
          confere(`[${vp.width}] Excel: linha de total (${valorTotal}) = total do menu (${totalTela})`, Math.abs((valorTotal ?? -1) - totalTela) < 0.011, { valorTotal, totalTela });
          await p.keyboard.press("Escape");
          // A receber: na tela larga, o ranking fica embaixo de "Há quanto tempo está vencido" e "Quem deve" acompanha a altura (sem o espaço vazio);
          // no tablet, uma coluna só na ordem de antes (faixas, Quem deve, ranking).
          await p.getByRole("tab", { name: "A receber" }).click();
          const faixas = p.locator(".receber-faixas");
          if (await faixas.waitFor({ timeout: 15000 }).then(() => true, () => false)) {
            const [f, q, r] = await Promise.all([faixas.boundingBox(), p.locator(".receber-quem-deve").boundingBox(), p.locator(".receber-ranking").boundingBox()]);
            if (vp.width > 1100) {
              confere(`[${vp.width}] A receber: ranking logo abaixo de "Há quanto tempo" e "Quem deve" da altura da coluna da esquerda`, f && q && r && Math.abs(r.x - f.x) < 2 && r.y > f.y + f.height && r.y - (f.y + f.height) < 30 && q.x > f.x + f.width && Math.abs(q.y - f.y) < 2 && Math.abs(r.y + r.height - (q.y + q.height)) < 3, { f, q, r });
            } else {
              confere(`[${vp.width}] A receber: uma coluna só, na ordem faixas → Quem deve → ranking`, f && q && r && Math.abs(q.x - f.x) < 2 && Math.abs(r.x - f.x) < 2 && q.y > f.y && r.y > q.y && r.x + r.width <= vp.width + 1, { f, q, r });
            }
          } else aviso(`[${vp.width}] A receber sem o resumo do MedX: posição do ranking não conferida`);
          // Estoque (MenuLista): o mesmo botão baixa a lista do quadrado.
          await p.goto(BASE + "/estoque");
          const kpi = p.locator(".kpi[role=button]").first();
          if (await kpi.waitFor({ timeout: 20000 }).then(() => true, () => false)) {
            await kpi.click();
            await p.waitForSelector(".suspenso .suspenso-totais", { timeout: 15000 });
            const n = await p.locator(".suspenso .suspenso-lista tbody tr").count();
            const btn = p.locator(".suspenso .suspenso-excel");
            if (n === 0) confere(`[${vp.width}] Estoque: lista vazia deixa o Baixar em Excel desligado`, await btn.isDisabled());
            else {
              const [d2] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), btn.click()]);
              const w2 = new ExcelJS.Workbook();
              await w2.xlsx.readFile(await d2.path());
              confere(`[${vp.width}] Estoque: o menu do quadrado baixa um .xlsx (${d2.suggestedFilename()})`, d2.suggestedFilename().endsWith(".xlsx") && w2.worksheets[0].rowCount >= n + 3, w2.worksheets[0].rowCount);
            }
          } else aviso(`[${vp.width}] Estoque sem quadrados clicáveis: parte do Estoque pulada`);
          await ctx.close();
        }
      } finally {
        await b.close();
      }
    }
  }
  // ───── Reunião de 29/12: botão "Excel" das tabelas da tela e lista de Contas a pagar com barra de rolagem ─────
  {
    etapa("Tabelas da tela: botão Excel com todas as linhas e lista longa com barra de rolagem");
    let chromium = null;
    try {
      const { createRequire } = await import("node:module");
      const { execSync } = await import("node:child_process");
      const req = createRequire(import.meta.url);
      try {
        chromium = req("playwright").chromium;
      } catch {
        chromium = req(`${execSync("npm root -g").toString().trim()}/playwright`).chromium;
      }
    } catch {
      aviso("playwright não instalado: etapa do botão Excel pulada");
    }
    if (chromium) {
      const { default: ExcelJS } = await import("exceljs");
      // 9 contas de teste (marcadas com Skill<marca>, apagadas na Limpeza) para a lista passar de 6 e ter o "Ver mais".
      for (let i = 0; i < 9; i++) {
        const [s] = await A("POST", "/api/financeiro/contas", { fornecedor: `Excel Skill${marca} ${i + 1}`, valor: 101.1 + i * 13, vencimento: `2027-03-${String(i + 2).padStart(2, "0")}` });
        if (s !== 200) throw new Error(`criar conta de teste do Excel: ${s}`);
      }
      const [, painel] = await A("GET", "/api/financeiro?status=abertas&centro=clinica");
      const totalApi = painel.contas.length;
      const lerPlanilha = async (dl) => {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.readFile(await dl.path());
        const ws = wb.worksheets[0];
        const linhas = [];
        ws.eachRow((r) => linhas.push(r.values.slice(1)));
        const iCab = linhas.findIndex((l) => l.length > 2);
        return { linhas, iCab, dados: linhas.slice(iCab + 1).filter((l) => l.length > 2) };
      };
      const b = await chromium.launch();
      try {
        for (const vp of [{ width: 810, height: 1080 }, { width: 1440, height: 900 }]) {
          const ctx = await b.newContext({ viewport: vp, acceptDownloads: true });
          const url = new URL(BASE);
          await ctx.addCookies(admCookie.split("; ").map((c) => ({ name: c.split("=")[0], value: c.slice(c.indexOf("=") + 1), domain: url.hostname, path: "/" })));
          const p = await ctx.newPage();
          await p.goto(BASE + "/financeiro");
          await p.getByRole("tab", { name: "Contas a pagar", exact: true }).click({ timeout: 20000 });
          const contas = p.locator("#lista-contas");
          await contas.locator("tbody tr").first().waitFor({ timeout: 20000 });
          const btn = contas.locator("h2 .botao-excel");
          confere(`[${vp.width}] Contas a pagar: botão "Excel" com o "?" ao lado do título`, (await btn.count()) === 1 && (await contas.locator("h2 .botao-excel-grupo .ajuda-botao").count()) === 1);
          const linhasTela = await contas.locator("tbody tr.clicavel").count();
          const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), btn.click()]);
          const nome = dl.suggestedFilename();
          const { linhas, iCab, dados } = await lerPlanilha(dl);
          confere(`[${vp.width}] Excel das contas: nome "Contas-pagar-abertas-AAAA-MM-DD.xlsx" (${nome})`, /^Contas-pagar-abertas-\d{4}-\d{2}-\d{2}\.xlsx$/.test(nome), nome);
          confere(`[${vp.width}] Excel das contas: todas as ${totalApi} contas da lista (a tela mostra ${linhasTela} antes do Ver mais)`, dados.length === totalApi && linhasTela <= 6, { dados: dados.length, totalApi, linhasTela });
          const iValor = (linhas[iCab] ?? []).indexOf("Valor");
          const iVenc = (linhas[iCab] ?? []).indexOf("Vencimento");
          confere(`[${vp.width}] Excel das contas: valor como número e vencimento como data`, iValor >= 0 && dados.every((l) => l[iValor] == null || typeof l[iValor] === "number") && dados.some((l) => l[iVenc] instanceof Date), linhas[iCab]);
          const teste = dados.find((l) => String(l[0]).startsWith(`Excel Skill${marca} 1`));
          confere(`[${vp.width}] Excel das contas: a conta de teste 1 sai com R$ 101,10`, teste && Math.abs(teste[iValor] - 101.1) < 0.001, teste);
          // "Ver mais": a lista vai para uma caixa de no máximo 60% da altura da tela, com barra de rolagem e o título das colunas fixo.
          await contas.getByRole("button", { name: "Ver mais", exact: true }).click();
          const caixa = await contas.evaluate((c) => {
            const e = c.querySelector(".rolagem-lista");
            if (!e) return null;
            const alt = e.getBoundingClientRect().height;
            e.scrollTop = 200;
            const th = e.querySelector("thead th");
            const r = { alt, vh: innerHeight, rola: e.scrollHeight > e.clientHeight, colado: Math.abs(th.getBoundingClientRect().top - e.getBoundingClientRect().top) <= 1 };
            e.scrollTop = 0;
            return r;
          });
          confere(`[${vp.width}] Contas a pagar: depois do Ver mais a lista fica numa caixa com barra de rolagem (até 60% da tela) e título fixo`, caixa && caixa.alt <= caixa.vh * 0.6 + 1 && caixa.rola && caixa.colado, caixa);
          // Quem deve: o Excel traz as mesmas linhas da lista (com o filtro de agora) e o total.
          await p.getByRole("tab", { name: "A receber", exact: true }).click();
          const deve = p.locator("#quem-deve");
          if (await deve.locator("tbody tr").first().waitFor({ timeout: 15000 }).then(() => true, () => false)) {
            const nDeve = await deve.locator("tbody tr").count();
            const [d2] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), deve.locator("h2 .botao-excel").click()]);
            const q = await lerPlanilha(d2);
            const soma = q.dados.filter((l) => typeof l[2] === "number").reduce((s, l) => s + l[1], 0);
            const tot = q.linhas.find((l) => l[0] === "Total");
            confere(`[${vp.width}] Excel de Quem deve: ${nDeve} paciente(s) como na tela e total = soma`, q.dados.length === nDeve && tot && Math.abs(tot[1] - soma) < 0.011, { dados: q.dados.length, nDeve, tot, soma });
          } else aviso(`[${vp.width}] Quem deve sem pacientes: Excel não conferido`);
          // Estoque: o Excel traz todos os itens do filtro, mesmo os escondidos atrás do "Ver tudo".
          const [, est] = await A("GET", "/api/estoque");
          await p.goto(BASE + "/estoque");
          const lista = p.locator("#lista-estoque");
          await lista.locator(".botao-excel").waitFor({ timeout: 20000 });
          await lista.getByRole("button", { name: "Todos", exact: true }).click();
          if (est.itens.length) {
            const [d3] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), lista.locator(".botao-excel").click()]);
            const e3 = await lerPlanilha(d3);
            confere(`[${vp.width}] Excel do Estoque: ${est.itens.length} item(ns), saldo como número`, e3.dados.length === est.itens.length && e3.dados.every((l) => typeof l[4] === "number"), { dados: e3.dados.length, api: est.itens.length });
          } else confere(`[${vp.width}] Estoque vazio deixa o botão Excel desligado`, await lista.locator(".botao-excel").isDisabled());
          await ctx.close();
        }
      } finally {
        await b.close();
      }
      await db.query("delete from contas_pagar where fornecedor like $1", [`Excel Skill${marca}%`]);
    }
  }
  // ───── Financeiro: PDF com senha e conferência de entradas e despesas com o MedX (30/12) ─────
  {
    etapa("Financeiro: PDF com senha (reler) e conferência de entradas e despesas com o MedX");
    // O servidor local sobe com FINANCEIRO_PDF_SENHAS="skill@teste.local=<SKILL_PDF_SENHA>" (senha só de teste).
    const senhaTeste = process.env.SKILL_PDF_SENHA ?? "skill-pdf-teste";
    const [, pr] = await A("GET", "/api/integracoes/prontidao");
    const itemPdf = pr?.itens?.find((i) => i.item.startsWith("PDF com senha"));
    confere("Prontidão: item do PDF com senha, sem mostrar a senha", !!itemPdf && !JSON.stringify(pr).includes(senhaTeste), itemPdf);
    const { execFileSync } = await import("node:child_process");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    let qpdf = true;
    try {
      execFileSync("qpdf", ["--version"]);
    } catch {
      qpdf = false;
    }
    if (!qpdf) aviso("qpdf não instalado nesta máquina: reler PDFs com senha não conferido");
    else if (itemPdf?.situacao !== "ok") aviso(`o servidor não subiu com FINANCEIRO_PDF_SENHAS (${itemPdf?.detalhe}): reler PDFs com senha não conferido`);
    else {
      // PDF mínimo cifrado com a senha de teste (e outro com uma senha que ninguém configurou).
      const pdf = (() => {
        const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>"];
        let t = "%PDF-1.4\n";
        const pos = [];
        objs.forEach((o, i) => { pos.push(t.length); t += `${i + 1} 0 obj\n${o}\nendobj\n`; });
        const x = t.length;
        t += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
        return Buffer.from(t, "latin1");
      })();
      const cifrar = (senha) => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skill-pdf-"));
        try {
          fs.writeFileSync(path.join(dir, "a.pdf"), pdf);
          execFileSync("qpdf", ["--encrypt", senha, `dono-${senha}`, "256", "--", path.join(dir, "a.pdf"), path.join(dir, "b.pdf")]);
          return fs.readFileSync(path.join(dir, "b.pdf")).toString("base64");
        } finally {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      };
      const aviso0 = { avisos: ["PDF com senha (fatura.pdf): abra o arquivo com a senha do fornecedor e confira valor e vencimento"] };
      const ins = async (fornecedor, remetente, arquivo) =>
        (await db.query("insert into contas_pagar (origem, fornecedor, remetente, valor, vencimento, status, leitura, leitura_detalhe, arquivo_nome, arquivo_tipo, arquivo) values ('email', $1, $2, 99.9, '2027-01-11', 'a_pagar', 'revisar', $3, 'fatura.pdf', 'application/pdf', $4) returning id", [fornecedor, remetente, aviso0, arquivo])).rows[0].id;
      const abre = await ins(`Light PDF Skill${marca} A`, "Light <skill@teste.local>", cifrar(senhaTeste));
      const tranca = await ins(`Light PDF Skill${marca} B`, "Light <skill@teste.local>", cifrar("senha-que-ninguem-cadastrou"));
      const linha = async (id) => (await db.query("select status, leitura, valor, arquivo, leitura_detalhe as d from contas_pagar where id = $1", [id])).rows[0];
      let [s, r] = await D.chama("POST", "/api/financeiro/reler-pdfs-senha?simular=1", {});
      confere("reler os PDFs com senha é só da conta admin (direção 403)", s === 403, s);
      [s, r] = await A("POST", "/api/financeiro/reler-pdfs-senha?simular=1", {});
      const res = (id) => r?.resultados?.find((x) => x.id === id)?.resultado;
      const aL = await linha(abre);
      confere("simular: o PDF com a senha cadastrada \"abre\", o de senha desconhecida fica \"trancado\", e nada muda", s === 200 && r.simulado && res(abre) === "abre" && res(tranca) === "trancado" && aL.leitura === "revisar" && /\/Encrypt/.test(Buffer.from(aL.arquivo, "base64").toString("latin1")), { s, abre: res(abre), tranca: res(tranca) });
      [s, r] = await A("POST", "/api/financeiro/reler-pdfs-senha", {});
      if (s === 503) {
        confere("sem a Claude API, reler de verdade é recusado com mensagem clara (503) e nada muda", /IA/.test(r?.erro ?? "") && (await linha(abre)).leitura === "revisar", r);
        aviso("servidor local sem ANTHROPIC_API_KEY: a releitura pela IA (atualizar valor e vencimento) fica só no teste de unidade");
      } else {
        const tL = await linha(tranca);
        const aud = await db.query("select count(*)::int n from auditoria where acao = 'financeiro.pdfs_senha_relidos' and em > now() - interval '5 minutes'");
        confere("reler: o PDF de senha desconhecida continua em revisar com o aviso; resumo na auditoria", s === 200 && tL.leitura === "revisar" && /PDF com senha/.test(JSON.stringify(tL.d)) && aud.rows[0].n >= 1, { s, r, aud: aud.rows[0] });
        const aL2 = await linha(abre);
        confere("reler: o PDF que abriu fica guardado aberto (sem senha) e com a marca pdfAbertoComSenha", !/\/Encrypt/.test(Buffer.from(aL2.arquivo, "base64").toString("latin1")) && aL2.d?.pdfAbertoComSenha === true, aL2.d);
      }
    }
    // Conferência com o MedX: itens de entradas e despesas (Visão geral) e marca de desatualizada.
    let [, c] = await A("GET", "/api/financeiro/conferencia-medx");
    let conf = c?.conferencia;
    if (!conf?.itens?.some((i) => i.grupo === "visao")) {
      await A("POST", "/api/financeiro/visao/atualizar", {});
      for (let i = 0; i < 40; i++) {
        [, c] = await A("GET", "/api/financeiro/conferencia-medx");
        if (c?.conferencia?.itens?.some((x) => x.grupo === "visao")) break;
        await new Promise((ok) => setTimeout(ok, 5000));
      }
      conf = c?.conferencia;
    }
    // A conferência termina uns 30 s depois da foto (o MedX aceita 60 consultas por minuto): espera ela alcançar a foto atual.
    for (let i = 0; i < 24 && conf?.desatualizada; i++) {
      await new Promise((ok) => setTimeout(ok, 5000));
      [, c] = await A("GET", "/api/financeiro/conferencia-medx");
      conf = c?.conferencia;
    }
    if (!conf?.itens?.some((i) => i.grupo === "visao")) aviso("a leitura do MedX não terminou em 200 s: conferência de entradas e despesas não conferida");
    else {
      const item = (k) => conf.itens.find((i) => i.chave === k);
      confere("conferência: entradas e despesas do mês com valor e quantidade, no grupo da Visão geral", ["entradas", "entradasQtd", "despesas", "despesasQtd"].every((k) => item(k)?.grupo === "visao") && conf.periodoMes?.fim, conf.itens);
      confere("conferência: as entradas do mês batem com o resumo do MedX (simulador)", item("entradas")?.ok === true && item("entradasQtd")?.ok === true, [item("entradas"), item("entradasQtd")]);
      confere("conferência: as despesas pagas no MedX têm o total do MedX", item("despesas")?.medx != null, item("despesas"));
      confere("conferência da foto atual não está desatualizada", conf.desatualizada === false, conf.desatualizada);
      // A foto mudou e a conferência não acompanhou (falhou): aparece como desatualizada.
      await db.query("update sincronizacoes set valor = jsonb_set(valor, '{fotoEm}', '\"2000-01-01T00:00:00.000Z\"') where chave = 'financeiro.conferencia_medx'");
      const [, vc] = await A("GET", "/api/financeiro/visao?centro=clinica");
      const [, ar] = await A("GET", "/api/financeiro/a-receber");
      confere("conferência de outra foto vem marcada como desatualizada (Visão geral e A receber)", vc?.conferenciaMedx?.desatualizada === true && ar?.conferenciaMedx?.desatualizada === true);
      await db.query("update sincronizacoes set valor = jsonb_set(valor, '{fotoEm}', to_jsonb($1::text)) where chave = 'financeiro.conferencia_medx'", [conf.fotoEm]);
    }
  }
} catch (e) {
  confere("o teste rodou até o fim", false, e.stack || String(e));
} finally {
  etapa("Limpeza");
  for (const m of modulosAntes) await A("PUT", `/api/modulos/${m.chave}`, { ativo: m.ativo });
  for (const id of criados) await A("DELETE", `/api/usuarios/${id}`);
  const [, resto] = await A("GET", "/api/usuarios");
  for (const x of resto.filter((x) => x.email?.endsWith("@teste.local"))) await A("DELETE", `/api/usuarios/${x.id}`);
  await db.query("delete from ia_chamadas where erro = 'teste-skill'");
  await db.query("delete from contas_pagar where fornecedor like $1", [`%Skill${marca}%`]);
  const [, fimLista] = await A("GET", "/api/usuarios");
  confere("nenhuma conta @teste.local sobrou", !fimLista.some((x) => x.email?.endsWith("@teste.local")));
  await db.end();
}
fim("Funcional (local)");
