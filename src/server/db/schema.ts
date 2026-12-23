/**
 * B2 · Modelo de dados único do painel.
 *
 * O MedX continua sendo o sistema oficial (paciente, agenda, finanças, estoque).
 * Aqui ficam: o espelho do que o painel lê do MedX, o que só existe no painel
 * (conversas, rascunhos, objeções, consentimento, cobranças Pix) e o rastro
 * de tudo (auditoria, chamadas à IA, operações gravadas no MedX, webhooks).
 */
import { sql } from "drizzle-orm";
import {
  bigserial,
  serial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const agora = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const ts = () => timestamp({ withTimezone: true });
const id = () => uuid().primaryKey().default(sql`gen_random_uuid()`);

// ───────────────────────── Acesso (B3) ─────────────────────────

export const perfilEnum = pgEnum("perfil", ["admin", "direcao", "recepcao", "comercial", "enfermagem"]);

export const usuarios = pgTable("usuarios", {
  id: id(),
  nome: text().notNull(),
  email: text().notNull().unique(),
  senhaHash: text().notNull(),
  perfil: perfilEnum().notNull(),
  /** Dr. João: recebe na fila "clínico" os casos encaminhados pela IA. */
  recebeCasosClinicos: boolean().notNull().default(false),
  totpSegredoCifrado: text(),
  totpAtivo: boolean().notNull().default(false),
  /** 2FA desativado nesta conta pelo administrador: o acesso pede só e-mail e senha, mesmo com o 2FA ligado. */
  dispensa2fa: boolean().notNull().default(false),
  /** Último código 2FA aceito e quando: o mesmo código não entra duas vezes (repetição). */
  totpUltimoCodigo: text(),
  totpUltimoEm: ts(),
  ativo: boolean().notNull().default(true),
  trocarSenha: boolean().notNull().default(true),
  tentativasFalhas: integer().notNull().default(0),
  bloqueadoAte: ts(),
  ultimoAcesso: ts(),
  /** Foto do perfil (data URL JPEG/PNG/WebP, já reduzida no navegador). */
  foto: text(),
  /** Senha atual cifrada (AES-GCM com chave derivada do APP_SECRET): só o administrador BMS consegue ver. */
  senhaCifrada: text(),
  /** Última novidade do sistema que esta conta já viu (cada conta tem a sua). */
  novidadeVista: text(),
  criadoEm: agora(),
  atualizadoEm: agora(),
});

export const sessoes = pgTable(
  "sessoes",
  {
    id: id(),
    tokenHash: text().notNull().unique(),
    usuarioId: uuid().notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    /** false até o 2º fator ser conferido nesta sessão. */
    mfaOk: boolean().notNull().default(false),
    ip: text(),
    agente: text(),
    criadaEm: agora(),
    vistaEm: agora(),
    expiraEm: ts().notNull(),
  },
  (t) => [index().on(t.usuarioId)],
);

/** Navegador em que a pessoa marcou "lembrar": dispensa o código do 2FA até expirar (30 dias). */
export const dispositivosConfiaveis = pgTable(
  "dispositivos_confiaveis",
  {
    id: id(),
    tokenHash: text().notNull().unique(),
    usuarioId: uuid().notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    agente: text(),
    criadoEm: agora(),
    expiraEm: ts().notNull(),
  },
  (t) => [index().on(t.usuarioId)],
);

// ───────────────────────── Auditoria e fila (B4) ─────────────────────────

export const auditoria = pgTable(
  "auditoria",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    em: agora(),
    /** usuario | sistema | ia | webhook */
    atorTipo: text().notNull(),
    /**
     * Sem chave estrangeira de propósito: a auditoria não aceita UPDATE nem DELETE (gatilho no banco),
     * então excluir um usuário não pode mexer aqui. O nome e o perfil ficam gravados no momento da ação.
     */
    usuarioId: uuid(),
    usuarioNome: text(),
    usuarioPerfil: text(),
    acao: text().notNull(),
    entidade: text(),
    entidadeId: text(),
    dados: jsonb(),
    ip: text(),
  },
  (t) => [index().on(t.em), index().on(t.entidade, t.entidadeId), index().on(t.usuarioId)],
);

/** Exceções: job que esgotou as tentativas ou caso que "para e chama alguém" (S12). */
export const excecoes = pgTable(
  "excecoes",
  {
    id: id(),
    origem: text().notNull(),
    titulo: text().notNull(),
    detalhe: text(),
    fila: text(),
    dadosJob: jsonb(),
    tentativas: integer().notNull().default(0),
    status: text().notNull().default("aberta"), // aberta | reprocessando | resolvida | ignorada
    criadaEm: agora(),
    resolvidaEm: ts(),
    resolvidaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  },
  (t) => [index().on(t.status, t.criadaEm)],
);

/** Webhook grava e responde: tudo que chega da Meta e do Mercado Pago fica aqui antes de processar. */
export const webhookEventos = pgTable(
  "webhook_eventos",
  {
    id: id(),
    origem: text().notNull(), // meta | mercadopago
    externoId: text(),
    assinaturaOk: boolean().notNull(),
    payload: jsonb().notNull(),
    recebidoEm: agora(),
    processadoEm: ts(),
    erro: text(),
  },
  (t) => [uniqueIndex().on(t.origem, t.externoId), index().on(t.recebidoEm)],
);

export const integracoesStatus = pgTable("integracoes_status", {
  conector: text().primaryKey(), // medx | whatsapp | claude | mercadopago | email | backup
  ok: boolean(),
  ultimoOkEm: ts(),
  ultimoErroEm: ts(),
  ultimoErro: text(),
  detalhes: jsonb(),
  atualizadoEm: agora(),
});

export const sincronizacoes = pgTable("sincronizacoes", {
  chave: text().primaryKey(), // ex.: medx.agenda, medx.contatos
  valor: jsonb(),
  executadaEm: ts(),
  ok: boolean(),
  resumo: text(),
});

// ───────────────────────── Base de regras (B10) ─────────────────────────

/** Regras de negócio editáveis: sinal, lembrete, ficha da IA, voz do Dr. João… */
export const regras = pgTable("regras", {
  chave: text().primaryKey(),
  valor: jsonb().notNull(),
  descricao: text(),
  atualizadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  atualizadoEm: agora(),
});

/** Módulos ligados ou desligados pelo admin BMS (sem linha = ligado). */
export const modulos = pgTable("modulos", {
  chave: text().primaryKey(),
  ativo: boolean().notNull(),
  atualizadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  atualizadoEm: agora(),
});

// ───────────────────────── Espelho do MedX (B6) ─────────────────────────

export const pacientes = pgTable(
  "pacientes",
  {
    id: id(),
    /** IDs do MedX podem ser negativos: preservar. */
    medxId: integer().unique(),
    nome: text().notNull(),
    nomeSocial: text(),
    numeroFicha: integer(),
    telefones: text().array().notNull().default(sql`'{}'::text[]`),
    email: text(),
    nascimento: date(),
    ultimaConsultaEm: ts(),
    proximaConsultaEm: ts(),
    origem: text(), // medx | whatsapp
    indicadoPor: text(),
    /** LGPD: anonimizado a pedido do titular — a carga de contatos não traz de volta. */
    anonimizadoEm: ts(),
    sincronizadoEm: ts(),
    criadoEm: agora(),
    atualizadoEm: agora(),
  },
  (t) => [index("pacientes_telefones_gin").using("gin", t.telefones)],
);

/** Base legal e opt-out ficam no painel (o "mala direta" do MedX não serve como fonte, D4). */
export const consentimentos = pgTable(
  "consentimentos",
  {
    id: id(),
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "cascade" }),
    telefone: text().notNull(),
    finalidade: text().notNull(), // atendimento | reativacao | lembretes | marketing
    situacao: text().notNull(), // permitido | opt_out
    baseLegal: text(), // ex.: legitimo_interesse, consentimento, execucao_contrato
    origem: text().notNull(), // mensagem do paciente, recepção, importação…
    registradoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    em: agora(),
  },
  (t) => [index().on(t.telefone, t.finalidade, t.em)],
);

export const agendamentos = pgTable(
  "agendamentos",
  {
    medxId: integer().primaryKey(),
    pacienteMedxId: integer(),
    pacienteNome: text(),
    profissionalId: integer(),
    profissional: text(),
    setorId: integer(),
    tipoId: integer(),
    tipoNome: text(),
    procedimentoId: integer(),
    inicio: ts().notNull(),
    fim: ts().notNull(),
    status: integer().notNull(),
    statusNome: text(),
    confirmacao: text(),
    descricao: text(),
    versao: text(),
    atualizadoEmMedx: ts(),
    sincronizadoEm: agora(),
  },
  (t) => [index().on(t.inicio), index().on(t.pacienteMedxId)],
);

/** Toda escrita no MedX: prévia, execução e quem pediu/aprovou. */
export const medxOperacoes = pgTable(
  "medx_operacoes",
  {
    id: id(),
    area: text().notNull(), // agenda/operacoes, agenda/cadastros, contatos/operacoes, financas/operacoes, estoque/saidas
    acao: text(),
    pedido: jsonb().notNull(),
    operationId: text(),
    previa: jsonb(),
    expiraEm: ts(),
    status: text().notNull(), // previa | executando | executada | falhou | bloqueada | expirada
    resultado: jsonb(),
    erro: text(),
    solicitadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    motivo: text(),
    criadaEm: agora(),
    executadaEm: ts(),
  },
  (t) => [index().on(t.criadaEm), index().on(t.status)],
);

// ───────────────────────── Atendimento (S2, S5, S6) ─────────────────────────

export const filaEnum = pgEnum("fila_conversa", ["recepcao", "comercial", "clinico"]);

export const conversas = pgTable(
  "conversas",
  {
    id: id(),
    telefone: text().notNull().unique(),
    nomeWhatsapp: text(),
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "set null" }),
    fila: filaEnum().notNull().default("recepcao"),
    status: text().notNull().default("aberta"), // aberta | aguardando_paciente | encerrada
    classificacao: text(),
    /** { objecao, urgente, resumo } da última classificação. */
    classificacaoDetalhe: jsonb(),
    classificadaEm: ts(),
    ultimaEntradaEm: ts(),
    ultimaMensagemEm: ts(),
    /** Fim da janela de 24 h da Meta: depois disso só sai template. */
    janelaAte: ts(),
    naoLidas: integer().notNull().default(0),
    atribuidaA: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    optOut: boolean().notNull().default(false),
    // A1 · primeiro contato: de onde veio (anúncio, Instagram, indicação…) desde a 1ª mensagem.
    /** anuncio · instagram · google · site · indicacao · paciente_da_casa · reativacao · outro */
    origem: text(),
    /** { como: "referral" | "texto" | "atendente", anuncio?, titulo?, indicadoPor?, trecho? } */
    origemDetalhe: jsonb(),
    primeiroContatoEm: ts(),
    criadaEm: agora(),
  },
  (t) => [index().on(t.fila, t.status, t.ultimaMensagemEm), index().on(t.primeiroContatoEm)],
);

export const mensagens = pgTable(
  "mensagens",
  {
    id: id(),
    conversaId: uuid().notNull().references(() => conversas.id, { onDelete: "cascade" }),
    direcao: text().notNull(), // entrada | saida
    waMessageId: text().unique(),
    tipo: text().notNull(), // text | template | image | audio | document | interactive…
    texto: text(),
    payload: jsonb(),
    status: text(), // recebida | enviando | enviada | entregue | lida | falhou | bloqueada
    erro: text(),
    enviadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    rascunhoId: uuid(),
    em: agora(),
  },
  (t) => [index().on(t.conversaId, t.em)],
);

/** Rascunho da IA: o texto da IA e o texto final ficam guardados (T1). */
export const rascunhos = pgTable(
  "rascunhos",
  {
    id: id(),
    conversaId: uuid().notNull().references(() => conversas.id, { onDelete: "cascade" }),
    mensagemOrigemId: uuid().references(() => mensagens.id, { onDelete: "set null" }),
    modelo: text().notNull(),
    textoIa: text().notNull(),
    textoFinal: text(),
    instrucao: text(),
    baseUsada: jsonb(),
    status: text().notNull().default("pendente"), // pendente | aprovado | editado | descartado | substituido
    decididoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    decididoEm: ts(),
    criadoEm: agora(),
  },
  (t) => [index().on(t.conversaId, t.criadoEm)],
);

export const iaChamadas = pgTable(
  "ia_chamadas",
  {
    id: id(),
    finalidade: text().notNull(), // classificar | rascunhar | extrair_conta | lote_reativacao
    modelo: text().notNull(),
    conversaId: uuid().references(() => conversas.id, { onDelete: "set null" }),
    tokensEntrada: integer(),
    tokensSaida: integer(),
    tokensCacheLidos: integer(),
    tokensCacheGravados: integer(),
    custoUsd: numeric({ precision: 12, scale: 6 }),
    duracaoMs: integer(),
    stopReason: text(),
    /** Campos da ficha enviados (nomes, não valores). */
    camposFicha: text().array(),
    erro: text(),
    em: agora(),
  },
  (t) => [index().on(t.em)],
);

/**
 * Banco de quebra de objeções (S5). `resposta` é o texto aprovado pelo Dr. João, o único
 * que a IA usa; `proposta` é a versão nova esperando aprovação (não tira a atual do ar).
 */
export const objecoes = pgTable("objecoes", {
  id: id(),
  /** Número fixo (#1, #2…) citado pelos rascunhos em "objecao:N". */
  numero: serial().notNull().unique(),
  categoria: text().notNull(), // preco | decisao | agenda | distancia | convenio | outra
  gatilho: text().notNull(), // como o paciente costuma dizer
  resposta: text(),
  proposta: text(),
  versao: integer().notNull().default(0),
  status: text().notNull().default("curadoria"), // curadoria | aguarda_aprovacao | aprovada | arquivada
  regra: text(), // ex.: "sem conteúdo clínico"
  origem: text(), // equipe | conversa | ia
  motivoDevolucao: text(),
  aprovadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  aprovadaEm: ts(),
  enviadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  enviadaEm: ts(),
  /** Sem uso: usos e fechamentos são calculados dos rascunhos e cobranças. */
  usos: integer().notNull().default(0),
  fechamentos: integer().notNull().default(0),
  criadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  criadaEm: agora(),
  atualizadaEm: agora(),
});

export const objecaoVersoes = pgTable("objecao_versoes", {
  id: id(),
  objecaoId: uuid().notNull().references(() => objecoes.id, { onDelete: "cascade" }),
  versao: integer().notNull(),
  resposta: text().notNull(),
  autorId: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  aprovadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  em: agora(),
});

/** Cada objeção que a IA detecta nas conversas: alimenta a curadoria. */
export const objecaoOcorrencias = pgTable(
  "objecao_ocorrencias",
  {
    id: id(),
    conversaId: uuid().references(() => conversas.id, { onDelete: "cascade" }),
    mensagemId: uuid().references(() => mensagens.id, { onDelete: "set null" }).unique(),
    categoria: text().notNull(),
    texto: text().notNull(),
    objecaoId: uuid().references(() => objecoes.id, { onDelete: "set null" }),
    situacao: text().notNull().default("nova"), // nova | vinculada | virou_objecao | ignorada
    em: agora(),
  },
  (t) => [index().on(t.situacao, t.categoria)],
);

/**
 * Reabordagem (S6): quem não fechou entra numa cadência; cada envio passa pela
 * aprovação da atendente. Status: ativa (esperando a data) · aguarda_aprovacao (envio do
 * passo pronto) · respondeu (paciente voltou a falar) · voltou (pagou o sinal ou agendou)
 * · encerrada · opt_out.
 */
export const reabordagens = pgTable(
  "reabordagens",
  {
    id: id(),
    conversaId: uuid().references(() => conversas.id, { onDelete: "cascade" }),
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "set null" }),
    origem: text().notNull(), // primeira_consulta | protocolo | sinal_expirado
    objecaoId: uuid().references(() => objecoes.id, { onDelete: "set null" }),
    objecaoCategoria: text(),
    /** Resposta do banco usada na conversa (número #N da objeção). */
    respostaNumero: integer(),
    cobrancaId: uuid(),
    passo: integer().notNull().default(0),
    totalPassos: integer().notNull().default(3),
    /** Dias entre envios, fixados na criação (regra reabordagem.cadencia_dias). */
    cadenciaDias: integer().array(),
    proximoEnvioEm: ts(),
    ultimoEnvioEm: ts(),
    status: text().notNull().default("ativa"),
    encerradaMotivo: text(),
    automatica: boolean().notNull().default(false),
    criadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    criadaEm: agora(),
    atualizadaEm: agora(),
  },
  (t) => [index().on(t.status, t.proximoEnvioEm), index().on(t.conversaId)],
);

export const reabordagemEnvios = pgTable(
  "reabordagem_envios",
  {
    id: id(),
    reabordagemId: uuid().notNull().references(() => reabordagens.id, { onDelete: "cascade" }),
    passo: integer().notNull(),
    situacao: text().notNull(), // enviado | pulado
    mensagemId: uuid().references(() => mensagens.id, { onDelete: "set null" }),
    template: text(),
    texto: text(),
    decididoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    em: agora(),
  },
  (t) => [index().on(t.reabordagemId)],
);

export const templatesWhatsapp = pgTable("templates_whatsapp", {
  nome: text().primaryKey(),
  idioma: text().notNull().default("pt_BR"),
  categoria: text().notNull(), // marketing | utility | authentication
  corpo: text().notNull(),
  statusMeta: text(), // APPROVED | PENDING | REJECTED
  aprovadoDrJoao: boolean().notNull().default(false),
  /** Onde o modelo é usado: reabordagem | lembrete | reativacao | outro. */
  uso: text().notNull().default("reabordagem"),
  aprovadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  atualizadoEm: agora(),
});

// ───────────────────────── Pagamentos (B8) ─────────────────────────

export const cobrancas = pgTable(
  "cobrancas",
  {
    id: id(),
    finalidade: text().notNull(), // sinal_consulta | sinal_retorno | outro
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "set null" }),
    conversaId: uuid().references(() => conversas.id, { onDelete: "set null" }),
    agendamentoMedxId: integer(),
    valor: numeric({ precision: 12, scale: 2 }).notNull(),
    mpOrderId: text().unique(),
    status: text().notNull().default("criada"), // criada | aguardando | paga | expirada | cancelada | falhou
    pixCopiaECola: text(),
    expiraEm: ts(),
    pagaEm: ts(),
    payload: jsonb(),
    criadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    criadaEm: agora(),
    // A2 · pré-reserva no MedX ligada ao sinal
    pacienteMedxId: integer(),
    pacienteNome: text(),
    agendaInicio: ts(),
    profissionalId: integer(),
    profissionalNome: text(),
    /** pre_reserva · confirmada · cancelada · bloqueada · falhou */
    medxSituacao: text(),
    medxErro: text(),
    confirmadaEm: ts(),
    canceladaEm: ts(),
    conferidaEm: ts(),
  },
  (t) => [index().on(t.status, t.expiraEm)],
);

// ───────────────────────── Lembretes e confirmação (A3) ─────────────────────────

/**
 * Lote diário de lembretes (T5): cada consulta de D+N sem confirmação recebe o modelo de
 * lembrete; paciente da casa sem sinal pago recebe também o Pix do sinal. Situação:
 * no_lote · retirado · enviado · confirmou · remarcar · pagou · sem_resposta · bloqueado · opt_out · sem_telefone
 */
export const lembretes = pgTable(
  "lembretes",
  {
    id: id(),
    agendamentoMedxId: integer().notNull().unique(),
    dia: date().notNull(), // dia da consulta
    pacienteMedxId: integer(),
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "set null" }),
    nome: text().notNull(),
    telefone: text(),
    inicio: ts().notNull(),
    profissional: text(),
    tipoNome: text(),
    /** primeira (1ª consulta) · casa (paciente que já veio) */
    perfil: text().notNull(),
    comSinal: boolean().notNull().default(false),
    valorSinal: numeric({ precision: 12, scale: 2 }),
    cobrancaId: uuid(),
    template: text(),
    parametros: text().array(),
    situacao: text().notNull().default("no_lote"),
    motivo: text(),
    conversaId: uuid().references(() => conversas.id, { onDelete: "set null" }),
    mensagemId: uuid().references(() => mensagens.id, { onDelete: "set null" }),
    enviadoEm: ts(),
    respondeuEm: ts(),
    resposta: text(),
    /** confirmada · bloqueada · falhou (gravação "confirmado" no MedX) */
    medxSituacao: text(),
    medxErro: text(),
    aprovadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    criadoEm: agora(),
    atualizadoEm: agora(),
  },
  (t) => [index().on(t.dia, t.situacao), index().on(t.conversaId)],
);

// ───────────────────────── Remarcação, vaga e lista de espera (A4) ─────────────────────────

/** Quem quer um horário (ou um horário mais cedo). aguardando · oferecida · aceitou · marcada · encerrada */
export const listaEspera = pgTable(
  "lista_espera",
  {
    id: id(),
    pacienteMedxId: integer(),
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "set null" }),
    conversaId: uuid().references(() => conversas.id, { onDelete: "set null" }),
    nome: text().notNull(),
    telefone: text(),
    profissionalId: integer(),
    profissionalNome: text(),
    preferencia: text(),
    /** Já tem consulta marcada e quer antecipar: a vaga vira remarcação desse agendamento. */
    agendamentoAtualMedxId: integer(),
    situacao: text().notNull().default("aguardando"),
    vagaId: uuid(),
    motivo: text(),
    criadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    criadoEm: agora(),
    atualizadoEm: agora(),
  },
  (t) => [index().on(t.situacao, t.criadoEm)],
);

/** Horário que voltou para a agenda (desmarcado, remarcado, sinal vencido). aberta · oferecida · preenchida · expirada · descartada */
export const vagas = pgTable(
  "vagas",
  {
    id: id(),
    /** Agendamento que liberou o horário (o mesmo id pode liberar mais de um horário se for remarcado de novo). */
    agendamentoMedxId: integer().notNull(),
    inicio: ts().notNull(),
    fim: ts().notNull(),
    profissionalId: integer(),
    profissional: text(),
    origem: text().notNull(), // desmarcado · remarcado
    situacao: text().notNull().default("aberta"),
    esperaId: uuid(),
    novoAgendamentoMedxId: integer(),
    preenchidaEm: ts(),
    criadaEm: agora(),
    atualizadaEm: agora(),
  },
  (t) => [uniqueIndex().on(t.agendamentoMedxId, t.inicio), index().on(t.situacao, t.inicio)],
);

// ───────────────────────── Lembrete de retorno (A5) ─────────────────────────

/** Paciente da casa com retorno vencendo no ciclo. devido · enviado · respondeu · agendou · adiado · retirado · opt_out · sem_telefone */
export const retornos = pgTable(
  "retornos",
  {
    id: id(),
    pacienteMedxId: integer().notNull(),
    /** Última consulta que gerou este retorno (um registro por ciclo). */
    ultimaConsultaEm: ts().notNull(),
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "set null" }),
    nome: text().notNull(),
    telefone: text(),
    devidoEm: date().notNull(),
    situacao: text().notNull().default("devido"),
    motivo: text(),
    adiadoAte: date(),
    conversaId: uuid().references(() => conversas.id, { onDelete: "set null" }),
    mensagemId: uuid().references(() => mensagens.id, { onDelete: "set null" }),
    enviadoEm: ts(),
    respondeuEm: ts(),
    agendouEm: ts(),
    criadoEm: agora(),
    atualizadoEm: agora(),
  },
  (t) => [uniqueIndex().on(t.pacienteMedxId, t.ultimaConsultaEm), index().on(t.situacao, t.devidoEm)],
);

// ───────────────────────── Pós-venda de protocolo (P4) ─────────────────────────

/**
 * Orçamento registrado pela recepção no MedX na saída da consulta (= "indicado") e o que
 * virou fatura (= "fechado"). Quem não fecha entra na sequência (reabordagem "protocolo").
 * Situação: indicado · sequencia · fechado · perdido · sem_contato
 */
export const posvenda = pgTable(
  "posvenda",
  {
    id: id(),
    orcamentoMedxId: integer().notNull().unique(),
    data: ts().notNull(),
    pacienteMedxId: integer(),
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "set null" }),
    pacienteNome: text(),
    profissional: text(),
    valor: numeric({ precision: 12, scale: 2 }).notNull(),
    /** [{ procedimento, quantidade, valorTotal, sessoes }] */
    itens: jsonb(),
    statusMedx: text(),
    situacao: text().notNull().default("indicado"),
    faturaMedxId: integer(),
    valorFechado: numeric({ precision: 12, scale: 2 }),
    fechadoEm: ts(),
    reabordagemId: uuid(),
    motivo: text(),
    lidoEm: agora(),
    atualizadoEm: agora(),
  },
  (t) => [index().on(t.situacao, t.data), index().on(t.pacienteMedxId)],
);

// ───────────────────────── Estoque (E1 · T7a) ─────────────────────────

/** Espelho dos itens do estoque do MedX + o que só o painel sabe (prazo de entrega, mínimo ajustado). */
export const estoqueItens = pgTable("estoque_itens", {
  itemId: integer().primaryKey(),
  nome: text().notNull(),
  apresentacao: text(),
  marca: text(),
  minimoMedx: numeric({ precision: 14, scale: 3 }),
  saldo: numeric({ precision: 14, scale: 3 }).notNull(),
  abaixoDoMinimo: boolean().notNull().default(false),
  proximoVencimento: date(),
  oculto: boolean().notNull().default(false),
  saldos: jsonb(), // por unidade
  /** Prazo de entrega deste item, em dias (Dra. Renata, 09/12). Vazio = prazo do fornecedor → regra estoque.prazo_padrao_dias (prazoDoItem). */
  prazoEntregaDias: integer(),
  observacao: text(),
  // E2 · compra
  fornecedorId: uuid(),
  /** Para onde o pedido sugerido vai quando o principal está bloqueado ou inativo (nunca igual ao principal). */
  fornecedorAlternativoId: uuid(),
  /** Controlado (Portaria 344): pedido só é aprovado com a receita/notificação anexada. */
  controlado: boolean().notNull().default(false),
  custoUnitario: numeric({ precision: 12, scale: 2 }),
  /** "Deixar de acompanhar" (16/12): o item some do painel, mas a leitura completa continua guardando o saldo. */
  deixadoEm: ts(),
  lidoEm: ts(),
  atualizadoEm: agora(),
});

// ───────────────────────── Aplicação (P1–P3 · T6) ─────────────────────────

/** Procedimentos que são protocolo de aplicação: intervalo entre sessões (Dr. João, 10/12). */
export const protocolos = pgTable("protocolos", {
  procedimentoId: integer().primaryKey(),
  nome: text().notNull(),
  sessoesPadrao: integer(),
  intervaloDias: integer().notNull(),
  duracaoMinutos: integer().notNull().default(30),
  /** Tipos da agenda do MedX que são sessão deste protocolo (o MedX hoje não liga o procedimento ao agendamento). */
  tiposAgenda: text().array().notNull().default(sql`'{}'::text[]`),
  ativo: boolean().notNull().default(true),
  atualizadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  atualizadoEm: agora(),
});

/**
 * Tratamento = item de fatura do MedX de um protocolo (sessões vendidas × realizadas). A baixa
 * de cada sessão é feita pela enfermagem no Controle de Sessões do MedX; o painel lê.
 * em_andamento · concluido
 */
export const tratamentos = pgTable(
  "tratamentos",
  {
    id: id(),
    faturaMedxId: integer().notNull(),
    faturaItemId: integer().notNull(),
    pacienteMedxId: integer(),
    pacienteNome: text(),
    procedimentoId: integer().notNull(),
    procedimento: text(),
    data: ts().notNull(),
    sessoes: integer().notNull(),
    sessoesRealizadas: integer().notNull().default(0),
    valor: numeric({ precision: 12, scale: 2 }),
    situacao: text().notNull().default("em_andamento"),
    /** P3: aviso de fim de tratamento enviado. */
    fimAvisadoEm: ts(),
    conversaId: uuid().references(() => conversas.id, { onDelete: "set null" }),
    lidoEm: agora(),
    atualizadoEm: agora(),
  },
  (t) => [uniqueIndex().on(t.faturaMedxId, t.faturaItemId), index().on(t.situacao), index().on(t.pacienteMedxId, t.procedimentoId)],
);

// ───────────────────────── Baixa por dose (E4 · T7b) ─────────────────────────

/** Insumos gastos em cada sessão do protocolo (dose). */
export const protocoloInsumos = pgTable(
  "protocolo_insumos",
  {
    id: id(),
    procedimentoId: integer().notNull(),
    itemId: integer().notNull(),
    nome: text().notNull(),
    quantidade: numeric({ precision: 14, scale: 3 }).notNull(),
  },
  (t) => [uniqueIndex().on(t.procedimentoId, t.itemId)],
);

/**
 * Baixa dos insumos de cada sessão aplicada. pendente · baixada (saída gravada pelo painel)
 * · no_medx (enfermagem baixou no MedX) · nao_usou · bloqueada · falhou
 */
export const baixasDose = pgTable(
  "baixas_dose",
  {
    id: id(),
    agendamentoMedxId: integer().notNull().unique(),
    pacienteMedxId: integer(),
    pacienteNome: text(),
    procedimentoId: integer().notNull(),
    inicio: ts().notNull(),
    situacao: text().notNull().default("pendente"),
    /** [{ itemId, nome, quantidade, lote, validade }] */
    itens: jsonb(),
    medxOperacaoId: uuid(),
    erro: text(),
    registradaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    registradaEm: ts(),
    criadaEm: agora(),
  },
  (t) => [index().on(t.situacao, t.inicio)],
);

// ───────────────────────── Compras (E2–E3) ─────────────────────────

export const fornecedores = pgTable("fornecedores", {
  id: id(),
  nome: text().notNull(),
  contato: text(),
  /** WhatsApp do vendedor (só dígitos, com DDI). */
  telefone: text(),
  email: text(),
  prazoEntregaDias: integer(),
  observacao: text(),
  /** Inativo = não usa mais (sem motivo). Bloqueado (abaixo) = descartado por qualidade/problema, com motivo. */
  ativo: boolean().notNull().default(true),
  // Exceções por fornecedor (23/12): bloqueio, canal, pedido mínimo, dias de entrega, receita junto do pedido.
  bloqueado: boolean().notNull().default(false),
  motivoBloqueio: text(),
  bloqueadoEm: ts(),
  /** whatsapp · email · telefone · outro · vazio = deduzir (telefone → WhatsApp, senão e-mail). */
  canalPedido: text(),
  /** O fornecedor exige a receita/notificação do item controlado junto do pedido. */
  receitaNoPedido: boolean().notNull().default(false),
  /** Valor mínimo do pedido, em R$. */
  pedidoMinimo: numeric({ precision: 12, scale: 2 }),
  /** Dias da semana em que entrega (0 = domingo … 6 = sábado). Vazio = qualquer dia. */
  diasEntrega: integer().array(),
  criadoEm: agora(),
  atualizadoEm: agora(),
});

/**
 * Ocorrências com o fornecedor: atraso · entrega_parcial · item_errado · validade_curta · falta_produto · outro.
 * As automáticas (atraso e entrega parcial, ao registrar a entrega) são uma só por pedido e tipo.
 */
export const fornecedorOcorrencias = pgTable(
  "fornecedor_ocorrencias",
  {
    id: id(),
    fornecedorId: uuid().notNull().references(() => fornecedores.id, { onDelete: "cascade" }),
    pedidoId: uuid().references(() => pedidosCompra.id, { onDelete: "set null" }),
    tipo: text().notNull(),
    descricao: text(),
    automatica: boolean().notNull().default(false),
    registradaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    em: agora(),
  },
  (t) => [index().on(t.fornecedorId, t.em), uniqueIndex("fornecedor_ocorrencias_automatica_uq").on(t.pedidoId, t.tipo).where(sql`${t.automatica}`)],
);

/** rascunho · aguarda_aprovacao · aprovado · enviado · parcial · entregue · cancelado */
export const pedidosCompra = pgTable(
  "pedidos_compra",
  {
    id: id(),
    numero: serial().notNull().unique(),
    fornecedorId: uuid().references(() => fornecedores.id, { onDelete: "set null" }),
    status: text().notNull().default("rascunho"),
    observacao: text(),
    receitaNome: text(),
    receitaTipo: text(),
    receita: text(), // base64 da receita/notificação (item controlado)
    criadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    enviadoParaAprovacaoEm: ts(),
    aprovadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    aprovadoEm: ts(),
    motivoDevolucao: text(),
    enviadoEm: ts(),
    enviadoComo: text(), // whatsapp · email · telefone · outro
    enviadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    previsaoEntrega: date(),
    entregueEm: ts(),
    canceladoMotivo: text(),
    criadoEm: agora(),
    atualizadoEm: agora(),
  },
  (t) => [index().on(t.status)],
);

export const pedidoItens = pgTable(
  "pedido_itens",
  {
    id: id(),
    pedidoId: uuid().notNull().references(() => pedidosCompra.id, { onDelete: "cascade" }),
    itemId: integer().notNull(),
    nome: text().notNull(),
    apresentacao: text(),
    quantidadeSugerida: numeric({ precision: 14, scale: 3 }),
    quantidade: numeric({ precision: 14, scale: 3 }).notNull(),
    custoUnitario: numeric({ precision: 12, scale: 2 }),
    controlado: boolean().notNull().default(false),
    recebido: numeric({ precision: 14, scale: 3 }).notNull().default("0"),
    /** Saldo no MedX quando o pedido saiu: a subida depois disso indica a entrega. */
    saldoNoEnvio: numeric({ precision: 14, scale: 3 }),
  },
  (t) => [index().on(t.pedidoId), index().on(t.itemId)],
);

/** Saldo do fim de cada dia: o consumo sai da diferença entre os dias (o MedX não expõe as movimentações). */
export const estoqueSaldos = pgTable(
  "estoque_saldos",
  {
    itemId: integer().notNull(),
    dia: date().notNull(),
    saldo: numeric({ precision: 14, scale: 3 }).notNull(),
    lidoEm: agora(),
  },
  (t) => [uniqueIndex().on(t.itemId, t.dia)],
);

/** Lotes com saldo (FEFO), relidos a cada leitura. */
export const estoqueLotes = pgTable(
  "estoque_lotes",
  {
    id: id(),
    itemId: integer().notNull(),
    lote: text(),
    validade: date(),
    /** Validade como o MedX guarda (texto), para devolver igual na saída. */
    validadeTexto: text(),
    saldo: numeric({ precision: 14, scale: 3 }).notNull(),
    vencido: boolean().notNull().default(false),
    sugeridoFefo: boolean().notNull().default(false),
    lidoEm: agora(),
  },
  (t) => [index().on(t.itemId), index().on(t.validade)],
);

// ───────────────────────── Reativação (R1–R4) ─────────────────────────

/** Base "sem retorno" montada a partir da agenda do MedX (R1) e o andamento de cada contato. */
export const reativacaoContatos = pgTable(
  "reativacao_contatos",
  {
    id: id(),
    pacienteMedxId: integer().notNull().unique(),
    pacienteId: uuid().references(() => pacientes.id, { onDelete: "set null" }),
    nome: text().notNull(),
    telefone: text(),
    /** A = consultou há até 6 meses · B = consultou antes disso · C = agendou e não veio. */
    segmento: text().notNull(),
    prioridade: integer().notNull(),
    ultimaConsultaEm: ts(),
    ultimoAgendamentoEm: ts(),
    ultimoStatus: integer(),
    vezesCompareceu: integer().notNull().default(0),
    /** elegivel · excluido · no_lote · enviado · respondeu · agendou · opt_out */
    situacao: text().notNull().default("elegivel"),
    motivoExclusao: text(),
    loteId: uuid(),
    parametros: text().array(),
    conversaId: uuid().references(() => conversas.id, { onDelete: "set null" }),
    mensagemId: uuid().references(() => mensagens.id, { onDelete: "set null" }),
    enviadoEm: ts(),
    respondeuEm: ts(),
    respostaCategoria: text(),
    agendouEm: ts(),
    montadoEm: agora(),
    atualizadoEm: agora(),
  },
  (t) => [index().on(t.situacao, t.prioridade), index().on(t.conversaId), index().on(t.loteId)],
);

export const reativacaoLotes = pgTable("reativacao_lotes", {
  id: id(),
  numero: serial().notNull().unique(),
  template: text().notNull(),
  status: text().notNull().default("rascunho"), // rascunho · enviado · descartado
  quantidade: integer().notNull().default(0),
  enviados: integer().notNull().default(0),
  naoEnviados: integer().notNull().default(0),
  personalizadoPorIa: boolean().notNull().default(false),
  criadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  aprovadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  aprovadoEm: ts(),
  criadoEm: agora(),
});

// ───────────────────────── Financeiro (C1–C5) ─────────────────────────

/** Contas a pagar lidas do e-mail de cobranças (C1) ou cadastradas à mão. */
export const contasPagar = pgTable(
  "contas_pagar",
  {
    id: id(),
    origem: text().notNull(), // email | upload | manual | fixa
    emailId: text().unique(),
    /** Categoria da despesa (CATEGORIAS em services/categorias.ts); define o subgrupo do MedX. */
    categoria: text(),
    /** Conta gerada por uma conta fixa do mês (aluguel, energia…): a fixa e o mês (AAAA-MM). */
    fixaId: uuid(),
    competencia: text(),
    /** Comprovante do pagamento (PDF/imagem em base64), para o fechamento do contador. */
    comprovanteNome: text(),
    comprovanteTipo: text(),
    comprovante: text(),
    remetente: text(),
    assunto: text(),
    recebidoEm: ts(),
    fornecedor: text().notNull(),
    descricao: text(),
    valor: numeric({ precision: 12, scale: 2 }),
    vencimento: date(),
    linhaDigitavel: text(),
    pixCopiaECola: text(),
    /** boleto · nota_fiscal · fatura · outro (o que a Dra. Renata hoje digita no Excel: NF, parcela, empresa). */
    tipoDocumento: text(),
    numeroDocumento: text(),
    /** "1/3" — parcela desta conta (NF de medicação parcelada). */
    parcela: text(),
    /** clinica | socia (C2: contas da sócia não vão para o MedX da clínica). */
    centro: text().notNull().default("clinica"),
    /** conferida (IA e linha digitável batem) · revisar · manual */
    leitura: text().notNull().default("revisar"),
    leituraDetalhe: jsonb(),
    arquivoNome: text(),
    arquivoTipo: text(),
    arquivo: text(), // base64 do PDF/imagem (boletos são pequenos)
    /** a_pagar · aprovada · paga · cancelada · duplicada */
    status: text().notNull().default("a_pagar"),
    aprovadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    aprovadaEm: ts(),
    pagaEm: date(),
    pagaComo: text(), // conciliacao_mp | manual | payout
    // C5 · Pix ao fornecedor pela API Payouts
    pixChaveTipo: text(), // CPF · CNPJ · EMAIL · PHONE · EVP
    pixChave: text(),
    payoutId: text(),
    /** enviado · processando · pago · falhou · cancelado */
    payoutStatus: text(),
    payoutDetalhe: text(),
    payoutTentativas: integer().notNull().default(0),
    payoutEnviadoEm: ts(),
    payoutEnviadoPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    movimentoId: uuid(),
    medxStatus: text(), // pendente | lancada | bloqueada | falhou | nao_aplica
    medxOperacaoId: uuid(),
    medxErro: text(),
    criadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
    criadaEm: agora(),
    atualizadaEm: agora(),
  },
  (t) => [
    index().on(t.status, t.vencimento),
    index().on(t.linhaDigitavel),
    index().on(t.pagaEm),
    uniqueIndex("contas_pagar_fixa_competencia").on(t.fixaId, t.competencia).where(sql`${t.fixaId} is not null`),
  ],
);

/** Contas fixas do mês (aluguel, energia, internet, salários, contador): viram conta a pagar sozinhas todo mês. */
export const contasFixas = pgTable("contas_fixas", {
  id: id(),
  fornecedor: text().notNull(),
  descricao: text(),
  /** Valor do mês. Com valorVariavel, é uma estimativa que o boleto do mês substitui. */
  valor: numeric({ precision: 12, scale: 2 }),
  valorVariavel: boolean().notNull().default(false),
  diaVencimento: integer().notNull(),
  categoria: text(),
  centro: text().notNull().default("clinica"),
  ativa: boolean().notNull().default(true),
  criadaPor: uuid().references(() => usuarios.id, { onDelete: "set null" }),
  criadaEm: agora(),
  atualizadaEm: agora(),
});

/** E-mails já lidos (cobrança ou não), para não processar duas vezes. */
/**
 * Cada e-mail da busca da caixa de cobranças (C1), lido uma vez. Aparece na lista do Financeiro:
 * conta · nao_cobranca · erro · ignorado. leitura = ia | texto (sem IA, pelo texto do e-mail).
 */
export const emailsLidos = pgTable("emails_lidos", {
  emailId: text().primaryKey(),
  assunto: text(),
  remetente: text(),
  recebidoEm: timestamp({ withTimezone: true }),
  ehCobranca: boolean(),
  contaId: uuid(),
  situacao: text(),
  leitura: text(),
  erro: text(),
  lidoEm: agora(),
});

/** Movimentos do relatório do Mercado Pago (C3): Pix recebidos, Point, contas pagas, tarifas. */
export const mpMovimentos = pgTable(
  "mp_movimentos",
  {
    id: id(),
    /** SOURCE_ID do relatório + tipo, para não importar duas vezes. */
    chave: text().notNull().unique(),
    data: ts().notNull(),
    tipo: text().notNull(), // pix_recebido | point | conta_paga | tarifa | saque | outro
    descricao: text(),
    referencia: text(),
    valor: numeric({ precision: 12, scale: 2 }).notNull(), // + entrada, − saída
    meio: text(),
    /** conciliado · divergente · ignorado */
    situacao: text().notNull().default("divergente"),
    cobrancaId: uuid(),
    contaId: uuid(),
    importadoEm: agora(),
  },
  (t) => [index().on(t.data), index().on(t.situacao)],
);

export type Usuario = typeof usuarios.$inferSelect;
export type Perfil = (typeof perfilEnum.enumValues)[number];
export type Fornecedor = typeof fornecedores.$inferSelect;
