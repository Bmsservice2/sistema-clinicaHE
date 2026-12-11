import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { regras } from "../db/schema.js";
import { CAMPOS_BLOQUEADOS, CAMPOS_FICHA, CAMPOS_PADRAO } from "../connectors/claude/ficha.js";
import { CHAVES_CATEGORIA, type Categoria } from "./categorias.js";

/**
 * B10 · Base de regras escrita. Cada regra tem validação e um valor inicial
 * (as recomendações D1–D8 do cronograma); a clínica ajusta pelo painel.
 */
export const DEFINICOES = {
  "sinal.percentual": {
    descricao: "Percentual do valor da consulta cobrado como sinal pelo Pix (D6).",
    schema: z.number().min(0).max(100),
    padrao: 50,
  },
  "sinal.validade_horas": {
    descricao: "Validade do Pix do sinal; vencido, a pré-reserva é cancelada e a vaga volta (D6).",
    schema: z.number().int().min(1).max(72),
    padrao: 24,
  },
  "lembrete.antecedencia_dias": {
    descricao: "Com quantos dias de antecedência sai o lembrete com o Pix do sinal do paciente da casa (D6).",
    schema: z.number().int().min(1).max(7),
    padrao: 2,
  },
  "lembrete.cobrar_sinal": {
    descricao: "O lembrete leva o Pix do sinal de quem ainda não pagou (paciente da casa e consulta marcada direto no MedX) (T5).",
    schema: z.boolean(),
    padrao: true,
  },
  "retorno.valor": {
    descricao: "Valor da consulta de retorno do paciente da casa, em reais, para o sinal do lembrete. Vazio = mesmo valor da consulta.",
    schema: z.number().min(0).nullable(),
    padrao: null,
  },
  "posvenda.dias_para_sequencia": {
    descricao: "Dias depois do orçamento (indicado) sem fechar para o contato entrar na sequência de pós-venda (T9).",
    schema: z.number().int().min(1).max(60),
    padrao: 3,
  },
  "posvenda.sequencia_automatica": {
    descricao: "Coloca na sequência de pós-venda, sozinho, quem recebeu orçamento de protocolo e não fechou (cada envio ainda passa pela aprovação).",
    schema: z.boolean(),
    padrao: true,
  },
  "posvenda.janela_dias": {
    descricao: "Quantos dias de orçamentos e faturas do MedX são lidos no pós-venda.",
    schema: z.number().int().min(7).max(365),
    padrao: 90,
  },
  "retorno.ciclo_dias": {
    descricao: "Intervalo entre consultas do paciente em acompanhamento: o retorno vence esses dias depois da última consulta (A5). Padrão 75 dias: \"a cada 2 a 3 meses\" (recepção, levantamento 28/10). Confirmar com o Dr. João.",
    schema: z.number().int().min(15).max(365),
    padrao: 75,
  },
  "retorno.antecedencia_dias": {
    descricao: "Quantos dias antes do retorno vencer o paciente entra na lista do lembrete de retorno (A5).",
    schema: z.number().int().min(0).max(60),
    padrao: 7,
  },
  "medicao.perda_base_pct": {
    descricao: "Perda de horários antes do painel (faltas + desmarcados), em % dos agendamentos: base para as faltas evitadas (A6). Diagnóstico: 46 desmarcados + 7 faltas em 243 (30 dias).",
    schema: z.number().min(0).max(100),
    padrao: 21.8,
  },
  "medicao.ticket_medio": {
    descricao: "Ticket médio de uma visita para medir faltas evitadas (A6). Padrão R$ 2.500: gasto médio por visita de R$ 2.500–3.000 (levantamento 28/10). Vazio = valor da consulta.",
    schema: z.number().min(0).nullable(),
    padrao: 2500,
  },
  "aplicacao.profissional_id": {
    descricao: "Agenda do MedX da enfermagem, onde o painel programa as sessões de aplicação (P1). Vazio = escolher na tela.",
    schema: z.number().int().nullable(),
    padrao: null,
  },
  "aplicacao.atende_sabado": {
    descricao: "A enfermagem aplica aos sábados? Se não, a programação das sessões pula para o próximo dia útil.",
    schema: z.boolean(),
    padrao: false,
  },
  "agenda.feriados_extra": {
    descricao: "Feriados além dos nacionais, em que a clínica não abre: MM-DD (todo ano) ou AAAA-MM-DD (uma vez). Padrão: São Sebastião (20/01, Rio) e São Jorge (23/04, RJ) — confirmar.",
    schema: z.array(z.string().regex(/^(\d{4}-)?\d{2}-\d{2}$/)).max(60),
    padrao: ["01-20", "04-23"],
  },
  "aplicacao.aviso_fim_restantes": {
    descricao: "Quantas sessões restando para o tratamento entrar no aviso de fim de tratamento (P3).",
    schema: z.number().int().min(0).max(10),
    padrao: 1,
  },
  "aplicacao.janela_dias": {
    descricao: "Quantos dias de faturas do MedX são lidos para achar os tratamentos (P1).",
    schema: z.number().int().min(30).max(365),
    padrao: 180,
  },
  "estoque.baixa_pelo_painel": {
    descricao: "D8: o painel grava no MedX a saída dos insumos de cada sessão aplicada (estoque/saidas). Desligado = a enfermagem baixa no MedX e o painel só confere. Ligar só se a baixa da sessão no MedX não tirar os insumos do estoque (evita baixa dupla).",
    schema: z.boolean(),
    padrao: false,
  },
  "estoque.janela_consumo_dias": {
    descricao: "Quantos dias de leituras do saldo entram no consumo médio por dia (E1).",
    schema: z.number().int().min(7).max(180),
    padrao: 30,
  },
  "estoque.prazo_padrao_dias": {
    descricao: "Prazo de entrega do fornecedor usado quando o item não tem prazo próprio (E1).",
    schema: z.number().int().min(1).max(90),
    padrao: 7,
  },
  "estoque.margem_dias": {
    descricao: "Dias de segurança somados ao prazo de entrega no mínimo sugerido: mínimo = consumo/dia × (prazo + margem) (E1).",
    schema: z.number().int().min(0).max(60),
    padrao: 7,
  },
  "estoque.dias_cobertura_pedido": {
    descricao: "Quantos dias de consumo o pedido sugerido cobre além do mínimo (E2).",
    schema: z.number().int().min(7).max(180),
    padrao: 30,
  },
  "estoque.vencimento_alerta_dias": {
    descricao: "Lotes que vencem dentro desses dias aparecem no alerta de vencimento (E1).",
    schema: z.number().int().min(7).max(365),
    padrao: 60,
  },
  "vaga.lista_espera": {
    descricao: "Vaga liberada é oferecida a quem está na lista de espera (D6).",
    schema: z.boolean(),
    padrao: true,
  },
  "consulta.valor": {
    descricao: "Valor da consulta conjunta (endócrino + nutrição), em reais. Padrão R$ 1.200 (citado na reunião de dores; faixa R$ 1.050–1.200 no levantamento de 28/10). Confirmar com o Dr. João.",
    schema: z.number().min(0).nullable(),
    padrao: 1200,
  },
  "consulta.duracao_minutos": {
    descricao: "Duração padrão da 1ª consulta para busca de horários livres.",
    schema: z.number().int().min(5).max(240),
    padrao: 60,
  },
  "agenda.sugerir_a_partir_dias": {
    descricao: "Horários sugeridos a partir de quantos dias à frente (fluxo T2: cerca de 10 dias).",
    schema: z.number().int().min(0).max(60),
    padrao: 10,
  },
  "ia.ficha.campos": {
    descricao: "Campos da ficha de contexto que a IA pode ver (D5). Prontuário nunca entra.",
    schema: z
      .array(z.enum(Object.keys(CAMPOS_FICHA) as [keyof typeof CAMPOS_FICHA, ...(keyof typeof CAMPOS_FICHA)[]]))
      .refine((v) => !v.some((c) => (CAMPOS_BLOQUEADOS as readonly string[]).includes(c)), "campo bloqueado"),
    padrao: CAMPOS_PADRAO,
  },
  "ia.limite_diario_usd": {
    descricao: "Teto de gasto com a Claude API por dia (US$, somado em ia_chamadas). Ao chegar nele as chamadas param até o dia seguinte e o painel segue sem IA. 0 = IA pausada.",
    schema: z.number().min(0).max(1000),
    padrao: 5,
  },
  "ia.limite_mensal_usd": {
    descricao: "Teto de gasto com a Claude API no mês (US$, somado em ia_chamadas, mês de São Paulo). É o limite da barra de uso da IA. Padrão = custo previsto da Claude API na cotação do projeto (R$ 145/mês no dia Base, dólar a R$ 5,35 = US$ 27,10). Ao chegar nele as chamadas param até o dia 1º do mês seguinte e o painel segue sem IA. 0 = IA pausada.",
    schema: z.number().min(0).max(10000),
    padrao: 27.1,
  },
  "voz.dr_joao": {
    descricao: "Como a clínica fala: tom, acolhimento, o que dizer na 1ª conversa. Aprovado pelo Dr. João (03/12).",
    schema: z.string().max(20_000),
    padrao:
      "Tom acolhedor, direto e próximo, sem formalidade excessiva. Mensagens curtas: paciente lê pouco no WhatsApp. A consulta é conjunta: endocrinologia com o Dr. João e nutrição com a Dra. Renata no mesmo dia. Os exames são pedidos antes da 1ª consulta para o paciente chegar com tudo pronto — é o diferencial da clínica. Para garantir o horário, a reserva é confirmada com o sinal pelo Pix. Dúvida clínica, de exame ou de tratamento não se resolve por mensagem: acolha e convide para a consulta, onde o Dr. João avalia pessoalmente. (Texto provisório montado do levantamento de out–nov: substituir pela versão aprovada pelo Dr. João.)",
  },
  "reabordagem.automatica": {
    descricao: "Coloca em reabordagem, sozinho, quem teve objeção e sumiu e quem deixou o sinal expirar (cada envio ainda passa pela aprovação).",
    schema: z.boolean(),
    padrao: true,
  },
  "reabordagem.dias_silencio": {
    descricao: "Dias sem resposta do paciente, depois da última mensagem da clínica, para entrar na reabordagem automática.",
    schema: z.number().int().min(1).max(30),
    padrao: 1,
  },
  "reabordagem.dias_espera_resposta": {
    descricao: "Depois do último envio da cadência, quantos dias esperar resposta antes de encerrar como \"sem resposta\".",
    schema: z.number().int().min(1).max(60),
    padrao: 5,
  },
  "financeiro.email_caixa": {
    descricao:
      "E-mail da caixa de cobranças que o painel lê a cada 30 min (a IA extrai as contas). Microsoft 365/Outlook ou Gmail — o provedor sai do endereço. Em teste: suporte02@bmsservice.com.br; na produção, o e-mail de cobranças da clínica (D7).",
    schema: z.string().trim().toLowerCase().email().max(200),
    padrao: "suporte02@bmsservice.com.br",
  },
  "financeiro.email_palavras": {
    descricao: "Só os e-mails com alguma destas palavras no assunto ou no início do texto são lidos (os outros nem são gravados). Separe por vírgula.",
    schema: z.array(z.string().trim().min(2).max(40)).min(1).max(30),
    padrao: ["boleto", "fatura", "cobrança", "vencimento", "segunda via", "2ª via", "linha digitável", "nota fiscal", "NF-e", "pagamento", "pix", "conta de"],
  },
  "financeiro.email_dias": {
    descricao: "Quantos dias para trás a leitura da caixa de cobranças olha (e-mails já lidos não são lidos de novo).",
    schema: z.number().int().min(1).max(90),
    padrao: 45,
  },
  "financeiro.medx_subgrupo_id": {
    descricao: "Subgrupo financeiro do MedX usado no lançamento das despesas pagas (C4). Vazio = sem subgrupo.",
    schema: z.number().int().nullable(),
    padrao: null,
  },
  "financeiro.medx_conta_id": {
    descricao: "Conta corrente do MedX usada no lançamento das despesas pagas (C4). Vazio = padrão do MedX.",
    schema: z.number().int().nullable(),
    padrao: null,
  },
  "financeiro.categorias_medx": {
    descricao: "Para cada categoria de despesa, o subgrupo do plano de contas do MedX em que a conta paga é lançada. Categoria sem subgrupo usa o subgrupo padrão. Ajuste na tela Financeiro › Lançamento no MedX.",
    schema: z.partialRecord(z.enum(CHAVES_CATEGORIA as [Categoria, ...Categoria[]]), z.number().int().nullable()),
    padrao: {} as Partial<Record<Categoria, number | null>>,
  },
  "financeiro.saldo_atual": {
    descricao: "Saldo em conta da clínica informado pela equipe (valor e data): ponto de partida da previsão de caixa. Ajuste na tela Financeiro › Previsão de caixa.",
    schema: z.object({ valor: z.number().min(-10_000_000).max(100_000_000), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).nullable(),
    padrao: null as { valor: number; data: string } | null,
  },
  "financeiro.fixas_antecedencia_dias": {
    descricao: "Com quantos dias de antecedência do vencimento a conta fixa do mês (aluguel, energia, salários…) entra em Contas a pagar.",
    schema: z.number().int().min(1).max(31),
    padrao: 10,
  },
  "financeiro.resumo_frequencia": {
    descricao: "Resumo por e-mail para a direção: contas vencidas, que vencem nos próximos dias, esperando aprovação e a previsão de caixa. diario (dias úteis, 7h10), semanal (segunda, 7h10) ou desligado.",
    schema: z.enum(["diario", "semanal", "desligado"]),
    padrao: "diario" as "diario" | "semanal" | "desligado",
  },
  "financeiro.resumo_destinatarios": {
    descricao: "Quem recebe o resumo financeiro por e-mail. Vazio = todos os usuários ativos de direção e administração. Separe por vírgula.",
    schema: z.array(z.string().trim().toLowerCase().email()).max(10),
    padrao: [] as string[],
  },
  "financeiro.payout_limite": {
    descricao: "Valor máximo de um Pix a fornecedor enviado pelo painel (C5). Acima disso, pagar pelo app do Mercado Pago.",
    schema: z.number().min(0).max(1_000_000),
    padrao: 5000,
  },
  "financeiro.lancar_medx_automatico": {
    descricao: "Lançar no MedX assim que a conta (centro clínica) for marcada como paga.",
    schema: z.boolean(),
    padrao: true,
  },
  "atendimento.prazo_resposta_minutos": {
    descricao: "Prazo para responder uma mensagem do paciente; ordena a fila do dia (S1).",
    schema: z.number().int().min(1).max(240),
    padrao: 15,
  },
  "reativacao.base_legal": {
    descricao: "Base legal registrada a cada envio de reativação (D4). Confirmar o texto com o jurídico.",
    schema: z.string().min(10).max(500),
    padrao:
      "Legítimo interesse (LGPD art. 7º, IX): paciente da clínica, contato de retorno ao acompanhamento, com opção de não receber mais em toda mensagem. Texto provisório até a confirmação do jurídico (D4).",
  },
  "reativacao.meses_atras": {
    descricao: "Quantos meses de agenda do MedX são lidos para montar a base sem retorno.",
    schema: z.number().int().min(1).max(36),
    padrao: 12,
  },
  "reativacao.dias_sem_retorno": {
    descricao: "Paciente que consultou há menos que isso não entra na reativação.",
    schema: z.number().int().min(15).max(365),
    padrao: 60,
  },
  "reativacao.carencia_dias": {
    descricao: "Não reativar quem conversou com a clínica no WhatsApp há menos que estes dias.",
    schema: z.number().int().min(0).max(180),
    padrao: 30,
  },
  "reativacao.limite_diario": {
    descricao: "Contatos novos por dia na reativação (limite da Meta: 250 até a verificação, depois 2.000).",
    schema: z.number().int().min(0).max(100_000),
    padrao: 250,
  },
  "reabordagem.cadencia_dias": {
    descricao: "Dias entre os envios da reabordagem (cada envio passa pela aprovação).",
    schema: z.array(z.number().int().min(1).max(90)).min(1).max(6),
    padrao: [2, 5, 15],
  },
} as const;

export type ChaveRegra = keyof typeof DEFINICOES;
export type ValorRegra<K extends ChaveRegra> = z.infer<(typeof DEFINICOES)[K]["schema"]>;

export async function lerRegra<K extends ChaveRegra>(db: Db, chave: K): Promise<ValorRegra<K>> {
  const [r] = await db.select().from(regras).where(eq(regras.chave, chave));
  const def = DEFINICOES[chave];
  if (!r) return def.padrao as ValorRegra<K>;
  const ok = def.schema.safeParse(r.valor);
  return (ok.success ? ok.data : def.padrao) as ValorRegra<K>;
}

export async function listarRegras(db: Db) {
  const salvas = new Map((await db.select().from(regras)).map((r) => [r.chave, r]));
  return (Object.keys(DEFINICOES) as ChaveRegra[]).map((chave) => {
    const s = salvas.get(chave);
    return {
      chave,
      descricao: DEFINICOES[chave].descricao,
      valor: s ? s.valor : DEFINICOES[chave].padrao,
      padrao: DEFINICOES[chave].padrao,
      personalizada: !!s,
      atualizadoEm: s?.atualizadoEm ?? null,
    };
  });
}

export async function gravarRegra(db: Db, chave: string, valor: unknown, usuarioId: string) {
  if (!(chave in DEFINICOES)) throw new Error("Regra desconhecida.");
  const def = DEFINICOES[chave as ChaveRegra];
  const v = def.schema.parse(valor);
  // A coluna não aceita nulo: "vazio" é a ausência da regra, que volta ao padrão (null nas regras que aceitam vazio).
  if (v === null) {
    if (def.padrao !== null) throw new Error("Esta regra não aceita vazio.");
    await db.delete(regras).where(eq(regras.chave, chave));
    return v;
  }
  await db
    .insert(regras)
    .values({ chave, valor: v as object, descricao: def.descricao, atualizadoPor: usuarioId })
    .onConflictDoUpdate({ target: regras.chave, set: { valor: v as object, atualizadoPor: usuarioId, atualizadoEm: new Date() } });
  return v;
}
