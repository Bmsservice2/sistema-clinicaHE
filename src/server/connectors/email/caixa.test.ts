import { describe, expect, it } from "vitest";
import { consultaGmail, escolherCaixa, pareceCobranca } from "./caixa.js";
import { MicrosoftCaixa } from "./microsoft.js";

const PALAVRAS = ["boleto", "fatura", "segunda via", "cobrança"];

describe("caixa de cobranças", () => {
  it("filtro de cobrança ignora acento e caixa", () => {
    expect(pareceCobranca({ assunto: "Sua FATURA de dezembro", previa: "" }, PALAVRAS)).toBe(true);
    expect(pareceCobranca({ assunto: "Aviso", previa: "Segue a cobranca do mês" }, PALAVRAS)).toBe(true);
    expect(pareceCobranca({ assunto: "Chamado #123: impressora", previa: "não liga" }, PALAVRAS)).toBe(false);
  });

  it("busca do Gmail sai das mesmas palavras", () => {
    expect(consultaGmail(PALAVRAS, 45)).toBe('newer_than:45d (boleto OR fatura OR "segunda via" OR cobrança)');
  });

  it("provedor pelo endereço: Microsoft para domínio próprio, Gmail para @gmail.com", () => {
    const ms = new MicrosoftCaixa({ tenantId: "t", clientId: "c", clientSecret: "s" });
    const gm = { buscar: async () => [], ler: async () => null, perfil: async () => ({ emailAddress: "x@gmail.com" }) } as never;
    expect(escolherCaixa({ gmail: gm, microsoft: ms }, "suporte02@bmsservice.com.br")?.provedor).toBe("microsoft");
    expect(escolherCaixa({ gmail: gm, microsoft: ms }, "clinica@gmail.com")?.provedor).toBe("gmail");
    expect(escolherCaixa({ gmail: gm, microsoft: null }, "contas@clinicahe.com.br")?.provedor).toBe("gmail"); // Workspace
    expect(escolherCaixa({ gmail: null, microsoft: null }, "a@b.com")).toBeNull();
  });

  it("Gmail recusa se a conta autorizada não é a da regra", async () => {
    const gm = { perfil: async () => ({ emailAddress: "outra@gmail.com", messagesTotal: 1 }) } as never;
    await expect(escolherCaixa({ gmail: gm, microsoft: null }, "clinica@gmail.com")!.perfil()).rejects.toThrow(/outra@gmail.com/);
  });
});

describe("Microsoft 365 (Graph simulada)", () => {
  const chamadas: string[] = [];
  const fake: typeof fetch = async (url) => {
    const u = String(url);
    chamadas.push(u);
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
    if (u.includes("login.microsoftonline.com")) return json({ access_token: "tok", expires_in: 3600 });
    if (u.includes("/attachments"))
      return json({
        value: [
          { "@odata.type": "#microsoft.graph.fileAttachment", name: "boleto.pdf", contentType: "application/pdf", size: 1000, contentBytes: "JVBERi0=" },
          { "@odata.type": "#microsoft.graph.fileAttachment", name: "x.html", contentType: "text/html", size: 10, contentBytes: "PGI+" },
          { "@odata.type": "#microsoft.graph.fileAttachment", name: "logo.png", contentType: "image/png", size: 10, isInline: true, contentBytes: "AA==" },
        ],
      });
    if (u.includes("/messages/") && !u.includes("/attachments"))
      return json({ id: "AAMk1", subject: "Fatura Vivo", from: { emailAddress: { name: "Vivo", address: "fatura@vivo.com.br" } }, receivedDateTime: "2026-12-11T12:00:00Z", hasAttachments: true, body: { contentType: "text", content: "Valor R$ 99,90" } });
    if (u.includes("/mailFolders/inbox/messages"))
      return json({
        value: [
          { id: "AAMk1", subject: "Fatura Vivo", from: { emailAddress: { name: "Vivo", address: "fatura@vivo.com.br" } }, receivedDateTime: "2026-12-11T12:00:00Z", bodyPreview: "", hasAttachments: true },
          { id: "AAMk2", subject: "Chamado #88 impressora", from: { emailAddress: { address: "cliente@x.com" } }, receivedDateTime: "2026-12-11T11:00:00Z", bodyPreview: "não liga", hasAttachments: false },
        ],
      });
    if (u.includes("/mailFolders/inbox?")) return json({ totalItemCount: 42 });
    return new Response("{}", { status: 404 });
  };
  const ms = new MicrosoftCaixa({ tenantId: "t", clientId: "c", clientSecret: "s", fetch: fake });
  const caixa = escolherCaixa({ gmail: null, microsoft: ms }, "suporte02@bmsservice.com.br")!;

  it("busca só o que parece cobrança, com prefixo ms:", async () => {
    expect(await caixa.buscar(PALAVRAS, 45)).toEqual(["ms:AAMk1"]);
    expect(chamadas.some((u) => u.includes("users/suporte02%40bmsservice.com.br/mailFolders/inbox/messages"))).toBe(true);
  });

  it("lê o e-mail com só o anexo PDF (sem HTML nem imagem embutida)", async () => {
    const e = await caixa.ler("ms:AAMk1");
    expect(e).toMatchObject({ id: "ms:AAMk1", assunto: "Fatura Vivo", remetente: '"Vivo" <fatura@vivo.com.br>', texto: "Valor R$ 99,90" });
    expect(e.anexos.map((a) => a.nome)).toEqual(["boleto.pdf"]);
  });

  it("saúde: lê a contagem da caixa", async () => {
    expect(await caixa.perfil()).toEqual({ emailAddress: "suporte02@bmsservice.com.br", messagesTotal: 42 });
  });
});

describe("envio do resumo pela caixa", () => {
  it("monta a mensagem do Gmail em UTF-8 com assunto acentuado", async () => {
    const { mensagemCrua } = await import("../gmail/cliente.js");
    const raw = mensagemCrua("clinica@gmail.com", ["a@x.com", "b@x.com"], "Resumo: 2 contas vencendo", "<p>Olá, direção</p>");
    const txt = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    expect(txt).toContain("To: a@x.com, b@x.com");
    expect(txt).toContain("Subject: Resumo: 2 contas vencendo");
    const corpo = txt.split("\r\n\r\n")[1]!.replace(/\r\n/g, "");
    expect(Buffer.from(corpo, "base64").toString("utf8")).toBe("<p>Olá, direção</p>");
    const acento = Buffer.from(mensagemCrua("c@gmail.com", ["a@x.com"], "Previsão", "x").replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    expect(acento).toContain("Subject: =?UTF-8?B?");
  });

  it("Gmail e Microsoft enviam pela mesma caixa da regra", async () => {
    const enviados: unknown[] = [];
    const gmail = { enviar: async (...a: unknown[]) => void enviados.push(["gmail", ...a]) } as never;
    const microsoft = { enviar: async (...a: unknown[]) => void enviados.push(["ms", ...a]) } as never;
    await escolherCaixa({ gmail, microsoft: null }, "clinica@gmail.com")!.enviar(["d@x.com"], "A", "<p/>");
    await escolherCaixa({ gmail, microsoft }, "contas@clinica.com.br")!.enviar(["d@x.com"], "B", "<p/>");
    expect(enviados).toEqual([
      ["gmail", "clinica@gmail.com", ["d@x.com"], "A", "<p/>"],
      ["ms", "contas@clinica.com.br", ["d@x.com"], "B", "<p/>"],
    ]);
  });
});
