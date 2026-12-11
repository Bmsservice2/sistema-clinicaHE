import type { TextoAjuda } from "./tipo";

/** Ajuda (?) da área "retorno": Reabordagem, Pós-venda de protocolo, Modelos de mensagem e Reativação. Chaves com o prefixo "retorno.". */
export const retorno = {
  // ── Reabordagem ──
  "retorno.reabordagem": {
    titulo: "Reabordagem",
    paraQue:
      "Reabordagem é voltar a falar com quem conversou com a clínica e não marcou (ou não fechou o protocolo). O sistema programa algumas mensagens espaçadas, e você confere e aprova cada uma antes de sair.",
    comoUsar: [
      "Uma vez por dia, abra a aba Cadência.",
      'Clique em cada linha com "Aguarda aprovação": leia a mensagem e clique em Aprovar envio, Pular ou Adiar.',
      'Quem respondeu aparece como "Respondeu": continue o atendimento na tela de Conversas.',
      "Na aba Pós-venda de protocolo, acompanhe os orçamentos que ainda não fecharam.",
    ],
    dica: "Nada sai para o paciente sem uma pessoa clicar em Aprovar envio. Se o paciente responder, as mensagens param sozinhas.",
  },
  "retorno.reabordagem.abas": {
    titulo: "Cadência e Pós-venda de protocolo",
    paraQue: "Separam os dois tipos de acompanhamento desta tela.",
    comoUsar: [
      "Cadência: a lista de quem está recebendo as mensagens de reabordagem e os envios esperando a sua aprovação.",
      "Pós-venda de protocolo: os orçamentos de protocolo feitos no MedX, quantos fecharam e quem ainda não fechou.",
    ],
    dica: "Os Modelos de mensagem, no fim da tela, aparecem nas duas abas.",
  },
  "retorno.reabordagem.kpi.emReabordagem": {
    titulo: "Em reabordagem",
    paraQue:
      "Quantos contatos estão hoje com mensagens de reabordagem programadas ou esperando aprovação.",
    comoUsar: ["Só para acompanhar. A lista logo abaixo mostra quem são."],
  },
  "retorno.reabordagem.kpi.aguardando": {
    titulo: "Envios aguardando aprovação",
    paraQue:
      "Quantas mensagens já chegaram no dia de sair e estão esperando alguém conferir e aprovar.",
    comoUsar: [
      'Na lista, clique nas linhas com "Aguarda aprovação" e decida cada uma: aprovar, pular, adiar ou encerrar.',
    ],
    dica: "Quando o quadrado fica destacado, tem mensagem parada esperando você.",
  },
  "retorno.reabordagem.kpi.responderam": {
    titulo: "Responderam",
    paraQue:
      "Quantos pacientes responderam a uma mensagem da reabordagem. Quando o paciente responde, as próximas mensagens param.",
    comoUsar: [
      "Abra a conversa desses pacientes (tela Conversas) e continue o atendimento por lá.",
    ],
  },
  "retorno.reabordagem.kpi.voltaram": {
    titulo: "Voltaram este mês",
    paraQue:
      "Quantos contatos da reabordagem voltaram neste mês: pagaram o sinal ou marcaram consulta no MedX.",
    comoUsar: [
      "Só para acompanhar o resultado. O sistema percebe sozinho quem voltou.",
    ],
  },
  "retorno.reabordagem.kpi.semResposta": {
    titulo: "Sem resposta este mês",
    paraQue:
      "Quantas reabordagens terminaram neste mês porque o paciente recebeu todas as mensagens e não respondeu.",
    comoUsar: [
      "Só para acompanhar. Essas linhas aparecem no filtro Encerradas.",
    ],
  },
  "retorno.reabordagem.kpi.optOut": {
    titulo: "Pediram para sair este mês",
    paraQue:
      "Quantos pacientes pediram, neste mês, para não receber mais mensagens (isso se chama opt-out).",
    comoUsar: [
      "Só para acompanhar. Quem pediu para sair não recebe mais nenhuma mensagem desse tipo.",
    ],
    dica: "Se esse número subir muito, vale rever o texto das mensagens com o Dr. João.",
  },
  "retorno.reabordagem.filtroOrigem": {
    titulo: "Filtro por origem",
    paraQue:
      "Mostra só um tipo de contato da lista, de acordo com o motivo de ele ter entrado na reabordagem.",
    comoUsar: [
      "Todas: mostra todo mundo.",
      "1ª consulta: quem conversou para marcar a primeira consulta e não marcou (ou deixou o Pix do sinal vencer).",
      "Protocolo não fechado: quem recebeu orçamento de protocolo e não fechou (vem do Pós-venda).",
    ],
    dica: "O número em cada botão mostra quantos contatos tem ali.",
  },
  "retorno.reabordagem.filtroSituacao": {
    titulo: "Em andamento e Encerradas",
    paraQue:
      "Escolhe se a lista mostra as reabordagens que ainda estão acontecendo ou as que já terminaram.",
    comoUsar: [
      "Em andamento: quem ainda vai receber mensagem, quem está esperando aprovação e quem respondeu.",
      "Encerradas: quem voltou, desistiu, não respondeu ou pediu para sair. Serve para consulta.",
    ],
  },
  "retorno.reabordagem.lista": {
    titulo: "Lista de reabordagens",
    paraQue:
      "Cada linha é um paciente em reabordagem. Os contatos entram sozinhos (objeção sem resposta, sinal vencido, orçamento não fechado) ou pela tela de Conversas.",
    comoUsar: [
      "Clique na linha para abrir os detalhes e os botões de ação logo embaixo dela.",
      "Clique de novo na linha para fechar.",
    ],
    dica: '"entrou sozinho" embaixo do nome quer dizer que foi o sistema que colocou o contato na reabordagem.',
  },
  "retorno.reabordagem.respostaUsada": {
    titulo: "Resposta usada",
    paraQue:
      "Qual resposta pronta do banco de objeções a clínica usou na conversa com esse paciente, e a frase dele que levou a ela.",
    comoUsar: [
      "Só para consulta: ajuda a entender o que o paciente disse antes de sumir.",
    ],
  },
  "retorno.reabordagem.cadencia": {
    titulo: "Cadência",
    paraQue:
      "Cadência é a sequência de mensagens programadas, com alguns dias entre uma e outra (por exemplo: 2, 5 e 15 dias). Esta coluna mostra em qual mensagem o paciente está.",
    comoUsar: [
      '"2 de 3" quer dizer que a próxima é a 2ª mensagem de 3. "3 de 3 enviados" quer dizer que todas já saíram.',
    ],
    dica: "Os dias entre as mensagens são ajustados na tela de Regras.",
  },
  "retorno.reabordagem.situacao": {
    titulo: "Situação",
    paraQue: "Mostra em que pé está cada reabordagem.",
    comoUsar: [
      "Aguarda aprovação: chegou o dia da mensagem; abra a linha e decida.",
      "Programado: a próxima mensagem tem data marcada (coluna Próximo envio).",
      "Respondeu: o paciente respondeu e as mensagens pararam. Continue pela conversa.",
      "Voltou: pagou o sinal ou marcou consulta.",
      "Encerrado: terminou (o motivo aparece embaixo). Opt-out: pediu para não receber mais.",
    ],
  },
  "retorno.reabordagem.painel": {
    titulo: "Confira e aprove",
    paraQue:
      "Chegou o dia de mandar esta mensagem. Aqui você vê exatamente o que o paciente vai receber antes de decidir.",
    comoUsar: [
      "Escolha o modelo e confira os campos (o primeiro é o primeiro nome do paciente).",
      "Leia a prévia no balão.",
      "Clique em Aprovar envio, Pular este envio, Adiar 3 dias ou Encerrar.",
    ],
    dica: "À direita, em Envios anteriores, você vê o que já foi mandado para essa pessoa.",
  },
  "retorno.reabordagem.textoLivre": {
    titulo: "Janela de 24 h aberta",
    paraQue:
      "Quando o paciente mandou mensagem nas últimas 24 horas, o WhatsApp deixa a clínica escrever qualquer texto. Fora desse prazo, só dá para mandar um modelo aprovado pela Meta.",
    comoUsar: [
      "Marque a caixinha para escrever a mensagem do seu jeito em vez de usar o modelo.",
      "Escreva o texto e clique em Aprovar envio.",
    ],
    dica: "Essa opção só aparece enquanto a janela de 24 h está aberta.",
  },
  "retorno.reabordagem.modeloEnvio": {
    titulo: "Modelo",
    paraQue:
      "O texto pronto que vai ser enviado. Aqui só aparecem modelos aprovados pela Meta (dona do WhatsApp) e pelo Dr. João.",
    comoUsar: [
      "Escolha o modelo na lista.",
      "Preencha os campos que aparecem embaixo ({{1}}, {{2}}…). O {{1}} é o primeiro nome do paciente.",
      "Confira o resultado no balão de prévia.",
    ],
  },
  "retorno.reabordagem.aprovar": {
    titulo: "Aprovar envio",
    paraQue:
      "Manda esta mensagem para o paciente pelo WhatsApp e programa a próxima da cadência.",
    comoUsar: [
      "Confira o texto na prévia.",
      "Clique em Aprovar envio. A linha some da lista de aprovação e a mensagem entra na fila de envio.",
    ],
    dica: "Enquanto o envio pelo WhatsApp estiver desligado neste ambiente (antes da virada do sistema), aparece um aviso e nada sai para o paciente.",
  },
  "retorno.reabordagem.pular": {
    titulo: "Pular este envio",
    paraQue:
      "Não manda esta mensagem e passa direto para a próxima da cadência.",
    comoUsar: [
      'Clique em Pular este envio. Fica registrado como "pulado" em Envios anteriores.',
    ],
    dica: 'Se esta era a última mensagem, o sistema só espera alguns dias pela resposta e depois encerra como "sem resposta".',
  },
  "retorno.reabordagem.adiar3": {
    titulo: "Adiar 3 dias",
    paraQue: "Deixa esta mensagem para daqui a 3 dias, sem mandar nada agora.",
    comoUsar: [
      "Clique em Adiar 3 dias. A mensagem volta para aprovação nesse dia, às 10h.",
    ],
  },
  "retorno.reabordagem.encerrar": {
    titulo: "Encerrar",
    paraQue:
      "Para a reabordagem deste paciente de vez, marcando que ele desistiu. Nenhuma outra mensagem é programada.",
    comoUsar: ["Clique em Encerrar. A linha passa para o filtro Encerradas."],
    dica: 'Se o paciente marcou consulta ou pagou o sinal, use "Marcar que voltou" em vez de Encerrar.',
  },
  "retorno.reabordagem.adiar7": {
    titulo: "Adiar 7 dias",
    paraQue: "Empurra a próxima mensagem programada para daqui a 7 dias.",
    comoUsar: [
      "Clique em Adiar 7 dias. A nova data aparece na coluna Próximo envio.",
    ],
  },
  "retorno.reabordagem.voltou": {
    titulo: "Marcar que voltou",
    paraQue:
      "Encerra a reabordagem contando como sucesso: o paciente voltou (marcou consulta ou fechou).",
    comoUsar: [
      'Clique em Marcar que voltou. As mensagens param e a linha conta em "voltaram este mês".',
    ],
    dica: "Quando o paciente paga o sinal ou marca consulta no MedX, o sistema já faz isso sozinho.",
  },
  "retorno.reabordagem.abrirConversa": {
    titulo: "Abrir conversa",
    paraQue:
      "Leva para a conversa de WhatsApp deste paciente, na tela de Conversas.",
    comoUsar: ["Clique para ler o histórico ou responder o paciente."],
  },
  "retorno.reabordagem.enviosAnteriores": {
    titulo: "Envios anteriores",
    paraQue:
      "O que já foi mandado (ou pulado) para este paciente nesta reabordagem, com data e hora.",
    comoUsar: [
      "Só para consulta: leia antes de aprovar a próxima mensagem, para não repetir assunto.",
    ],
  },

  // ── Modelos de mensagem ──
  "retorno.modelos": {
    titulo: "Modelos de mensagem (templates)",
    paraQue:
      "Modelos são textos prontos registrados na Meta (a empresa dona do WhatsApp). Fora da janela de 24 h, a clínica só pode mandar mensagem usando um modelo aprovado pela Meta e também pelo Dr. João.",
    comoUsar: [
      "Veja na tabela a situação de cada modelo na Meta e com o Dr. João.",
      'Use "Sincronizar com a Meta" para atualizar essa situação.',
      'Use "+ Modelo" para registrar um modelo novo, e Editar para mudar um que já existe.',
    ],
    dica: "Um modelo só aparece para envio quando está Aprovado nas duas colunas (Meta e Dr. João).",
  },
  "retorno.modelos.sincronizar": {
    titulo: "Sincronizar com a Meta",
    paraQue:
      "Busca na conta da Meta todos os modelos da clínica e atualiza aqui a situação de cada um (aprovado, em análise ou rejeitado).",
    comoUsar: ['Clique e espere a mensagem "modelos atualizados da Meta".'],
    dica: 'Se o texto na Meta estiver diferente do daqui, o texto é trocado e o Dr. João precisa aprovar de novo. Modelos novos chegam com uso "Outro": clique em Editar para escolher o uso certo.',
  },
  "retorno.modelos.novo": {
    titulo: "+ Modelo",
    paraQue:
      "Abre o formulário para registrar aqui um modelo que já foi criado na conta da Meta.",
    comoUsar: [
      "Clique em + Modelo.",
      "Preencha nome, uso, categoria, status e o texto igualzinho ao da Meta.",
      "Clique em Salvar modelo.",
    ],
    dica: "Este botão não cria o modelo na Meta: lá ele é cadastrado à parte.",
  },
  "retorno.modelos.nome": {
    titulo: "Nome exato na Meta",
    paraQue:
      "O nome do modelo do jeito que está cadastrado na Meta. É por ele que o WhatsApp sabe qual texto mandar.",
    comoUsar: [
      "Digite só letras minúsculas, números e _ (por exemplo: reabordagem_preco_1).",
    ],
    dica: "Se o nome tiver qualquer diferença, a mensagem não sai.",
  },
  "retorno.modelos.uso": {
    titulo: "Uso",
    paraQue:
      "Diz em qual parte do sistema o modelo vai aparecer para ser escolhido.",
    comoUsar: [
      "Escolha, por exemplo, Reabordagem para aparecer nesta tela, ou Reativação para aparecer na tela de Reativação.",
    ],
  },
  "retorno.modelos.categoria": {
    titulo: "Categoria na Meta",
    paraQue:
      "O tipo do modelo para a Meta. Precisa ser igual ao que foi escolhido lá.",
    comoUsar: [
      "Marketing: mensagens para trazer o paciente de volta (reabordagem, reativação).",
      "Utilidade: avisos sobre algo que o paciente já tem, como lembrete de consulta.",
    ],
  },
  "retorno.modelos.status": {
    titulo: "Status na Meta",
    paraQue:
      "Se a Meta já aprovou o modelo. Só modelo Aprovado pode ser enviado.",
    comoUsar: [
      'Escolha a situação que aparece na conta da Meta. O botão "Sincronizar com a Meta" também atualiza isso sozinho.',
    ],
  },
  "retorno.modelos.texto": {
    titulo: "Texto do modelo",
    paraQue: "O texto da mensagem, igual ao cadastrado na Meta.",
    comoUsar: [
      "Copie o texto exatamente como está na Meta.",
      "Onde entra o primeiro nome do paciente, use {{1}}. Outros campos seguem {{2}}, {{3}}…",
    ],
  },
  "retorno.modelos.salvar": {
    titulo: "Salvar modelo",
    paraQue: "Guarda o modelo aqui no sistema.",
    comoUsar: [
      "Clique em Salvar modelo.",
      "Depois, o Dr. João precisa clicar em Aprovar texto na tabela.",
    ],
    dica: "Sempre que o texto muda, a aprovação do Dr. João cai e ele precisa aprovar de novo.",
  },
  "retorno.modelos.meta": {
    titulo: "Meta",
    paraQue:
      "Situação do modelo na Meta: Aprovado, Em análise, Rejeitado ou Não enviado.",
    comoUsar: [
      "Só modelos Aprovados podem ser usados. Para atualizar, clique em Sincronizar com a Meta.",
    ],
  },
  "retorno.modelos.drJoao": {
    titulo: "Dr. João",
    paraQue:
      "Se o Dr. João já leu e aprovou o texto. Nenhum modelo é usado sem essa aprovação.",
    comoUsar: [
      "Pendente: falta o Dr. João aprovar. Embaixo aparece quem aprovou.",
    ],
  },
  "retorno.modelos.acoes": {
    titulo: "Aprovar texto e Editar",
    paraQue: "Os botões de cada modelo da tabela.",
    comoUsar: [
      'Aprovar texto: o Dr. João confirma que o texto pode ser usado. "Retirar aprovação" desfaz.',
      "Editar: abre o formulário com os dados do modelo para corrigir.",
    ],
    dica: "Cada botão só aparece para quem tem permissão: aprovar é do Dr. João.",
  },

  // ── Pós-venda de protocolo ──
  "retorno.posvenda": {
    titulo: "Pós-venda de protocolo",
    paraQue:
      "Acompanha os orçamentos de protocolo indicados na consulta e quantos viraram venda. Quem não fecha em alguns dias entra numa sequência de mensagens, que segue as mesmas regras da reabordagem.",
    comoUsar: [
      'Na saída da consulta, a recepção registra o orçamento no MedX (é o "indicado").',
      'O sistema lê o MedX às 6h15 e às 18h15 e vê o que virou fatura (é o "fechado").',
      "Quem não fechou no prazo entra na sequência. Cada mensagem é aprovada na aba Cadência.",
      'Acompanhe a lista de Orçamentos e marque "Não fechou" quando for o caso.',
    ],
    dica: "O prazo em dias e se a sequência começa sozinha são ajustados no link Ajustar (tela de Regras).",
  },
  "retorno.posvenda.lerAgora": {
    titulo: "ler agora",
    paraQue:
      "Pede para o sistema ler agora os orçamentos e as faturas do MedX, sem esperar o horário normal.",
    comoUsar: [
      'Clique em "ler agora" e espere alguns segundos: os números se atualizam sozinhos.',
    ],
  },
  "retorno.posvenda.kpi.indicados": {
    titulo: "Indicados",
    paraQue:
      "Quantos orçamentos de protocolo foram registrados no MedX no período escolhido.",
    comoUsar: [
      "Mude o período (30, 90 ou 180 dias) nos botões ao lado de Orçamentos.",
    ],
  },
  "retorno.posvenda.kpi.fechados": {
    titulo: "Fechados",
    paraQue:
      "Quantos desses orçamentos viraram venda, ou seja, viraram fatura no MedX.",
    comoUsar: ["Só para acompanhar. O sistema percebe sozinho quando fecha."],
  },
  "retorno.posvenda.kpi.conversao": {
    titulo: "Conversão indicado → fechado",
    paraQue: "De cada 100 orçamentos indicados, quantos fecharam.",
    comoUsar: [
      "Use para acompanhar se as vendas de protocolo estão melhorando.",
    ],
  },
  "retorno.posvenda.kpi.valor": {
    titulo: "Valor fechado × indicado",
    paraQue:
      "Quanto em reais já fechou, comparado com o total que foi orçado no período.",
    comoUsar: [
      'O número grande é o valor fechado; o menor, depois de "de", é o total indicado.',
    ],
  },
  "retorno.posvenda.kpi.sequencia": {
    titulo: "Fechados depois da sequência",
    paraQue:
      "Quantos orçamentos fecharam depois que o paciente entrou na sequência de mensagens. Mostra o resultado do pós-venda.",
    comoUsar: ["Só para acompanhar."],
  },
  "retorno.posvenda.grupos": {
    titulo: "Por profissional e por protocolo",
    paraQue:
      "Mostra a conversão (indicado → fechado) separada por quem indicou e por tipo de protocolo ou procedimento.",
    comoUsar: [
      "Indicados: quantos orçamentos. Fechados: quantos viraram venda.",
      "Conversão: a porcentagem que fechou. Fechado (R$): o valor que entrou.",
    ],
  },
  "retorno.posvenda.orcamentos": {
    titulo: "Orçamentos",
    paraQue:
      "A lista dos orçamentos de protocolo do período, com a situação de cada um.",
    comoUsar: [
      "Use os filtros para achar o que precisa.",
      "Na linha, veja paciente, protocolo, valor e situação.",
      "Use os botões da direita para agir.",
    ],
  },
  "retorno.posvenda.filtroSituacao": {
    titulo: "Filtro por situação",
    paraQue: "Mostra só os orçamentos de uma situação.",
    comoUsar: [
      "Indicado · aguardando: ainda não fechou e ainda não entrou na sequência.",
      "Na sequência: está recebendo as mensagens de pós-venda.",
      "Fechado: virou venda. Não fechou: foi dado como perdido.",
      "Sem celular: o paciente não tem celular no MedX, então não dá para mandar mensagem.",
    ],
  },
  "retorno.posvenda.periodo": {
    titulo: "Período",
    paraQue:
      "Escolhe quantos dias para trás a tela mostra: muda os números do topo, as tabelas e a lista.",
    comoUsar: ["Clique em 30, 90 ou 180 dias."],
  },
  "retorno.posvenda.situacao": {
    titulo: "Situação",
    paraQue: "Em que pé está cada orçamento.",
    comoUsar: [
      "Na sequência: embaixo aparece em qual mensagem está e se está aguardando aprovação.",
      "Fechado: embaixo aparece a data em que fechou.",
      "Não fechou: embaixo aparece o motivo.",
    ],
  },
  "retorno.posvenda.acoes": {
    titulo: "Botões do orçamento",
    paraQue: "As ações de cada orçamento da lista.",
    comoUsar: [
      "Iniciar sequência: coloca o paciente na sequência de mensagens agora, sem esperar o prazo. Nada é enviado na hora: cada mensagem aparece para aprovação na aba Cadência.",
      "Conversa: abre a conversa de WhatsApp do paciente.",
      "Não fechou: pede o motivo e marca o orçamento como perdido. Se ele estava na sequência, as mensagens param.",
    ],
    dica: "Iniciar sequência precisa de um celular cadastrado no MedX.",
  },

  // ── Reativação ──
  "retorno.reativacao": {
    titulo: "Reativação",
    paraQue:
      "Reativação é chamar de volta pacientes que já foram da clínica e não voltaram. Todo dia o sistema prepara um lote (um grupo de mensagens) na voz do Dr. João, e uma pessoa confere e aprova antes de sair.",
    comoUsar: [
      "Monte o lote do dia: escolha o modelo e quantos contatos.",
      "Confira as mensagens: edite a frase ou tire quem não deve receber.",
      "Clique em Aprovar lote.",
      "Acompanhe as respostas e o funil.",
    ],
    dica: "Nada sai para o paciente sem alguém clicar em Aprovar lote. Quem responde cai na tela de Conversas.",
  },
  "retorno.reativacao.atualizarBase": {
    titulo: "Atualizar base pelo MedX",
    paraQue:
      "Relê a agenda do MedX para refazer a lista de pacientes sem retorno: quem entra, quem sai (por exemplo, quem já marcou consulta).",
    comoUsar: [
      "Clique e espere: leva alguns minutos, porque o MedX limita a velocidade da leitura.",
    ],
    dica: "O sistema já faz isso sozinho toda madrugada. Use o botão só se precisar da lista atualizada agora.",
  },
  "retorno.reativacao.funil": {
    titulo: "Funil da campanha",
    paraQue:
      "Mostra, somando desde o começo, quantos pacientes passaram por cada etapa da reativação.",
    comoUsar: [
      "Base tratada: todos os pacientes que o sistema analisou no MedX.",
      "Elegíveis: os que podem receber (sem consulta marcada, com telefone e sem pedido para não receber).",
      "Enviados: os que receberam a mensagem.",
      "Responderam: os que responderam.",
      "Agendaram: os que marcaram consulta ou pagaram o sinal depois de receber.",
    ],
  },
  "retorno.reativacao.respostas": {
    titulo: "Respostas classificadas",
    paraQue:
      "A inteligência artificial lê cada resposta dos pacientes e separa por tipo, para cada uma ir para o lugar certo.",
    comoUsar: [
      "Quer agendar: vai para Agenda e sinal.",
      "Objeção: vai para o banco de objeções. Dúvida: vai para Conversas.",
      "Caso clínico: vai para o Dr. João.",
      "Pediu para sair: o sistema registra e não manda mais (opt-out).",
    ],
  },
  "retorno.reativacao.medicao": {
    titulo: "Medição da etapa 1",
    paraQue:
      "Mostra o resultado em dinheiro da reativação: quantas consultas voltaram e quanto isso vale.",
    comoUsar: ["Só para acompanhar. Os números se atualizam sozinhos."],
  },
  "retorno.reativacao.retomadas": {
    titulo: "Consultas retomadas",
    paraQue:
      "Quantos pacientes receberam a mensagem e depois marcaram consulta no MedX ou pagaram o sinal.",
    comoUsar: ["Só para acompanhar."],
  },
  "retorno.reativacao.ticket": {
    titulo: "Ticket médio",
    paraQue:
      "O valor médio de uma consulta, usado para calcular quanto a reativação trouxe.",
    comoUsar: [
      'Quando aparece "definir", o valor da consulta ainda não foi preenchido na tela de Regras.',
    ],
  },
  "retorno.reativacao.receita": {
    titulo: "Consultas × ticket médio",
    paraQue:
      "Uma estimativa do dinheiro que a reativação trouxe: consultas retomadas vezes o valor médio da consulta.",
    comoUsar: ["Só para acompanhar. É uma conta aproximada."],
  },
  "retorno.reativacao.lote": {
    titulo: "Lote do dia",
    paraQue:
      "O grupo de mensagens de reativação de hoje. Primeiro o lote é montado como rascunho; só sai quando alguém aprova.",
    comoUsar: [
      "Escolha o modelo e quantos contatos e clique em Montar lote.",
      "Confira a lista: use Editar para mudar a frase e Tirar para tirar alguém.",
      "Clique em Aprovar lote para enviar, ou em Descartar lote para desistir.",
    ],
  },
  "retorno.reativacao.limite": {
    titulo: "Limite da Meta",
    paraQue:
      "A Meta (dona do WhatsApp) só deixa a clínica puxar conversa com um número máximo de pessoas novas por dia. A barra mostra quanto já foi usado hoje.",
    comoUsar: [
      "Não precisa fazer nada: o sistema não deixa passar do limite. Quando acaba, o próximo lote fica para amanhã.",
    ],
  },
  "retorno.reativacao.modelo": {
    titulo: "Modelo",
    paraQue:
      "O texto pronto que todos do lote vão receber. Só aparecem modelos de uso Reativação aprovados pela Meta e pelo Dr. João.",
    comoUsar: ["Escolha o modelo. A prévia do texto aparece logo abaixo."],
    dica: "Para cadastrar um modelo novo, use Reabordagem › Modelos de mensagem.",
  },
  "retorno.reativacao.quantidade": {
    titulo: "Quantos contatos",
    paraQue: "Quantos pacientes vão entrar no lote de hoje.",
    comoUsar: [
      "Digite o número. Ele não pode passar dos contatos livres de hoje (o limite da Meta).",
    ],
    dica: "Os pacientes mais fáceis de voltar (consultaram há menos tempo) entram primeiro.",
  },
  "retorno.reativacao.fraseIa": {
    titulo: "Frase personalizada pela IA",
    paraQue:
      "A inteligência artificial escreve uma frase diferente para cada paciente, no jeito de falar do Dr. João, que entra no lugar do {{2}} do modelo.",
    comoUsar: [
      "Deixe marcado para usar a IA. Desmarcado, cada um recebe uma frase padrão conforme o grupo (segmento) dele.",
    ],
    dica: "Só funciona se o modelo tiver o campo {{2}}. Você pode corrigir qualquer frase antes de aprovar.",
  },
  "retorno.reativacao.montar": {
    titulo: "Montar lote",
    paraQue:
      "Separa os contatos e prepara as mensagens do lote. Não envia nada.",
    comoUsar: [
      "Clique em Montar lote e espere. Depois, confira a lista que aparece.",
    ],
  },
  "retorno.reativacao.segmento": {
    titulo: "Segmento",
    paraQue: "O grupo do paciente, conforme a última vez que ele veio.",
    comoUsar: [
      "A: consultou há até 6 meses.",
      "B: consultou há mais tempo.",
      "C: agendou e não veio.",
    ],
  },
  "retorno.reativacao.itens": {
    titulo: "Editar e Tirar",
    paraQue:
      "Os botões de cada paciente do lote, para ajustar antes de aprovar.",
    comoUsar: [
      "Editar: muda a frase personalizada desse paciente. Depois clique em Salvar.",
      "Tirar: tira o paciente deste lote. Ele volta para a base e pode entrar em outro dia.",
    ],
  },
  "retorno.reativacao.aprovarLote": {
    titulo: "Aprovar lote",
    paraQue: "Envia a mensagem pelo WhatsApp para todos os pacientes do lote.",
    comoUsar: [
      "Confira a lista.",
      "Clique em Aprovar lote e confirme na janelinha.",
      "Leia o aviso verde com quantas mensagens saíram.",
    ],
    dica: "Quem não puder receber (limite do dia, envio desligado neste ambiente ou pedido para sair) não recebe e volta para a base.",
  },
  "retorno.reativacao.descartar": {
    titulo: "Descartar lote",
    paraQue:
      "Desiste deste lote sem enviar nada. Todos os pacientes voltam para a base.",
    comoUsar: ["Clique em Descartar lote. Depois você pode montar outro."],
  },
  "retorno.reativacao.base": {
    titulo: "Base sem retorno",
    paraQue:
      "A lista de pacientes que já vieram (ou agendaram) e não voltaram, tirada da agenda do MedX. É dela que saem os lotes.",
    comoUsar: [
      "Veja quando a base foi atualizada pela última vez.",
      "Veja quantos podem receber em cada segmento e quantos ficaram de fora e por quê.",
    ],
  },
  "retorno.reativacao.segmentos": {
    titulo: "Elegíveis por segmento",
    paraQue: "Quantos pacientes podem receber mensagem, em cada grupo.",
    comoUsar: [
      "A: consultou há até 6 meses. B: consultou há mais tempo. C: agendou e não veio.",
    ],
  },
  "retorno.reativacao.fora": {
    titulo: "Fora da reativação",
    paraQue:
      "Quantos pacientes ficaram de fora e o motivo: por exemplo, já tem consulta marcada, consultou há pouco, sem telefone ou pediu para não receber.",
    comoUsar: ["Só para consulta. Esses pacientes não entram em nenhum lote."],
  },
  "retorno.reativacao.baseLegal": {
    titulo: "Base legal",
    paraQue:
      "A justificativa pela lei de proteção de dados (LGPD) para a clínica mandar esta mensagem. Ela fica registrada em cada envio.",
    comoUsar: [
      'Só para consulta. Para mudar o texto, clique em "Editar nas regras".',
    ],
  },
  "retorno.reativacao.verContatos": {
    titulo: "Ver contatos da base",
    paraQue:
      "Mostra a lista de pacientes da base, com segmento, última consulta e situação.",
    comoUsar: [
      'Clique para abrir a lista. Clique em "Esconder contatos" para fechar.',
      "Clique no nome (quando for link) para abrir a conversa.",
    ],
  },
  "retorno.reativacao.historico": {
    titulo: "Lotes enviados",
    paraQue:
      "Os lotes que já foram aprovados, com quantos saíram, quantos responderam e quantos agendaram.",
    comoUsar: [
      'Só para acompanhar. "não saíram" são os que ficaram de fora na hora do envio e voltaram para a base.',
    ],
  },
} satisfies Record<`retorno.${string}`, TextoAjuda>;
