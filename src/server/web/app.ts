import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import { sql } from "drizzle-orm";
import Fastify from "fastify";
import { carregarSessao, ErroHttp, type Contexto } from "./contexto.js";
import { MODULOS, moduloDaRota, moduloLigado } from "../services/modulos.js";
import { rotasAdmin } from "./routes/admin.js";
import { rotasAgenda } from "./routes/agenda.js";
import { rotasEtapa2 } from "./routes/etapa2.js";
import { rotasAuth } from "./routes/auth.js";
import { rotasConversas } from "./routes/conversas.js";
import { rotasFinanceiro } from "./routes/financeiro.js";
import { rotasInicio } from "./routes/inicio.js";
import { rotasObjecoes } from "./routes/objecoes.js";
import { rotasReabordagem } from "./routes/reabordagem.js";
import { rotasReativacao } from "./routes/reativacao.js";
import { rotasWebhooks } from "./routes/webhooks.js";
import { rotasPrivacidade } from "./privacidade.js";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

declare module "fastify" {
  interface FastifyInstance {
    rotasRegistradas: { metodo: string; url: string }[];
  }
}

export async function criarApp(ctx: Contexto) {
  const app = Fastify({
    logger: { level: ctx.env.NODE_ENV === "production" ? "info" : "debug", redact: ["req.headers.cookie", "req.headers.authorization"] },
    // Só confia no X-Forwarded-For vindo da rede interna (proxy do Coolify). Um cabeçalho forjado
    // pelo cliente não troca o IP usado no limite de tentativas nem o gravado na auditoria.
    trustProxy: ["127.0.0.1", "::1", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"],
    bodyLimit: 2 * 1024 * 1024,
  });

  // Guarda o corpo cru: a assinatura dos webhooks é calculada sobre os bytes recebidos.
  app.addContentTypeParser("application/json", { parseAs: "buffer" }, (req, corpo, done) => {
    req.rawBody = corpo as Buffer;
    if (!(corpo as Buffer).length) return done(null, {});
    try {
      done(null, JSON.parse((corpo as Buffer).toString("utf8")));
    } catch {
      done(new ErroHttp(400, "JSON inválido"), undefined);
    }
  });

  // Lista das rotas registradas (usada no teste de segurança: nenhuma rota da API fica aberta).
  const rotas: { metodo: string; url: string }[] = [];
  app.addHook("onRoute", (r) => {
    for (const m of [r.method].flat()) if (m !== "HEAD") rotas.push({ metodo: m, url: r.url });
  });
  app.decorate("rotasRegistradas", rotas);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  // CSRF: cookie SameSite=Lax + checagem de origem nas escritas da API.
  // Aceita o PUBLIC_URL e o próprio endereço em que o painel foi aberto (mesma origem);
  // continua recusando escrita disparada por outro site.
  const origemPublica = new URL(ctx.env.PUBLIC_URL).origin;
  if (ctx.env.NODE_ENV === "production" && /localhost|127\.0\.0\.1/.test(origemPublica)) {
    app.log.warn(`PUBLIC_URL está em ${origemPublica}: configure o domínio real no Coolify.`);
  }
  app.addHook("onRequest", async (req, reply) => {
    if (req.url.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origem = req.headers.origin;
      const mesmaOrigem = `${req.protocol}://${req.host}`;
      if (origem && origem !== origemPublica && origem !== mesmaOrigem && ctx.env.NODE_ENV === "production") {
        return reply.code(403).send({ erro: "Origem não permitida." });
      }
    }
  });
  app.addHook("preHandler", carregarSessao(ctx));
  // Módulo desligado na tela Módulos: a API dele recusa todos, menos o admin BMS (que testa antes de ligar).
  app.addHook("preHandler", async (req, reply) => {
    if (!req.url.startsWith("/api/") || !req.usuario || req.usuario.perfil === "admin") return;
    const m = moduloDaRota(req.url);
    if (m && !(await moduloLigado(ctx.db, m))) {
      return reply.code(403).send({ erro: `O módulo "${MODULOS[m].titulo}" está desligado no momento.`, codigo: "modulo_desligado" });
    }
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ErroHttp) return reply.code(err.status).send({ erro: err.message });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ erro: (err as Error).message });
    req.log.error(err);
    return reply.code(500).send({ erro: "Erro interno. A equipe BMS foi avisada pelo log." });
  });

  app.get("/api/saude", async () => {
    await ctx.db.execute(sql`select 1`);
    return { ok: true, papel: ctx.env.APP_ROLE, em: new Date().toISOString() };
  });

  rotasAuth(app, ctx);
  rotasAdmin(app, ctx);
  rotasInicio(app, ctx);
  rotasConversas(app, ctx);
  rotasObjecoes(app, ctx);
  rotasReabordagem(app, ctx);
  rotasReativacao(app, ctx);
  rotasFinanceiro(app, ctx);
  rotasAgenda(app, ctx);
  rotasEtapa2(app, ctx);
  rotasWebhooks(app, ctx);
  rotasPrivacidade(app);

  // Painel (SPA) servido pelo mesmo processo.
  const web = path.join(raiz, "dist/web");
  if (fs.existsSync(web)) {
    await app.register(fastifyStatic, { root: web });
    app.setNotFoundHandler((req, reply) => {
      if (/^\/(api|webhooks|assets)\//.test(req.url)) return reply.code(404).send({ erro: "Não encontrado." });
      return reply.sendFile("index.html");
    });
  }

  return app;
}
