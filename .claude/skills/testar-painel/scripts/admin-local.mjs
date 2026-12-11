// Garante a conta admin de teste no banco LOCAL: teste@exemplo.com / SenhaLocal12345 (sem troca de senha obrigatória).
// Nunca use em produção. Rodar da raiz do repositório, depois de `npm run build`.
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
const url = process.env.DATABASE_URL || "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  console.error("Recusado: DATABASE_URL não é um banco local.");
  process.exit(2);
}
const { hashSenha, cifrarSenha } = await import(pathToFileURL(path.join(process.cwd(), "dist/server/auth/credenciais.js")).href);
const db = new pg.Client({ connectionString: url });
await db.connect();
const senha = "SenhaLocal12345";
const hash = await hashSenha(senha);
const cifrada = process.env.APP_SECRET ? cifrarSenha(process.env.APP_SECRET, senha) : null;
await db.query(
  `insert into usuarios (nome, email, perfil, senha_hash, senha_cifrada, trocar_senha, ativo)
   values ('Teste', 'teste@exemplo.com', 'admin', $1, $2, false, true)
   on conflict (email) do update set senha_hash = $1, senha_cifrada = $2, trocar_senha = false, ativo = true, perfil = 'admin',
     tentativas_falhas = 0, bloqueado_ate = null`,
  [hash, cifrada],
);
await db.end();
console.log("Admin local pronto: teste@exemplo.com / SenhaLocal12345");
