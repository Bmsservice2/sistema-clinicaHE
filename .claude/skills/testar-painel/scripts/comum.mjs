// Funções comuns dos testes do painel. Endereço e login vêm de variáveis de ambiente (nunca escreva senha aqui):
//   PAINEL_URL (padrão http://localhost:3999), PAINEL_EMAIL, PAINEL_SENHA
export const BASE = (process.env.PAINEL_URL || "http://localhost:3999").replace(/\/$/, "");
export const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE);
export const ADMIN = { email: process.env.PAINEL_EMAIL, senha: process.env.PAINEL_SENHA };

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Entra no painel e devolve { status, cookie, corpo }. Se bater no limite de 10 entradas por minuto, espera e tenta de novo. */
export async function entrar(email, senha) {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const r = await fetch(BASE + "/api/auth/entrar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, senha }) });
    if (r.status === 429) {
      const s = Number(r.headers.get("retry-after")) || 60;
      console.log(`   (limite de entradas por minuto: esperando ${s}s)`);
      await espera((s + 1) * 1000);
      continue;
    }
    const cookie = (r.headers.getSetCookie?.() || []).map((x) => x.split(";")[0]).join("; ");
    let corpo = null;
    try { corpo = await r.json(); } catch {}
    return { status: r.status, cookie, corpo };
  }
  throw new Error("Limite de entradas por minuto não liberou.");
}

/** Cliente com a sessão: chama(metodo, url, corpo?) → [status, json]. */
export function cliente(cookie) {
  return async (metodo, url, corpo) => {
    const r = await fetch(BASE + url, {
      method: metodo,
      headers: { cookie, ...(corpo !== undefined ? { "content-type": "application/json" } : {}) },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
    let j = null;
    try { j = await r.json(); } catch {}
    return [r.status, j];
  };
}

/** Entra como admin (PAINEL_EMAIL/PAINEL_SENHA) e devolve { chama, eu }. */
export async function entrarAdmin() {
  if (!ADMIN.email || !ADMIN.senha) throw new Error("Defina PAINEL_EMAIL e PAINEL_SENHA (conta admin BMS).");
  const s = await entrar(ADMIN.email, ADMIN.senha);
  if (s.status !== 200 || s.corpo?.etapa !== "pronto") throw new Error(`Não entrou como admin: ${s.status} ${JSON.stringify(s.corpo)}`);
  return { chama: cliente(s.cookie), eu: s.corpo.usuario, cookie: s.cookie };
}

// ───── placar ─────
const falhas = [];
let ok = 0;
let secao = "";
export function etapa(nome) {
  secao = nome;
  console.log(`\n▶ ${nome}`);
}
export function confere(nome, condicao, detalhe) {
  if (condicao) {
    ok++;
    console.log(`  ✅ ${nome}`);
  } else {
    falhas.push(`${secao} › ${nome}${detalhe !== undefined ? ` — ${typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe).slice(0, 300)}` : ""}`);
    console.log(`  ❌ ${nome}${detalhe !== undefined ? ` — ${typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe).slice(0, 300)}` : ""}`);
  }
}
export function aviso(texto) {
  console.log(`  ⚠️  ${texto}`);
}
export function fim(titulo) {
  console.log(`\n══ ${titulo}: ${ok} ok, ${falhas.length} falha(s)`);
  for (const f of falhas) console.log(`   ❌ ${f}`);
  process.exit(falhas.length ? 1 : 0);
}

/** Ordem dos perfis na lista de usuários (igual ao perfilEnum do schema). */
export const ORDEM_PERFIS = ["admin", "direcao", "recepcao", "comercial", "enfermagem"];
