import { describe, expect, it } from "vitest";
import { assinarV4, lerListagem, situacaoBackup } from "./s3.js";

// Vetores do "Signature Version 4 test suite" da AWS (get-vanilla e get-vanilla-query-order-key-case).
const cred = { chave: "AKIDEXAMPLE", segredo: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", regiao: "us-east-1", servico: "service" };
const vazio = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

describe("AWS SigV4", () => {
  it("get-vanilla", () => {
    const a = assinarV4({ metodo: "GET", url: new URL("https://example.amazonaws.com/"), headers: { host: "example.amazonaws.com", "x-amz-date": "20150830T123600Z" }, payloadHash: vazio, cred, amzDate: "20150830T123600Z" });
    expect(a).toBe("AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31");
  });
  it("get-vanilla-query-order-key-case", () => {
    const a = assinarV4({ metodo: "GET", url: new URL("https://example.amazonaws.com/?Param2=value2&Param1=value1"), headers: { host: "example.amazonaws.com", "x-amz-date": "20150830T123600Z" }, payloadHash: vazio, cred, amzDate: "20150830T123600Z" });
    expect(a.endsWith("Signature=b97d918cfa904a5beff61c982a1b6f458b799221646efd99d3219ec94cdf2500")).toBe(true);
  });
});

describe("backup no S3", () => {
  const xml = `<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated>
    <Contents><Key>painel/pg-20261207.dmp</Key><LastModified>2026-12-07T06:00:10.000Z</LastModified><Size>5242880</Size></Contents>
    <Contents><Key>painel/pg-20261208.dmp</Key><LastModified>2026-12-08T06:00:12.000Z</LastModified><Size>5300000</Size></Contents></ListBucketResult>`;
  it("lê a listagem e acha o mais novo", () => {
    const { objetos, proximo } = lerListagem(xml);
    expect(objetos).toHaveLength(2);
    expect(proximo).toBeNull();
    const s = situacaoBackup(objetos, 26, new Date("2026-12-09T03:00:00Z"));
    expect(s.ultimo?.chave).toBe("painel/pg-20261208.dmp");
    expect(s.horas).toBe(21);
    expect(s.emDia).toBe(true);
    expect(situacaoBackup(objetos, 26, new Date("2026-12-09T12:00:00Z")).emDia).toBe(false);
    expect(situacaoBackup([], 26).emDia).toBe(false);
  });
});
