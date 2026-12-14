import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auditar } from "../../auditoria.js";
import { cifrarSenha, conferirSenha, hashSenha, senhaFraca } from "../../auth/credenciais.js";
import { permissoesDoPerfil, TELAS, telasDoPerfil } from "../../auth/permissoes.js";
import {
  COOKIE_DISPOSITIVO,
  COOKIE_SESSAO,
  DOIS_FATORES_LIGADO,
  criarSessao,
  dispositivoConfiavel,
  encerrarOutrasSessoes,
  encerrarSessao,
  encerrarSessoesDoUsuario,
  esquecerDispositivos,
  lembrarDispositivo,
  marcarMfa,
} from "../../auth/sessoes.js";
import { usuarios, type Usuario } from "../../db/schema.js";
import { atorDe, type Contexto } from "../contexto.js";
import { moduloDaTela, modulosDesligados } from "../../services/modulos.js";

const MAX_FALHAS = 5;
const BLOQUEIO_MIN = 15;

export function rotasAuth(app: FastifyInstance, ctx: Contexto) {
  const { db, env, totp } = ctx;
  const cookie = (expira: Date) => ({
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.NODE_ENV === "production",
    expires: expira,
  });

  // Módulo desligado: some do menu; o admin BMS continua vendo, marcado como desligado.
  const telasDe = (u: Usuario, desligados: ReadonlySet<string>) =>
    telasDoPerfil(u.perfil)
      .map((t) => {
        const m = moduloDaTela(t);
        return { chave: t, ...TELAS[t], ...(m && desligados.has(m) ? { desligada: true } : {}) };
      })
      .filter((t) => u.perfil === "admin" || !("desligada" in t));
  const perfilPublico = (u: Usuario, desligados: ReadonlySet<string> = new Set()) => ({
    id: u.id,
    nome: u.nome,
    email: u.email,
    perfil: u.perfil,
    recebeCasosClinicos: u.recebeCasosClinicos,
    trocarSenha: u.trocarSenha,
    foto: u.foto ?? null,
    totpAtivo: u.totpAtivo,
    dispensa2fa: u.dispensa2fa,
    ultimoAcesso: u.ultimoAcesso,
    criadoEm: u.criadoEm,
    novidadeVista: u.novidadeVista ?? null,
    telas: telasDe(u, desligados),
    permissoes: permissoesDoPerfil(u.perfil),
  });

  app.post("/api/auth/entrar", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const corpo = z.object({ email: z.string().email(), senha: z.string().min(1) }).safeParse(req.body);
    if (!corpo.success) return reply.code(400).send({ erro: "Informe e-mail e senha." });
    const email = corpo.data.email.toLowerCase().trim();
    const [u] = await db.select().from(usuarios).where(eq(usuarios.email, email));
    const negar = () => reply.code(401).send({ erro: "E-mail ou senha incorretos." });
    if (!u || !u.ativo) {
      await hashSenha(corpo.data.senha); // tempo constante
      return negar();
    }
    if (u.bloqueadoAte && u.bloqueadoAte > new Date()) {
      return reply.code(423).send({ erro: `Acesso bloqueado por tentativas erradas. Tente após ${u.bloqueadoAte.toLocaleTimeString("pt-BR", { timeZone: env.TZ_CLINICA })}.` });
    }
    if (!(await conferirSenha(u.senhaHash, corpo.data.senha))) {
      const falhas = u.tentativasFalhas + 1;
      await db
        .update(usuarios)
        .set({
          tentativasFalhas: falhas >= MAX_FALHAS ? 0 : falhas,
          bloqueadoAte: falhas >= MAX_FALHAS ? new Date(Date.now() + BLOQUEIO_MIN * 60_000) : null,
        })
        .where(eq(usuarios.id, u.id));
      await auditar(db, { tipo: "usuario", usuarioId: u.id, ip: req.ip }, "auth.senha_errada");
      return negar();
    }
    // O contador de falhas só zera depois do 2FA: entrar de novo com a senha não renova as tentativas do código.
    await db.update(usuarios).set({ bloqueadoAte: null }).where(eq(usuarios.id, u.id));
    // Sem pedir código: 2FA desligado (fase de testes) ou navegador já lembrado depois de um código certo.
    const lembrado = u.totpAtivo && (await dispositivoConfiavel(db, u.id, req.cookies[COOKIE_DISPOSITIVO]));
    const semCodigo = !DOIS_FATORES_LIGADO || u.dispensa2fa || lembrado;
    const s = await criarSessao(db, u.id, env.SESSION_HOURS, { ip: req.ip, agente: req.headers["user-agent"], mfaOk: semCodigo });
    reply.setCookie(COOKIE_SESSAO, s.token, cookie(s.expiraEm));
    if (semCodigo) {
      await db.update(usuarios).set({ tentativasFalhas: 0, ultimoAcesso: new Date() }).where(eq(usuarios.id, u.id));
      await auditar(db, { tipo: "usuario", usuarioId: u.id, ip: req.ip }, lembrado ? "auth.entrou_navegador_lembrado" : "auth.entrou_sem_2fa");
      return { etapa: "pronto" as const, usuario: perfilPublico(u, await modulosDesligados(db)) };
    }
    return { etapa: u.totpAtivo ? "verificar_2fa" : "configurar_2fa" };
  });

  /** 1º acesso: gera o segredo e devolve o QR para o app autenticador. */
  app.post("/api/auth/2fa/configurar", async (req, reply) => {
    const u = req.usuario;
    if (!u || !req.sessaoId) return reply.code(401).send({ erro: "Entre novamente." });
    if (u.totpAtivo) return reply.code(409).send({ erro: "2FA já configurado." });
    const { cifrado } = totp.novoSegredo();
    await db.update(usuarios).set({ totpSegredoCifrado: cifrado }).where(eq(usuarios.id, u.id));
    return { qrCode: await totp.qrCode(cifrado, u.email) };
  });

  app.post("/api/auth/2fa/verificar", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const u = req.usuario;
    if (!u || !req.sessaoId) return reply.code(401).send({ erro: "Entre novamente." });
    if (u.bloqueadoAte && u.bloqueadoAte > new Date()) {
      await encerrarSessoesDoUsuario(db, u.id);
      reply.clearCookie(COOKIE_SESSAO, { path: "/" });
      return reply.code(423).send({ erro: "Acesso bloqueado por tentativas erradas. Tente mais tarde." });
    }
    const codigo = z.object({ codigo: z.string(), lembrar: z.boolean().optional() }).safeParse(req.body);
    const limpo = codigo.success ? codigo.data.codigo.replace(/\s/g, "") : "";
    // O mesmo código não vale duas vezes dentro da janela de tolerância (2 min).
    const repetido = !!u.totpUltimoCodigo && u.totpUltimoCodigo === limpo && !!u.totpUltimoEm && Date.now() - u.totpUltimoEm.getTime() < 120_000;
    if (!codigo.success || !u.totpSegredoCifrado || repetido || !totp.conferir(u.totpSegredoCifrado, limpo)) {
      // Falha no 2FA conta como falha de acesso: 5 seguidas bloqueiam a conta por 15 min e derrubam a sessão.
      const falhas = u.tentativasFalhas + 1;
      const bloquear = falhas >= MAX_FALHAS;
      await db
        .update(usuarios)
        .set({ tentativasFalhas: bloquear ? 0 : falhas, bloqueadoAte: bloquear ? new Date(Date.now() + BLOQUEIO_MIN * 60_000) : null })
        .where(eq(usuarios.id, u.id));
      await auditar(db, atorDe(req), bloquear ? "auth.2fa_bloqueado" : "auth.2fa_errado");
      if (bloquear) {
        await encerrarSessoesDoUsuario(db, u.id);
        reply.clearCookie(COOKIE_SESSAO, { path: "/" });
        return reply.code(423).send({ erro: `Muitos códigos errados: acesso bloqueado por ${BLOQUEIO_MIN} minutos.` });
      }
      return reply.code(401).send({ erro: "Código inválido. Confira o horário do celular e tente de novo." });
    }
    await db.update(usuarios).set({ tentativasFalhas: 0, totpUltimoCodigo: limpo, totpUltimoEm: new Date() }).where(eq(usuarios.id, u.id));
    if (!u.totpAtivo) {
      await db.update(usuarios).set({ totpAtivo: true }).where(eq(usuarios.id, u.id));
      await auditar(db, atorDe(req), "auth.2fa_ativado");
    }
    await marcarMfa(db, req.sessaoId);
    if (codigo.data.lembrar) {
      const d = await lembrarDispositivo(db, u.id, env.LEMBRAR_DIAS, req.headers["user-agent"]);
      reply.setCookie(COOKIE_DISPOSITIVO, d.token, cookie(d.expiraEm));
      await auditar(db, atorDe(req), "auth.navegador_lembrado");
    }
    await db.update(usuarios).set({ ultimoAcesso: new Date() }).where(eq(usuarios.id, u.id));
    await auditar(db, atorDe(req), "auth.entrou");
    return { ok: true, usuario: perfilPublico({ ...u, totpAtivo: true }, await modulosDesligados(db)) };
  });

  app.get("/api/auth/eu", async (req, reply) => {
    if (!req.usuario || !req.mfaOk) return reply.code(401).send({ erro: "Sem sessão." });
    return perfilPublico(req.usuario, await modulosDesligados(db));
  });

  app.post("/api/auth/senha", async (req, reply) => {
    const u = req.usuario;
    if (!u || !req.mfaOk) return reply.code(401).send({ erro: "Entre novamente." });
    const c = z.object({ atual: z.string(), nova: z.string() }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Dados inválidos." });
    if (!(await conferirSenha(u.senhaHash, c.data.atual))) return reply.code(401).send({ erro: "Senha atual incorreta." });
    const fraca = senhaFraca(c.data.nova);
    if (fraca) return reply.code(400).send({ erro: fraca });
    await db
      .update(usuarios)
      .set({ senhaHash: await hashSenha(c.data.nova), senhaCifrada: cifrarSenha(env.APP_SECRET, c.data.nova), trocarSenha: false, atualizadoEm: sql`now()` })
      .where(eq(usuarios.id, u.id));
    if (req.sessaoId) await encerrarOutrasSessoes(db, u.id, req.sessaoId);
    await esquecerDispositivos(db, u.id);
    reply.clearCookie(COOKIE_DISPOSITIVO, { path: "/" });
    await auditar(db, atorDe(req), "auth.senha_trocada");
    return { ok: true };
  });

  /** Novidades: marca, só nesta conta, até qual novidade a pessoa já viu. */
  app.put("/api/auth/novidades", async (req, reply) => {
    const u = req.usuario;
    if (!u || !req.mfaOk) return reply.code(401).send({ erro: "Entre novamente." });
    const c = z.object({ vista: z.string().min(1).max(100) }).safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Dados inválidos." });
    await db.update(usuarios).set({ novidadeVista: c.data.vista }).where(eq(usuarios.id, u.id));
    return { ok: true };
  });

  /** Foto do perfil: a própria pessoa troca ou remove (null). */
  app.put("/api/auth/foto", async (req, reply) => {
    const u = req.usuario;
    if (!u || !req.mfaOk) return reply.code(401).send({ erro: "Entre novamente." });
    const c = z
      .object({ foto: z.string().max(400_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).nullable() })
      .safeParse(req.body);
    if (!c.success) return reply.code(400).send({ erro: "Imagem inválida ou grande demais." });
    await db.update(usuarios).set({ foto: c.data.foto, atualizadoEm: sql`now()` }).where(eq(usuarios.id, u.id));
    await auditar(db, atorDe(req), c.data.foto ? "auth.foto_trocada" : "auth.foto_removida");
    return { ok: true };
  });

  app.post("/api/auth/sair", async (req, reply) => {
    const t = req.cookies[COOKIE_SESSAO];
    if (t) await encerrarSessao(db, t);
    if (req.usuario) await auditar(db, atorDe(req), "auth.saiu");
    reply.clearCookie(COOKIE_SESSAO, { path: "/" });
    return { ok: true };
  });

  app.post("/api/auth/sair-de-todos", async (req, reply) => {
    if (!req.usuario || !req.mfaOk) return reply.code(401).send({ erro: "Entre novamente." });
    await encerrarSessoesDoUsuario(db, req.usuario.id);
    reply.clearCookie(COOKIE_SESSAO, { path: "/" });
    reply.clearCookie(COOKIE_DISPOSITIVO, { path: "/" });
    return { ok: true };
  });
}
