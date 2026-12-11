import type { TextoAjuda } from "./tipo";

/** Ajuda (?) da área "agenda": Agenda e sinal, Primeiros contatos, Confirmações, Vagas, Retornos e Faltas evitadas. Chaves com o prefixo "agenda.". */
export const agenda = {
  // ── S3 · Agenda e sinal ──
  "agenda.sinal": {
    titulo: "Agenda e sinal",
    paraQue:
      "Tela para marcar a 1ª consulta com sinal. Sinal é uma parte do valor da consulta que o paciente paga antes, pelo Pix (pagamento na hora pelo banco), para garantir o horário. Quando o Pix cai, a consulta é confirmada no MedX (o sistema de agenda da clínica) sozinha.",
    comoUsar: [
      'Clique em "+ Pré-reserva com sinal" (ou em "Agendar e cobrar sinal" na ficha da conversa).',
      "Escolha um horário livre: ele fica guardado no MedX e o Pix é gerado.",
      "Acompanhe o cartão do paciente andando no quadro, da esquerda para a direita.",
      'Quando ele chegar em "Confirmada no MedX", abra a conversa e envie a confirmação, que já fica pronta.',
    ],
    dica: "A tela se atualiza sozinha a cada 20 segundos. Mais abaixo ficam os Primeiros contatos.",
  },
  "agenda.sinal.conferir": {
    titulo: "Conferir pagamentos agora",
    paraQue:
      "O sistema confere sozinho, a cada 5 minutos, quem pagou o Pix e quem deixou vencer. Este botão faz essa conferência na hora, sem esperar.",
    comoUsar: [
      "Clique quando o paciente disser que já pagou e o cartão ainda não mudou de coluna.",
      "Espere alguns segundos: o quadro se atualiza sozinho.",
    ],
    dica: "Não cobra nem manda nada para o paciente. Só confirma no MedX o que foi pago e devolve para a agenda os horários com Pix vencido.",
  },
  "agenda.sinal.novaPreReserva": {
    titulo: "+ Pré-reserva com sinal",
    paraQue:
      "Abre o formulário para guardar um horário no MedX (pré-reserva) e gerar o Pix do sinal. O horário só fica garantido de vez quando o paciente paga.",
    comoUsar: [
      "Clique no botão e preencha o formulário que aparece logo abaixo.",
    ],
    dica: "Só aparece para quem tem permissão de cobrar. Vindo de uma conversa, o nome do paciente já vem preenchido.",
  },
  "agenda.sinal.regra": {
    titulo: "Regra do sinal",
    paraQue:
      "Mostra como o sinal é calculado: a porcentagem do valor da consulta, o valor final e por quantas horas o Pix vale. Também mostra a partir de quantos dias os horários são sugeridos.",
    comoUsar: [
      'Só leitura. Para mudar, clique em "Ajustar" (só quem pode editar as regras consegue mudar).',
      "À direita aparece quando foi a última conferência automática dos pagamentos e o que ela fez.",
    ],
  },
  "agenda.sinal.trava": {
    titulo: "Ambiente com trava",
    paraQue:
      "Antes do sistema entrar em uso de verdade, travas de segurança impedem gravar no MedX, cobrar ou mandar mensagens para pacientes reais.",
    comoUsar: [
      '"desligado": nada é gravado nem cobrado. Pode clicar à vontade.',
      '"somente teste": só funciona com pacientes e números de teste.',
      '"liberado": funciona de verdade.',
    ],
    dica: "Quem liga ou desliga as travas é a equipe BMS, no dia de entrar no ar.",
  },
  "agenda.sinal.coluna.aguardando": {
    titulo: "Pré-reserva aguardando Pix",
    paraQue:
      "Horário já guardado no MedX, esperando o paciente pagar o Pix. A etiqueta colorida mostra quanto tempo falta para o Pix vencer.",
    comoUsar: [
      '"Copiar Pix": copia o código copia e cola do Pix, para colar onde precisar.',
      '"Reenviar": manda de novo, na conversa do WhatsApp, a mensagem do horário e o Pix.',
      '"Cancelar": desfaz a pré-reserva, cancela o Pix e devolve o horário para a agenda.',
      '"Conversa": abre a conversa com o paciente.',
    ],
    dica: 'Se o Pix vencer, o sistema cancela sozinho em até 5 minutos e o cartão vai para a última coluna. O "Reenviar" só sai se o paciente escreveu nas últimas 24 horas.',
  },
  "agenda.sinal.coluna.paga": {
    titulo: "Sinal pago",
    paraQue:
      "O paciente pagou o Pix. Agora o sistema grava a confirmação da consulta no MedX.",
    comoUsar: [
      '"confirmando no MedX": normal, leva poucos minutos.',
      '"MedX falhou · nova tentativa": o sistema tenta de novo sozinho.',
      '"MedX travado neste ambiente": a trava de segurança está ligada, nada é gravado.',
      '"pago sem horário": o horário foi desmarcado antes do pagamento. Abra a conversa e combine um novo horário.',
    ],
  },
  "agenda.sinal.coluna.confirmada": {
    titulo: "Confirmada no MedX",
    paraQue:
      "Sinal pago e consulta confirmada no MedX. A mensagem de confirmação para o paciente já está escrita na conversa.",
    comoUsar: ['Clique em "Conversa", confira a mensagem pronta e envie.'],
    dica: "A confirmação não sai sozinha: só vai para o paciente quando você envia.",
  },
  "agenda.sinal.coluna.expirada": {
    titulo: "Expirada ou cancelada → reabordagem",
    paraQue:
      "Pré-reservas em que o Pix venceu sem pagamento ou que foram canceladas. O horário já voltou para a agenda.",
    comoUsar: [
      "Não precisa fazer nada aqui: esses contatos vão para a tela Reabordagem, onde a clínica tenta falar de novo com quem não fechou.",
      'Use "Conversa" se quiser ver o que foi conversado.',
    ],
    dica: "Mostra só os últimos 7 dias.",
  },
  "agenda.sinal.form": {
    titulo: "Nova pré-reserva com sinal",
    paraQue:
      "Guarda um horário livre no MedX para o paciente e gera o Pix do sinal. Se o contato ainda não tem ficha no MedX, ela é criada.",
    comoUsar: [
      "Confira o nome completo e, se tiver, o e-mail.",
      "Escolha o profissional e a data a partir da qual quer ver horários.",
      "Clique em um horário livre.",
      "Decida se a mensagem e o Pix já vão para a conversa.",
      'Clique em "Pré-reservar e gerar Pix".',
    ],
    dica: "Se o Pix não for gerado, a pré-reserva é desfeita sozinha para não prender o horário.",
  },
  "agenda.sinal.form.nome": {
    titulo: "Nome completo",
    paraQue: "O nome do paciente como vai ficar no MedX.",
    comoUsar: [
      "Escreva o nome completo (pelo menos 3 letras). Embaixo aparece se ele já está no MedX ou se será cadastrado agora.",
    ],
  },
  "agenda.sinal.form.email": {
    titulo: "E-mail (pagador do Pix)",
    paraQue:
      "O Mercado Pago, empresa que gera o Pix, pede um e-mail de quem vai pagar.",
    comoUsar: [
      "Escreva o e-mail do paciente. Se deixar em branco, o sistema usa o e-mail padrão da clínica, quando houver.",
    ],
  },
  "agenda.sinal.form.aPartir": {
    titulo: "A partir de",
    paraQue: "A data a partir da qual o sistema procura horários livres.",
    comoUsar: [
      "Escolha a data. Aparecem os horários livres dos 7 dias seguintes.",
    ],
    dica: "A data já vem sugerida pela regra do sinal (alguns dias à frente).",
  },
  "agenda.sinal.form.horarios": {
    titulo: "Horários livres no MedX",
    paraQue:
      "Os horários vagos do profissional escolhido, lidos agora do MedX.",
    comoUsar: [
      "Clique no horário que o paciente quer: ele fica destacado.",
      "Se não aparecer nenhum, mude a data ou o profissional.",
    ],
  },
  "agenda.sinal.form.enviar": {
    titulo: "Enviar a mensagem e o Pix na conversa agora",
    paraQue:
      "Com a caixa marcada, o sistema manda na conversa do WhatsApp uma mensagem com o horário, o valor e o prazo, e logo depois o código do Pix.",
    comoUsar: [
      'Deixe marcado para mandar junto com a pré-reserva. Clicar em "Pré-reservar e gerar Pix" é a sua aprovação do envio.',
      'Desmarque se preferir mandar depois, pelo botão "Reenviar" do cartão.',
    ],
    dica: 'O WhatsApp só deixa mandar mensagem livre se o paciente escreveu nas últimas 24 horas (a "janela de 24 h"). Com a janela fechada, a mensagem não sai.',
  },
  "agenda.sinal.form.criar": {
    titulo: "Pré-reservar e gerar Pix",
    paraQue:
      "Grava a pré-reserva no MedX, gera o Pix do sinal e, se você marcou, manda a mensagem na conversa.",
    comoUsar: [
      'Clique depois de escolher o horário. O cartão aparece na coluna "Pré-reserva aguardando Pix".',
    ],
    dica: "O botão fica cinza enquanto falta o horário, o nome ou o valor da consulta nas Regras.",
  },

  // ── A1 · Primeiros contatos ──
  "agenda.contatos": {
    titulo: "Primeiros contatos",
    paraQue:
      "Mostra quem mandou a 1ª mensagem para a clínica, de onde veio (anúncio, Instagram, indicação…) e até onde chegou: conversou, pré-reserva, sinal pago, veio à consulta.",
    comoUsar: [
      "Escolha o período (7, 30 ou 90 dias).",
      "Olhe os números do topo para ter a ideia geral.",
      "Use a tabela por origem para ver quais canais trazem mais pacientes.",
    ],
  },
  "agenda.contatos.periodo": {
    titulo: "Período",
    paraQue: "Define quantos dias para trás a tela conta.",
    comoUsar: [
      "Clique em 7, 30 ou 90 dias. Os números e as listas mudam na hora.",
    ],
  },
  "agenda.contatos.total": {
    titulo: "Primeiros contatos",
    paraQue:
      "Quantas pessoas mandaram a 1ª mensagem para a clínica no período.",
    comoUsar: ["Use como termômetro da procura."],
  },
  "agenda.contatos.sinal": {
    titulo: "Pagaram o sinal ou agendaram",
    paraQue:
      "De cada 100 primeiros contatos, quantos pagaram o sinal ou já têm consulta marcada.",
    comoUsar: [
      "Quanto maior, melhor: mostra quantas conversas viraram consulta marcada.",
    ],
  },
  "agenda.contatos.veio": {
    titulo: "Vieram à consulta",
    paraQue:
      "De cada 100 primeiros contatos, quantos chegaram a vir à consulta.",
    comoUsar: [
      "Compare com o número anterior: a diferença é quem marcou e ainda não veio ou faltou.",
    ],
  },
  "agenda.contatos.resposta": {
    titulo: "1ª resposta (mediana)",
    paraQue:
      "Tempo que a clínica levou para responder a 1ª mensagem. Mediana quer dizer que metade dos contatos foi respondida mais rápido que isso.",
    comoUsar: ["Quanto menor, melhor. Quem é respondido rápido marca mais."],
  },
  "agenda.contatos.semOrigem": {
    titulo: "Sem origem definida",
    paraQue: "Contatos em que o sistema não descobriu de onde a pessoa veio.",
    comoUsar: [
      "Abra a conversa e preencha a origem na ficha (pergunte ao paciente como conheceu a clínica).",
    ],
    dica: "Com a origem certa, dá para saber quais anúncios e canais valem a pena.",
  },
  "agenda.contatos.funil": {
    titulo: "Funil por origem",
    paraQue:
      "Para cada origem, quantos contatos chegaram a cada etapa: pré-reserva, sinal pago ou agendado e veio à consulta.",
    comoUsar: [
      "Leia cada linha da esquerda para a direita: o número entre parênteses é a porcentagem.",
      "Clique numa linha para ver só os contatos daquela origem na lista ao lado. Clique de novo para tirar o filtro.",
    ],
  },
  "agenda.contatos.lista": {
    titulo: "Contatos",
    paraQue:
      "Os primeiros contatos mais recentes (até 40), com a origem, o tempo de resposta e a etapa em que cada um está.",
    comoUsar: [
      "Clique no nome para abrir a conversa.",
      "A etiqueta à direita mostra a etapa (conversou, pré-reserva, sinal pago, veio, faltou ou desmarcou).",
      'Se houver um filtro de origem, clique em "limpar" para ver todos.',
    ],
  },

  // ── S4 · Confirmações ──
  "agenda.confirmacoes": {
    titulo: "Confirmações e vagas",
    paraQue:
      "Tela para evitar faltas: manda o lembrete das consultas pelo WhatsApp, cuida de quem quer remarcar, oferece horários vagos a quem está esperando e lembra os pacientes do retorno.",
    comoUsar: [
      'De manhã, na aba Lembretes, revise o lote do dia e clique em "Aprovar e enviar".',
      'Veja "Amanhã sem confirmação" e ligue para quem não confirmou.',
      "Ao longo do dia, cuide de quem quer remarcar e das vagas nas outras abas.",
    ],
    dica: "Nenhuma mensagem sai para o paciente sem uma pessoa aprovar.",
  },
  "agenda.confirmacoes.abas": {
    titulo: "Abas da tela",
    paraQue: "Separam as quatro partes da tela.",
    comoUsar: [
      "Lembretes: o lote diário de lembretes das consultas.",
      "Vagas e lista de espera: horários que ficaram livres e quem quer um horário mais cedo.",
      "Retornos: pacientes em acompanhamento que estão na hora de voltar.",
      "Faltas evitadas: quanto a clínica deixou de perder com faltas.",
    ],
  },
  "agenda.lembretes.atualizar": {
    titulo: "Atualizar lote",
    paraQue:
      "Lê de novo a agenda do MedX e põe no lote as consultas novas do dia. Tira quem foi desmarcado ou já confirmado no MedX.",
    comoUsar: [
      "Clique se alguém marcou uma consulta há pouco e ela ainda não apareceu na lista.",
    ],
    dica: "O lote já é montado sozinho às 7h30 e às 12h. Este botão não manda nada para o paciente.",
  },
  "agenda.lembretes.regra": {
    titulo: "Regra do lembrete",
    paraQue:
      "Mostra quantos dias antes da consulta o lembrete é enviado e se ele leva o Pix do sinal para quem ainda não pagou.",
    comoUsar: [
      'Só leitura. Para mudar, clique em "Ajustar" (só quem pode editar as regras consegue mudar).',
      "À direita aparece quando o lote foi montado pela última vez.",
    ],
  },
  "agenda.lembretes.trava": {
    titulo: "Ambiente com trava",
    paraQue:
      "Antes do sistema entrar em uso de verdade, travas de segurança impedem mandar WhatsApp, cobrar ou gravar no MedX para pacientes reais.",
    comoUsar: [
      '"desligado": nada sai. O lembrete fica como "Não saiu".',
      '"somente teste": só sai para números e pacientes de teste.',
      '"liberado": funciona de verdade.',
    ],
    dica: "Quem liga ou desliga as travas é a equipe BMS, no dia de entrar no ar.",
  },
  "agenda.lembretes.kpiLote": {
    titulo: "No lote para aprovar",
    paraQue:
      "Quantos lembretes estão prontos esperando a sua aprovação (inclui os que não saíram e vão tentar de novo).",
    comoUsar: ['Revise a lista abaixo e clique em "Aprovar e enviar".'],
  },
  "agenda.lembretes.kpiEnviados": {
    titulo: "Enviados",
    paraQue: "Quantos lembretes deste dia já foram enviados aos pacientes.",
    comoUsar: ["Só acompanhamento."],
  },
  "agenda.lembretes.kpiConfirmaram": {
    titulo: "Confirmaram (sim ou Pix)",
    paraQue:
      'Quantos pacientes responderam "sim" ou pagaram o Pix do sinal. Os dois contam como confirmação.',
    comoUsar: ["Só acompanhamento: a confirmação é gravada no MedX sozinha."],
  },
  "agenda.lembretes.kpiRemarcar": {
    titulo: "Querem remarcar",
    paraQue: "Pacientes que responderam ao lembrete pedindo outro horário.",
    comoUsar: [
      'Na lista, clique em "Remarcar" na linha do paciente e escolha o novo horário.',
    ],
  },
  "agenda.lembretes.kpiTaxa": {
    titulo: "Taxa de confirmação",
    paraQue: "De cada 100 lembretes enviados, quantos pacientes confirmaram.",
    comoUsar: ["Quanto maior, melhor. Quem não confirmou merece uma ligação."],
  },
  "agenda.lembretes.lote": {
    titulo: "Lote de lembretes",
    paraQue:
      "Lote de lembretes é a lista das consultas de um dia que vão receber o lembrete pelo WhatsApp. Ele é montado sozinho e só sai depois que alguém aprova.",
    comoUsar: [
      'Use as setas ‹ e › para ver outros dias. "lote de hoje" volta para o dia certo.',
      "Confira a lista: tire quem não deve receber.",
      'Escolha o modelo e clique em "Aprovar e enviar".',
    ],
  },
  "agenda.lembretes.modelo": {
    titulo: "Modelo do lembrete",
    paraQue:
      "O texto do lembrete. O WhatsApp só deixa a clínica puxar conversa com textos aprovados antes pela Meta (dona do WhatsApp). Esses textos se chamam modelos.",
    comoUsar: [
      "Escolha o modelo. O texto aparece logo abaixo para você conferir.",
    ],
    dica: "Os modelos são cadastrados em Reabordagem → Modelos de mensagem.",
  },
  "agenda.lembretes.aprovar": {
    titulo: "Aprovar e enviar",
    paraQue:
      "Manda o lembrete pelo WhatsApp para todos do lote. Quem tem sinal a pagar recebe o Pix na mesma mensagem.",
    comoUsar: [
      "Revise a lista e o modelo.",
      "Clique no botão e confirme.",
      'Quem não recebeu aparece como "Não saiu", com o motivo na linha.',
    ],
    dica: 'Clicando de novo, quem ficou como "Não saiu" ganha uma nova tentativa.',
  },
  "agenda.lembretes.colSinal": {
    titulo: "Sinal",
    paraQue:
      'O valor do Pix do sinal que vai junto com o lembrete. "já pago" ou "sem Pix" quer dizer que não haverá cobrança.',
    comoUsar: [
      'Antes de aprovar, clique em "tirar o Pix" ou "cobrar o sinal" para mudar só aquele paciente.',
    ],
    dica: "Sessões de aplicação não cobram sinal.",
  },
  "agenda.lembretes.colSituacao": {
    titulo: "Situação",
    paraQue: "Em que ponto está o lembrete de cada paciente.",
    comoUsar: [
      "No lote: vai sair quando você aprovar.",
      "Não saiu: não foi enviado; o motivo aparece embaixo.",
      "Enviado · aguardando: esperando a resposta.",
      "Confirmou ou Pagou o sinal: tudo certo; a confirmação vai para o MedX sozinha.",
      "Quer remarcar: precisa de você.",
    ],
  },
  "agenda.lembretes.botoes": {
    titulo: "Botões da linha",
    paraQue: "Ações para cada paciente do lote.",
    comoUsar: [
      "Tirar: o paciente não recebe o lembrete. Incluir: põe de volta.",
      "Remarcar: abre, no topo da tela, os horários livres para mudar a consulta.",
      "Lista de espera: para quem quer um horário mais cedo; aparece na aba Vagas quando abrir um horário.",
      "Conversa: abre a conversa com o paciente.",
    ],
  },
  "agenda.lembretes.amanha": {
    titulo: "Amanhã sem confirmação",
    paraQue:
      "Consultas de amanhã que ainda não foram confirmadas, mesmo quem não recebeu lembrete.",
    comoUsar: [
      'Ligue ou mande mensagem pela "Conversa" para cada um.',
      'Se o paciente pedir, clique em "Remarcar".',
      '"Imprimir" gera a lista em papel, para usar se o sistema ficar fora do ar.',
    ],
    dica: "Imprima no fim do dia: se algo travar, a lista em papel garante as ligações.",
  },

  // ── Remarcar ──
  "agenda.remarcar": {
    titulo: "Remarcar",
    paraQue:
      "Muda a consulta do paciente para outro horário livre, direto no MedX. O horário antigo vira uma vaga para a lista de espera.",
    comoUsar: [
      "Escolha a data a partir da qual quer ver horários.",
      "Clique no novo horário.",
      'Clique em "Remarcar" para gravar no MedX.',
    ],
    dica: "O sinal já pago vai junto para o novo horário. Se não aparecer o profissional, remarque direto no MedX.",
  },
  "agenda.remarcar.confirmar": {
    titulo: "Remarcar",
    paraQue: "Grava no MedX o novo horário da consulta.",
    comoUsar: [
      "Confira a data e a hora e clique. A mensagem avisando o paciente fica pronta na conversa.",
    ],
    dica: "A mensagem não sai sozinha: abra a conversa e envie.",
  },

  // ── Vagas e lista de espera ──
  "agenda.vagas.abertas": {
    titulo: "Vagas abertas",
    paraQue:
      "Horários dos próximos 30 dias que ficaram livres: desmarcados no MedX ou liberados por remarcação. Embaixo de cada vaga aparecem as pessoas da lista de espera que servem para ela.",
    comoUsar: [
      '"Oferecer": manda uma mensagem no WhatsApp perguntando se a pessoa quer o horário.',
      'Quando ela responder que quer, clique em "Marcar no MedX".',
      '"Marcar": marca direto, para quem já combinou por telefone.',
      '"descartar": tira a vaga desta lista (não muda nada no MedX).',
    ],
    dica: "Marcar grava no MedX: se a pessoa já tinha consulta, ela é remarcada para a vaga. A mensagem de confirmação fica pronta na conversa.",
  },
  "agenda.vagas.espera": {
    titulo: "Lista de espera",
    paraQue:
      "Pessoas que querem um horário, ou querem adiantar a consulta que já têm, assim que abrir uma vaga.",
    comoUsar: [
      "A pessoa entra pela ficha da conversa ou pela linha do lembrete.",
      '"Conversa" abre a conversa com ela.',
      '"Tirar" tira a pessoa da lista: o sistema pede o motivo (ex.: marcou por telefone, desistiu).',
    ],
  },

  // ── A5 · Retornos ──
  "agenda.retornos.ciclo": {
    titulo: "Ciclo de retorno",
    paraQue:
      "Retorno no ciclo é a volta do paciente em acompanhamento depois de um certo número de dias. Esta faixa mostra a cada quantos dias e com quanta antecedência o paciente entra na lista.",
    comoUsar: [
      'Só leitura. Para mudar, clique em "Ajustar" (só quem pode editar as regras consegue mudar).',
      "A lista é atualizada sozinha toda madrugada.",
    ],
  },
  "agenda.retornos.kpiParaEnviar": {
    titulo: "Para enviar",
    paraQue: "Pacientes na hora do retorno que ainda não receberam o lembrete.",
    comoUsar: ['Revise a lista e clique em "Aprovar e enviar".'],
  },
  "agenda.retornos.kpiEnviados": {
    titulo: "Enviados aguardando",
    paraQue:
      "Lembretes de retorno já enviados, esperando o paciente responder.",
    comoUsar: ["Só acompanhamento."],
  },
  "agenda.retornos.kpiResponderam": {
    titulo: "Responderam · marcar",
    paraQue:
      "Pacientes que responderam ao lembrete de retorno. Eles esperam que a clínica marque a consulta.",
    comoUsar: ["Abra a conversa de cada um e combine o horário."],
  },
  "agenda.retornos.kpiAgendaram": {
    titulo: "Agendaram (30 dias)",
    paraQue:
      "Dos lembretes de retorno enviados nos últimos 30 dias, quantos pacientes marcaram consulta.",
    comoUsar: ["Só acompanhamento: mostra se o lembrete está funcionando."],
  },
  "agenda.retornos.lista": {
    titulo: "Retornos no ciclo",
    paraQue:
      "Lista dos pacientes que estão na hora de voltar e ainda não têm consulta marcada.",
    comoUsar: [
      "Revise a lista: adie ou tire quem não deve receber agora.",
      'Escolha o modelo e clique em "Aprovar e enviar".',
    ],
    dica: "Quem marca consulta sai da lista sozinho. Passados 30 dias do vencimento sem voltar, o paciente vai para a Reativação.",
  },
  "agenda.retornos.modelo": {
    titulo: "Modelo do retorno",
    paraQue:
      "O texto do lembrete de retorno, já aprovado pela Meta (dona do WhatsApp). Só textos aprovados podem puxar conversa.",
    comoUsar: [
      "Escolha o modelo. O texto aparece logo abaixo para você conferir.",
    ],
    dica: "Os modelos são cadastrados em Reabordagem → Modelos.",
  },
  "agenda.retornos.enviar": {
    titulo: "Aprovar e enviar",
    paraQue:
      'Manda o lembrete de retorno pelo WhatsApp para todos que estão "Para enviar".',
    comoUsar: [
      "Revise a lista e o modelo, clique e confirme. Quem não recebeu fica com o motivo na linha.",
    ],
    dica: "Nada sai sem este clique.",
  },
  "agenda.retornos.situacao": {
    titulo: "Situação",
    paraQue: "Em que ponto está o retorno de cada paciente.",
    comoUsar: [
      "Para enviar: entra no próximo envio.",
      "Enviado: esperando a resposta.",
      "Respondeu · marcar: combine o horário na conversa.",
      "Adiado ou Fora: não entra no envio.",
    ],
  },
  "agenda.retornos.botoes": {
    titulo: "Botões da linha",
    paraQue: "Ações para cada paciente da lista.",
    comoUsar: [
      "Adiar 15 dias: o paciente sai do envio e volta sozinho daqui a 15 dias.",
      "Tirar: o paciente não recebe o lembrete. Incluir: põe de volta.",
      "Conversa: abre a conversa com o paciente.",
    ],
  },

  // ── A6 · Faltas evitadas ──
  "agenda.medicao.conta": {
    titulo: "Como conta",
    paraQue:
      "Explica a conta das faltas evitadas: compara a perda de horários de agora com a perda de antes do painel e transforma a diferença em consultas e em reais.",
    comoUsar: [
      "Horário perdido = faltas + desmarcados que não foram preenchidos por outra pessoa.",
      'O valor em reais usa o preço médio da consulta (ticket). Para mudar, clique em "Ajustar".',
    ],
    dica: "Conta só consultas que já passaram, lidas da agenda do MedX.",
  },
  "agenda.medicao.periodo": {
    titulo: "Período",
    paraQue: "Define quantos dias para trás a conta considera.",
    comoUsar: ["Clique em 30, 60 ou 90 dias."],
  },
  "agenda.medicao.perdaAgora": {
    titulo: "Perda de horários agora",
    paraQue:
      "De cada 100 consultas marcadas no período, quantos horários foram perdidos por falta ou desmarcação.",
    comoUsar: [
      "Quanto menor, melhor. Compare com o número de antes do painel.",
    ],
  },
  "agenda.medicao.antes": {
    titulo: "Antes do painel",
    paraQue:
      "A perda de horários que a clínica tinha antes de usar o painel, medida no diagnóstico.",
    comoUsar: ["É a base de comparação. Não muda sozinha."],
  },
  "agenda.medicao.evitadas": {
    titulo: "Faltas evitadas",
    paraQue:
      "Quantas consultas a clínica deixou de perder no período, comparando com antes do painel.",
    comoUsar: ["Só acompanhamento."],
  },
  "agenda.medicao.valor": {
    titulo: "Em consultas (× ticket)",
    paraQue:
      "As faltas evitadas transformadas em dinheiro: número de faltas evitadas vezes o preço médio da consulta.",
    comoUsar: ["Só acompanhamento."],
  },
  "agenda.medicao.agenda": {
    titulo: "Agenda no período",
    paraQue:
      "Os números da agenda no período: marcados, quem veio, quem faltou, desmarcados e vagas reaproveitadas pela lista de espera.",
    comoUsar: [
      'Só leitura. "Horários perdidos" é o que entra na conta da perda.',
    ],
  },
  "agenda.medicao.lembretes": {
    titulo: "Lembretes e sinal",
    paraQue:
      "Mostra o efeito dos lembretes e do sinal: quantos confirmaram, quantos remarcaram em vez de faltar e quantos faltaram mesmo assim.",
    comoUsar: [
      "Só leitura. O número entre parênteses é a porcentagem sobre os lembretes enviados.",
    ],
  },
} satisfies Record<`agenda.${string}`, TextoAjuda>;
