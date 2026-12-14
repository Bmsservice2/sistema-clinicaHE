import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

/**
 * B9 · Claude API. Um modelo rápido classifica cada mensagem; o Sonnet rascunha a resposta
 * na voz do Dr. João. Nada sai sem o clique da atendente: aqui só se produz texto.
 * Toda chamada devolve o uso para o registro em ia_chamadas (LGPD: "chamadas à IA registradas").
 */

export const CATEGORIAS = [
  "contato_novo",
  "agendamento",
  "remarcacao",
  "confirmacao",
  "pagamento",
  "objecao",
  "duvida",
  "caso_clinico",
  "opt_out",
  "outro",
] as const;
export const CATEGORIAS_OBJECAO = ["preco", "decisao", "agenda", "distancia", "convenio", "outra"] as const;

export const Classificacao = z.object({
  categoria: z.enum(CATEGORIAS),
  objecao: z.enum(CATEGORIAS_OBJECAO).nullable(),
  urgente: z.boolean(),
  resumo: z.string(),
});
export type Classificacao = z.infer<typeof Classificacao>;

export const Rascunho = z.object({
  texto: z.string(),
  /** Identificadores dos trechos da base usados (regras, objeções). */
  trechos_usados: z.array(z.string()),
  /** Quando a dúvida pede o médico e não há resposta aprovada na base. */
  encaminhar_dr_joao: z.boolean(),
});
export type Rascunho = z.infer<typeof Rascunho>;

export const TIPOS_DOCUMENTO = ["boleto", "nota_fiscal", "fatura", "comprovante", "outro"] as const;

export const ContaExtraida = z.object({
  eh_cobranca: z.boolean(),
  tipo_documento: z.enum(TIPOS_DOCUMENTO),
  numero_documento: z.string().nullable(),
  parcela: z.string().nullable(), // "1/3"
  fornecedor: z.string().nullable(),
  descricao: z.string().nullable(),
  valor: z.number().nullable(),
  vencimento: z.string().nullable(), // yyyy-MM-dd
  linha_digitavel: z.string().nullable(),
  pix_copia_e_cola: z.string().nullable(),
  centro_sugerido: z.enum(["clinica", "socia"]).nullable(),
});
export type ContaExtraida = z.infer<typeof ContaExtraida>;

export interface UsoIa {
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  tokensCacheLidos: number;
  tokensCacheGravados: number;
  custoUsd: number;
  duracaoMs: number;
  stopReason: string | null;
}

// US$ por milhão de tokens: tabela oficial da Anthropic (conferida em 11/12/2026).
// Gravar no cache custa 1,25× a entrada (cache de 5 min); ler do cache tem preço próprio por modelo.
const PRECOS: Record<string, { entrada: number; saida: number; cacheLido: number }> = {
  "claude-sonnet-5-5": { entrada: 2, saida: 10, cacheLido: 0.1 },
  // Haiku 5.5: preço para pedidos de até 100 mil tokens (a classificação manda no máximo 12 mensagens).
  "claude-haiku-5-5": { entrada: 0.1, saida: 0.5, cacheLido: 0.01 },
  "claude-haiku-4-5": { entrada: 1, saida: 5, cacheLido: 0.1 },
  "claude-opus-5-5": { entrada: 4, saida: 20, cacheLido: 0.2 },
  "claude-fable-5-2": { entrada: 8, saida: 40, cacheLido: 0.2 },
};

/** Custo em US$ de uma chamada (pura). Modelo fora da tabela conta pelo preço do Fable 5.2 (o mais caro), para não subestimar. */
export function custoUsd(modelo: string, u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }) {
  const base = PRECOS[modelo] ?? PRECOS["claude-fable-5-2"]!;
  const lidos = u.cache_read_input_tokens ?? 0;
  const gravados = u.cache_creation_input_tokens ?? 0;
  // Haiku 5.5: pedido com mais de 100 mil tokens de entrada (ex.: PDF grande) paga 5× (US$ 0,50 / 2,50).
  const fator = modelo === "claude-haiku-5-5" && u.input_tokens + lidos + gravados > 100_000 ? 5 : 1;
  const p = { entrada: base.entrada * fator, saida: base.saida * fator, cacheLido: base.cacheLido * fator };
  return Number(((u.input_tokens * p.entrada + gravados * p.entrada * 1.25 + lidos * p.cacheLido + u.output_tokens * p.saida) / 1e6).toFixed(6));
}

function uso(modelo: string, u: Anthropic.Messages.Usage | Anthropic.Beta.Messages.BetaUsage, inicio: number, stop: string | null): UsoIa {
  const lidos = u.cache_read_input_tokens ?? 0;
  const gravados = u.cache_creation_input_tokens ?? 0;
  return {
    modelo,
    tokensEntrada: u.input_tokens,
    tokensSaida: u.output_tokens,
    tokensCacheLidos: lidos,
    tokensCacheGravados: gravados,
    custoUsd: custoUsd(modelo, u),
    duracaoMs: Date.now() - inicio,
    stopReason: stop,
  };
}

export class IaRecusou extends Error {
  constructor(public usoIa: UsoIa) {
    super("A IA recusou gerar este texto; a atendente responde manualmente.");
    this.name = "IaRecusou";
  }
}

/** O gasto do dia (ia.limite_diario_usd) ou do mês (ia.limite_mensal_usd) já chegou no limite: a chamada nem sai. */
export class IaSemOrcamento extends Error {
  constructor(
    public gastoUsd: number,
    public limiteUsd: number,
    public periodo: "dia" | "mes" = "dia",
  ) {
    super(
      periodo === "mes"
        ? `Limite mensal da IA atingido (US$ ${gastoUsd.toFixed(2)} de US$ ${limiteUsd.toFixed(2)}). Volta no dia 1º ou a direção aumenta a regra ia.limite_mensal_usd.`
        : `Limite diário da IA atingido (US$ ${gastoUsd.toFixed(2)} de US$ ${limiteUsd.toFixed(2)}). Volta amanhã ou a direção aumenta a regra ia.limite_diario_usd.`,
    );
    this.name = "IaSemOrcamento";
  }
}

export interface Turno {
  quem: "paciente" | "clinica";
  texto: string;
}

const conversaComoTexto = (turnos: Turno[]) =>
  turnos.map((t) => `${t.quem === "paciente" ? "Paciente" : "Clínica"}: ${t.texto}`).join("\n");

export class ClaudeCliente {
  private client: Anthropic;
  constructor(
    apiKey: string,
    private modelos: { classificacao: string; rascunho: string },
    /** Conferência antes de cada chamada paga (limite diário). Lança IaSemOrcamento. */
    private antes: () => Promise<void> = async () => {},
  ) {
    this.client = new Anthropic({ apiKey, maxRetries: 2 });
  }

  async classificar(args: { turnos: Turno[] }): Promise<{ resultado: Classificacao; uso: UsoIa }> {
    await this.antes();
    const inicio = Date.now();
    const r = await this.client.messages.parse({
      model: this.modelos.classificacao,
      // O Haiku 5.5 pensa antes de responder e o pensamento conta em max_tokens: folga para não cortar a resposta.
      max_tokens: 2048,
      system: SISTEMA_CLASSIFICACAO,
      messages: [
        {
          role: "user",
          content: `Conversa (mais recente por último):\n<conversa>\n${conversaComoTexto(args.turnos.slice(-12))}\n</conversa>\nClassifique a ÚLTIMA mensagem do paciente.`,
        },
      ],
      // effort baixo: classificação é tarefa simples; o modelo pensa pouco ou nada e responde mais rápido e barato.
      output_config: { effort: "low", format: zodOutputFormat(Classificacao) },
    });
    const u = uso(this.modelos.classificacao, r.usage, inicio, r.stop_reason);
    if (r.stop_reason === "refusal" || !r.parsed_output) throw new IaRecusou(u);
    return { resultado: r.parsed_output, uso: u };
  }

  /**
   * Rascunho na voz do Dr. João. A base (voz, regras, objeções aprovadas) é estável e vai
   * em cache; a ficha e a conversa mudam a cada chamada e ficam depois do ponto de cache.
   */
  async rascunhar(args: {
    base: string;
    ficha: Record<string, string>;
    turnos: Turno[];
    classificacao?: Classificacao | null;
    instrucao?: string | null;
  }): Promise<{ resultado: Rascunho; uso: UsoIa }> {
    await this.antes();
    const inicio = Date.now();
    const fichaTxt = Object.entries(args.ficha)
      .map(([k, v]) => `- ${k}: ${v}`)
      .join("\n");
    const r = await this.client.beta.messages.parse({
      model: this.modelos.rascunho,
      max_tokens: 2048,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [
        { type: "text", text: SISTEMA_RASCUNHO },
        { type: "text", text: `<base_da_clinica>\n${args.base}\n</base_da_clinica>`, cache_control: { type: "ephemeral" } },
      ],
      messages: [
        {
          role: "user",
          content: [
            `<ficha_do_paciente>\n${fichaTxt || "- (contato sem cadastro no MedX)"}\n</ficha_do_paciente>`,
            args.classificacao ? `<classificacao>${JSON.stringify(args.classificacao)}</classificacao>` : "",
            `<conversa>\n${conversaComoTexto(args.turnos.slice(-20))}\n</conversa>`,
            args.instrucao ? `<instrucao_da_atendente>${args.instrucao}</instrucao_da_atendente>` : "",
            "Escreva a próxima resposta da clínica.",
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
      output_config: { effort: "low", format: betaZodOutputFormat(Rascunho) },
    });
    const u = uso(r.model ?? this.modelos.rascunho, r.usage, inicio, r.stop_reason);
    if (r.stop_reason === "refusal" || !r.parsed_output) throw new IaRecusou(u);
    return { resultado: r.parsed_output, uso: u };
  }

  /**
   * Sugestão de resposta para o banco de objeções (S5). Sem dado de paciente:
   * só a voz e as regras da clínica. O texto ainda passa pela aprovação do Dr. João.
   */
  async sugerirRespostaObjecao(args: { base: string; categoria: string; gatilho: string; atual?: string | null }): Promise<{ texto: string; uso: UsoIa }> {
    await this.antes();
    const inicio = Date.now();
    const r = await this.client.beta.messages.parse({
      model: this.modelos.rascunho,
      max_tokens: 1024,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [
        { type: "text", text: SISTEMA_OBJECAO },
        { type: "text", text: `<base_da_clinica>\n${args.base}\n</base_da_clinica>`, cache_control: { type: "ephemeral" } },
      ],
      messages: [
        {
          role: "user",
          content: [
            `<categoria>${args.categoria}</categoria>`,
            `<o_paciente_diz>${args.gatilho}</o_paciente_diz>`,
            args.atual ? `<resposta_atual>${args.atual}</resposta_atual>\nMelhore a resposta atual mantendo o sentido.` : "Escreva a resposta.",
          ].join("\n"),
        },
      ],
      output_config: { effort: "low", format: betaZodOutputFormat(z.object({ texto: z.string() })) },
    });
    const u = uso(r.model ?? this.modelos.rascunho, r.usage, inicio, r.stop_reason);
    if (r.stop_reason === "refusal" || !r.parsed_output) throw new IaRecusou(u);
    return { texto: r.parsed_output.texto, uso: u };
  }

  /**
   * R2 · Frase personalizada de cada contato do lote de reativação (vai no {{2}} do modelo).
   * Ficha mínima: primeiro nome, mês da última consulta e segmento. Nada de saúde.
   */
  async linhasReativacao(args: {
    base: string;
    contatos: { ref: string; primeiroNome: string; ultimaConsulta: string | null; segmento: "A" | "B" | "C" }[];
  }): Promise<{ linhas: Map<string, string>; uso: UsoIa }> {
    await this.antes();
    const inicio = Date.now();
    const r = await this.client.beta.messages.parse({
      model: this.modelos.rascunho,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [
        { type: "text", text: SISTEMA_REATIVACAO },
        { type: "text", text: `<base_da_clinica>\n${args.base}\n</base_da_clinica>`, cache_control: { type: "ephemeral" } },
      ],
      messages: [{ role: "user", content: `<contatos>\n${JSON.stringify(args.contatos)}\n</contatos>\nEscreva uma frase para cada contato.` }],
      output_config: {
        effort: "low",
        format: betaZodOutputFormat(z.object({ linhas: z.array(z.object({ ref: z.string(), frase: z.string() })) })),
      },
    });
    const u = uso(r.model ?? this.modelos.rascunho, r.usage, inicio, r.stop_reason);
    if (r.stop_reason === "refusal" || !r.parsed_output) throw new IaRecusou(u);
    return { linhas: new Map(r.parsed_output.linhas.map((l) => [l.ref, l.frase.trim()])), uso: u };
  }

  /**
   * C1 · Extrai os dados de uma conta (boleto, fatura, nota) do e-mail e dos anexos.
   * Modelo rápido; a linha digitável é conferida depois pelo servidor.
   */
  async extrairConta(args: {
    assunto: string;
    remetente: string;
    texto: string;
    anexos: { nome: string; tipo: string; base64: string }[];
  }): Promise<{ resultado: ContaExtraida; uso: UsoIa }> {
    await this.antes();
    const inicio = Date.now();
    const blocos: Anthropic.Messages.ContentBlockParam[] = [];
    for (const a of args.anexos) {
      if (a.tipo === "application/pdf") blocos.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: a.base64 }, title: a.nome });
      else if (/^image\/(png|jpe?g)$/.test(a.tipo))
        blocos.push({ type: "image", source: { type: "base64", media_type: a.tipo === "image/png" ? "image/png" : "image/jpeg", data: a.base64 } });
    }
    blocos.push({
      type: "text",
      text: `<email>\nDe: ${args.remetente}\nAssunto: ${args.assunto}\n\n${args.texto.slice(0, 12_000)}\n</email>\nExtraia os dados da conta a pagar.`,
    });
    const r = await this.client.messages.parse({
      model: this.modelos.classificacao,
      // Folga para o pensamento do Haiku 5.5; esforço médio (o padrão do modelo): ler boleto e nota pede atenção aos números.
      max_tokens: 4096,
      system: SISTEMA_CONTA,
      messages: [{ role: "user", content: blocos }],
      output_config: { effort: "medium", format: zodOutputFormat(ContaExtraida) },
    });
    const u = uso(this.modelos.classificacao, r.usage, inicio, r.stop_reason);
    if (r.stop_reason === "refusal" || !r.parsed_output) throw new IaRecusou(u);
    return { resultado: r.parsed_output, uso: u };
  }

  /**
   * Saúde do conector sem gastar tokens: a chave vale e os dois modelos existem.
   * Não confere saldo — crédito zerado só aparece na 1ª chamada (erro 400 registrado em ia_chamadas).
   */
  async saude() {
    const [r, c] = await Promise.all([this.client.models.retrieve(this.modelos.rascunho), this.client.models.retrieve(this.modelos.classificacao)]);
    return { rascunho: r.id, classificacao: c.id };
  }

  /** Conta os tokens de entrada (gratuito) — usado no teste de instalação para estimar custo. */
  async contarTokens(texto: string) {
    const r = await this.client.messages.countTokens({ model: this.modelos.rascunho, messages: [{ role: "user", content: texto }] });
    return r.input_tokens;
  }
}

const SISTEMA_CLASSIFICACAO = `Você classifica mensagens de WhatsApp recebidas pela Clínica HE Performance (consulta conjunta de endocrinologia e nutrição com o Dr. João, no Rio de Janeiro).

Categorias:
- contato_novo: primeira mensagem de alguém que ainda não é paciente (pede informação, valor, indicação).
- agendamento: quer marcar consulta ou aceitou horário.
- remarcacao: quer trocar ou cancelar horário marcado.
- confirmacao: confirma presença ou responde a lembrete.
- pagamento: fala de Pix, sinal, comprovante, valor pago.
- objecao: hesita ou resiste (preço, "vou pensar", agenda, distância, convênio). Preencha "objecao".
- duvida: pergunta administrativa ou geral que a recepção responde.
- caso_clinico: sintoma, efeito colateral, dose, resultado de exame, qualquer coisa que exige o médico.
- opt_out: pede para não receber mais mensagens.
- outro: agradecimento, figurinha, conversa sem pedido.

"urgente" = sinal de mal-estar ou efeito adverso que precisa de atenção no mesmo dia.
"resumo" = uma frase curta, sem dados pessoais.`;

const SISTEMA_RASCUNHO = `Você escreve rascunhos de resposta de WhatsApp para a recepção da Clínica HE Performance, na voz do Dr. João. Uma atendente revisa e envia; você nunca fala diretamente com o paciente.

Regras:
- Use somente o que está na base da clínica e na ficha. Se a resposta não estiver na base, escreva uma resposta curta e acolhedora dizendo que a equipe vai confirmar, sem inventar valores, horários ou condutas.
- Nunca dê orientação clínica, dose, diagnóstico ou interpretação de exame. Se o paciente pedir algo clínico, marque encaminhar_dr_joao = true e escreva só um acolhimento dizendo que o Dr. João vai responder.
- Mensagens curtas, naturais de WhatsApp, em português do Brasil, tratando o paciente pelo primeiro nome quando houver.
- Em objeções, adapte a resposta aprovada da base para a conversa, sem mudar o sentido nem prometer o que não está nela.
- Em trechos_usados, liste os identificadores entre colchetes dos trechos da base que você usou (ex.: "regra:sinal", "objecao:3").`;

const SISTEMA_OBJECAO = `Você escreve respostas-padrão de WhatsApp para objeções comuns de pacientes da Clínica HE Performance, na voz do Dr. João. A resposta entra num banco revisado e aprovado pelo Dr. João e depois é adaptada a cada conversa.

Regras:
- Curta (2 a 4 frases), acolhedora, sem pressão e sem prometer resultado.
- Use só fatos que estão na base da clínica. Não invente valores, descontos, prazos ou condições.
- Nunca inclua conteúdo clínico: dose, medicação, diagnóstico, efeito colateral ou interpretação de exame.
- Termine com um próximo passo simples (ex.: oferecer segurar um horário).
- Não use o nome do paciente (a resposta é um modelo).`;

const SISTEMA_REATIVACAO = `Você escreve, na voz do Dr. João (Clínica HE Performance), UMA frase curta de reaproximação para cada paciente de uma lista de reativação. A frase entra no meio de um modelo de WhatsApp já aprovado ("Oi, {nome}! <sua frase> O Dr. João abriu horários…"), então:
- 1 frase, até 120 caracteres, sem saudação, sem nome, sem pergunta final e sem emoji.
- Segmento A (consultou há poucos meses): lembre com leveza o tempo desde a última consulta (use o mês, se houver).
- Segmento B (consultou há mais tempo): tom de "faz tempo, como você está?".
- Segmento C (agendou e não conseguiu vir): acolha sem cobrar, sem citar falta.
- Nunca fale de saúde, sintomas, tratamento, peso, resultado, remédio ou exame. Nunca prometa preço, desconto ou condição.
Devolva o mesmo "ref" recebido em cada item.`;

const SISTEMA_CONTA = `Você lê e-mails da caixa de cobranças da Clínica HE Performance e extrai a conta a pagar.
- eh_cobranca = true só para boleto, fatura, nota com valor a pagar ou aviso de vencimento de algo que a clínica (ou a sócia, Dra. Renata) paga. Newsletter, propaganda, comprovante de algo já pago, nota de venda da própria clínica = false.
- tipo_documento: "boleto", "nota_fiscal" (NF/NF-e/nota de serviço), "fatura" (telefone, energia, cartão, aluguel…), "comprovante" (pagamento já feito, recibo — nunca é cobrança) ou "outro".
- numero_documento: número da nota fiscal ou do documento/fatura, se houver (só os números e letras do número, sem "NF" nem "nº").
- parcela: quando a conta é uma parcela, no formato "1/3" (ex.: "parcela 2 de 3" → "2/3"); senão null.
- fornecedor: nome curto de quem cobra (ex.: "Light", "Distribuidora X", "Aluguel – Imobiliária Y").
- valor em reais (número com ponto decimal). vencimento em yyyy-MM-dd.
- linha_digitavel: copie exatamente os números da linha digitável do boleto, se houver (47 ou 48 dígitos).
- pix_copia_e_cola: o código Pix "copia e cola" (começa com 000201), se houver.
- centro_sugerido: "socia" quando a conta for claramente pessoal da Dra. Renata (cartão pessoal, condomínio da casa, escola…); "clinica" para despesas da clínica; null se não der para saber.
Use null quando não houver a informação. Não invente.`;
