import type { TextoAjuda } from "./tipo";

/** Ajuda (?) da área "atendimento": Conversas e Objeções. Chaves com o prefixo "atendimento.". */
export const atendimento = {
  // ── Conversas ──
  "atendimento.conversas": {
    titulo: "Conversas",
    paraQue:
      "É a caixa de entrada do WhatsApp da clínica. Aqui você lê o que os pacientes escreveram e responde, com a ajuda de um rascunho escrito pela IA.",
    comoUsar: [
      "Na lista da esquerda, clique em uma conversa para abrir.",
      "Leia as mensagens e o rascunho da IA que aparece no campo de resposta.",
      "Ajuste o texto se quiser e clique em Enviar.",
      "Use a ficha do paciente, à direita, para ver consultas, sinal e encaminhar a conversa. Quando a tela é estreita, a ficha fica guardada: clique em Ficha, no alto da conversa, para abrir e em Fechar para guardar.",
      "Para mudar o tamanho da lista ou da ficha, arraste a barrinha entre os blocos. Dois cliques na barrinha voltam ao tamanho padrão.",
      "Se alguém responder pelo WhatsApp do celular da clínica, a resposta também aparece aqui, marcada \"celular da clínica\", e a conversa sai de Aguardando.",
    ],
    dica: "Nada é enviado sozinho: a mensagem só sai quando alguém da equipe clica em Enviar.",
  },
  "atendimento.conversas.filtros": {
    titulo: "Busca e filtros da lista",
    paraQue:
      "Ajudam a achar a conversa certa. Você só vê as conversas das filas do seu perfil.",
    comoUsar: [
      "Digite o nome ou o telefone na busca para achar uma pessoa. Não precisa acertar acento nem cada letra: os nomes parecidos aparecem no fim da lista, marcados como \"parecido\".",
      "Aguardando: só quem mandou mensagem e ainda não teve resposta.",
      "Abertas: todas as conversas em andamento. Encerradas: as que alguém já fechou.",
      "Em Assunto, escolha Objeção, Agendar, Remarcar, Sinal ou Clínico para ver só esse assunto, pelo que a IA entendeu da conversa. Todos mostra tudo de novo. Ao lado aparece quantas conversas estão na lista.",
    ],
    dica: "As etiquetas em cada conversa mostram o assunto, se é urgente, se já tem rascunho da IA (✦ rascunho) e se a pessoa pediu para não receber mensagens (opt-out). A lista se atualiza sozinha.",
  },
  "atendimento.conversas.janela": {
    titulo: "Janela de 24 h",
    paraQue:
      "Regra do WhatsApp: depois da última mensagem do paciente, a clínica tem 24 horas para responder com texto livre. Esta etiqueta mostra quanto tempo ainda falta.",
    comoUsar: [
      "Verde: ainda há bastante tempo. Laranja: faltam menos de 2 horas, responda logo.",
      "Vermelho (fechada): não dá mais para escrever livremente. Só sai um modelo de mensagem já aprovado pela Meta (a empresa do WhatsApp).",
      "Esses modelos são enviados pelas telas de lembretes e reabordagem, não por aqui.",
    ],
    dica: "Quando o paciente escreve de novo, a janela abre outra vez por 24 horas.",
  },
  "atendimento.conversas.classificacao": {
    titulo: "IA classificou",
    paraQue:
      "Mostra o assunto que a IA entendeu na última mensagem do paciente (agendar, remarcar, objeção, dúvida, caso clínico…) e se parece urgente.",
    comoUsar: [
      "Use como pista para responder mais rápido.",
      "Se a IA entender errado, não tem problema: responda normalmente. A classificação não envia nada.",
    ],
    dica: "Objeção quer dizer que o paciente colocou um obstáculo, como achar caro ou precisar pensar.",
  },
  "atendimento.conversas.rascunho": {
    titulo: "Rascunho da IA",
    paraQue:
      "Uma resposta que a IA já deixou escrita no campo, no jeito de falar do Dr. João, usando só as informações aprovadas da clínica.",
    comoUsar: [
      "Leia o texto com atenção.",
      "As etiquetas azuis mostram quais informações da clínica a IA usou.",
      "Mude o que quiser direto no campo, ou use Outra versão ou Descartar.",
      "Quando estiver bom, clique em Enviar.",
    ],
    dica: "O rascunho nunca sai sozinho. Só vai para o paciente quando você clica em Enviar.",
  },
  "atendimento.conversas.sugereEncaminhar": {
    titulo: "Encaminhar ao Dr. João",
    paraQue:
      "A IA percebeu que o paciente perguntou algo que só o médico pode responder e que não há resposta pronta e aprovada para isso.",
    comoUsar: [
      "Clique em Encaminhar. A conversa vai para a fila Clínico, que é respondida pelo Dr. João.",
    ],
    dica: "Depois de encaminhar, você continua vendo a conversa, mas não responde mais por ela.",
  },
  "atendimento.conversas.enviar": {
    titulo: "Enviar",
    paraQue: "Manda o texto do campo para o paciente pelo WhatsApp.",
    comoUsar: [
      "Confira o texto do campo.",
      'Clique em Enviar. O nome do botão muda: "Enviar como está" (rascunho sem mudança) ou "Enviar editado" (você mudou o rascunho).',
      "Embaixo da mensagem aparece a situação: enviando, enviada, entregue ou lida.",
    ],
    dica: 'Se aparecer o aviso "Envio pelo WhatsApp desligado", é uma trava de segurança: o sistema ainda não foi liberado para mandar mensagens de verdade e nada saiu.',
  },
  "atendimento.conversas.outraVersao": {
    titulo: "Outra versão",
    paraQue: "Pede para a IA reescrever o rascunho do jeito que você quiser.",
    comoUsar: [
      "Clique em Outra versão.",
      "Escreva o pedido na linha que aparece (ex.: mais curto, ofereça quinta de manhã).",
      "Clique em Gerar e espere o texto novo aparecer no campo.",
    ],
    dica: "Se não quiser mais pedir, clique em Cancelar. Nada é enviado.",
  },
  "atendimento.conversas.descartar": {
    titulo: "Descartar",
    paraQue:
      "Joga fora o rascunho da IA e limpa o campo, para você escrever a resposta do zero.",
    comoUsar: [
      "Clique em Descartar.",
      "Escreva a sua resposta e clique em Enviar.",
    ],
  },
  "atendimento.conversas.gerarRascunho": {
    titulo: "Gerar rascunho",
    paraQue:
      "Pede para a IA escrever uma sugestão de resposta quando ainda não há rascunho pronto.",
    comoUsar: [
      "Clique em ✦ Gerar rascunho.",
      "Espere alguns segundos: o texto aparece no campo.",
      "Leia, ajuste e clique em Enviar.",
    ],
    dica: "Se a IA não conseguir escrever, aparece um aviso. Aí é só responder você mesma.",
  },
  "atendimento.conversas.paciente": {
    titulo: "Paciente",
    paraQue:
      "Mostra quem é a pessoa no MedX (o sistema de agenda e fichas da clínica): nome, número da ficha e quem indicou.",
    comoUsar: [
      'Só consulta. Se aparecer "Contato novo", a pessoa ainda não tem cadastro no MedX.',
    ],
  },
  "atendimento.conversas.primeiroContato": {
    titulo: "Primeiro contato",
    paraQue:
      "Quando a pessoa falou com a clínica pela primeira vez e de onde ela veio (anúncio, Instagram, indicação…).",
    comoUsar: [
      "Confira a origem. Muitas vezes o sistema já descobre sozinho; a linha cinza embaixo diz como.",
    ],
    dica: "Essa informação mostra à direção quais canais trazem mais pacientes.",
  },
  "atendimento.conversas.origem": {
    titulo: "Origem",
    paraQue:
      "Diz de onde o contato veio: anúncio, Instagram, Google, site, indicação, paciente da casa, reativação ou outro.",
    comoUsar: [
      'Se estiver "Não sei ainda" ou errado, pergunte ao paciente e escolha a opção certa na lista. Fica salvo na hora.',
    ],
  },
  "atendimento.conversas.consultas": {
    titulo: "Consultas",
    paraQue:
      "Mostra a próxima consulta marcada e a última que o paciente teve, lidas do MedX.",
    comoUsar: [
      "Veja se a próxima consulta já está confirmada.",
      "Use Remarcar para trocar o horário ou Lista de espera para avisar quando abrir uma vaga.",
    ],
  },
  "atendimento.conversas.remarcar": {
    titulo: "Remarcar",
    paraQue:
      "Leva para a tela de Confirmações já com esta consulta, para escolher um novo horário livre.",
    comoUsar: [
      "Clique em Remarcar.",
      "Na tela que abre, escolha o novo horário e confirme. A troca é feita no MedX.",
    ],
  },
  "atendimento.conversas.espera": {
    titulo: "Lista de espera",
    paraQue:
      "Coloca o paciente na lista de quem quer ser avisado quando abrir um horário (ou um horário mais cedo).",
    comoUsar: [
      "Clique em Lista de espera.",
      "A pessoa aparece em Confirmações → Vagas.",
      "Quando um horário vaga, o sistema sugere quem chamar. A oferta só é enviada quando alguém da equipe aprova.",
    ],
  },
  "atendimento.conversas.sinal": {
    titulo: "Sinal",
    paraQue:
      "O sinal é uma parte do valor da consulta paga antes, pelo Pix, para garantir o horário. Aqui aparecem as cobranças deste paciente: se foi pago ou até quando vence.",
    comoUsar: [
      'Para marcar e cobrar, clique em "Agendar e cobrar sinal". Você vai para a tela Agenda e sinal já com esta conversa.',
      "Lá você escolhe o horário e o sistema gera o Pix.",
      "O botão aparece só para a recepção e a direção, que marcam as consultas. No comercial, avise a recepção para marcar e cobrar.",
    ],
    dica: "Se o Pix não for pago no prazo, o horário volta a ficar livre na agenda.",
  },
  "atendimento.conversas.consentimento": {
    titulo: "Consentimento",
    paraQue:
      "Mostra o que o paciente aceita receber da clínica (lembretes, reativação, marketing) e se ele pediu para não receber.",
    comoUsar: [
      'Se o paciente pedir para não receber mais mensagens (por telefone ou no balcão), clique em "Registrar opt-out" e confirme.',
      "Opt-out quer dizer que a pessoa saiu da lista: ela para de receber lembretes, reativação e marketing, e a reabordagem dela é encerrada.",
    ],
    dica: 'Se o paciente escrever "parar" ou "não quero mais receber" no WhatsApp, o sistema registra sozinho. Você ainda pode responder quando ele mandar mensagem.',
  },
  "atendimento.conversas.reabordagem": {
    titulo: "Reabordagem e aplicações",
    paraQue:
      "Reabordagem é uma sequência de mensagens de acompanhamento, enviadas depois de alguns dias, para quem conversou mas não marcou. Aqui você vê em que passo o paciente está.",
    comoUsar: [
      'Para incluir o paciente, clique em "Pôr em reabordagem".',
      "Cada mensagem da sequência espera a aprovação de alguém da equipe na tela Reabordagem antes de sair.",
      "Se o paciente responder, a sequência para sozinha.",
    ],
    dica: "A linha Aplicações ainda não funciona: entra numa próxima etapa do sistema.",
  },
  "atendimento.conversas.encaminhar": {
    titulo: "Encaminhar",
    paraQue:
      "Muda a conversa de fila (Recepção, Comercial ou Clínico · Dr. João) e permite encerrar ou reabrir a conversa.",
    comoUsar: [
      "Escolha a fila na lista: a conversa muda na hora.",
      "Clínico é para perguntas de saúde: só o Dr. João responde. Para tirar de lá, só ele.",
      "Quando o assunto terminar, clique em Encerrar conversa. Ela vai para a aba Encerradas.",
      "Para voltar a usar uma conversa encerrada, clique em Reabrir conversa.",
    ],
  },

  // ── Objeções ──
  "atendimento.objecoes": {
    titulo: "Banco de quebra de objeções",
    paraQue:
      'Objeção é quando o paciente coloca um obstáculo ("achei caro", "vou pensar"). Aqui ficam as respostas prontas para isso, aprovadas pelo Dr. João. A IA só usa as aprovadas nos rascunhos das Conversas.',
    comoUsar: [
      "Recepção e comercial: clique numa objeção para ler a resposta aprovada.",
      "BMS e direção: criam e ajustam respostas e enviam para o Dr. João aprovar.",
      "Dr. João: aprova, ajusta ou devolve as propostas na aba Aguardando aprovação.",
    ],
    dica: "Nenhuma resposta nova vale antes da aprovação do Dr. João.",
  },
  "atendimento.objecoes.exportar": {
    titulo: "Exportar para treinamento",
    paraQue:
      "Baixa um arquivo de texto com todas as respostas aprovadas, para treinar a equipe.",
    comoUsar: [
      "Clique no botão. O arquivo é salvo no computador.",
      "Abra, imprima ou compartilhe com a equipe.",
    ],
  },
  "atendimento.objecoes.nova": {
    titulo: "Nova resposta",
    paraQue:
      "Abre o formulário para cadastrar uma objeção nova e a resposta para ela.",
    comoUsar: [
      "Clique em + Nova resposta.",
      "Preencha como o paciente diz e a resposta proposta.",
      "Clique em Enviar para aprovação.",
    ],
  },
  "atendimento.objecoes.abas": {
    titulo: "Abas de situação",
    paraQue:
      "Separam as respostas pela situação. O número mostra quantas há em cada aba.",
    comoUsar: [
      "Aprovadas: em uso pela IA.",
      "Aguardando aprovação: esperando o Dr. João.",
      "Em curadoria: ainda sendo escritas, não foram enviadas.",
      "Arquivadas: a IA não usa mais.",
      "Todas: mostra tudo junto.",
    ],
  },
  "atendimento.objecoes.categorias": {
    titulo: "Categorias",
    paraQue:
      "Mostram só um tipo de objeção: preço, decisão, agenda, distância, convênio ou outra.",
    comoUsar: [
      'Clique numa categoria para filtrar. "Todas as categorias" mostra tudo de novo.',
    ],
  },
  "atendimento.objecoes.lista": {
    titulo: "Lista de objeções",
    paraQue:
      "Cada linha é uma objeção: a frase do paciente, a resposta e a situação.",
    comoUsar: [
      "Clique numa linha para abrir a resposta completa ao lado, com o histórico.",
    ],
  },
  "atendimento.objecoes.usos": {
    titulo: "Usos",
    paraQue:
      "Quantas vezes um rascunho da IA que usou esta resposta foi enviado a um paciente.",
    comoUsar: ["Use para ver quais respostas mais aparecem no dia a dia."],
  },
  "atendimento.objecoes.fechou": {
    titulo: "Fechou",
    paraQue:
      "Das conversas em que esta resposta foi usada, quantas (em %) pagaram o sinal depois.",
    comoUsar: [
      "Quanto maior, melhor a resposta funciona. Respostas com número baixo podem ser revistas.",
    ],
  },
  "atendimento.objecoes.situacao": {
    titulo: "Situação",
    paraQue:
      "Mostra em que ponto a resposta está: Aprovada, Aguarda Dr. João, Em curadoria ou Arquivada.",
    comoUsar: [
      'Se aparecer "revisão aguardando", a versão atual continua em uso até o Dr. João aprovar a nova.',
    ],
  },
  "atendimento.objecoes.curadoria": {
    titulo: "Curadoria",
    paraQue:
      "Frases de pacientes que a IA reconheceu como objeção nas conversas. Servem para descobrir objeções que ainda não têm resposta.",
    comoUsar: [
      "Criar resposta: abre o formulário já com a frase, para escrever a resposta.",
      "Já existe: liga a frase a uma objeção que já está no banco.",
      "Ignorar: a frase não é objeção e sai da lista.",
    ],
    dica: "O aviso no topo mostra categorias que aparecem nas conversas e ainda não têm nenhuma resposta aprovada.",
  },
  "atendimento.objecoes.editor": {
    titulo: "Ficha da objeção",
    paraQue:
      "Mostra a resposta escolhida: a versão em uso, as propostas, os avisos e o histórico de versões.",
    comoUsar: [
      "Leia a resposta em uso pela IA.",
      "Se tiver permissão, edite os campos e envie uma nova versão para aprovação.",
      "Se o Dr. João devolveu, o motivo aparece num aviso no topo.",
      'Abra "Histórico de versões" para ver as versões antigas.',
    ],
  },
  "atendimento.objecoes.emUso": {
    titulo: "Resposta em uso pela IA",
    paraQue:
      "É o texto aprovado pelo Dr. João que a IA usa hoje nos rascunhos.",
    comoUsar: [
      "Só leitura. Para mudar, escreva uma nova versão e envie para aprovação.",
    ],
    dica: "Enquanto a nova versão não for aprovada, esta continua valendo.",
  },
  "atendimento.objecoes.aprovacao": {
    titulo: "Proposta para aprovar",
    paraQue:
      "Texto enviado para o Dr. João aprovar. Só quem tem permissão de aprovar (Dr. João e direção) vê este quadro.",
    comoUsar: [
      "Leia a proposta.",
      "Ajuste o texto direto no campo, se quiser.",
      "Clique em Aprovar ou em Devolver.",
    ],
  },
  "atendimento.objecoes.aprovar": {
    titulo: "Aprovar",
    paraQue:
      "Aprova o texto do campo (com os seus ajustes). A partir daí, a IA passa a usar esta resposta.",
    comoUsar: ["Confira o texto e clique em Aprovar."],
    dica: "Se aparecer o aviso de conteúdo clínico, revise antes: respostas de objeção não podem falar de dose, remédio ou exame.",
  },
  "atendimento.objecoes.devolver": {
    titulo: "Devolver",
    paraQue: "Recusa a proposta e devolve para quem escreveu ajustar.",
    comoUsar: [
      "Clique em Devolver.",
      "Escreva o que precisa mudar.",
      "Clique em Devolver de novo para confirmar.",
    ],
    dica: "Se já havia uma versão aprovada, ela continua em uso.",
  },
  "atendimento.objecoes.gatilho": {
    titulo: "Como o paciente diz",
    paraQue:
      "A frase do paciente que mostra a objeção, do jeito que ele costuma escrever.",
    comoUsar: [
      'Escreva uma frase curta e real. Ex.: "Achei caro, vou pensar".',
    ],
  },
  "atendimento.objecoes.proposta": {
    titulo: "Resposta proposta",
    paraQue: "O texto que a clínica vai usar para responder a essa objeção.",
    comoUsar: [
      "Escreva na voz do Dr. João, curto e gentil.",
      "Não fale de dose, remédio, diagnóstico ou exame.",
    ],
    dica: "Se aparecer o aviso de conteúdo clínico, tire aquela parte do texto.",
  },
  "atendimento.objecoes.regra": {
    titulo: "Regra",
    paraQue:
      "Um lembrete curto do cuidado que vale para esta resposta. Aparece junto da resposta aprovada.",
    comoUsar: [
      'Deixe "sem conteúdo clínico" ou escreva outro cuidado importante.',
    ],
  },
  "atendimento.objecoes.sugerir": {
    titulo: "Sugerir com IA",
    paraQue:
      'A IA escreve uma sugestão de resposta no campo "Resposta proposta", a partir da categoria e da frase do paciente.',
    comoUsar: [
      'Preencha "Como o paciente diz".',
      "Clique em ✦ Sugerir com IA.",
      "Leia e ajuste o texto antes de enviar para aprovação.",
    ],
    dica: "A sugestão não é salva nem enviada sozinha. Nenhum dado de paciente vai para a IA.",
  },
  "atendimento.objecoes.enviar": {
    titulo: "Enviar para aprovação",
    paraQue:
      "Salva o texto e manda para o Dr. João aprovar. O botão Salvar ao lado só guarda, sem enviar.",
    comoUsar: [
      "Confira a frase e a resposta proposta.",
      "Clique em Enviar para aprovação (ou Atualizar proposta, se já estava esperando).",
    ],
    dica: "Enquanto o Dr. João não aprova, a IA continua usando a versão anterior (ou nenhuma, se for nova).",
  },
  "atendimento.objecoes.arquivar": {
    titulo: "Arquivar e Reativar",
    paraQue:
      "Arquivar tira a resposta de uso: a IA deixa de usá-la. Reativar traz de volta (se ainda não tinha resposta aprovada, ela volta para Em curadoria).",
    comoUsar: [
      "Clique em Arquivar para tirar de uso.",
      "Na aba Arquivadas, abra a objeção e clique em Reativar para voltar.",
    ],
  },
} satisfies Record<`atendimento.${string}`, TextoAjuda>;
