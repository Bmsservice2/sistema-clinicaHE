import { describe, expect, it } from "vitest";
import { GmailCliente, htmlParaTexto, mensagemCrua } from "./cliente.js";

/** Gmail simulado: o que o Google responde em cada caso que pode acontecer com a caixa da clínica. */
const b64u = (t: string | Buffer) => Buffer.from(t).toString("base64url");
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

function gmailFalso(o: { token?: number; send?: number; mensagem?: object } = {}) {
  const chamadas: { url: string; metodo: string; corpo?: string }[] = [];
  const f: typeof fetch = async (url, init) => {
    const u = String(url);
    chamadas.push({ url: u, metodo: init?.method ?? "GET", corpo: typeof init?.body === "string" ? init.body : init?.body?.toString() });
    if (u.startsWith("https://oauth2.googleapis.com/token")) return o.token && o.token !== 200 ? json({ error: "invalid_grant" }, o.token) : json({ access_token: "tok", expires_in: 3600 });
    if (u.endsWith("/messages/send")) return o.send && o.send !== 200 ? json({}, o.send) : json({ id: "enviado" });
    if (u.endsWith("/profile")) return json({ emailAddress: "clinicaheperformance@gmail.com", messagesTotal: 1234 });
    if (u.includes("/messages?q=")) return json({ messages: [{ id: "m1" }, { id: "m2" }] });
    if (u.includes("/attachments/")) return json({ data: b64u("%PDF-1.4 boleto") });
    if (u.includes("/messages/m1")) return json(o.mensagem);
    return json({}, 404);
  };
  return { f, chamadas };
}
const cliente = (f: typeof fetch) => new GmailCliente({ clientId: "id", clientSecret: "segredo", refreshToken: "rt", fetch: f });

describe("Gmail · autorização", () => {
  it("pede o token uma vez e reaproveita", async () => {
    const { f, chamadas } = gmailFalso();
    const g = cliente(f);
    await g.perfil();
    await g.buscar("boleto");
    expect(chamadas.filter((c) => c.url.includes("oauth2")).length).toBe(1);
    expect(chamadas.find((c) => c.url.includes("oauth2"))!.corpo).toContain("grant_type=refresh_token");
  });

  it("refresh token vencido ou revogado vira mensagem clara", async () => {
    const { f } = gmailFalso({ token: 400 });
    await expect(cliente(f).perfil()).rejects.toThrow(/Gere o refresh token de novo/);
  });

  it("perfil devolve a conta autorizada", async () => {
    const { f } = gmailFalso();
    expect((await cliente(f).perfil()).emailAddress).toBe("clinicaheperformance@gmail.com");
  });
});

describe("Gmail · leitura das cobranças", () => {
  it("busca com a consulta codificada e o limite", async () => {
    const { f, chamadas } = gmailFalso();
    expect(await cliente(f).buscar('newer_than:45d (boleto OR "segunda via")', 50)).toEqual(["m1", "m2"]);
    const u = chamadas.find((c) => c.url.includes("messages?q="))!.url;
    expect(u).toContain(encodeURIComponent('newer_than:45d (boleto OR "segunda via")'));
    expect(u).toContain("maxResults=50");
  });

  it("lê assunto, remetente, texto e só os anexos de boleto", async () => {
    const mensagem = {
      id: "m1",
      internalDate: String(Date.UTC(2026, 11, 21, 12)),
      payload: {
        headers: [
          { name: "Subject", value: "Tecnoponto - Boleto NFS-e 230120" },
          { name: "From", value: "TECNOPONTO <noreply@omie.com.br>" },
        ],
        mimeType: "multipart/mixed",
        parts: [
          { mimeType: "multipart/alternative", parts: [
            { mimeType: "text/plain", body: { data: b64u("Valor R$ 104,32 vence 15/12") } },
            { mimeType: "text/html", body: { data: b64u("<p>Valor</p>") } },
          ] },
          { mimeType: "application/pdf", filename: "boleto.pdf", body: { attachmentId: "A1", size: 30_000 } },
          { mimeType: "application/zip", filename: "xml.zip", body: { attachmentId: "A2", size: 1000 } },
          { mimeType: "application/pdf", filename: "grande.pdf", body: { attachmentId: "A3", size: 9 * 1024 * 1024 } },
        ],
      },
    };
    const { f, chamadas } = gmailFalso({ mensagem });
    const e = await cliente(f).ler("m1");
    expect(e).toMatchObject({ id: "m1", assunto: "Tecnoponto - Boleto NFS-e 230120", remetente: "TECNOPONTO <noreply@omie.com.br>", texto: "Valor R$ 104,32 vence 15/12" });
    expect(e.recebidoEm.toISOString()).toBe("2026-12-21T12:00:00.000Z");
    expect(e.anexos.map((a) => a.nome)).toEqual(["boleto.pdf"]);
    expect(Buffer.from(e.anexos[0]!.base64, "base64").toString()).toBe("%PDF-1.4 boleto");
    expect(chamadas.filter((c) => c.url.includes("/attachments/")).length).toBe(1); // zip e anexo grande nem são baixados
  });

  it("sem texto puro, usa o HTML convertido em texto", async () => {
    const mensagem = { id: "m1", internalDate: "0", payload: { headers: [], mimeType: "text/html", body: { data: b64u("<div>Fatura <b>Vivo</b></div><p>R$&nbsp;134,41</p><script>x()</script>") } } };
    const { f } = gmailFalso({ mensagem });
    expect((await cliente(f).ler("m1")).texto).toBe("Fatura Vivo\nR$ 134,41");
  });
});

describe("Gmail · envio do resumo da direção", () => {
  it("monta a mensagem com acento no assunto e corpo em HTML", () => {
    const cru = Buffer.from(mensagemCrua("clinicaheperformance@gmail.com", ["a@x.com", "b@x.com"], "Financeiro · 21/12 · 11 vencidas", "<p>Olá, direção</p>"), "base64url").toString("utf8");
    expect(cru).toContain("From: clinicaheperformance@gmail.com");
    expect(cru).toContain("To: a@x.com, b@x.com");
    const assunto = cru.match(/Subject: =\?UTF-8\?B\?([^?]+)\?=/)![1]!;
    expect(Buffer.from(assunto, "base64").toString("utf8")).toBe("Financeiro · 21/12 · 11 vencidas");
    const corpo = cru.split("\r\n\r\n")[1]!.replace(/\r\n/g, "");
    expect(Buffer.from(corpo, "base64").toString("utf8")).toBe("<p>Olá, direção</p>");
  });

  it("assunto sem acento vai sem codificar", () => {
    const cru = Buffer.from(mensagemCrua("a@gmail.com", ["b@x.com"], "Resumo", "x"), "base64url").toString("utf8");
    expect(cru).toContain("Subject: Resumo\r\n");
  });

  it("envia pela API e recusa com mensagem clara sem o escopo de envio", async () => {
    const ok = gmailFalso();
    await cliente(ok.f).enviar("a@gmail.com", ["b@x.com"], "Resumo", "<p>x</p>");
    const envio = ok.chamadas.find((c) => c.url.endsWith("/messages/send"))!;
    expect(envio.metodo).toBe("POST");
    expect(JSON.parse(envio.corpo!).raw).toBeTruthy();

    await expect(cliente(gmailFalso({ send: 403 }).f).enviar("a@gmail.com", ["b@x.com"], "R", "x")).rejects.toThrow(/gmail\.send/);
    await expect(cliente(gmailFalso({ send: 500 }).f).enviar("a@gmail.com", ["b@x.com"], "R", "x")).rejects.toThrow(/HTTP 500/);
  });
});

describe("htmlParaTexto", () => {
  it("tira estilos, scripts e etiquetas e junta as linhas", () => {
    expect(htmlParaTexto("<style>p{}</style><p>Linha 1</p><br><p>Linha&nbsp;2 &amp; 3</p>")).toBe("Linha 1\nLinha 2 & 3");
  });
});
