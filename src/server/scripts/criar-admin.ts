/**
 * Cria o primeiro administrador (BMS). Uso, no terminal do container web no Coolify:
 *   npm run usuario:admin -- "Nome" email@dominio
 * Mostra uma senha temporária uma vez; no 1º acesso pede a troca e configura o 2FA.
 */
import { hashSenha } from "../auth/credenciais.js";
import { db, sqlClient } from "../db/client.js";
import { migrar } from "../db/migrate.js";
import { usuarios } from "../db/schema.js";
import { tokenAleatorio } from "../lib/crypto.js";

const [nome, email] = process.argv.slice(2);
if (!nome || !email) {
  console.error('Uso: npm run usuario:admin -- "Nome" email@dominio');
  process.exit(1);
}
await migrar(db);
const senha = tokenAleatorio(9) + "7a";
const r = await db
  .insert(usuarios)
  .values({ nome, email: email.toLowerCase(), perfil: "admin", senhaHash: await hashSenha(senha), trocarSenha: true })
  .onConflictDoNothing()
  .returning({ id: usuarios.id });
console.log(r.length ? `Administrador criado. Senha temporária: ${senha}` : "Já existe usuário com este e-mail.");
await sqlClient.end();
