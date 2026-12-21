import { describe, expect, it } from "vitest";
import { lerWebhookMeta } from "./cliente.js";

/** Payloads no formato da Meta (WhatsApp Cloud API), para o que pode chegar no número real. */
const evento = (value: object, field = "messages") => ({ object: "whatsapp_business_account", entry: [{ id: "WABA", changes: [{ field, value: { messaging_product: "whatsapp", metadata: { display_phone_number: "5521984606091", phone_number_id: "PNID" }, ...value } }] }] });

describe("webhook da Meta · mensagens dos pacientes", () => {
  it("lê o texto de cada tipo de mensagem", () => {
    const r = lerWebhookMeta(
      evento({
        contacts: [{ wa_id: "5521999998888", profile: { name: "Ana" } }],
        messages: [
          { id: "w1", from: "5521999998888", timestamp: "1766300000", type: "text", text: { body: "Oi" } },
          { id: "w2", from: "5521999998888", timestamp: "1766300001", type: "button", button: { text: "Confirmar" } },
          { id: "w3", from: "5521999998888", timestamp: "1766300002", type: "interactive", interactive: { button_reply: { title: "Remarcar" } } },
          { id: "w4", from: "5521999998888", timestamp: "1766300003", type: "interactive", interactive: { list_reply: { title: "Sexta 10h" } } },
          { id: "w5", from: "5521999998888", timestamp: "1766300004", type: "image", image: { caption: "comprovante" } },
          { id: "w6", from: "5521999998888", timestamp: "1766300005", type: "document", document: { caption: "exame", filename: "exame.pdf" } },
          { id: "w7", from: "5521999998888", timestamp: "1766300006", type: "audio" },
        ],
      }),
    );
    expect(r.mensagens.map((m) => m.texto)).toEqual(["Oi", "Confirmar", "Remarcar", "Sexta 10h", "comprovante", "exame", null]);
    expect(r.mensagens.every((m) => m.nomePerfil === "Ana")).toBe(true);
    expect(r.mensagens[0]!.em.toISOString()).toBe(new Date(1766300000 * 1000).toISOString());
    expect(r.ecos).toEqual([]);
  });

  it("guarda a resposta a uma mensagem e o anúncio de origem", () => {
    const r = lerWebhookMeta(
      evento({
        messages: [{ id: "w1", from: "5521999998888", timestamp: "1766300000", type: "text", text: { body: "Quero saber o valor" }, context: { id: "wamid.lembrete" }, referral: { source_type: "ad", source_id: "123", headline: "Consulta" } }],
      }),
    );
    expect(r.mensagens[0]).toMatchObject({ respondendoA: "wamid.lembrete", referral: { source_type: "ad", source_id: "123" }, nomePerfil: undefined });
  });

  it("status com erro junta as mensagens de erro", () => {
    const r = lerWebhookMeta(evento({ statuses: [{ id: "w9", status: "failed", timestamp: "1766300000", errors: [{ title: "Re-engagement message", message: "Fora da janela de 24h" }, { title: "Outro" }] }] }));
    expect(r.status[0]).toMatchObject({ waMessageId: "w9", status: "failed", erro: "Fora da janela de 24h; Outro" });
  });

  it("payload vazio ou estranho não quebra", () => {
    for (const p of [null, undefined, {}, { entry: [] }, { entry: [{}] }, { entry: [{ changes: [{}] }] }, "texto"]) {
      expect(lerWebhookMeta(p)).toEqual({ mensagens: [], status: [], ecos: [] });
    }
  });

  it("vários números e várias mudanças no mesmo evento", () => {
    const r = lerWebhookMeta({
      entry: [
        { changes: [{ value: { messages: [{ id: "a", from: "5521911111111", timestamp: "1", type: "text", text: { body: "A" } }] } }] },
        { changes: [{ value: { messages: [{ id: "b", from: "5521922222222", timestamp: "2", type: "text", text: { body: "B" } }] } }, { value: { statuses: [{ id: "c", status: "delivered", timestamp: "3" }] } }] },
      ],
    });
    expect(r.mensagens.map((m) => m.de)).toEqual(["5521911111111", "5521922222222"]);
    expect(r.status.map((s) => s.status)).toEqual(["delivered"]);
  });
});

describe("webhook da Meta · coexistência (número também no app do celular)", () => {
  it("mensagem mandada pelo celular vem como eco, com o paciente em `to`", () => {
    const r = lerWebhookMeta(
      evento(
        {
          message_echoes: [
            { id: "eco1", from: "5521984606091", to: "5521999998888", timestamp: "1766300100", type: "text", text: { body: "Bom dia! Seu horário está confirmado." } },
            { id: "eco2", from: "5521984606091", to: "5521999998888", timestamp: "1766300101", type: "image", image: { caption: "Mapa da clínica" } },
            { id: "eco3", from: "5521984606091", to: "5521999998888", timestamp: "1766300102", type: "sticker" },
          ],
        },
        "smb_message_echoes",
      ),
    );
    expect(r.mensagens).toEqual([]);
    expect(r.ecos.map((e) => [e.waMessageId, e.para, e.texto])).toEqual([
      ["eco1", "5521999998888", "Bom dia! Seu horário está confirmado."],
      ["eco2", "5521999998888", "Mapa da clínica"],
      ["eco3", "5521999998888", null],
    ]);
    expect(r.ecos[0]!.em.getTime()).toBe(1766300100 * 1000);
  });
});
