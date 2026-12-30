import { describe, expect, it } from "vitest";
import { avaliarProntidao, type Fatos } from "./prontidao.js";

const pronto: Fatos = {
  doisFatores: true,
  env: {
    PUBLIC_URL: "https://painel.clinicahe.com.br",
    APP_SECRET: "a".repeat(64),
    MEDX_INTEGRATION_TOKEN: "t",
    MEDX_ESCRITA: "somente_teste",
    WA_PHONE_NUMBER_ID: "1",
    WA_ACCESS_TOKEN: "t",
    WA_APP_SECRET: "s",
    WA_VERIFY_TOKEN: "v",
    WA_ENVIO: "liberado",
    WA_NUMEROS_TESTE: [],
    ANTHROPIC_API_KEY: "k",
    MP_ACCESS_TOKEN: undefined,
    MP_WEBHOOK_SECRET: undefined,
    MP_COBRANCA: "desligado",
    MP_PAYOUT: "desligado",
    GMAIL_REFRESH_TOKEN: undefined,
    BACKUP_S3_BUCKET: "b",
    FINANCEIRO_PDF_SENHAS: "faturadigital@light.com.br=senhaDeTeste123",
  } as Fatos["env"],
  conectores: { medx: true, whatsapp: true, claude: true, backup: true, mercadopago: null, email: null },
  usuarios: [
    { perfil: "admin", com2fa: true },
    { perfil: "direcao", com2fa: true },
    { perfil: "recepcao", com2fa: true },
    { perfil: "enfermagem", com2fa: true },
  ],
  demo: { pacientes: 0, contas: 0 },
  regrasDefinidas: ["voz.dr_joao", "consulta.valor", "ia.ficha.campos"],
  modelos: [
    { uso: "lembrete", prontos: 1 },
    { uso: "reabordagem", prontos: 3 },
  ],
  objecoesAprovadas: 5,
  protocolos: 4,
  caixaCobrancas: "contas@clinicahe.com.br",
  qpdf: true,
};

describe("prontidão para a produção", () => {
  it("tudo pronto: nenhuma falta; Mercado Pago, caixa de cobranças e lançamento no MedX ficam como aviso (etapas seguintes)", () => {
    const r = avaliarProntidao(pronto);
    expect(r.filter((i) => i.situacao === "falta")).toEqual([]);
    expect(r.filter((i) => i.situacao === "aviso").map((i) => i.item)).toEqual([
      "Mercado Pago (etapa 2 · 19/01)",
      "Caixa de cobranças (financeiro)",
      "Lançamento no MedX: conta e subgrupo definidos (etapa 2)",
    ]);
  });

  it("segredo de exemplo, demo carregada e usuário sem 2FA impedem a virada", () => {
    const r = avaliarProntidao({
      ...pronto,
      env: { ...pronto.env, APP_SECRET: "qW/53tFblAG14A53rUKw7VeaU5bZwnBMNHRvfHO4Pto=" },
      demo: { pacientes: 12, contas: 3 },
      usuarios: [...pronto.usuarios, { perfil: "recepcao", com2fa: false }],
    });
    const faltas = r.filter((i) => i.situacao === "falta").map((i) => i.item);
    expect(faltas).toEqual(["APP_SECRET próprio da produção", "Todos com 2FA", "Sem dados de demonstração"]);
  });

  it("caixa de teste da BMS fica como aviso", () => {
    const r = avaliarProntidao({ ...pronto, caixaCobrancas: "suporte02@bmsservice.com.br" });
    expect(r.find((i) => i.item === "Caixa de cobranças é a da clínica")?.situacao).toBe("aviso");
  });

  it("Pix a fornecedor liberado é falta; gravação no MedX liberada antes da etapa é aviso", () => {
    const r = avaliarProntidao({ ...pronto, env: { ...pronto.env, MP_PAYOUT: "liberado", MEDX_ESCRITA: "liberado" } });
    expect(r.find((i) => i.item === "Pix a fornecedor desligado")?.situacao).toBe("falta");
    expect(r.find((i) => i.item.startsWith("Gravação no MedX"))?.situacao).toBe("aviso");
  });

  it("2FA desligado no login impede a virada", () => {
    const r = avaliarProntidao({ ...pronto, doisFatores: false });
    expect(r.find((i) => i.item === "2FA ligado no login")?.situacao).toBe("falta");
  });

  it("PDF com senha: mostra só se está configurado (nunca a senha); sem a variável ou sem o qpdf é aviso", () => {
    const item = (f: Fatos) => avaliarProntidao(f).find((i) => i.item.startsWith("PDF com senha"))!;
    expect(item(pronto)).toMatchObject({ situacao: "ok", detalhe: "configurada (1 remetente(s))" });
    expect(JSON.stringify(avaliarProntidao(pronto))).not.toContain("senhaDeTeste123");
    expect(item({ ...pronto, env: { ...pronto.env, FINANCEIRO_PDF_SENHAS: undefined } }).situacao).toBe("aviso");
    expect(item({ ...pronto, env: { ...pronto.env, FINANCEIRO_PDF_SENHAS: "semigual" } }).detalhe).toContain("fora do formato");
    expect(item({ ...pronto, qpdf: false })).toMatchObject({ situacao: "aviso" });
    expect(item({ ...pronto, qpdf: false }).detalhe).toContain("qpdf não está instalado");
  });
});
