import type { TextoAjuda } from "./tipo";

/** Ajuda (?) da área "estoque": Aplicações (S8), Estoque e compras (S9). Chaves com o prefixo "estoque.". */
export const estoque = {
  // ── Aplicações (S8) ──
  "estoque.aplic": {
    titulo: "Aplicações",
    paraQue:
      "Tela da enfermagem para acompanhar os protocolos: pacotes de sessões que o paciente comprou (por exemplo, soroterapia ou injetável). Mostra quem vem hoje, quantas sessões cada um já fez e o que falta marcar.",
    comoUsar: [
      "De manhã, abra a aba Hoje e veja as sessões do dia.",
      "Depois de cada aplicação, dê a baixa da sessão no Controle de Sessões do MedX e, na aba Baixa por dose, confirme os insumos usados.",
      "Uma vez por semana, abra a aba Tratamentos e programe as sessões que faltam.",
    ],
    dica: "Os números vêm do MedX. O painel lê o MedX sozinho às 6h40, 12h40 e 18h40.",
  },
  "estoque.aplic.abas": {
    titulo: "Abas de Aplicações",
    paraQue: "Separam a tela em quatro partes, uma para cada tarefa.",
    comoUsar: [
      "Hoje: as sessões marcadas para hoje.",
      "Tratamentos: cada paciente com protocolo em andamento, quantas sessões fez e o que precisa ser feito.",
      "Baixa por dose: confirmar os insumos (remédios e materiais) gastos em cada sessão.",
      "Protocolos: cadastro de quais procedimentos são protocolo, quantas sessões e de quantos em quantos dias.",
    ],
  },
  "estoque.aplic.ler": {
    titulo: "Ler agora",
    paraQue: "Pede ao painel uma leitura nova do MedX agora, sem esperar o horário automático.",
    comoUsar: [
      "Clique em \"ler agora\".",
      "Espere: a leitura costuma levar de 1 a 5 minutos, e os números se atualizam sozinhos quando ela termina.",
      "Depois de incluir ou mudar protocolos, a leitura seguinte procura as vendas dos últimos 180 dias e pode levar até uns 20 minutos. Se for interrompida, a próxima continua de onde parou.",
    ],
    dica: "Use depois de dar baixa em sessões no MedX, para ver o andamento atualizado. Só lê: não muda nada no MedX.",
  },
  "estoque.aplic.kpi.hoje": {
    titulo: "Sessões hoje",
    paraQue: "Quantas sessões de protocolo estão na agenda de hoje.",
    comoUsar: ["Clique no quadrado para abrir a lista das sessões de hoje (o total embaixo é o mesmo do quadrado). Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Veja a lista completa na aba Hoje."],
  },
  "estoque.aplic.kpi.atrasados": {
    titulo: "Tratamentos atrasados",
    paraQue:
      "Pacientes que ainda têm sessões para fazer, não têm nenhuma marcada e já passaram da data em que deveriam voltar (última sessão + intervalo do protocolo).",
    comoUsar: ["Clique no quadrado para abrir a lista com cada paciente que forma o número (o total embaixo é o mesmo do quadrado). Clique em Ver para ir até o tratamento. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Abra a aba Tratamentos, filtro \"Pedem ação\".", "Clique em Programar no paciente para marcar as próximas sessões."],
  },
  "estoque.aplic.kpi.faltas": {
    titulo: "Faltaram e não remarcaram",
    paraQue: "Pacientes que faltaram na última sessão marcada e ainda não têm outra sessão na agenda.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada paciente que forma o número (o total embaixo é o mesmo do quadrado). Clique em Ver para ir até o tratamento. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Na aba Tratamentos, clique em \"Mensagem de falta\" no paciente para oferecer uma nova data."],
  },
  "estoque.aplic.kpi.aProgramar": {
    titulo: "Com sessões a programar",
    paraQue: "Pacientes que têm sessões compradas que ainda não estão marcadas na agenda.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada paciente que forma o número (o total embaixo é o mesmo do quadrado). Clique em Ver para ir até o tratamento. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Na aba Tratamentos, clique em Programar no paciente."],
  },
  "estoque.aplic.kpi.semBaixa": {
    titulo: "Sessões sem baixa no MedX",
    paraQue:
      "Sessões em que o paciente veio, mas ninguém deu a baixa no Controle de Sessões do MedX. \"Dar baixa\" é registrar no MedX que a sessão foi feita. Sem ela, a sessão não conta.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada paciente que forma o número (o total embaixo é o mesmo do quadrado). Clique em Ver para ir até o tratamento. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Abra o Controle de Sessões do MedX e registre a sessão (lote, validade, local e biometria).", "Depois clique em \"ler agora\" para o número baixar."],
  },
  "estoque.aplic.kpi.fim": {
    titulo: "Fim de tratamento a avisar",
    paraQue: "Pacientes que estão na última sessão (ou quase) e ainda não receberam o aviso de fim de tratamento.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada paciente que forma o número (o total embaixo é o mesmo do quadrado). Clique em Ver para ir até o tratamento. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Na aba Tratamentos, filtro \"Fim de tratamento\", clique em \"Avisar fim\"."],
  },
  "estoque.aplic.hoje": {
    titulo: "Sessões de hoje",
    paraQue: "Lista das sessões de protocolo marcadas para hoje, com o horário, o paciente e qual sessão é (por exemplo, sessão 3 de 10).",
    comoUsar: [
      "A etiqueta à direita mostra a situação: Agendada, Chegou, Em aplicação, Aplicada ou Faltou.",
      "Se aparecer aviso vermelho de sessão anterior sem baixa, registre essa sessão no MedX.",
    ],
    dica: "É só para consulta. A baixa da sessão é sempre no Controle de Sessões do MedX.",
  },
  "estoque.aplic.tratamentos.filtros": {
    titulo: "Filtros dos tratamentos",
    paraQue: "Escolhem quais pacientes aparecem na lista.",
    comoUsar: [
      "Pedem ação: só quem precisa de algo agora (atrasado, a programar, sem baixa, faltou ou para conferir).",
      "Fim de tratamento: quem está terminando o protocolo.",
      "Todos em andamento: todos os pacientes com sessões restantes.",
    ],
    dica: "Clique na linha do paciente para ver as sessões já marcadas à frente.",
  },
  "estoque.aplic.tratamentos.situacao": {
    titulo: "Situação do tratamento",
    paraQue: "Etiquetas que mostram o que está pendente com o paciente.",
    comoUsar: [
      "Atrasado: já devia ter voltado e não tem sessão marcada.",
      "A programar: sessões compradas que ainda não estão na agenda.",
      "Sem baixa: veio, mas a sessão não foi registrada no MedX.",
      "Faltou: faltou na última sessão e não remarcou.",
      "Fim do tratamento / fim avisado: está terminando; mostra se o aviso já foi enviado.",
      "Conferir divisão: o paciente tem dois protocolos no mesmo tipo de agenda e o painel dividiu as sessões sozinho. Confira se está certo.",
    ],
  },
  "estoque.aplic.tratamentos.botoes": {
    titulo: "Botões de cada tratamento",
    paraQue: "Atalhos para resolver o que o paciente precisa. Só aparecem os botões que fazem sentido para aquela linha.",
    comoUsar: [
      "Mensagem de falta: deixa uma mensagem pronta na conversa do paciente oferecendo remarcar e abre a tela Conversas. Ela só sai quando você clicar em enviar. Só aparece para quem atende as conversas (recepção e direção).",
      "Programar: abre o quadro para marcar as sessões que faltam na agenda da enfermagem.",
      "Avisar fim: envia pelo WhatsApp a mensagem de fim de tratamento. O sistema pede confirmação antes. Só aparece para quem atende as conversas (recepção e direção).",
      "Conversa: abre a conversa do paciente. Só aparece para quem atende as conversas (a enfermagem não vê).",
    ],
    dica: "O \"Avisar fim\" só funciona se o modelo de mensagem de fim de tratamento estiver cadastrado e aprovado (Reabordagem → Modelos).",
  },
  "estoque.aplic.sessoesMarcadas": {
    titulo: "Sessões marcadas",
    paraQue: "As próximas sessões deste paciente que já estão na agenda do MedX.",
    comoUsar: ["Para mudar o dia ou o horário de uma sessão, clique em Remarcar e escolha um novo horário livre."],
    dica: "O botão Remarcar só aparece para quem marca na agenda (recepção e direção). A enfermagem não vê.",
  },
  "estoque.aplic.programar": {
    titulo: "Programar sessões",
    paraQue: "Marca de uma vez, na agenda da enfermagem do MedX, as sessões que ainda faltam para o paciente.",
    comoUsar: [
      "Confira a agenda, o dia e o horário da 1ª sessão, o intervalo e quantas sessões marcar.",
      "Clique em \"Conferir na agenda\" e veja a lista de datas.",
      "Se estiver tudo certo, clique em \"Criar sessões no MedX\".",
    ],
    dica: "Se aparecer o aviso de gravação no MedX desligada ou só teste, nada é criado no MedX para pacientes reais. Isso só será liberado no início do uso oficial.",
  },
  "estoque.aplic.programar.agenda": {
    titulo: "Agenda da enfermagem",
    paraQue: "Em qual agenda do MedX as sessões serão marcadas.",
    comoUsar: ["Normalmente já vem escolhida a agenda da enfermagem. Só troque se for marcar em outra agenda."],
  },
  "estoque.aplic.programar.intervalo": {
    titulo: "Intervalo (dias)",
    paraQue: "De quantos em quantos dias o paciente faz uma sessão. Vem do protocolo cadastrado.",
    comoUsar: ["Deixe como está, a não ser que o médico tenha pedido outro intervalo para este paciente."],
    dica: "Fim de semana e feriado são pulados sozinhos: a sessão vai para o próximo dia útil.",
  },
  "estoque.aplic.programar.qtd": {
    titulo: "Sessões",
    paraQue: "Quantas sessões marcar agora. Não passa do número de sessões que ainda faltam.",
    comoUsar: ["Diminua se quiser marcar só algumas agora e o resto depois."],
  },
  "estoque.aplic.programar.conferir": {
    titulo: "Conferir na agenda",
    paraQue:
      "Calcula as datas das sessões e olha na agenda da enfermagem se cada horário está livre. Nada é marcado ainda: é só uma prévia.",
    comoUsar: [
      "Clique e espere a lista aparecer.",
      "\"livre\": o horário está vago.",
      "\"horário sugerido\": o horário estava ocupado e o painel achou o vago mais perto.",
      "Para manter o horário ocupado mesmo assim, marque \"manter como encaixe\".",
    ],
    dica: "Se mudar a data, o horário, o intervalo ou a quantidade, confira de novo.",
  },
  "estoque.aplic.programar.criar": {
    titulo: "Criar sessões no MedX",
    paraQue: "Grava as sessões da lista conferida como agendamentos na agenda do MedX.",
    comoUsar: ["Só fica disponível depois de \"Conferir na agenda\".", "Clique uma vez e espere a mensagem de que as sessões foram programadas."],
    dica: "Com a gravação no MedX desligada (antes do uso oficial), nada é gravado e aparece um aviso.",
  },
  "estoque.aplic.protocolos": {
    titulo: "Protocolos de aplicação",
    paraQue:
      "Cadastro dos procedimentos do MedX que são protocolo (pacote de sessões), com quantas sessões têm e de quantos em quantos dias o paciente volta, como definido pelo Dr. João.",
    comoUsar: [
      "Para cadastrar vários de uma vez, use \"Cadastrar sugeridos\".",
      "Para um só, escolha o procedimento do MedX. Os campos já vêm preenchidos com uma sugestão.",
      "Ajuste sessões, intervalo e duração e clique em Incluir.",
      "Na tabela, dá para mudar o intervalo direto no número: digite e clique fora.",
    ],
    dica: "Só a direção pode alterar os protocolos.",
  },
  "estoque.aplic.protocolos.lote": {
    titulo: "Cadastrar sugeridos",
    paraQue:
      "Cadastrar de uma vez os protocolos que o painel reconhece pelo nome no MedX (soros, injetáveis, implantes, tirzepatida e pacotes como \"8 SEMANAS\" ou \"5 APLICAÇÕES\"), em vez de incluir um por um.",
    comoUsar: [
      "Clique em \"Cadastrar sugeridos\".",
      "Abre uma lista com sessões, intervalo, duração e tipo da agenda já preenchidos.",
      "Revise a lista e clique em Salvar.",
    ],
    dica: "Nada é salvo antes de você clicar em Salvar. Os procedimentos que já são protocolo não aparecem na lista. Depois de salvar, a próxima leitura procura as vendas desses protocolos nos últimos 180 dias.",
  },
  "estoque.aplic.protocolos.lote.lista": {
    titulo: "Revisar os protocolos sugeridos",
    paraQue: "Conferir cada sugestão antes de virar protocolo. Os números são um ponto de partida; quem decide é o Dr. João.",
    comoUsar: [
      "Desmarque a caixa da linha que não é protocolo (por exemplo, um suplemento vendido avulso).",
      "Ajuste sessões, intervalo (dias), duração (minutos) e o tipo da agenda direto na linha.",
      "A caixa do cabeçalho marca ou desmarca todas as linhas.",
      "Clique em \"Salvar\" para cadastrar só as linhas marcadas, ou em Cancelar para fechar sem salvar.",
    ],
    dica: "Pacote com o número no nome vira as sessões dele: \"(8 SEMANAS)\" semanal = 8 sessões a cada 7 dias; quinzenal = 4 a cada 14 dias; \"5 APLICAÇÕES\" = 5 sessões. Sem tipo da agenda, o painel não conta as sessões marcadas.",
  },
  "estoque.aplic.protocolos.procedimento": {
    titulo: "Procedimento do MedX",
    paraQue: "O nome do protocolo como ele está cadastrado e é vendido no MedX.",
    comoUsar: ["Escolha na lista. Os que já são protocolo não aparecem de novo."],
  },
  "estoque.aplic.protocolos.sessoes": {
    titulo: "Sessões",
    paraQue: "Quantas sessões o protocolo tem.",
    comoUsar: ["Digite o número de sessões.", "Se deixar vazio, vale o número que está no MedX."],
    dica: "Hoje o MedX costuma registrar só 1 sessão por protocolo; por isso o número daqui vale quando for maior.",
  },
  "estoque.aplic.protocolos.intervalo": {
    titulo: "Intervalo (dias)",
    paraQue: "De quantos em quantos dias o paciente deve fazer uma sessão. Serve para avisar atraso e para marcar as sessões.",
    comoUsar: ["Digite o número de dias definido pelo médico (por exemplo, 7 para uma vez por semana)."],
  },
  "estoque.aplic.protocolos.duracao": {
    titulo: "Duração (min)",
    paraQue: "Quanto tempo cada sessão ocupa na agenda da enfermagem.",
    comoUsar: ["Digite os minutos. O painel usa esse tempo ao marcar e ao procurar horário livre."],
  },
  "estoque.aplic.protocolos.tipos": {
    titulo: "Tipos da agenda",
    paraQue:
      "O MedX não liga o agendamento ao procedimento vendido. Por isso, aqui você diz quais tipos de agendamento (por exemplo, Soroterapia, Injetável) contam como sessão deste protocolo.",
    comoUsar: ["Use \"+ tipo da agenda\" para incluir um tipo.", "Clique no ✕ ao lado de um tipo para tirar."],
    dica: "Sem tipo da agenda, o painel não consegue contar as sessões marcadas deste protocolo.",
  },
  "estoque.aplic.protocolos.ativar": {
    titulo: "Desativar / ativar",
    paraQue: "Tira o protocolo do acompanhamento sem apagar o cadastro. O protocolo desativado fica apagadinho na tabela.",
    comoUsar: ["Clique em \"desativar\". Para voltar, clique em \"ativar\"."],
  },
  "estoque.aplic.dose": {
    titulo: "Dose por sessão",
    paraQue: "Quais itens do estoque (remédios e materiais) e quanto de cada um são gastos em uma sessão do protocolo.",
    comoUsar: [
      "Na linha do protocolo, escolha o item em \"+ item do estoque…\".",
      "Digite a quantidade usada por sessão e clique em Incluir.",
      "Para tirar um item, clique no ✕ dele.",
    ],
    dica: "É essa dose que aparece na aba Baixa por dose e na conta da divergência de saldo.",
  },
  "estoque.aplic.baixas.regra": {
    titulo: "Como funciona a baixa por dose",
    paraQue:
      "\"Baixa\" é tirar do estoque o que foi usado. A regra estoque.baixa_pelo_painel (decisão D8) diz quem faz isso: a enfermagem no MedX ou o painel.",
    comoUsar: [
      "Regra desligada (como está hoje): a enfermagem baixa os insumos no MedX e depois marca aqui \"Já baixei no MedX\".",
      "Regra ligada: o próprio painel grava a saída no estoque do MedX ao clicar \"Dar baixa no MedX\".",
    ],
    dica: "Só ligue a regra se a baixa da sessão no MedX não tirar os insumos sozinha. Senão o estoque sai duas vezes.",
  },
  "estoque.aplic.baixas.pendentes": {
    titulo: "Sessões aplicadas aguardando baixa",
    paraQue: "Sessões feitas nos últimos 14 dias em que ainda não foi confirmado o que saiu do estoque.",
    comoUsar: [
      "Confira os itens, a quantidade, o lote e a validade. O lote sugerido é o que vence primeiro; mude se usou outro.",
      "Dar baixa no MedX: o painel grava a saída no estoque do MedX (só aparece com a regra ligada).",
      "Já baixei no MedX: você já tirou os itens no MedX e só está registrando.",
      "Não usou: a sessão não gastou insumo.",
    ],
    dica: "Etiqueta \"travada\": a gravação no MedX ainda está desligada (antes do uso oficial). Baixe no MedX e marque \"Já baixei no MedX\".",
  },
  "estoque.aplic.baixas.resolvidas": {
    titulo: "Resolvidas",
    paraQue: "As últimas sessões já resolvidas e como foram resolvidas (pelo painel, no MedX ou sem insumo).",
    comoUsar: ["Só para consulta."],
  },
  "estoque.aplic.baixas.divergencia": {
    titulo: "Divergência de saldo",
    paraQue: "Compara o que deveria ter saído do estoque com o que de fato saiu no MedX, para achar baixa esquecida ou gasto a mais.",
    comoUsar: [
      "Esperado = sessões aplicadas × dose do protocolo.",
      "No MedX = quanto o saldo caiu nas leituras do painel.",
      "\"Faltou baixa no MedX\": saiu menos que o esperado. Procure a sessão sem baixa.",
      "\"Saiu mais que o previsto\": confira perda, quebra ou dose errada.",
    ],
    dica: "Precisa de 7 dias de leitura do saldo para começar a comparar.",
  },

  // ── Estoque (S9) ──
  "estoque.pagina": {
    titulo: "Estoque e compras",
    paraQue:
      "Mostra o estoque lido do MedX (o que tem, o que está acabando, o que vai vencer) e cuida dos pedidos de compra, da aprovação da direção até a entrega.",
    comoUsar: [
      "Todo dia, olhe a aba Estoque: zerados, abaixo do mínimo e lotes vencendo.",
      "Uma vez por semana, na aba Pedidos de compra, gere o pedido sugerido e mande para aprovação.",
      "Quando a mercadoria chegar, registre o recebimento e lance a entrada no MedX.",
    ],
    dica: "O painel lê o estoque do MedX sozinho a cada 2 horas durante o dia e às 23h50, e acompanha todos os itens do cadastro (menos os ocultos), para medir o consumo de cada um.",
  },
  "estoque.abas": {
    titulo: "Abas do Estoque",
    paraQue: "Separam a tela em três partes.",
    comoUsar: [
      "Estoque: saldo, mínimo, consumo e vencimentos de cada item.",
      "Pedidos de compra: os pedidos, da montagem até a entrega.",
      "Fornecedores: cadastro dos fornecedores, com contato e prazo de entrega.",
    ],
  },
  "estoque.ler": {
    titulo: "Ler o MedX agora",
    paraQue: "Pede uma leitura nova do estoque no MedX, sem esperar o horário automático.",
    comoUsar: ["Clique e espere de 2 a 5 minutos: o painel procura todos os itens do MedX, e os números se atualizam sozinhos quando termina."],
    dica: "Só lê. Não muda nada no MedX.",
  },
  "estoque.comoConta": {
    titulo: "Como conta",
    paraQue: "Explica de onde vêm os números calculados pelo painel.",
    comoUsar: [
      "Consumo por dia: quanto o saldo caiu de um dia para o outro, em média. Compra que chega não conta.",
      "Mínimo sugerido: quanto ter guardado para aguentar até a próxima entrega, com uns dias de folga.",
      "Prazo padrão: quantos dias o fornecedor leva para entregar, quando o item não tem prazo próprio.",
    ],
    dica: "\"Ajustar\" leva às Regras, onde a direção muda esses dias. Só aparece para quem tem acesso às Regras.",
  },
  "estoque.acompanhar": {
    titulo: "Acompanhar itens do MedX",
    paraQue:
      "O MedX não entrega a lista do estoque inteiro. Aqui você procura um item pelo nome e passa a acompanhá-lo no painel.",
    comoUsar: [
      "Digite pelo menos 2 letras do nome e clique em Buscar.",
      "Marque os itens que quer acompanhar.",
      "Clique em \"Acompanhar\".",
    ],
    dica: "O painel já lê sozinho todos os itens do cadastro do MedX (menos os ocultos). Use a busca para trazer de volta um item que alguém deixou de acompanhar, ou se algum item não aparecer. Os já acompanhados vêm marcados e não podem ser escolhidos de novo.",
  },
  "estoque.kpi.zerados": {
    titulo: "Zerados",
    paraQue: "Itens em uso com saldo zero ou negativo no MedX. Os zerados parados (sem nenhuma saída) não entram na conta.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada item ou lote que forma o número (nome, saldo, mínimo e validade; o total embaixo é o mesmo do quadrado). Clique em \"Ver item\" para ir até ele na tabela. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Peça compra com urgência: aba Pedidos de compra, \"Gerar pedido sugerido\"."],
  },
  "estoque.kpi.abaixo": {
    titulo: "Abaixo do mínimo",
    paraQue: "Itens com saldo menor que o mínimo cadastrado no MedX.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada item ou lote que forma o número (nome, saldo, mínimo e validade; o total embaixo é o mesmo do quadrado). Clique em \"Ver item\" para ir até ele na tabela. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Inclua no próximo pedido de compra."],
  },
  "estoque.kpi.repor": {
    titulo: "Repor (cobertura curta)",
    paraQue:
      "Itens que ainda têm saldo, mas no ritmo de uso atual vão acabar antes de uma nova compra chegar (prazo de entrega + dias de folga).",
    comoUsar: ["Clique no quadrado para abrir a lista com cada item ou lote que forma o número (nome, saldo, mínimo e validade; o total embaixo é o mesmo do quadrado). Clique em \"Ver item\" para ir até ele na tabela. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Inclua no próximo pedido de compra."],
  },
  "estoque.kpi.vencendo": {
    titulo: "Lotes vencendo",
    paraQue: "Lotes com saldo que vencem dentro do prazo mostrado.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada item ou lote que forma o número (nome, saldo, mínimo e validade; o total embaixo é o mesmo do quadrado). Clique em \"Ver item\" para ir até ele na tabela. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Veja a lista em Vencimentos e use esses lotes primeiro."],
  },
  "estoque.kpi.vencidos": {
    titulo: "Vencidos com saldo",
    paraQue: "Lotes já vencidos que ainda aparecem com saldo no MedX.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada item ou lote que forma o número (nome, saldo, mínimo e validade; o total embaixo é o mesmo do quadrado). Clique em \"Ver item\" para ir até ele na tabela. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Separe o produto para não usar.", "Faça o descarte e a baixa no MedX, como de costume na clínica."],
  },
  "estoque.kpi.semMinimo": {
    titulo: "Itens sem mínimo no MedX",
    paraQue: "Quantos itens acompanhados não têm estoque mínimo cadastrado no MedX. Sem mínimo, o alerta de \"abaixo do mínimo\" não funciona.",
    comoUsar: ["Clique no quadrado para abrir a lista com cada item ou lote que forma o número (nome, saldo, mínimo e validade; o total embaixo é o mesmo do quadrado). Clique em \"Ver item\" para ir até ele na tabela. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Use o \"Mínimo sugerido\" da tabela como base e cadastre o mínimo no MedX."],
  },
  "estoque.excel": {
    titulo: "Baixar o estoque em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com os itens do estoque que estão na lista agora, para conferir no papel, contar o estoque ou mandar para alguém.",
    comoUsar: [
      "Escolha o filtro (Pedem ação, Todos, Ok, Sem consumo) ou busque um item, se quiser só uma parte.",
      "Clique no botão \"Excel\", ao lado do filtro.",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "A planilha traz todos os itens da lista, mesmo os que estão escondidos atrás do \"Ver tudo\", com saldo, mínimos, consumo, cobertura e situação.",
  },
  "estoque.pedidos.excel": {
    titulo: "Baixar os pedidos em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com os pedidos de compra da lista, um item por linha, para conferir a entrega ou mandar para alguém.",
    comoUsar: [
      "Escolha \"Em andamento\" ou \"Todos (45 dias)\".",
      "Clique no botão \"Excel\".",
      "Abra o arquivo que foi baixado. Cada linha é um item de um pedido, com o número do pedido, o fornecedor e a situação.",
    ],
    dica: "As quantidades e os custos já vêm como número, prontos para somar no Excel.",
  },
  "estoque.aplic.tratamentos.excel": {
    titulo: "Baixar os tratamentos em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com os tratamentos da lista, para acompanhar as sessões fora do painel ou mandar para alguém.",
    comoUsar: [
      "Escolha o filtro (Pedem ação, Fim de tratamento ou Todos em andamento).",
      "Clique no botão \"Excel\".",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "A planilha traz paciente, protocolo, sessões feitas, próxima sessão e a situação de cada tratamento.",
  },
  "estoque.filtros": {
    titulo: "Filtros do estoque",
    paraQue: "Escolhem quais itens aparecem na tabela.",
    comoUsar: [
      "Pedem ação: saldo negativo, zerados, abaixo do mínimo e para repor.",
      "Todos: todos os itens acompanhados.",
      "Ok: itens com estoque suficiente.",
      "Sem consumo: itens em que o painel ainda não viu o saldo cair, incluindo os zerados parados.",
    ],
    dica: "Use a caixa \"Buscar item…\" para achar um item pelo nome.",
  },
  "estoque.col.item": {
    titulo: "Item",
    paraQue: "Nome, apresentação, marca e a próxima data de vencimento do item.",
    comoUsar: ["Clique na linha do item para ver os lotes, a conta do consumo e os dados de compra."],
  },
  "estoque.col.minimoMedx": {
    titulo: "Mínimo MedX",
    paraQue: "O estoque mínimo cadastrado no MedX: abaixo dele, o item precisa ser comprado.",
    comoUsar: ["Para mudar, altere o cadastro do item no MedX."],
  },
  "estoque.col.minimoSugerido": {
    titulo: "Mínimo sugerido",
    paraQue: "O mínimo que o painel calcula pelo uso real: consumo por dia × (prazo de entrega + dias de folga).",
    comoUsar: ["Compare com o Mínimo MedX.", "Quando aparecer \"rever no MedX\", a diferença é grande: vale ajustar o mínimo no MedX."],
  },
  "estoque.col.consumo": {
    titulo: "Consumo/dia",
    paraQue: "Quanto do item se gasta por dia, em média. Vem da queda do saldo de um dia para o outro.",
    comoUsar: ["Só consulta.", "Aparece \"—\" enquanto não houver 7 dias de leitura."],
  },
  "estoque.col.cobertura": {
    titulo: "Cobertura",
    paraQue: "Para quantos dias o saldo atual dá, no ritmo de uso de hoje.",
    comoUsar: ["Se a cobertura for menor que o prazo de entrega, peça compra."],
  },
  "estoque.col.situacao": {
    titulo: "Situação",
    paraQue: "Resumo de como está o item.",
    comoUsar: [
      "Saldo negativo: o MedX mostra menos que zero, porque saiu mais do que entrou. Falta lançar no MedX a entrada de uma compra. Corrija lá e veja se precisa comprar.",
      "Zerado: saldo zero de um item que a clínica usa (teve saída). Peça compra.",
      "Zerado parado: saldo zero e nenhuma saída desde que o painel começou a ler o estoque. Parece item que a clínica não usa mais: não entra em \"Pedem ação\", no número do menu nem no pedido sugerido. Se não usa mesmo, marque o item como oculto no MedX e ele sai do painel.",
      "Abaixo do mínimo: saldo menor que o mínimo do MedX.",
      "Repor: vai acabar antes de a compra chegar.",
      "Ok: estoque suficiente.",
      "Sem consumo medido: o painel ainda não viu o item ser usado.",
    ],
    dica: "Quando aparece \"vencido\" em vermelho, parte do saldo está vencida.",
  },
  "estoque.lotes": {
    titulo: "Lotes (FEFO)",
    paraQue:
      "Os lotes do item com saldo e validade. FEFO quer dizer: usar primeiro o que vence primeiro, para nada vencer na prateleira.",
    comoUsar: ["Use o lote marcado \"usar primeiro\".", "Lote marcado \"vencido\" não deve ser usado."],
  },
  "estoque.calculo": {
    titulo: "Cálculo",
    paraQue: "Mostra os números usados nas contas deste item: quanto saiu nos dias com leitura e o prazo de entrega usado.",
    comoUsar: [
      "Só consulta.",
      "\"(do fornecedor)\" quer dizer que o item não tem prazo próprio e usa o prazo do fornecedor dele.",
      "\"(padrão)\" quer dizer que usa o prazo geral das Regras.",
    ],
  },
  "estoque.prazo": {
    titulo: "Prazo de entrega deste item",
    paraQue: "Quantos dias o fornecedor leva para entregar este item. Entra na conta do mínimo sugerido, do \"repor\" e da data prevista de entrega do pedido.",
    comoUsar: ["Digite o número de dias e clique fora do campo para salvar.", "Deixe vazio para usar o prazo do fornecedor (ou, se ele não tiver, o prazo padrão)."],
    dica: "Ordem usada: prazo deste item → prazo do fornecedor → prazo padrão das Regras.",
  },
  "estoque.deixar": {
    titulo: "Deixar de acompanhar",
    paraQue: "Tira o item da lista do painel, de vez: ele não volta sozinho na leitura seguinte. Só aparece para itens sem mínimo no MedX.",
    comoUsar: ["Clique e confirme."],
    dica: "Se precisar dele de novo, procure em \"Acompanhar itens do MedX\". Item com mínimo no MedX que a clínica não usa mais: marque como oculto no MedX.",
  },
  "estoque.compraDoItem": {
    titulo: "Compra",
    paraQue: "Dados de compra do item, usados para montar o pedido sugerido.",
    comoUsar: [
      "Escolha o fornecedor de quem a clínica compra este item.",
      "Se quiser, escolha também um fornecedor alternativo (para quando o principal estiver bloqueado).",
      "Marque \"controlado\" se o item exige receita.",
      "Digite o custo de uma unidade e clique fora do campo.",
    ],
    dica: "Item sem fornecedor não entra no pedido sugerido. Se o fornecedor dele estiver bloqueado ou inativo e não houver alternativo, também fica de fora.",
  },
  "estoque.fornecedorAlternativo": {
    titulo: "Fornecedor alternativo",
    paraQue: "Um segundo fornecedor para este item. Quando o principal está bloqueado ou inativo, o pedido sugerido usa o alternativo.",
    comoUsar: ["Primeiro escolha o fornecedor principal.", "Depois escolha o alternativo na lista ao lado. Salva sozinho."],
    dica: "O alternativo tem de ser diferente do principal. Só a direção muda isso.",
  },
  "estoque.controlado": {
    titulo: "Controlado (exige receita)",
    paraQue: "Remédio controlado só pode ser comprado com receita ou notificação. O pedido com esse item só é aprovado com a receita anexada.",
    comoUsar: ["Marque a caixa se o item é controlado."],
  },
  "estoque.vencimentos": {
    titulo: "Vencimentos",
    paraQue: "Lotes vencidos que ainda têm saldo e lotes que vencem em breve.",
    comoUsar: ["Etiqueta vermelha \"vencido\": separe e não use.", "Etiqueta amarela com data: use esse lote antes dos outros."],
  },

  // ── Pedidos de compra ──
  "estoque.pedidos.kpi.rascunhos": {
    titulo: "Rascunhos",
    paraQue: "Pedidos que ainda estão sendo montados e não foram mandados para a aprovação.",
    comoUsar: ["Clique no quadrado para abrir a lista dos pedidos que formam o número (o total embaixo é o mesmo do quadrado). Clique em \"Ver pedido\" para ir até ele. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Revise os itens e as quantidades e clique em \"Mandar para aprovação\"."],
  },
  "estoque.pedidos.kpi.aguardando": {
    titulo: "Aguardando aprovação",
    paraQue: "Pedidos esperando a direção (Dra. Renata) aprovar.",
    comoUsar: ["Clique no quadrado para abrir a lista dos pedidos que formam o número (o total embaixo é o mesmo do quadrado). Clique em \"Ver pedido\" para ir até ele. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Quem é da direção: abra o pedido e clique em Aprovar ou Devolver."],
  },
  "estoque.pedidos.kpi.paraEnviar": {
    titulo: "Aprovados para enviar",
    paraQue: "Pedidos aprovados que ainda não foram mandados ao fornecedor.",
    comoUsar: ["Clique no quadrado para abrir a lista dos pedidos que formam o número (o total embaixo é o mesmo do quadrado). Clique em \"Ver pedido\" para ir até ele. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Abra o pedido, mande o texto ao fornecedor e clique em \"Marcar como enviado\"."],
  },
  "estoque.pedidos.kpi.aCaminho": {
    titulo: "A caminho",
    paraQue: "Pedidos já enviados ao fornecedor, esperando a entrega (incluindo entregas parciais).",
    comoUsar: ["Clique no quadrado para abrir a lista dos pedidos que formam o número (o total embaixo é o mesmo do quadrado). Clique em \"Ver pedido\" para ir até ele. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Quando chegar, registre o recebimento no pedido."],
  },
  "estoque.pedidos.kpi.atrasados": {
    titulo: "Entregas atrasadas",
    paraQue: "Pedidos que passaram da data prevista de entrega e ainda não chegaram completos.",
    comoUsar: ["Clique no quadrado para abrir a lista dos pedidos que formam o número (o total embaixo é o mesmo do quadrado). Clique em \"Ver pedido\" para ir até ele. Clique de novo no quadrado, fora do menu ou aperte Esc para fechar.", "Ligue ou mande mensagem para o fornecedor e cobre a entrega."],
  },
  "estoque.pedidos.filtros": {
    titulo: "Filtros dos pedidos",
    paraQue: "Escolhem quais pedidos aparecem.",
    comoUsar: ["Em andamento: só os que ainda não terminaram.", "Todos (45 dias): inclui os entregues e cancelados dos últimos 45 dias."],
  },
  "estoque.pedidos.branco": {
    titulo: "Pedido em branco",
    paraQue: "Cria um pedido vazio, para montar à mão.",
    comoUsar: ["Clique.", "No pedido novo, escolha o fornecedor e inclua os itens."],
    dica: "Quase sempre é mais fácil usar \"Gerar pedido sugerido\".",
  },
  "estoque.pedidos.sugerido": {
    titulo: "Gerar pedido sugerido",
    paraQue:
      "O painel monta sozinho um rascunho de pedido para cada fornecedor, com os itens zerados, abaixo do mínimo ou para repor, já com a quantidade calculada.",
    comoUsar: [
      "Clique e espere a mensagem.",
      "Confira cada rascunho e ajuste as quantidades.",
      "Clique em \"Mandar para aprovação\".",
    ],
    dica: "Quantidade sugerida = mínimo + 30 dias de consumo − saldo − o que já está pedido. Se o fornecedor do item está bloqueado ou inativo, o item vai para o fornecedor alternativo. Sem fornecedor (ou sem alternativo), o item fica de fora e a mensagem diz o motivo: defina o fornecedor na aba Estoque.",
  },
  "estoque.pedido": {
    titulo: "Pedido de compra",
    paraQue: "Um pedido para um fornecedor. A etiqueta mostra em que etapa ele está.",
    comoUsar: [
      "Rascunho: montando.",
      "Aguarda aprovação: esperando a direção.",
      "Aprovado · enviar: mandar ao fornecedor.",
      "A caminho / Entrega parcial: esperando chegar.",
      "Entregue ou Cancelado: terminou.",
    ],
    dica: "O valor à direita é o total do pedido. Aparece \"—\" se algum item está sem custo.",
  },
  "estoque.pedido.fornecedor": {
    titulo: "Fornecedor",
    paraQue: "De quem a clínica vai comprar este pedido.",
    comoUsar: ["Escolha na lista. Salva sozinho."],
    dica: "Sem fornecedor, o pedido não pode ir para aprovação. Depois de aprovado, o fornecedor não muda mais. Fornecedor bloqueado aparece na lista, mas não pode ser escolhido.",
  },
  "estoque.pedido.avisos": {
    titulo: "Atenção neste pedido",
    paraQue: "Avisos sobre o fornecedor deste pedido, para nada passar despercebido.",
    comoUsar: [
      "Bloqueado: o fornecedor está bloqueado. Troque o fornecedor ou mova os itens. Sem isso o pedido não é aprovado.",
      "Pedido mínimo: o valor está abaixo do mínimo que o fornecedor aceita. Inclua itens ou junte com o próximo pedido.",
      "Receita junto do pedido: este fornecedor pede a receita do controlado junto do pedido. Mande o arquivo com a mensagem.",
      "Costuma atrasar: aparece quando o fornecedor atrasou 2 ou mais entregas nos últimos 6 meses (um atraso só pode ser um erro). Mostra quantos dias ele atrasa em média. Peça com folga.",
    ],
  },
  "estoque.pedido.mover": {
    titulo: "Mover item",
    paraQue: "Passa o item para o rascunho de outro fornecedor (por promoção, falta do produto ou fornecedor bloqueado).",
    comoUsar: ["Clique em Mover na linha do item.", "Escolha o outro fornecedor na lista.", "O item sai deste pedido e entra no rascunho do outro fornecedor (se não houver, o painel cria)."],
    dica: "No rascunho, qualquer pessoa move. Se o pedido já foi mandado para aprovação, só a direção move os itens; peça para devolver ao rascunho. Fornecedor bloqueado ou inativo não aparece na lista.",
  },
  "estoque.pedido.problema": {
    titulo: "Registrar problema",
    paraQue: "Anota no histórico do fornecedor um problema com este pedido: atraso, entrega faltando, item errado, validade curta…",
    comoUsar: ["Clique.", "Escolha o que aconteceu e escreva os detalhes.", "Clique em Registrar."],
    dica: "O atraso e a entrega parcial o painel já anota sozinho ao registrar o recebimento. O histórico aparece na aba Fornecedores.",
  },
  "estoque.ocorrencia.nova": {
    titulo: "Registrar ocorrência",
    paraQue: "Guarda um problema com o fornecedor, para a direção decidir se continua comprando dele.",
    comoUsar: ["Escolha o que aconteceu.", "Se quiser, escolha o pedido e escreva os detalhes.", "Clique em Registrar."],
  },
  "estoque.pedido.sugerido": {
    titulo: "Sugerido",
    paraQue: "A quantidade que o painel calculou para este item.",
    comoUsar: ["Use como base para a coluna Pedir."],
  },
  "estoque.pedido.pedir": {
    titulo: "Pedir",
    paraQue: "A quantidade que vai de fato no pedido.",
    comoUsar: ["No rascunho, mude o número.", "Clique em \"Salvar quantidades\".", "Quantidade 0 tira o item do pedido."],
  },
  "estoque.pedido.recebido": {
    titulo: "Recebido",
    paraQue: "Quanto de cada item chegou.",
    comoUsar: ["Corrija o número se chegou menos do que o pedido.", "Depois clique em \"Registrar recebimento\"."],
  },
  "estoque.pedido.itens": {
    titulo: "Incluir item e salvar quantidades",
    paraQue: "Ajusta o rascunho do pedido.",
    comoUsar: [
      "Para pôr um item a mais, escolha em \"+ incluir item…\" e clique em Incluir.",
      "Depois de mudar números na coluna Pedir, clique em \"Salvar quantidades\".",
    ],
    dica: "Só os itens acompanhados na aba Estoque aparecem na lista.",
  },
  "estoque.pedido.receita": {
    titulo: "Anexar receita",
    paraQue: "Anexa ao pedido a receita ou notificação exigida para item controlado. Sem ela, a direção não consegue aprovar.",
    comoUsar: ["Clique em \"Anexar receita\".", "Escolha o arquivo (PDF ou foto, até 5 MB)."],
    dica: "Dá para trocar o arquivo até o pedido ser aprovado. Depois não muda mais.",
  },
  "estoque.pedido.mandar": {
    titulo: "Mandar para aprovação",
    paraQue: "Envia o rascunho para a direção (Dra. Renata) aprovar.",
    comoUsar: ["Confira fornecedor, itens e quantidades.", "Clique. O pedido passa para \"Aguarda aprovação\"."],
    dica: "Pedido sem fornecedor ou sem itens não vai. Item controlado precisa da receita anexada para ser aprovado.",
  },
  "estoque.pedido.aprovar": {
    titulo: "Aprovar",
    paraQue: "Autoriza a compra. Só a direção vê este botão.",
    comoUsar: ["Confira itens, quantidades e o total.", "Clique em Aprovar. O pedido passa para \"Aprovado · enviar\"."],
    dica: "O botão fica bloqueado se faltar fornecedor, itens ou a receita de item controlado, ou se o fornecedor estiver bloqueado. O motivo aparece em vermelho ao lado.",
  },
  "estoque.pedido.devolver": {
    titulo: "Devolver",
    paraQue: "Manda o pedido de volta para ajuste, sem aprovar. Só a direção vê este botão.",
    comoUsar: ["Clique e escreva o que precisa ser ajustado.", "O pedido volta a ser rascunho, com o seu recado em destaque."],
  },
  "estoque.pedido.copiar": {
    titulo: "Copiar texto",
    paraQue: "Copia o texto pronto do pedido (o quadro acima dos botões) para colar onde quiser.",
    comoUsar: ["Clique e cole na mensagem para o fornecedor."],
  },
  "estoque.pedido.whatsapp": {
    titulo: "Abrir no WhatsApp",
    paraQue: "Abre o WhatsApp no número do fornecedor com o texto do pedido já escrito.",
    comoUsar: ["Clique, confira a mensagem e envie no WhatsApp.", "Volte aqui e clique em \"Marcar como enviado\"."],
    dica: "O painel não envia sozinho: quem envia é você.",
  },
  "estoque.pedido.email": {
    titulo: "Abrir e-mail",
    paraQue: "Abre o seu programa de e-mail com o pedido já escrito para o fornecedor.",
    comoUsar: ["Clique, confira e envie o e-mail.", "Volte aqui e clique em \"Marcar como enviado\"."],
  },
  "estoque.pedido.enviado": {
    titulo: "Marcar como enviado",
    paraQue: "Registra que o pedido foi mandado ao fornecedor e calcula a data prevista de entrega: o maior prazo entre os itens (prazo do item, senão o do fornecedor, senão o padrão), caindo num dia em que o fornecedor entrega.",
    comoUsar: ["Clique só depois de mandar o pedido de verdade.", "O pedido passa para \"A caminho\"."],
  },
  "estoque.pedido.receber": {
    titulo: "Registrar recebimento",
    paraQue: "Registra o que chegou. Se chegou tudo, o pedido vira Entregue; se faltou algo, vira Entrega parcial.",
    comoUsar: ["Confira a mercadoria.", "Corrija a coluna Recebido, se preciso.", "Clique em \"Registrar recebimento\"."],
    dica: "Isso não lança nada no MedX. Lance a entrada no estoque do MedX (nota fiscal e lote) como sempre. Se chegou depois da data prevista ou faltou algo, o painel anota sozinho no histórico do fornecedor.",
  },
  "estoque.pedido.cancelar": {
    titulo: "Cancelar pedido",
    paraQue: "Cancela o pedido. Ele sai da lista de andamento.",
    comoUsar: ["Clique e escreva o motivo."],
    dica: "Depois de aprovado, só a direção pode cancelar: para os outros perfis o botão some.",
  },

  // ── Fornecedores ──
  "estoque.fornecedores": {
    titulo: "Fornecedores",
    paraQue: "Lista das empresas de quem a clínica compra, com contato, prazo de entrega, regras de cada uma e o histórico de problemas.",
    comoUsar: [
      "Para cadastrar um fornecedor novo, clique em \"+ Fornecedor\", preencha pelo menos o nome e clique em Salvar.",
      "Para mudar os dados de um fornecedor, clique em Editar na linha dele.",
      "A etiqueta vermelha \"bloqueado\" mostra quem não pode receber pedidos, com o motivo embaixo.",
      "Com muitos fornecedores, a lista rola dentro do bloco (arraste com o dedo) e os títulos das colunas ficam parados no alto.",
    ],
    dica: "Só a direção pode incluir, editar ou bloquear fornecedores. Todos podem ver e registrar ocorrências.",
  },
  "estoque.fornecedores.itens": {
    titulo: "Itens",
    paraQue: "Quantos itens do estoque têm este fornecedor como principal. \"+N alternativo\" são os itens em que ele é o fornecedor alternativo.",
    comoUsar: ["Para ligar um item a um fornecedor, abra o item na aba Estoque e escolha em \"Compra\"."],
  },
  "estoque.fornecedores.historico": {
    titulo: "Histórico de 6 meses",
    paraQue: "Quantos problemas (ocorrências) houve com o fornecedor nos últimos 6 meses e, se ele atrasa, quantos dias em média.",
    comoUsar: ["Só consulta.", "Para ver a lista, clique em Ocorrências na linha do fornecedor."],
    dica: "O atraso médio conta só as entregas que chegaram depois da data prevista.",
  },
  "estoque.fornecedores.acoes": {
    titulo: "Ações do fornecedor",
    paraQue: "Os botões de cada fornecedor.",
    comoUsar: [
      "Editar: muda os dados e as regras do fornecedor.",
      "Bloquear: para de comprar dele (por exemplo, problema de qualidade). Escreva o motivo. Pedido com fornecedor bloqueado não é aprovado nem enviado, e o pedido sugerido usa o fornecedor alternativo do item.",
      "Desbloquear: libera o fornecedor de novo.",
      "Excluir: apaga um fornecedor cadastrado por engano ou de teste, junto com os pedidos em rascunho dele. Só funciona se ele nunca teve pedido aprovado ou enviado; se já teve, use Bloquear, para não perder o histórico de compras.",
      "Ocorrências: mostra e registra os problemas com o fornecedor.",
    ],
    dica: "Editar, Bloquear, Desbloquear e Excluir aparecem só para a direção.",
  },
  "estoque.fornecedor.ocorrencias": {
    titulo: "Ocorrências",
    paraQue: "Lista dos problemas com o fornecedor: atraso, entrega faltando, item errado, validade curta, falta de produto e outros.",
    comoUsar: [
      "Para anotar um problema, clique em \"+ Registrar ocorrência\".",
      "\"automática\" quer dizer que o painel anotou sozinho, ao registrar um recebimento atrasado ou incompleto.",
      "A direção pode apagar uma ocorrência anotada à mão, no botão Apagar. A automática não se apaga.",
    ],
  },
  "estoque.fornecedor.form": {
    titulo: "Cadastro do fornecedor",
    paraQue: "Dados usados para mandar o pedido e prever a entrega.",
    comoUsar: ["Preencha os campos.", "Clique em Salvar."],
    dica: "Com WhatsApp e e-mail preenchidos, o pedido aprovado ganha os botões para abrir a mensagem pronta.",
  },
  "estoque.fornecedor.whatsapp": {
    titulo: "WhatsApp (com DDD)",
    paraQue: "Número para mandar o pedido pelo WhatsApp.",
    comoUsar: ["Digite com DDD, só números. O código do Brasil (55) entra sozinho."],
  },
  "estoque.fornecedor.prazo": {
    titulo: "Prazo de entrega (dias)",
    paraQue: "Quantos dias o fornecedor costuma levar para entregar. Vale para os itens dele que não têm prazo próprio: entra no mínimo sugerido e na data prevista de entrega do pedido.",
    comoUsar: ["Digite o número de dias.", "Se deixar vazio, vale o prazo padrão das Regras."],
  },
  "estoque.fornecedor.canal": {
    titulo: "Canal do pedido",
    paraQue: "Por onde este fornecedor recebe o pedido: WhatsApp, e-mail, telefone ou outro.",
    comoUsar: ["Escolha na lista.", "Em \"automático\", o painel usa o WhatsApp se houver número, senão o e-mail."],
    dica: "Ao marcar o pedido como enviado, fica registrado este canal.",
  },
  "estoque.fornecedor.minimo": {
    titulo: "Pedido mínimo (R$)",
    paraQue: "O menor valor de pedido que o fornecedor aceita.",
    comoUsar: ["Digite o valor em reais.", "Deixe vazio se ele não tem mínimo."],
    dica: "Pedido abaixo do mínimo mostra um aviso amarelo. Item sem custo cadastrado conta como zero.",
  },
  "estoque.fornecedor.receita": {
    titulo: "Receita junto do pedido",
    paraQue: "Marque se este fornecedor pede a receita do remédio controlado junto com o pedido.",
    comoUsar: ["Marque a caixa.", "No pedido com item controlado, aparece o aviso e o texto pronto ganha a frase da receita."],
  },
  "estoque.fornecedor.dias": {
    titulo: "Dias de entrega",
    paraQue: "Os dias da semana em que o fornecedor entrega. A data prevista do pedido cai sempre num desses dias.",
    comoUsar: ["Toque nos dias em que ele entrega (o dia marcado fica escuro).", "Toque de novo para desmarcar.", "Sem nenhum dia marcado, vale qualquer dia."],
  },
} satisfies Record<`estoque.${string}`, TextoAjuda>;
