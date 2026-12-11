import { hash, verify } from "@node-rs/argon2";
import { generateSecret, generateURI, verifySync } from "otplib";
import QRCode from "qrcode";
import { chaveDoSegredo, cifrar, decifrar } from "../lib/crypto.js";

export const hashSenha = (senha: string) => hash(senha);
export const conferirSenha = (senhaHash: string, senha: string) => verify(senhaHash, senha).catch(() => false);

/**
 * Cópia cifrada da senha atual, para o administrador BMS poder consultá-la (pedido da clínica).
 * Chave própria, derivada do APP_SECRET: se o APP_SECRET mudar, as cópias antigas deixam de abrir
 * (o painel avisa e basta redefinir a senha).
 */
const chaveSenhas = (appSecret: string) => chaveDoSegredo(`senhas-visiveis:${appSecret}`);
export const cifrarSenha = (appSecret: string, senha: string) => cifrar(senha, chaveSenhas(appSecret));
export function decifrarSenha(appSecret: string, pacote: string): string | null {
  try {
    return decifrar(pacote, chaveSenhas(appSecret));
  } catch {
    return null;
  }
}

/** Política mínima: 10+ caracteres, letras e números. */
export function senhaFraca(senha: string): string | null {
  if (senha.length < 10) return "A senha precisa ter pelo menos 10 caracteres.";
  if (!/[a-zA-Z]/.test(senha) || !/\d/.test(senha)) return "Use letras e números na senha.";
  return null;
}

export class Totp {
  private chave: Buffer;
  constructor(appSecret: string) {
    this.chave = chaveDoSegredo(appSecret);
  }

  novoSegredo() {
    const segredo = generateSecret();
    return { segredo, cifrado: cifrar(segredo, this.chave) };
  }

  async qrCode(segredoCifrado: string, email: string) {
    const uri = generateURI({ issuer: "Painel Clínica HE", label: email, secret: decifrar(segredoCifrado, this.chave) });
    return QRCode.toDataURL(uri, { margin: 1, width: 220 });
  }

  conferir(segredoCifrado: string, codigo: string): boolean {
    const limpo = codigo.replace(/\s/g, "");
    if (!/^\d{6}$/.test(limpo)) return false;
    try {
      const r = verifySync({ secret: decifrar(segredoCifrado, this.chave), token: limpo, epochTolerance: 30 });
      return r.valid;
    } catch {
      return false;
    }
  }
}
