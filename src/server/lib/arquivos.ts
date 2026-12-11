import type { FastifyReply } from "fastify";

/**
 * Anexos (boleto, receita): só PDF, PNG e JPEG entram e saem. O tipo gravado nunca vira o
 * Content-Type da resposta sem passar por esta lista — um "text/html" ou "application/javascript"
 * servido do próprio domínio furaria a CSP (script-src 'self').
 */
export const TIPO_ANEXO = /^(application\/pdf|image\/(png|jpe?g))$/;

/** Tipo seguro para servir (puro): o da lista, ou download genérico. */
export function tipoParaServir(tipo: string | null | undefined) {
  const t = (tipo ?? "").trim().toLowerCase();
  return TIPO_ANEXO.test(t) ? (t === "image/jpg" ? "image/jpeg" : t) : "application/octet-stream";
}

/**
 * Envia o anexo: PDF e imagem (tipos que o navegador não executa) abrem na aba; qualquer outro
 * tipo só baixa, em sandbox. (O visualizador de PDF do Chrome não abre com CSP sandbox.)
 */
export function enviarAnexo(reply: FastifyReply, a: { nome: string; tipo: string | null; conteudo: Buffer }) {
  const tipo = tipoParaServir(a.tipo);
  const generico = tipo === "application/octet-stream";
  if (generico) reply.header("content-security-policy", "sandbox; default-src 'none'");
  return reply
    .type(tipo)
    .header("content-disposition", `${generico ? "attachment" : "inline"}; filename="${encodeURIComponent(a.nome)}"`)
    .header("x-content-type-options", "nosniff")
    .header("cache-control", "private, no-store")
    .send(a.conteudo);
}
