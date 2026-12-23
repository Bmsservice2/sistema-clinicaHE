import { describe, expect, it } from "vitest";
import { pode, permissoesDoPerfil, telasDoPerfil } from "./auth/permissoes.js";
import { montarFicha } from "./connectors/claude/ficha.js";
import { assinaturaMpValida } from "./connectors/mercadopago/cliente.js";
import { assinaturaMetaValida, lerWebhookMeta } from "./connectors/whatsapp/cliente.js";
import { chaveDoSegredo, cifrar, decifrar, hmacSha256Hex } from "./lib/crypto.js";
import { normalizarTelefone, variacoesTelefone } from "./lib/telefone.js";

// O módulo de atendimento importa env; define o mínimo antes.
process.env.DATABASE_URL ??= "postgres://x@localhost/x";
process.env.APP_SECRET ??= "x".repeat(40);
const { pedidoDeSaida, conferirModoEnvio, EnvioBloqueado } = await import("./services/atendimento.js");

describe("telefone", () => {
  it("normaliza para E.164 sem +", () => {
    expect(normalizarTelefone("(21) 99999-8888")).toBe("5521999998888");
    expect(normalizarTelefone("+55 21 3333-4444")).toBe("552133334444");
    expect(normalizarTelefone("021 99999 8888")).toBe("5521999998888");
    expect(normalizarTelefone("123")).toBeNull();
  });
  it("gera a variação com e sem o 9º dígito", () => {
    expect(variacoesTelefone("5521999998888")).toContain("552199998888");
    expect(variacoesTelefone("552199998888")).toContain("5521999998888");
  });
});

describe("cifra dos segredos de 2FA", () => {
  it("cifra e decifra; chave errada falha", () => {
    const k = chaveDoSegredo("segredo-do-app");
    const c = cifrar("JBSWY3DPEHPK3PXP", k);
    expect(decifrar(c, k)).toBe("JBSWY3DPEHPK3PXP");
    expect(() => decifrar(c, chaveDoSegredo("outra"))).toThrow();
  });
});

describe("webhook da Meta", () => {
  const corpo = Buffer.from(JSON.stringify({ entry: [] }));
  it("aceita assinatura correta e recusa alterada", () => {
    const sig = "sha256=" + hmacSha256Hex("app-secret", corpo);
    expect(assinaturaMetaValida("app-secret", corpo, sig)).toBe(true);
    expect(assinaturaMetaValida("app-secret", Buffer.from("{}"), sig)).toBe(false);
    expect(assinaturaMetaValida("app-secret", corpo, undefined)).toBe(false);
  });
  it("lê mensagens e status", () => {
    const r = lerWebhookMeta({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: "5521999998888", profile: { name: "Ana" } }],
                messages: [{ id: "wamid.1", from: "5521999998888", timestamp: "1764600000", type: "text", text: { body: "Oi" } }],
                statuses: [{ id: "wamid.0", status: "read", timestamp: "1764600001" }],
              },
            },
          ],
        },
      ],
    });
    expect(r.mensagens[0]).toMatchObject({ waMessageId: "wamid.1", de: "5521999998888", nomePerfil: "Ana", texto: "Oi" });
    expect(r.status[0]).toMatchObject({ waMessageId: "wamid.0", status: "read" });
  });
});

describe("webhook do Mercado Pago", () => {
  it("confere o manifesto id;request-id;ts", () => {
    const ts = "1764600000";
    const v1 = hmacSha256Hex("mp", `id:123;request-id:req-1;ts:${ts};`);
    const ok = assinaturaMpValida({ segredo: "mp", xSignature: `ts=${ts},v1=${v1}`, xRequestId: "req-1", dataId: "123", agora: 1764600000_000 });
    expect(ok).toBe(true);
    expect(assinaturaMpValida({ segredo: "mp", xSignature: `ts=${ts},v1=${v1}`, xRequestId: "req-2", dataId: "123", agora: 1764600000_000 })).toBe(false);
  });
  it("recusa notificação antiga (replay)", () => {
    const ts = "1764600000";
    const v1 = hmacSha256Hex("mp", `id:1;ts:${ts};`);
    expect(assinaturaMpValida({ segredo: "mp", xSignature: `ts=${ts},v1=${v1}`, dataId: "1", agora: 1764600000_000 + 3600_000 })).toBe(false);
  });
});

describe("ficha de contexto da IA (D5)", () => {
  const ctx = {
    pacienteId: 10,
    consultadoEm: "2026-12-01T10:00:00-03:00",
    cadastro: { status: "disponivel", dados: { id: 10, nome: "Mariana Souza Lima" } },
    agenda: { status: "disponivel", dados: { referenciaEm: "", ultimo: { id: 1, inicio: "2026-09-10T09:00:00-03:00", fim: "", status: 11, profissionalId: 1, profissional: "Dr. João" }, proximo: null } },
  };
  it("só leva os campos permitidos e o primeiro nome", () => {
    const f = montarFicha(ctx, {}, ["primeiro_nome", "ultima_consulta"]);
    expect(f).toEqual({ "Primeiro nome": "Mariana", "Data da última consulta": "10/09/2026" });
  });
  it("ignora campo bloqueado mesmo se pedido", () => {
    expect(Object.keys(montarFicha(ctx, {}, ["cpf", "prontuario", "primeiro_nome"]))).toEqual(["Primeiro nome"]);
  });
  it("recusa contexto com prontuário", () => {
    expect(() => montarFicha({ ...ctx, prontuario: { status: "disponivel", dados: { diagnostico: "x" } } }, {}, ["primeiro_nome"])).toThrow(/prontuário/);
  });
});

describe("opt-out e trava de envio", () => {
  it("reconhece pedido de saída", () => {
    for (const t of ["PARAR", "sair", "Não quero mais receber mensagens", "me tire da lista"]) expect(pedidoDeSaida(t)).toBe(true);
    for (const t of ["quero marcar", "posso parar o remédio?", null]) expect(pedidoDeSaida(t)).toBe(false);
  });
  it("modo somente_teste só libera números de teste", () => {
    const env = { WA_ENVIO: "somente_teste" as const, WA_NUMEROS_TESTE: ["5521999998888"] };
    expect(() => conferirModoEnvio(env, "552199998888")).not.toThrow();
    expect(() => conferirModoEnvio(env, "5521911112222")).toThrow(EnvioBloqueado);
    expect(() => conferirModoEnvio({ ...env, WA_ENVIO: "desligado" }, "5521999998888")).toThrow(EnvioBloqueado);
  });
});

describe("perfis", () => {
  it("enfermagem só vê aplicações e estoque", () => {
    expect(telasDoPerfil("enfermagem")).toEqual(["aplicacoes", "estoque"]);
    expect(pode("enfermagem", "conversas:ler")).toBe(false);
  });
  it("enfermagem: só registra aplicações e lê o estoque (HE-01/02/04, reunião de 25/11)", () => {
    // Exatamente estas duas permissões: nada de agenda, conversas, financeiro, regras, usuários, auditoria…
    expect([...permissoesDoPerfil("enfermagem")].sort()).toEqual(["aplicacoes:registrar", "estoque:ler"]);
    // Aprovar pedido, ver receita, cadastrar fornecedor e mudar o cadastro do item são da direção.
    expect(pode("enfermagem", "estoque:aprovar_pedido")).toBe(false);
    expect(pode("direcao", "estoque:aprovar_pedido")).toBe(true);
    for (const p of ["agenda:ler", "agenda:gravar", "cobranca:criar", "financeiro:ler", "regras:ler", "usuarios:gerir", "auditoria:ler", "integracoes:ler", "direcao:ler", "lgpd:titular"] as const) {
      expect(pode("enfermagem", p), p).toBe(false);
    }
  });
  it("só direção e admin aprovam objeção", () => {
    expect(pode("direcao", "objecoes:aprovar")).toBe(true);
    expect(pode("recepcao", "objecoes:aprovar")).toBe(false);
  });
});
