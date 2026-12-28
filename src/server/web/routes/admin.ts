import { prontidao } from "../../services/prontidao.js";
import { pontuar, semAcentos, SEM_ACENTO_DE, SEM_ACENTO_PARA } from "../../lib/busca.js";
import { and, count, desc, eq, gte, sql, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { auditar } from "../../auditoria.js";
import { cifrarSenha, decifrarSenha, hashSenha, senhaFraca } from "../../auth/credenciais.js";
import { encerrarOutrasSessoes, encerrarSessoesDoUsuario, esquecerDispositivos } from "../../auth/sessoes.js";
import {
  auditoria,
  consentimentos,
  excecoes,
  iaChamadas,
  integracoesStatus,
  perfilEnum,
  sincronizacoes,
  usuarios,
} from "../../db/schema.js";
import { tokenAleatorio } from "../../lib/crypto.js";
import { FILAS } from "../../queue/fila.js";
import { acoesPorPalavras, descreverAcao } from "../../auditoria-descricoes.js";
import { DEFINICOES, gravarRegra, listarRegras } from "../../services/regras.js";
import { gastoIaHoje, usoIaMes } from "../../services/iaOrcamento.js";
import { carregarDemo, limparDemo, limparFixasDemo, limparFornecedoresDemo } from "../../services/demo.js";
import { anonimizar, dadosDoTitular, ErroTitular, pararContato } from "../../services/titular.js";
import { atorDe, exigir, type Contexto } from "../contexto.js";
import { ehModulo, gravarModulo, listarModulos, MODULOS } from "../../services/modulos.js";

const senhaTemporaria = () => tokenAleatorio(9).replace(/[-_]/g, "x") + "7a";

export function rotasAdmin(app: FastifyInstance, ctx: Contexto) {
  const { db, env, fila } = ctx;

  // ───────────── usuários (B3) ─────────────

  app.get("/api/usuarios", { preHandler: exigir("usuarios:gerir") }, async () =>
    db
      .select({
        id: usuarios.id,
        nome: usuarios.nome,
        email: usuarios.email,
        perfil: usuarios.perfil,
        ativo: usuarios.ativo,
        totpAtivo: usuarios.totpAtivo,
        dispensa2fa: usuarios.dispensa2fa,
        recebeCasosClinicos: usuarios.recebeCasosClinicos,
        ultimoAcesso: usuarios.ultimoAcesso,
      })
      .from(usuarios)
      .then((lista) => {
        // Por nível (administrador, direção, recepção, comercial, enfermagem) e, dentro do nível, em ordem alfabética.
        const nivel = (p: string) => perfilEnum.enumValues.indexOf(p as (typeof perfilEnum.enumValues)[number]);
        return lista.sort((a, b) => nivel(a.perfil) - nivel(b.perfil) || a.nome.localeCompare(b.nome, "pt-BR"));
      }),
  );

  const NovoUsuario = z.object({
    nome: z.string().min(2),
    email: z.string().email(),
    perfil: z.enum(perfilEnum.enumValues),
    recebeCasosClinicos: z.boolean().default(false),
    /** Senha inicial escolhida pelo administrador (sugestão do painel: "senhainicial123"). Sem ela, gera uma aleatória. */
    senha: z.string().max(200).optional(),
  });

  /** Senha nova de uma conta: grava o hash (para entrar) e a cópia cifrada (para o administrador ver). */
  const senhaNova = async (senha: string) => ({ senhaHash: await hashSenha(senha), senhaCifrada: cifrarSenha(env.APP_SECRET, senha) });

  app.post("/api/usuarios", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    const c = NovoUsuario.safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Dados inválidos." });
    // Só o administrador BMS cria outro administrador.
    if (c.data.perfil === "admin" && req.usuario!.perfil !== "admin") return reply.code(403).send({ erro: "Sem permissão." });
    const escolhida = c.data.senha?.trim();
    if (escolhida && req.usuario!.perfil !== "admin") return reply.code(403).send({ erro: "Só o administrador escolhe a senha inicial." });
    if (escolhida && senhaFraca(escolhida)) return reply.code(400).send({ erro: senhaFraca(escolhida) });
    const senha = escolhida || senhaTemporaria();
    const { senha: _s, ...dados } = c.data;
    const [u] = await db
      .insert(usuarios)
      .values({ ...dados, email: c.data.email.toLowerCase(), ...(await senhaNova(senha)), trocarSenha: true })
      .onConflictDoNothing()
      .returning({ id: usuarios.id });
    if (!u) return reply.code(409).send({ erro: "Já existe um usuário com este e-mail." });
    await auditar(db, atorDe(req), "usuario.criado", { entidade: "usuario", entidadeId: u.id, dados: { nome: c.data.nome, email: c.data.email.toLowerCase(), perfil: c.data.perfil } });
    // A senha temporária aparece uma única vez, para ser entregue pessoalmente.
    return { id: u.id, senhaTemporaria: senha };
  });

  /** A direção gere a equipe da clínica, mas não as contas de administrador (BMS). */
  const podeMexerEm = async (alvoId: string, perfilDeQuemPede: string) => {
    const [alvo] = await db.select({ perfil: usuarios.perfil }).from(usuarios).where(eq(usuarios.id, alvoId));
    return !alvo || alvo.perfil !== "admin" || perfilDeQuemPede === "admin";
  };

  /**
   * O administrador trata a própria conta como qualquer outra (desativar, mudar perfil, excluir, redefinir),
   * com uma única trava: o painel nunca fica sem nenhum administrador ativo.
   */
  const ehUltimoAdmin = async (alvoId: string) => {
    const admins = await db.select({ id: usuarios.id }).from(usuarios).where(and(eq(usuarios.perfil, "admin"), eq(usuarios.ativo, true)));
    return admins.length === 1 && admins[0]!.id === alvoId;
  };
  const ULTIMO_ADMIN = "Esta é a única conta de administrador ativa: crie ou reative outro administrador antes.";
  const ehAdmin = (req: { usuario?: { perfil: string } | null }) => req.usuario?.perfil === "admin";

  // Módulos: o admin BMS liga e desliga cada parte do painel (só ele vê esta tela).
  app.get("/api/modulos", { preHandler: exigir() }, async (req, reply) => {
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só a conta admin BMS liga e desliga módulos." });
    return listarModulos(db);
  });
  app.put("/api/modulos/:chave", { preHandler: exigir() }, async (req, reply) => {
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só a conta admin BMS liga e desliga módulos." });
    const { chave } = req.params as { chave: string };
    if (!ehModulo(chave)) return reply.code(404).send({ erro: "Módulo não encontrado." });
    const c = z.object({ ativo: z.boolean() }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Dados inválidos." });
    await gravarModulo(db, chave, c.data.ativo, req.usuario!.id);
    await auditar(db, atorDe(req), c.data.ativo ? "modulo.ligado" : "modulo.desligado", { entidade: "modulo", entidadeId: chave, dados: { titulo: MODULOS[chave].titulo } });
    return { ok: true };
  });

  app.patch("/api/usuarios/:id", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = z
      .object({
        nome: z.string().trim().min(2).max(120).optional(),
        email: z.string().trim().toLowerCase().email().optional(),
        perfil: z.enum(perfilEnum.enumValues).optional(),
        ativo: z.boolean().optional(),
        recebeCasosClinicos: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Dados inválidos: confira o nome e o e-mail." });
    if (c.data.perfil === "admin" && req.usuario!.perfil !== "admin") return reply.code(403).send({ erro: "Sem permissão." });
    if (!(await podeMexerEm(id, req.usuario!.perfil))) return reply.code(403).send({ erro: "Só um administrador altera outro administrador." });
    if (id === req.usuario!.id && !ehAdmin(req) && c.data.ativo === false) return reply.code(400).send({ erro: "Você não pode desativar o próprio acesso." });
    if (id === req.usuario!.id && !ehAdmin(req) && c.data.perfil && c.data.perfil !== req.usuario!.perfil) return reply.code(400).send({ erro: "Você não pode mudar o próprio perfil." });
    if ((c.data.ativo === false || (c.data.perfil && c.data.perfil !== "admin")) && (await ehUltimoAdmin(id))) return reply.code(400).send({ erro: ULTIMO_ADMIN });
    if (c.data.email) {
      const [outro] = await db.select({ id: usuarios.id }).from(usuarios).where(and(eq(usuarios.email, c.data.email), sql`${usuarios.id} <> ${id}`));
      if (outro) return reply.code(409).send({ erro: "Já existe outra conta com este e-mail." });
    }
    const [antes] = await db.select({ nome: usuarios.nome, email: usuarios.email, perfil: usuarios.perfil }).from(usuarios).where(eq(usuarios.id, id));
    if (!antes) return reply.code(404).send({ erro: "Usuário não encontrado." });
    await db.update(usuarios).set({ ...c.data, atualizadoEm: new Date() }).where(eq(usuarios.id, id));
    if (c.data.ativo === false || (c.data.perfil && c.data.perfil !== antes.perfil)) await encerrarSessoesDoUsuario(db, id);
    // Guarda o antes e o depois do que mudou (nome, e-mail, perfil), para a auditoria ser legível.
    const de: Record<string, unknown> = {};
    for (const k of ["nome", "email", "perfil"] as const) if (c.data[k] !== undefined && c.data[k] !== antes[k]) de[k] = antes[k];
    await auditar(db, atorDe(req), "usuario.alterado", { entidade: "usuario", entidadeId: id, dados: { conta: antes.nome, ...c.data, ...(Object.keys(de).length ? { antes: de } : {}) } });
    return { ok: true };
  });

  /** Redefine senha e 2FA (celular perdido, saída da equipe). */
  app.post("/api/usuarios/:id/redefinir", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!(await podeMexerEm(id, req.usuario!.perfil))) return reply.code(403).send({ erro: "Só um administrador redefine o acesso de outro administrador." });
    if (id === req.usuario!.id && !ehAdmin(req)) return reply.code(400).send({ erro: "Para mudar a sua própria senha, use Meu perfil." });
    const c = z.object({ senha: z.string().max(200).optional() }).safeParse(req.body ?? {});
    const escolhida = c.success ? c.data.senha?.trim() : undefined;
    if (escolhida && req.usuario!.perfil !== "admin") return reply.code(403).send({ erro: "Só o administrador escolhe a senha." });
    if (escolhida && senhaFraca(escolhida)) return reply.code(400).send({ erro: senhaFraca(escolhida) });
    const senha = escolhida || senhaTemporaria();
    const [alvo] = await db
      .update(usuarios)
      // A própria conta não precisa trocar de novo a senha que acabou de escolher.
      .set({ ...(await senhaNova(senha)), trocarSenha: id !== req.usuario!.id, totpAtivo: false, totpSegredoCifrado: null, tentativasFalhas: 0, bloqueadoAte: null })
      .where(eq(usuarios.id, id))
      .returning({ nome: usuarios.nome });
    // Na própria conta, a sessão atual continua (as outras são encerradas).
    if (id === req.usuario!.id && req.sessaoId) await encerrarOutrasSessoes(db, id, req.sessaoId);
    else await encerrarSessoesDoUsuario(db, id);
    if (!alvo) return reply.code(404).send({ erro: "Usuário não encontrado." });
    await auditar(db, atorDe(req), "usuario.redefinido", { entidade: "usuario", entidadeId: id, dados: { conta: alvo.nome, senha: escolhida ? "escolhida" : "aleatória" } });
    return { senhaTemporaria: senha };
  });

  /** Senha atual de uma conta. Só o administrador BMS; a de um administrador, só outro administrador. */
  app.get("/api/usuarios/:id/senha", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (req.usuario!.perfil !== "admin") return reply.code(403).send({ erro: "Só o administrador vê senhas." });
    const [alvo] = await db.select({ nome: usuarios.nome, senhaCifrada: usuarios.senhaCifrada }).from(usuarios).where(eq(usuarios.id, id));
    if (!alvo) return reply.code(404).send({ erro: "Usuário não encontrado." });
    const senha = alvo.senhaCifrada ? decifrarSenha(env.APP_SECRET, alvo.senhaCifrada) : null;
    await auditar(db, atorDe(req), "usuario.senha_vista", { entidade: "usuario", entidadeId: id, dados: { conta: alvo.nome } });
    if (!senha) return reply.code(404).send({ erro: `A senha atual de ${alvo.nome} não está guardada (foi criada antes deste recurso). Redefina a senha para poder vê-la depois.` });
    return { senha };
  });

  /** 2FA de uma conta (só o administrador, inclusive na própria): desativar dispensa o código; ativar volta a pedir. */
  app.post("/api/usuarios/:id/2fa", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só o administrador liga ou desliga o 2FA de uma conta." });
    const c = z.object({ ativo: z.boolean() }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Dados inválidos." });
    const [alvo] = await db
      .update(usuarios)
      .set(c.data.ativo ? { dispensa2fa: false } : { dispensa2fa: true, totpAtivo: false, totpSegredoCifrado: null, totpUltimoCodigo: null })
      .where(eq(usuarios.id, id))
      .returning({ nome: usuarios.nome });
    if (!alvo) return reply.code(404).send({ erro: "Usuário não encontrado." });
    await esquecerDispositivos(db, id);
    await auditar(db, atorDe(req), c.data.ativo ? "usuario.2fa_ativado" : "usuario.2fa_desativado", { entidade: "usuario", entidadeId: id, dados: { conta: alvo.nome } });
    return { ok: true };
  });

  /** Exclui a conta de vez. Só o administrador; o histórico (auditoria, conversas) fica, sem o vínculo. */
  app.delete("/api/usuarios/:id", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (req.usuario!.perfil !== "admin") return reply.code(403).send({ erro: "Só o administrador exclui contas." });
    if (await ehUltimoAdmin(id)) return reply.code(400).send({ erro: ULTIMO_ADMIN });
    const [alvo] = await db.select({ nome: usuarios.nome, email: usuarios.email, perfil: usuarios.perfil }).from(usuarios).where(eq(usuarios.id, id));
    if (!alvo) return reply.code(404).send({ erro: "Usuário não encontrado." });
    await encerrarSessoesDoUsuario(db, id);
    await db.delete(usuarios).where(eq(usuarios.id, id));
    await auditar(db, atorDe(req), "usuario.excluido", { entidade: "usuario", entidadeId: id, dados: alvo });
    return { ok: true };
  });

  // ───────────── regras (B10) ─────────────

  app.get("/api/regras", { preHandler: exigir("regras:ler") }, async () => listarRegras(db));

  app.put("/api/regras/:chave", { preHandler: exigir("regras:editar") }, async (req, reply) => {
    const { chave } = req.params as { chave: string };
    if (!(chave in DEFINICOES)) return reply.code(404).send({ erro: "Regra desconhecida." });
    try {
      const valor = await gravarRegra(db, chave, (req.body as { valor: unknown }).valor, req.usuario!.id);
      await auditar(db, atorDe(req), "regra.alterada", { entidade: "regra", entidadeId: chave, dados: { valor } });
      return { ok: true, valor };
    } catch (e) {
      return reply.code(400).send({ erro: e instanceof z.ZodError ? e.issues.map((i) => i.message).join("; ") : String(e) });
    }
  });

  // ───────────── integrações e LGPD (S12) ─────────────

  /** Dados de demonstração (fictícios, marcados "(demo)"): carregar para apresentar e remover depois. Só a conta admin BMS (direção não). */
  app.post("/api/demo/carregar", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só a conta admin BMS." });
    const resumo = await carregarDemo(db);
    await auditar(db, atorDe(req), "demo.carregada", { entidade: "demo", entidadeId: "demo", dados: { resumo } });
    return { ok: true, resumo };
  });
  /** Só os fornecedores "(demo)" (antes de a clínica cadastrar os reais); o resto da demonstração fica. Só a conta admin BMS. */
  app.post("/api/demo/limpar-fornecedores", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só a conta admin BMS." });
    const r = await limparFornecedoresDemo(db);
    await auditar(db, atorDe(req), "demo.fornecedores_removidos", { entidade: "demo", entidadeId: "fornecedores", dados: r });
    return { ok: true, ...r };
  });
  /** Só as contas fixas "(demo)" e as contas a pagar geradas por elas; o resto da demonstração fica. Só a conta admin BMS. */
  app.post("/api/demo/limpar-fixas", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só a conta admin BMS." });
    const r = await limparFixasDemo(db);
    await auditar(db, atorDe(req), "demo.fixas_removidas", { entidade: "demo", entidadeId: "fixas", dados: r });
    return { ok: true, ...r };
  });
  app.post("/api/demo/limpar", { preHandler: exigir("usuarios:gerir") }, async (req, reply) => {
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só a conta admin BMS." });
    await limparDemo(db);
    await auditar(db, atorDe(req), "demo.removida", { entidade: "demo", entidadeId: "demo" });
    return { ok: true };
  });

  /** Prontidão para a produção (22/12): o que falta para ligar a Fundação no número real. */
  app.get("/api/integracoes/prontidao", { preHandler: exigir("integracoes:ler") }, async () => prontidao(db, env));

  /** Barra de uso da IA: gasto real do mês (somado das chamadas), limite mensal e estimativa. */
  app.get("/api/ia/uso", { preHandler: exigir("integracoes:ler") }, async () => usoIaMes(db));

  app.get("/api/integracoes", { preHandler: exigir("integracoes:ler") }, async () => {
    const desde = new Date(Date.now() - 30 * 86400_000);
    const hoje = new Date(new Date().toLocaleDateString("en-CA", { timeZone: env.TZ_CLINICA }) + "T00:00:00-03:00");
    const [status, abertas, iaHoje, optOuts, usuariosAtivos, sincs] = await Promise.all([
      db.select().from(integracoesStatus),
      db.select().from(excecoes).where(eq(excecoes.status, "aberta")).orderBy(desc(excecoes.criadaEm)).limit(50),
      db
        .select({ chamadas: count(), custo: sql<string>`coalesce(sum(${iaChamadas.custoUsd}), 0)` })
        .from(iaChamadas)
        .where(gte(iaChamadas.em, hoje)),
      db
        .select({ n: sql<number>`count(distinct ${consentimentos.telefone})::int` })
        .from(consentimentos)
        .where(and(eq(consentimentos.situacao, "opt_out"), gte(consentimentos.em, desde))),
      db
        .select({ total: count(), com2fa: sql<number>`count(*) filter (where ${usuarios.totpAtivo})::int` })
        .from(usuarios)
        .where(eq(usuarios.ativo, true)),
      db.select({ chave: sincronizacoes.chave, executadaEm: sincronizacoes.executadaEm, ok: sincronizacoes.ok, resumo: sincronizacoes.resumo }).from(sincronizacoes).orderBy(sincronizacoes.chave),
    ]);
    return {
      modos: { medxEscrita: env.MEDX_ESCRITA, whatsappEnvio: env.WA_ENVIO, cobrancaPix: env.MP_COBRANCA, pixFornecedor: env.MP_PAYOUT },
      sincronizacoes: sincs,
      conectores: status,
      excecoes: abertas,
      lgpd: {
        chamadasIaHoje: iaHoje[0]?.chamadas ?? 0,
        custoIaHojeUsd: await gastoIaHoje(db),
        optOuts30d: optOuts[0]?.n ?? 0,
        usuariosAtivos: usuariosAtivos[0]?.total ?? 0,
        usuariosCom2fa: usuariosAtivos[0]?.com2fa ?? 0,
        prontuarioNaIa: false,
      },
    };
  });

  app.post("/api/integracoes/verificar", { preHandler: exigir("integracoes:ler") }, async () => {
    await fila.send(FILAS.saudeConectores, {}, { singletonKey: "saude", singletonSeconds: 30 });
    return { ok: true };
  });

  app.post("/api/excecoes/:id/:acao", { preHandler: exigir("integracoes:gerir") }, async (req, reply) => {
    const { id, acao } = req.params as { id: string; acao: string };
    const [ex] = await db.select().from(excecoes).where(eq(excecoes.id, id));
    if (!ex) return reply.code(404).send({ erro: "Exceção não encontrada." });
    if (acao === "reprocessar") {
      if (!ex.fila) return reply.code(400).send({ erro: "Esta exceção não tem tarefa para reprocessar." });
      await fila.send(ex.fila, (ex.dadosJob as object) ?? {});
      await db.update(excecoes).set({ status: "reprocessando" }).where(eq(excecoes.id, id));
    } else if (acao === "resolver" || acao === "ignorar") {
      await db
        .update(excecoes)
        .set({ status: acao === "resolver" ? "resolvida" : "ignorada", resolvidaEm: new Date(), resolvidaPor: req.usuario!.id })
        .where(eq(excecoes.id, id));
    } else return reply.code(400).send({ erro: "Ação inválida." });
    await auditar(db, atorDe(req), `excecao.${acao}`, { entidade: "excecao", entidadeId: id });
    return { ok: true };
  });

  // ───────────── auditoria ─────────────

  // B6 · carga dos contatos do MedX agora (normalmente toda madrugada).
  app.post("/api/integracoes/medx/contatos", { preHandler: exigir("integracoes:ler") }, async (_req, reply) => {
    if (!ctx.conectores.medx) return reply.code(503).send({ erro: "Configure o MedX." });
    await fila.send(FILAS.medxSincContatos, {}, { singletonKey: "contatos", singletonSeconds: 120 });
    return { ok: true };
  });

  // LGPD · direitos do titular (localizar, exportar, parar contato, anonimizar). Toda consulta fica na auditoria.
  const titular = { preHandler: exigir("lgpd:titular") };
  const alvoTitular = z
    .object({ telefone: z.string().max(30).nullish(), medxId: z.coerce.number().int().nullish() })
    .refine((x) => x.telefone || x.medxId != null, "Informe o telefone ou o ID do MedX.");
  const erroTitular = (reply: FastifyReply, e: unknown) => {
    if (e instanceof ErroTitular) return reply.code(e.status).send({ erro: e.message });
    if (e instanceof z.ZodError) return reply.code(400).send({ erro: "Informe o telefone ou o ID do MedX." });
    throw e;
  };
  app.get("/api/lgpd/titular", titular, async (req, reply) => {
    try {
      const q = alvoTitular.parse(req.query);
      const d = await dadosDoTitular(db, q);
      await auditar(db, atorDe(req), "lgpd.consulta", { entidade: "titular", dados: { porTelefone: !!q.telefone, medxId: q.medxId ?? null } });
      return d;
    } catch (e) {
      return erroTitular(reply, e);
    }
  });
  app.get("/api/lgpd/titular/exportar", titular, async (req, reply) => {
    try {
      const q = alvoTitular.parse(req.query);
      const d = await dadosDoTitular(db, q);
      await auditar(db, atorDe(req), "lgpd.exportacao", { entidade: "titular", dados: { porTelefone: !!q.telefone, medxId: q.medxId ?? null } });
      return reply
        .header("content-type", "application/json; charset=utf-8")
        .header("content-disposition", `attachment; filename="dados-titular-${new Date().toISOString().slice(0, 10)}.json"`)
        .send(JSON.stringify(d, null, 2));
    } catch (e) {
      return erroTitular(reply, e);
    }
  });
  app.post("/api/lgpd/titular/parar-contato", titular, async (req, reply) => {
    try {
      return await pararContato(db, atorDe(req), alvoTitular.parse(req.body));
    } catch (e) {
      return erroTitular(reply, e);
    }
  });
  app.post("/api/lgpd/titular/anonimizar", titular, async (req, reply) => {
    try {
      const b = z.object({ motivo: z.string().min(5).max(300), confirmacao: z.literal("ANONIMIZAR") }).safeParse(req.body);
      if (!b.success) return reply.code(400).send({ erro: "Digite ANONIMIZAR e o motivo para confirmar." });
      return await anonimizar(db, atorDe(req), alvoTitular.parse(req.body), b.data.motivo);
    } catch (e) {
      return erroTitular(reply, e);
    }
  });

  // I1 · ensaio cronometrado da volta ao manual (fica na auditoria).
  app.post("/api/manual/ensaio", { preHandler: exigir("integracoes:ler") }, async (req) => {
    const d = z
      .object({ segundos: z.number().int().min(0).max(86_400), passos: z.array(z.object({ passo: z.string().max(200), segundos: z.number().int().min(0).max(86_400) })).max(30), observacao: z.string().max(500).nullish() })
      .parse(req.body);
    await auditar(db, { tipo: "usuario", usuarioId: req.usuario!.id, ip: req.ip }, "manual.ensaio", { entidade: "ensaio", dados: d });
    return { ok: true };
  });
  app.get("/api/manual/ensaios", { preHandler: exigir("integracoes:ler") }, async () =>
    db
      .select({ em: auditoria.em, usuario: usuarios.nome, dados: auditoria.dados })
      .from(auditoria)
      .leftJoin(usuarios, eq(usuarios.id, auditoria.usuarioId))
      .where(eq(auditoria.acao, "manual.ensaio"))
      .orderBy(sql`${auditoria.em} desc`)
      .limit(20),
  );

  /**
   * Auditoria: só leitura (o banco recusa alterar ou apagar). As ações das contas de administrador
   * da BMS não aparecem aqui. Busca por pessoa e por palavras da ação (frase legível, área, alvo e dados).
   */
  const semAdmin = sql`${auditoria.usuarioPerfil} is distinct from 'admin'`;
  app.get("/api/auditoria", { preHandler: exigir("auditoria:ler") }, async (req) => {
    const q = z
      .object({
        limite: z.coerce.number().min(1).max(500).default(100),
        /** Aba "Eventos": filtro por área (prefixo da ação, ex.: "auth."). */
        acao: z.string().max(40).optional(),
        usuarioId: z.string().uuid().optional(),
        quem: z.enum(["pessoas", "sistema"]).optional(),
        texto: z.string().trim().max(100).optional(),
        antesDe: z.coerce.number().int().positive().optional(),
      })
      .parse(req.query);
    const filtros = [semAdmin];
    if (q.acao) filtros.push(sql`${auditoria.acao} like ${q.acao.replace(/[%_\\]/g, (c) => "\\" + c) + "%"}`);
    if (q.usuarioId) filtros.push(eq(auditoria.usuarioId, q.usuarioId));
    if (q.quem === "pessoas") filtros.push(sql`${auditoria.atorTipo} = 'usuario'`);
    if (q.quem === "sistema") filtros.push(sql`${auditoria.atorTipo} <> 'usuario'`);
    if (q.antesDe) filtros.push(sql`${auditoria.id} < ${q.antesDe}`);
    if (q.texto) {
      const { acoes, areas } = acoesPorPalavras(q.texto);
      // Sem ligar para acento nem maiúscula: compara os dois lados sem acento.
      const like = `%${semAcentos(q.texto).replace(/[%_\\]/g, (c) => "\\" + c)}%`;
      const semAcento = (col: SQL) => sql`translate(lower(${col}), ${SEM_ACENTO_DE}, ${SEM_ACENTO_PARA})`;
      // Nomes de quem fez parecidos com o digitado (erro de letra): "Bruno Matos" acha "Bruno Mattos".
      const nomes = (await db.selectDistinct({ nome: auditoria.usuarioNome }).from(auditoria).where(semAdmin))
        .map((r) => r.nome)
        .filter((n): n is string => !!n && pontuar(q.texto!, n) != null);
      filtros.push(
        sql`(${acoes.length ? sql`${auditoria.acao} in ${acoes}` : sql`false`}
          or ${areas.length ? sql`split_part(${auditoria.acao}, '.', 1) in ${areas}` : sql`false`}
          or ${nomes.length ? sql`${auditoria.usuarioNome} in ${nomes}` : sql`false`}
          or ${auditoria.acao} ilike ${like} or ${semAcento(sql`${auditoria.usuarioNome}`)} like ${like}
          or ${semAcento(sql`${auditoria.entidade}`)} like ${like} or ${semAcento(sql`${auditoria.dados}::text`)} like ${like})`,
      );
    }
    const linhas = await db
      .select({
        id: auditoria.id,
        em: auditoria.em,
        atorTipo: auditoria.atorTipo,
        usuario: auditoria.usuarioNome,
        perfil: auditoria.usuarioPerfil,
        acao: auditoria.acao,
        entidade: auditoria.entidade,
        entidadeId: auditoria.entidadeId,
        dados: auditoria.dados,
        ip: auditoria.ip,
      })
      .from(auditoria)
      .where(and(...filtros))
      .orderBy(desc(auditoria.id))
      .limit(q.limite);
    return linhas.map((l) => ({ ...l, descricao: descreverAcao(l.acao) }));
  });

  /** Registros da própria conta admin BMS (ficam fora da tela de auditoria). Só admin, só os seus. */
  const minhas = (req: { usuario?: { id: string } | null }) =>
    and(eq(auditoria.usuarioId, req.usuario!.id), sql`${auditoria.usuarioPerfil} = 'admin'`);
  app.get("/api/auditoria/minhas", { preHandler: exigir("auditoria:ler") }, async (req, reply) => {
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só a conta admin BMS." });
    const q = z
      .object({ limite: z.coerce.number().min(1).max(500).default(100), antesDe: z.coerce.number().int().positive().optional() })
      .parse(req.query);
    const linhas = await db
      .select({ id: auditoria.id, em: auditoria.em, acao: auditoria.acao, dados: auditoria.dados, ip: auditoria.ip })
      .from(auditoria)
      .where(and(minhas(req), q.antesDe ? sql`${auditoria.id} < ${q.antesDe}` : undefined))
      .orderBy(desc(auditoria.id))
      .limit(q.limite);
    return linhas.map((l) => ({ ...l, descricao: descreverAcao(l.acao) }));
  });
  /** Apaga um registro da própria conta admin (o banco só aceita apagar linhas de perfil admin). Não gera novo registro. */
  app.delete("/api/auditoria/minhas/:id", { preHandler: exigir("auditoria:ler") }, async (req, reply) => {
    if (!ehAdmin(req)) return reply.code(403).send({ erro: "Só a conta admin BMS." });
    const id = z.coerce.number().int().positive().parse((req.params as { id: string }).id);
    const apagadas = await db.delete(auditoria).where(and(eq(auditoria.id, id), minhas(req))).returning({ id: auditoria.id });
    if (!apagadas.length) return reply.code(404).send({ erro: "Registro não encontrado entre os seus." });
    return { ok: true };
  });

  /** Pessoas que aparecem na auditoria (inclusive contas já excluídas), sem os administradores. */
  app.get("/api/auditoria/pessoas", { preHandler: exigir("auditoria:ler") }, async () =>
    db
      .selectDistinctOn([auditoria.usuarioId], { id: auditoria.usuarioId, nome: auditoria.usuarioNome })
      .from(auditoria)
      .where(and(semAdmin, sql`${auditoria.usuarioId} is not null`))
      .orderBy(auditoria.usuarioId, desc(auditoria.id))
      .then((r) => r.filter((p) => p.id).sort((a, b) => (a.nome ?? "").localeCompare(b.nome ?? "", "pt-BR"))),
  );
}
