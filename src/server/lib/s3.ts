import { createHash, createHmac } from "node:crypto";

/**
 * B11 · Leitura mínima de um bucket S3 (ou compatível: R2, B2, MinIO, Wasabi) para conferir o
 * backup diário que o Coolify grava lá. Só lista objetos (ListObjectsV2), com assinatura AWS
 * Signature Version 4 feita à mão — sem SDK.
 */

const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
const hmac = (k: string | Buffer, v: string) => createHmac("sha256", k).update(v).digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export interface Credenciais {
  chave: string;
  segredo: string;
  regiao: string;
  servico?: string;
}

/** Assinatura SigV4 (pura). Devolve o cabeçalho Authorization para os cabeçalhos dados. */
export function assinarV4(a: {
  metodo: string;
  url: URL;
  headers: Record<string, string>; // devem incluir host e x-amz-date
  payloadHash: string;
  cred: Credenciais;
  amzDate: string; // AAAAMMDDTHHMMSSZ
}) {
  const servico = a.cred.servico ?? "s3";
  const dia = a.amzDate.slice(0, 8);
  const nomes = Object.keys(a.headers).map((h) => h.toLowerCase()).sort();
  const hs = Object.fromEntries(Object.entries(a.headers).map(([k, v]) => [k.toLowerCase(), v.trim().replace(/\s+/g, " ")]));
  const query = [...a.url.searchParams.entries()]
    .map(([k, v]) => [enc(k), enc(v)] as const)
    .sort((x, y) => (x[0] === y[0] ? x[1].localeCompare(y[1]) : x[0].localeCompare(y[0])))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const caminho = a.url.pathname.split("/").map((p) => enc(decodeURIComponent(p))).join("/") || "/";
  const canonica = [a.metodo, caminho, query, nomes.map((h) => `${h}:${hs[h]}\n`).join(""), nomes.join(";"), a.payloadHash].join("\n");
  const escopo = `${dia}/${a.cred.regiao}/${servico}/aws4_request`;
  const paraAssinar = ["AWS4-HMAC-SHA256", a.amzDate, escopo, sha256(canonica)].join("\n");
  const kAssin = hmac(hmac(hmac(hmac(`AWS4${a.cred.segredo}`, dia), a.cred.regiao), servico), "aws4_request");
  const assinatura = createHmac("sha256", kAssin).update(paraAssinar).digest("hex");
  return `AWS4-HMAC-SHA256 Credential=${a.cred.chave}/${escopo}, SignedHeaders=${nomes.join(";")}, Signature=${assinatura}`;
}

export interface ObjetoS3 {
  chave: string;
  modificadoEm: Date;
  tamanho: number;
}

/** Objetos do XML do ListObjectsV2 (pura). */
export function lerListagem(xml: string): { objetos: ObjetoS3[]; proximo: string | null } {
  const objetos = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map((m) => {
    const tag = (t: string) => m[1]!.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))?.[1] ?? "";
    return { chave: tag("Key").replace(/&amp;/g, "&"), modificadoEm: new Date(tag("LastModified")), tamanho: Number(tag("Size")) || 0 };
  });
  const truncado = /<IsTruncated>true<\/IsTruncated>/.test(xml);
  const proximo = truncado ? (xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)?.[1] ?? null) : null;
  return { objetos, proximo };
}

/** Lista os objetos do prefixo (endereçamento por caminho: {endpoint}/{bucket}). Até 10 páginas. */
export async function listarObjetos(o: { endpoint: string; bucket: string; prefixo?: string; cred: Credenciais; fetch?: typeof fetch; agora?: () => Date }) {
  const todos: ObjetoS3[] = [];
  let token: string | null = null;
  for (let pagina = 0; pagina < 10; pagina++) {
    const url = new URL(`${o.endpoint.replace(/\/$/, "")}/${o.bucket}`);
    url.searchParams.set("list-type", "2");
    if (o.prefixo) url.searchParams.set("prefix", o.prefixo);
    if (token) url.searchParams.set("continuation-token", token);
    const amzDate = (o.agora?.() ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const payloadHash = sha256("");
    const headers = { host: url.host, "x-amz-date": amzDate, "x-amz-content-sha256": payloadHash };
    const authorization = assinarV4({ metodo: "GET", url, headers, payloadHash, cred: o.cred, amzDate });
    const res = await (o.fetch ?? fetch)(url, { headers: { ...headers, authorization }, signal: AbortSignal.timeout(20_000) });
    const xml = await res.text();
    if (!res.ok) throw new Error(`S3 ${res.status}: ${(xml.match(/<Message>([\s\S]*?)<\/Message>/)?.[1] ?? xml).slice(0, 200)}`);
    const r = lerListagem(xml);
    todos.push(...r.objetos);
    if (!r.proximo) break;
    token = r.proximo;
  }
  return todos;
}

/** Situação do backup (pura): o objeto mais novo e se está dentro do prazo. */
export function situacaoBackup(objs: ObjetoS3[], maxHoras: number, agora = new Date()) {
  const ultimo = objs.reduce<ObjetoS3 | null>((m, x) => (!m || x.modificadoEm > m.modificadoEm ? x : m), null);
  const horas = ultimo ? Math.round(((agora.getTime() - ultimo.modificadoEm.getTime()) / 3600_000) * 10) / 10 : null;
  return { ultimo, horas, arquivos: objs.length, emDia: horas != null && horas <= maxHoras && (ultimo?.tamanho ?? 0) > 0 };
}
