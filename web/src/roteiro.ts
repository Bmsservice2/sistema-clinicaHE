/**
 * I1 · Roteiro de operação por perfil e volta ao manual. Fonte única: a tela "Roteiro" e o
 * docs/roteiro-operacao.md (gerado por `npm run roteiro:md`) saem daqui.
 */

export interface Bloco {
  quando: string;
  passos: { tela?: string; texto: string }[];
}

export const ROTEIRO: Record<"recepcao" | "comercial" | "enfermagem" | "direcao" | "admin", { titulo: string; quem: string; blocos: Bloco[] }> = {
  recepcao: {
    titulo: "Recepção",
    quem: "Michele e Thaís",
    blocos: [
      {
        quando: "Ao chegar (8h)",
        passos: [
          { tela: "/inicio", texto: "Abrir o Início: a fila do dia vem ordenada pelo prazo. Começar pelos itens em vermelho (atrasados)." },
          { tela: "/confirmacoes", texto: "Confirmações → Lembretes: revisar o lote montado às 7h30 (tirar quem já confirmou por telefone, ligar/desligar o Pix) e clicar em “Aprovar e enviar”." },
          { tela: "/confirmacoes", texto: "Na mesma tela, “Amanhã sem confirmação”: ligar ou mandar mensagem para quem ainda não confirmou." },
        ],
      },
      {
        quando: "Durante o dia",
        passos: [
          { tela: "/conversas", texto: "Conversas: responder cada mensagem em até 15 minutos. O rascunho da IA já vem no campo; ler, ajustar se precisar e enviar. Nada sai sem o seu clique." },
          { tela: "/conversas", texto: "Contato novo: conferir a origem na ficha (anúncio, Instagram, indicação…)." },
          { tela: "/agenda", texto: "Quem quer marcar: “Agendar e cobrar sinal” na ficha → escolher o horário livre do MedX → pré-reserva e Pix vão juntos na conversa." },
          { tela: "/confirmacoes", texto: "“Quer remarcar” na lista de lembretes: Remarcar → escolher o novo horário. O horário antigo vira vaga." },
          { tela: "/confirmacoes", texto: "Vagas e lista de espera: oferecer a vaga a quem está na lista; quando a pessoa responder “quero”, clicar em “Marcar no MedX”." },
          { tela: "/conversas", texto: "Dúvida clínica: a IA encaminha para o Dr. João. Não responder conteúdo clínico." },
        ],
      },
      {
        quando: "Antes de sair (17h)",
        passos: [
          { tela: "/inicio", texto: "Início sem nada atrasado. Pix vencendo hoje: lembrar o paciente na conversa." },
          { tela: "/confirmacoes", texto: "Retornos: aprovar o envio dos lembretes de retorno do dia." },
        ],
      },
    ],
  },
  comercial: {
    titulo: "Comercial",
    quem: "Equipe comercial",
    blocos: [
      {
        quando: "Todo dia",
        passos: [
          { tela: "/conversas", texto: "Conversas da fila comercial (preço, objeção, protocolo): responder com o rascunho, que já usa as respostas aprovadas pelo Dr. João." },
          { tela: "/reabordagem", texto: "Reabordagem: aprovar (ou pular/adiar) os envios do dia. Quem respondeu volta para a conversa." },
          { tela: "/reativacao", texto: "Reativação: revisar o lote do dia e aprovar. O limite diário da Meta é respeitado sozinho." },
          { tela: "/reabordagem?aba=posvenda", texto: "Pós-venda: orçamentos que não fecharam entram na sequência; acompanhar e marcar “não fechou” quando for o caso." },
          { tela: "/objecoes", texto: "Objeções: consultar as respostas aprovadas. Objeção nova, sem resposta aprovada: avisar a direção, que escreve e aprova a resposta." },
        ],
      },
    ],
  },
  enfermagem: {
    titulo: "Enfermagem",
    quem: "Enfermagem (tablet)",
    blocos: [
      {
        quando: "Ao chegar",
        passos: [
          { tela: "/aplicacoes", texto: "Aplicações → Hoje: as sessões do dia com “sessão k de N”." },
          { tela: "/estoque", texto: "Estoque: conferir zerados e lotes vencendo antes das aplicações. Usar primeiro o lote marcado “usar primeiro”." },
        ],
      },
      {
        quando: "A cada aplicação",
        passos: [
          { texto: "Dar a baixa da sessão no Controle de Sessões do MedX (lote, validade, local, biometria). É ela que conta a sessão." },
          { tela: "/aplicacoes?aba=baixas", texto: "Baixa por dose: confirmar os insumos usados (“Já baixei no MedX” ou “Dar baixa no MedX”, conforme a regra D8)." },
        ],
      },
      {
        quando: "Fim do dia",
        passos: [
          { tela: "/aplicacoes?aba=tratamentos", texto: "Tratamentos: programar as sessões que faltam e olhar os atrasados e os “sem baixa”." },
          { tela: "/estoque?aba=pedidos", texto: "Pedidos de compra: gerar o pedido sugerido e mandar para aprovação; registrar o que chegou." },
        ],
      },
    ],
  },
  direcao: {
    titulo: "Direção",
    quem: "Dr. João e Dra. Renata",
    blocos: [
      {
        quando: "Todo dia (10 min)",
        passos: [
          { tela: "/conversas", texto: "Fila clínica (Dr. João): responder os casos encaminhados pela IA." },
          { tela: "/objecoes", texto: "Objeções aguardando aprovação: aprovar, ajustar ou devolver com o motivo." },
          { tela: "/estoque?aba=pedidos", texto: "Pedidos de compra aguardando aprovação (Dra. Renata). Item controlado só com a receita anexada." },
          { tela: "/financeiro", texto: "Financeiro: aprovar as contas a pagar da semana." },
        ],
      },
      {
        quando: "Toda semana",
        passos: [
          { tela: "/direcao", texto: "Painel da direção: medição de cada etapa. Cada número abre a base de cálculo." },
          { tela: "/regras", texto: "Base de regras: sinal, lembrete, ciclo de retorno, intervalos dos protocolos." },
        ],
      },
    ],
  },
  admin: {
    titulo: "Administração (BMS)",
    quem: "BMS Service",
    blocos: [
      {
        quando: "Todo dia",
        passos: [
          { tela: "/integracoes", texto: "Integrações: MedX, WhatsApp, Claude, Mercado Pago e e-mail no verde; fila de erros vazia (reprocessar ou resolver)." },
          { tela: "/auditoria", texto: "Auditoria: conferir gravações no MedX e envios fora do padrão." },
        ],
      },
      {
        quando: "Toda semana",
        passos: [
          { texto: "Backup: conferir no Coolify que o backup diário do Postgres rodou; restaurar um backup de teste por mês." },
          { tela: "/usuarios", texto: "Usuários: desativar quem saiu; 2FA ativo em todos." },
        ],
      },
    ],
  },
};

/** Volta ao manual: o que fazer quando cada peça cai. */
export const CONTINGENCIA: { falha: string; sinal: string; manual: string[] }[] = [
  {
    falha: "Painel fora do ar",
    sinal: "A tela não abre ou dá erro por mais de 15 minutos.",
    manual: [
      "Avisar no grupo da equipe e a BMS.",
      "Agenda, confirmação e cobrança direto no MedX e no app do Mercado Pago (Pix com QR pelo app).",
      "Mensagens do WhatsApp: a Meta guarda e reenvia as notificações por até 7 dias; nada se perde. Para urgência, usar o número reserva (WhatsApp Business no celular da recepção).",
      "Lista de amanhã: usar a impressão do fim do dia anterior (Confirmações → Amanhã sem confirmação) e ligar.",
    ],
  },
  {
    falha: "MedX fora ou sem integração",
    sinal: "Integrações: MedX vermelho; agenda “desatualizada” no menu.",
    manual: [
      "Pré-reserva e remarcação direto no MedX quando ele voltar; o painel continua com conversas e Pix.",
      "Sinal pago sem confirmação no MedX: a rotina confirma sozinha quando o MedX voltar (S3 mostra “confirmando no MedX”).",
    ],
  },
  {
    falha: "WhatsApp (Meta) fora",
    sinal: "Integrações: WhatsApp vermelho; mensagens “falhou”.",
    manual: ["Ligar para os pacientes da fila de hoje e de amanhã.", "Quando voltar: reprocessar na fila de erros (S12); as mensagens recebidas chegam sozinhas."],
  },
  {
    falha: "IA (Claude) fora",
    sinal: "Conversas sem rascunho e sem classificação.",
    manual: ["Responder normalmente digitando; a fila continua por ordem de chegada.", "Nada mais muda: lembretes, sinal e agenda não dependem da IA."],
  },
  {
    falha: "Mercado Pago fora",
    sinal: "Pré-reserva dá erro ao gerar o Pix.",
    manual: ["Pré-reservar no MedX e mandar a chave Pix da clínica na conversa; dar baixa do sinal no MedX à mão.", "Quando voltar: conferir na conciliação (Financeiro)."],
  },
];

/** Passos do ensaio cronometrado (fase de segurança e ensaio, 17/12). */
export const PASSOS_ENSAIO = [
  "Equipe avisada no grupo",
  "Travas de envio ligadas (WA_ENVIO, MP_COBRANCA, MEDX_ESCRITA = desligado)",
  "Recepção atendendo pelo MedX e pelo número reserva",
  "1º agendamento feito direto no MedX",
  "1º Pix cobrado pelo app do Mercado Pago",
  "Lista de amanhã confirmada por telefone",
  "Painel de volta: fila de erros conferida e reprocessada",
];
