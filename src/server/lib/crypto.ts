import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function chaveDoSegredo(segredo: string): Buffer {
  // Aceita hex, base64 ou texto livre; sempre deriva 32 bytes.
  return createHash("sha256").update(segredo).digest();
}

/** AES-256-GCM. Saída: iv.tag.cifra em base64url. */
export function cifrar(texto: string, chave: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const cifra = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), cifra].map((b) => b.toString("base64url")).join(".");
}

export function decifrar(pacote: string, chave: Buffer): string {
  const [iv, tag, cifra] = pacote.split(".").map((p) => Buffer.from(p, "base64url"));
  if (!iv || !tag || !cifra) throw new Error("pacote cifrado inválido");
  const d = createDecipheriv("aes-256-gcm", chave, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(cifra), d.final()]).toString("utf8");
}

export const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");

export const hmacSha256Hex = (segredo: string, v: string | Buffer) =>
  createHmac("sha256", segredo).update(v).digest("hex");

export const tokenAleatorio = (bytes = 32) => randomBytes(bytes).toString("base64url");

export function iguaisSeguro(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
