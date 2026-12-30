/**
 * Novidades do painel (botão ✦ no topo). A cada entrega, acrescente uma entrada NO INÍCIO da lista:
 * id único, data, título curto, a tela (rota) e duas explicações em linguagem simples.
 * Quem ainda não viu a entrada mais recente vê a bolinha no botão.
 */
export interface Novidade {
  id: string;
  data: string; // AAAA-MM-DD
  titulo: string;
  tela?: string; // rota para "Abrir a tela"
  paraQue: string;
  comoFunciona: string;
}

export const NOVIDADES: Novidade[] = [
  {
    id: "2026-12-30-excel-financeiro-quadrados-por-igual",
    data: "2026-12-30",
    titulo: "Botão Excel em mais tabelas do Financeiro e quadrados divididos por igual",
    tela: "/financeiro",
    paraQue: "Levar para uma planilha qualquer lista do Financeiro e ver os quadrados com números sem um quadrado gigante sozinho na última linha.",
    comoFunciona:
      "O botão \"Excel\", com o seu \"?\", agora também aparece na Caixa de cobranças e em Próximos 30 dias (Contas a pagar), em \"Pacientes com mais faturas\" (A receber), na Conciliação Mercado Pago, nas Divergências e na Previsão de caixa por semana (Caixa), em \"Para onde vai o dinheiro\" (Relatórios) e em Contas fixas (Ajustes). A planilha traz a lista inteira com o filtro de agora, valores em reais como número, datas como data e a linha de total. Os quadrados com números se dividem por igual entre as linhas: 5 ficam 3 + 2, 6 ficam 3 + 3 quando não cabem numa linha só e 7 ficam 4 + 3. A letra não muda; no celular continuam 2 por linha.",
  },
  {
    id: "2026-12-30-pdf-com-senha-e-conferencia-entradas-despesas",
    data: "2026-12-30",
    titulo: "Fatura em PDF com senha lida sozinha e entradas e despesas conferidas com o MedX",
    tela: "/financeiro",
    paraQue:
      "Não precisar abrir à mão as faturas com senha (como as da Light) e conferir se os lançamentos pagos do mês que o painel leu do MedX batem com os totais do próprio MedX.",
    comoFunciona:
      "Quando a senha do remetente está cadastrada pelo suporte, o painel abre o PDF com senha sozinho, lê o valor e o vencimento como nos outros boletos e guarda o arquivo já aberto na conta. Sem a senha cadastrada, a conta continua entrando como \"revisar\". As faturas que já estavam em \"revisar\" por causa da senha podem ser relidas de uma vez pelo suporte. Na Visão geral, o rodapé agora diz se as entradas e as despesas pagas no MedX do mês batem com os totais do próprio MedX; no A receber, continua a conferência do vencido e do a vencer. Se a última leitura não conseguiu conferir, a linha avisa \"desatualizada\".",
  },
  {
    id: "2026-12-29-sem-buracos-barra-de-rolagem-excel",
    data: "2026-12-29",
    titulo: "Telas sem espaços vazios, listas longas com barra de rolagem e botão Excel nas tabelas",
    tela: "/financeiro",
    paraQue: "Aproveitar a tela toda, sem buracos entre os blocos, e ler listas longas sem a página crescer sem fim, levando a lista para uma planilha quando precisar.",
    comoFunciona:
      "Os quadrados com números do alto das telas e os da Saúde financeira ocupam agora a linha toda: quando sobram quadrados na última linha, eles se alargam (a letra não muda). Na Visão geral, em tela larga, \"Para onde foi o dinheiro\" fica da altura de \"De onde veio o dinheiro\" e a lista das categorias rola por dentro; no Início, a Agenda de hoje acompanha a altura da Fila; em telas muito largas, \"Próximos 30 dias\" acompanha a lista de Contas a pagar e o Fechamento acompanha o Resumo. Depois de \"Ver mais\" ou \"Ver tudo\" (Contas a pagar, Caixa de cobranças, Início, Estoque e Vencimentos), e nas listas de Tratamentos e de Fornecedores, a lista fica numa caixa com barra de rolagem, que rola com o dedo no tablet, e os títulos das colunas ficam parados no alto. O botão \"Excel\", ao lado do título de Contas a pagar, Quem deve, Estoque, Pedidos de compra e Tratamentos, baixa uma planilha com todas as linhas da lista (não só as que aparecem antes do \"Ver mais\").",
  },
  {
    id: "2026-12-29-duplicadas-e-conferencia-medx",
    data: "2026-12-29",
    titulo: "Contas duplicadas mais seguras e a receber conferido com o MedX",
    tela: "/financeiro",
    paraQue:
      "Não pagar a mesma conta duas vezes, sem esconder contas que são diferentes (como as faturas de cada instalação da Light), e ter certeza de que o a receber do painel é o mesmo do MedX.",
    comoFunciona:
      "A conta só é marcada como duplicada quando é a mesma cobrança de outra: o mesmo boleto; o mesmo número de nota com o mesmo valor; o mesmo fornecedor, valor e vencimento; ou a nota fiscal de um boleto que já está na lista. Abaixo do nome aparece \"Duplicada de\" com a conta original; ao abrir a conta, você vê o motivo, um link para a original e o botão \"Não é duplicada\". A duplicada não pode ser aprovada nem paga, e salvar a conta não tira a marca. Se a original for cancelada, a cópia volta para a lista para revisar. No e-mail de resumo da direção, as contas a revisar (ex.: PDF com senha) ficam separadas das que esperam aprovação. No A receber e na Visão geral, o rodapé diz se os totais conferem com o MedX.",
  },
  {
    id: "2026-12-29-menu-suspenso-cabecalho-fixo-excel",
    data: "2026-12-29",
    titulo: "Menus com a lista: títulos das colunas fixos e botão Baixar em Excel",
    tela: "/financeiro",
    paraQue: "Ler listas longas sem perder de vista o que é cada coluna e levar a lista para uma planilha. No A receber, o espaço vazio da tela larga foi aproveitado.",
    comoFunciona:
      "Nos menus que abrem ao clicar nos quadrados do Financeiro, de Aplicações, do Estoque e de Pedidos, a linha com os títulos das colunas (Data, Paciente, Valor…) fica parada no alto enquanto a lista rola. O botão \"Baixar em Excel\", ao lado do Fechar, baixa uma planilha com as mesmas colunas, as mesmas linhas e o total, com valores em reais e datas prontos para fazer contas. No Financeiro › A receber, em tela larga, \"Pacientes com mais faturas\" passou para baixo de \"Há quanto tempo está vencido\", e \"Quem deve\" ficou da altura dessa coluna, mostrando mais pacientes de uma vez; no tablet continua tudo numa coluna, na mesma ordem.",
  },
  {
    id: "2026-12-28-aplicacoes-estoque-quadrados-clicaveis",
    data: "2026-12-28",
    titulo: "Aplicações e Estoque: clique no quadrado para abrir a lista",
    tela: "/aplicacoes",
    paraQue: "Ver quem ou o que forma cada número do topo de Aplicações e do Estoque, igual ao Financeiro, sem sair da tela.",
    comoFunciona:
      "Clique (ou toque) num quadrado do topo: abre logo abaixo um menu com a lista e o total, que é o mesmo número do quadrado. Em Aplicações: sessões de hoje, tratamentos atrasados, faltas, sessões a programar, sessões sem baixa no MedX e fim de tratamento; \"Ver\" leva ao tratamento na aba Tratamentos. No Estoque: zerados, abaixo do mínimo, repor, lotes vencendo, vencidos e sem mínimo, com saldo, mínimo e validade; \"Ver item\" leva ao item na tabela. Em Pedidos de compra, cada quadrado lista os pedidos e \"Ver pedido\" leva até ele. Fecha com Esc, clicando fora ou clicando de novo no quadrado.",
  },
  {
    id: "2026-12-28-financeiro-graficos-clicaveis",
    data: "2026-12-28",
    titulo: "Financeiro: gráficos e tabelas também abrem o menu com a lista",
    tela: "/financeiro",
    paraQue: "Ver o que forma cada barra, cada dia e cada semana do Financeiro, com o total igual ao número clicado.",
    comoFunciona:
      "Clique (ou toque) num mês do gráfico \"Entradas × saídas\" (ou numa linha de \"Ver em tabela\"): abre o menu com as entradas e as saídas do mês. No \"Caixa nos próximos 60 dias\", clique num dia para ver o que entra e o que sai nele. Em \"De onde veio o dinheiro\", cada barra abre as entradas daquele tipo, conta, profissional ou procedimento (procedimento aparece depois da próxima leitura do MedX). Em Contas a pagar › Próximos 30 dias, cada barra e cada dia abrem as contas que vencem nele, com \"Ver na lista\". Na aba Caixa, os quadrados da previsão, cada semana da tabela e o menor saldo abrem o menu com contas a pagar, contas fixas, consultas agendadas e o a receber no MedX; cada tipo da Conciliação Mercado Pago abre os movimentos do mês. Em Ajustes › Contas fixas, \"na fila\" ou \"paga\" leva até a conta do mês. Em A receber, cada faixa de \"Há quanto tempo está vencido\" abre as parcelas daquela faixa, com o total igual ao da barra. O menu agora abre para cima quando não cabe embaixo, e \"Abrir conta\" troca Clínica/Sócia para achar a conta.",
  },
  {
    id: "2026-12-28-financeiro-numeros-clicaveis",
    data: "2026-12-28",
    titulo: "Financeiro: clique no quadrado para abrir o menu com a lista",
    tela: "/financeiro",
    paraQue: "Saber de onde vem cada número do Financeiro sem sair da tela: quais entradas, quais despesas, quais contas e quais parcelas formam o valor.",
    comoFunciona:
      "Clique no quadrado: abre, logo abaixo dele, um menu com a lista de cada lançamento e o total, que é o mesmo número do quadrado. Vale para entradas, saídas, resultado e margem da Visão geral; cada categoria de \"Para onde foi o dinheiro\"; \"ver os números\" da Saúde financeira; os quadrados da aba A receber (parcelas vencidas, próximos 30 dias e cada paciente de Quem deve; as faixas de atraso filtram Quem deve); e os valores de Relatórios › Para onde vai o dinheiro, com \"Abrir conta\". Em Contas a pagar, os quadrados (vencem em 7 dias, vencidas, para revisar, pagas sem lançamento no MedX) abrem o menu com as contas e o botão \"Ver na lista\", e contam só as contas da Clínica, da Sócia ou de Tudo; conciliado e divergências levam à aba Caixa. Ao lado de \"Ler e-mail agora\" aparece a hora da última leitura do e-mail. A lista de pacientes com mais faturas rola dentro do quadro. O menu fecha no X, no Esc, tocando fora ou tocando de novo no quadrado. As listas do MedX aparecem depois da próxima leitura (\"Atualizar agora\").",
  },
  {
    id: "2026-12-28-cores-de-volta",
    data: "2026-12-28",
    titulo: "Cores de aviso de volta",
    tela: "/inicio",
    paraQue: "Ver de novo, no visual preto e dourado, o que está atrasado, negativo ou urgente.",
    comoFunciona:
      "Voltaram: a faixa vermelha nas linhas atrasadas do Início; o vermelho dos valores negativos, das contas vencidas e dos atrasos; o laranja das etiquetas urgentes (como a janela de 24 h acabando e \"revisar\"), agora diferente do dourado; o aviso de nova versão com o título legível; no calendário \"Próximos 30 dias\" do Financeiro, a barra escura da clínica e a dourada da sócia; e, em Objeções, a caixa de aprovação com os botões e textos legíveis no fundo escuro.",
  },
  {
    id: "2026-12-28-design-devolve-destaques",
    data: "2026-12-28",
    titulo: "Bolinha de atenção e linhas dos cartões de volta",
    tela: "/inicio",
    paraQue: "Ver de novo, no visual preto e dourado, qual cartão pede atenção.",
    comoFunciona: "O cartão que pede atenção voltou a mostrar a bolinha dourada, ao lado do \"?\". A linha entre o número e o texto dos cartões e a linha dos cartões de Integrações também voltaram.",
  },
  {
    id: "2026-12-28-excluir-fornecedor",
    data: "2026-12-28",
    titulo: "Excluir fornecedor cadastrado por engano",
    tela: "/estoque?aba=fornecedores",
    paraQue: "Apagar um fornecedor criado por engano ou de teste.",
    comoFunciona: "Em Estoque e compras › Fornecedores, a direção tem o botão \"Excluir\". Ele apaga o fornecedor e os pedidos em rascunho dele. Fornecedor que já teve pedido aprovado ou enviado não pode ser excluído, para não perder o histórico: nesse caso, use \"Bloquear\".",
  },
  {
    id: "2026-12-28-design-preto-dourado",
    data: "2026-12-28",
    titulo: "Visual novo: preto e dourado",
    tela: "/inicio",
    paraQue: "Deixar o painel com o visual da tela de referência escolhida pela clínica.",
    comoFunciona: "Menu lateral preto com detalhes dourados, página em cinza claro e cartões brancos. Cada número dos cartões ganhou um ícone colorido e o \"?\" foi para o canto. Botão principal preto, dourado para aprovar e roxo para casos clínicos; etiquetas em cores suaves e vermelho só para atraso e alerta. Os gráficos usam várias cores. Nada mudou de lugar e tudo funciona igual; a logo continua a mesma.",
  },
  {
    id: "2026-12-23-design-cafe",
    data: "2026-12-23",
    titulo: "Visual novo do painel",
    tela: "/inicio",
    paraQue: "Deixar o painel mais limpo e fácil de ler, com o novo visual escolhido pelo departamento de design.",
    comoFunciona: "Fundo creme, cartões brancos, textos em preto e a cor café nos botões, abas e filtros escolhidos. O menu lateral ficou preto com letras brancas, os números dos cartões ganharam um ícone, o dourado aparece só nos gráficos e o vermelho só nos alertas importantes. Nada mudou de lugar e tudo funciona igual; a logo continua a mesma.",
  },
  {
    id: "2026-12-23-fornecedor-excecoes",
    data: "2026-12-23",
    titulo: "Regras e problemas de cada fornecedor",
    tela: "/estoque?aba=fornecedores",
    paraQue: "Guardar o jeito de cada fornecedor (por onde pedir, valor mínimo, dias de entrega, receita junto) e anotar os problemas, para a direção decidir de quem comprar.",
    comoFunciona: "Em Estoque › Fornecedores, a direção edita as regras de cada um e pode bloquear um fornecedor com o motivo: o pedido sugerido passa a usar o fornecedor alternativo do item (escolha em Estoque › Compra do item). Todos veem o histórico de 6 meses e registram ocorrências (atraso, item errado, validade curta…), também pelo botão \"Registrar problema\" do pedido. O pedido mostra avisos (bloqueado, abaixo do mínimo, mandar a receita, costuma atrasar) e ganhou o botão \"Mover\" para passar um item a outro fornecedor. Atraso e entrega incompleta são anotados sozinhos ao registrar o recebimento.",
  },
  {
    id: "2026-12-23-pdf-com-senha",
    data: "2026-12-23",
    titulo: "Boleto em PDF com senha não dá mais erro",
    tela: "/financeiro",
    paraQue: "Faturas que chegam em PDF protegido por senha (como as da Light) também viram contas a pagar.",
    comoFunciona: "Quando o PDF do e-mail tem senha, o painel lê só o texto do e-mail, cria a conta e marca \"revisar\" com o aviso \"PDF com senha\": abra o arquivo com a senha do fornecedor (normalmente o CPF ou CNPJ) e confira o valor e o vencimento. Os e-mails que já tinham dado erro podem virar conta pelo botão \"Virar conta\" na Caixa de cobranças.",
  },
  {
    id: "2026-12-23-tablet",
    data: "2026-12-23",
    titulo: "Painel ajustado para o tablet",
    tela: "/financeiro",
    paraQue: "Usar o painel no tablet, em pé ou deitado, com tudo no tamanho certo.",
    comoFunciona: "No tablet em pé, os cartões de números ficam lado a lado e as tabelas ocupam a largura toda do bloco, como no computador (antes o tablet era tratado como celular). Em Financeiro › A receber, os filtros de \"Quem deve\" ficam numa linha só sempre que o bloco é largo, também no tablet deitado. O menu do tablet em pé continua no botão ☰, no alto.",
  },
  {
    id: "2026-12-23-quem-deve-parcelas-vencimento",
    data: "2026-12-23",
    titulo: "Quem deve: filtros de parcelas e de vencimento",
    tela: "/financeiro",
    paraQue: "Achar mais rápido um grupo de pacientes que devem: por quantas parcelas estão em aberto ou por quando venceram.",
    comoFunciona: "Em Financeiro › A receber › Quem deve, os filtros ficam numa linha só: busca pelo nome, Atraso, Parcelas (1, 2 ou 3 ou mais), Vencimento (este mês, mês passado, 2 a 3 meses ou 3+ meses) e a ordem (por valor, atraso ou nome). \"Limpar filtros\" volta a mostrar todos.",
  },
  {
    id: "2026-12-23-financeiro-listas-enfermagem",
    data: "2026-12-23",
    titulo: "Financeiro mais fácil de consultar e acesso da enfermagem mais seguro",
    tela: "/financeiro",
    paraQue: "Achar rápido quem está devendo e não se perder em listas longas; e garantir que cada pessoa veja só o que é do seu trabalho.",
    comoFunciona: "Em Financeiro › A receber, \"Quem deve\" virou uma tabela com busca pelo nome, filtro por tempo de atraso e ordem (maior valor, mais atrasado ou nome), agora com todos os pacientes que devem. Contas a pagar e Caixa de cobranças mostram 6 itens por vez, com \"Ver mais\" e \"Ver menos\". A conta da enfermagem abre só Aplicações e Estoque (no estoque ela confere, monta o pedido e registra a entrega; aprovar continua com a direção), e o sino, as novidades e o roteiro só mostram links de telas que o seu perfil abre.",
  },
  {
    id: "2026-12-21-integracoes-celular",
    data: "2026-12-21",
    titulo: "Leituras automáticas cabem no celular",
    tela: "/integracoes",
    paraQue: "Ver no celular a data e a hora de cada leitura automática sem nada cortado.",
    comoFunciona: "Em Integrações › Leituras automáticas, um endereço de e-mail longo no resumo agora quebra a linha, e a data de cada leitura volta a aparecer inteira na tela do celular. No computador, nada mudou.",
  },
  {
    id: "2026-12-21-whatsapp-celular",
    data: "2026-12-21",
    titulo: "Respostas pelo celular da clínica aparecem nas Conversas",
    tela: "/conversas",
    paraQue: "Deixar o número da recepção funcionando no celular e no painel ao mesmo tempo, sem perder nenhuma resposta.",
    comoFunciona: "Quando o número da clínica estiver ligado também ao painel, o que a recepção mandar pelo WhatsApp do celular entra na conversa marcado \"celular da clínica\", e a conversa sai de Aguardando. O botão \"Agendar e cobrar sinal\" agora aparece só para a recepção e a direção, que marcam as consultas.",
  },
  {
    id: "2026-12-21-caixa-gmail-duplicadas",
    data: "2026-12-21",
    titulo: "Caixa de cobranças lendo o Gmail da clínica",
    tela: "/financeiro",
    paraQue: "Os boletos e cobranças que chegam no e-mail da clínica viram contas a pagar sozinhos, e a mesma conta não aparece duas vezes.",
    comoFunciona: "O painel lê a caixa clinicaheperformance@gmail.com a cada 30 minutos e envia o resumo da direção por ela. A conta repetida agora é marcada como \"Possível duplicada\" também quando o nome do fornecedor vem escrito de outro jeito (por exemplo, \"Tecnoponto\" e \"Tecnoponto Tecnologia\").",
  },
  {
    id: "2026-12-21-politica-privacidade",
    data: "2026-12-21",
    titulo: "Página pública de Política de Privacidade",
    paraQue: "Permitir a autorização do Google para o painel ler a caixa de cobranças (Gmail) da clínica, que exige um link de política de privacidade.",
    comoFunciona: "O endereço /privacidade do painel abre sem login e explica, em linguagem simples, o que o painel faz com o e-mail da clínica (lê boletos e cobranças e envia o resumo da direção) e com os demais dados, e como pedir informações. Nada mudou nas telas do painel.",
  },
  {
    id: "2026-12-17-roteiro-comercial",
    data: "2026-12-17",
    titulo: "Roteiro do comercial: objeção nova vai para a direção",
    tela: "/roteiro",
    paraQue: "Deixar claro no Roteiro de operação quem faz o quê nas objeções.",
    comoFunciona: "No roteiro do comercial, a linha de Objeções agora diz: consulte as respostas aprovadas e, se aparecer uma objeção nova, avise a direção, que escreve e aprova a resposta. Marcar consulta e gerar o Pix do sinal continua com a recepção.",
  },
  {
    id: "2026-12-17-formularios-celular",
    data: "2026-12-17",
    titulo: "Pré-reserva e Programar sessões cabem no celular",
    tela: "/aplicacoes?aba=tratamentos",
    paraQue: "Preencher a pré-reserva com sinal e a programação das sessões pelo celular sem campos espremidos.",
    comoFunciona: "No celular, os campos da \"Nova pré-reserva com sinal\" (Agenda) e do \"Programar sessões\" (Aplicações › Tratamentos) ficam em duas colunas, e a agenda da enfermagem ocupa a linha toda. No computador, nada mudou.",
  },
  {
    id: "2026-12-17-excecoes-e-ajustes",
    data: "2026-12-17",
    titulo: "Exceções se resolvem sozinhas, avisam do tempo esgotado e o Protocolos cabe no celular",
    tela: "/integracoes",
    paraQue: "Deixar a fila de Exceções só com o que ainda precisa de atenção, e não perder nenhuma rotina que trava sem erro.",
    comoFunciona: "Quando uma rotina que tinha falhado volta a funcionar, a exceção dela sai da fila sozinha (fica registrada na auditoria). Se uma rotina passar do tempo máximo e for interrompida, agora aparece uma exceção \"Tempo esgotado\" em vez de ela sumir sem aviso. A leitura do Estoque não procura mais no MedX os itens de demonstração, e a mensagem \"itens não encontrados pelo nome\" deixa de aparecer por causa deles. Em Aplicações › Protocolos, no celular, o botão \"Incluir\" não fica mais cortado.",
  },
  {
    id: "2026-12-17-estoque-aplicacoes-final",
    data: "2026-12-17",
    titulo: "Estoque acha todos os itens e a leitura dos tratamentos não se perde",
    tela: "/aplicacoes",
    paraQue: "Fechar as partes de Estoque e Aplicações: nenhum item do MedX fica de fora e a leitura das vendas de protocolo termina mesmo quando é longa.",
    comoFunciona: "No Estoque, a leitura agora faz sempre um mínimo de buscas no MedX antes de parar, e assim acha itens que antes ficavam de fora. Em Aplicações, a leitura das vendas guarda o progresso: se for interrompida, a seguinte continua de onde parou. Depois de incluir ou mudar protocolos (por exemplo, com \"Cadastrar sugeridos\"), a leitura seguinte procura as vendas desses protocolos nos últimos 180 dias. Essa leitura pode levar até uns 20 minutos.",
  },
  {
    id: "2026-12-16-protocolos-em-lote",
    data: "2026-12-16",
    titulo: "Protocolos sugeridos cadastrados de uma vez, com os pacotes",
    tela: "/aplicacoes?aba=protocolos",
    paraQue: "Cadastrar os protocolos de aplicação em poucos minutos, em vez de incluir um procedimento do MedX por vez.",
    comoFunciona: "Na aba Protocolos, clique em \"Cadastrar sugeridos\". Abre a lista dos procedimentos do MedX que o painel reconhece pelo nome (soros, injetáveis, implantes, tirzepatida e pacotes), com sessões, intervalo, duração e tipo da agenda já preenchidos. Confira com o Dr. João, desmarque o que não é protocolo, ajuste os números e clique em Salvar. Pacote com o número no nome vira as sessões dele: \"(8 SEMANAS)\" semanal = 8 sessões a cada 7 dias; quinzenal = 4 a cada 14 dias; \"5 APLICAÇÕES\" = 5 sessões.",
  },
  {
    id: "2026-12-16-aplicacoes-leitura",
    data: "2026-12-16",
    titulo: "Leitura dos tratamentos não para mais por uma fatura apagada, e sugestões de protocolo corrigidas",
    tela: "/aplicacoes",
    paraQue: "Manter a leitura dos tratamentos do MedX funcionando mesmo quando uma fatura antiga não existe mais lá.",
    comoFunciona: "Antes, se uma fatura de um tratamento tinha sido apagada no MedX, a leitura inteira parava e abria um aviso em Exceções três vezes por dia. Agora essa fatura é pulada, o resto é lido normalmente e o texto da última leitura mostra quantas foram puladas. Na aba Protocolos, a sugestão para \"IMPLANTE TESTO\" agora é de implante (1 sessão a cada 180 dias), e a grafia \"TIRZERPATIDA\" do MedX também ganha sugestão.",
  },
  {
    id: "2026-12-16-estoque-leitura-completa",
    data: "2026-12-16",
    titulo: "Estoque lê todos os itens do MedX e separa saldo negativo e zerado parado",
    tela: "/estoque",
    paraQue: "Medir o consumo de todos os itens desde já e deixar em \"Pedem ação\" só o que precisa mesmo de atenção.",
    comoFunciona: "A leitura do MedX agora traz todos os itens em uso, e não só os abaixo do mínimo (os ocultos no MedX ficam de fora). Item com saldo menor que zero aparece como \"Saldo negativo\" e pede ação: confira a baixa no MedX. Item zerado que nunca teve saída aparece como \"Zerado parado\" e não entra no número do menu nem no pedido sugerido. Se ele não é mais usado, marque como oculto no MedX. \"Deixar de acompanhar\" agora vale de vez: o item não volta na próxima leitura.",
  },
  {
    id: "2026-12-14-haiku55-ajustes",
    data: "2026-12-14",
    titulo: "IA mais nova para classificar e três ajustes de tela",
    tela: "/conversas",
    paraQue: "Classificar as mensagens e ler as contas do e-mail com um modelo de IA mais novo e mais barato, e deixar três telas mais arrumadas.",
    comoFunciona: "A classificação das conversas e a leitura das contas do e-mail passaram a usar o Claude Haiku 5.5. Na Reativação, o card escuro das respostas não estica mais. Em Confirmações e no Estoque, os botões \"Atualizar lote\" e \"Ler o MedX agora\" ficam na linha do texto. O \"?\" dos títulos não cai mais sozinho para a linha de baixo.",
  },
  {
    id: "2026-12-14-espacos-etiquetas",
    data: "2026-12-14",
    titulo: "Blocos com espaço entre si e etiquetas dentro do cartão",
    tela: "/direcao",
    paraQue: "Ler a Direção e as outras telas sem blocos encostados e sem texto saindo do cartão.",
    comoFunciona: "Os blocos das etapas na Direção (e em Agenda e sinal, Estoque e Confirmações) ganharam espaço entre si. No Sinal, uma etiqueta comprida, como \"confirmação pronta na conversa\", agora quebra em duas linhas dentro do cartão.",
  },
  {
    id: "2026-12-14-conversas-organizada",
    data: "2026-12-14",
    titulo: "Conversas mais limpa e organizada",
    tela: "/conversas",
    paraQue: "Ler e responder com mais espaço, sem nomes e telefones quebrando em várias linhas.",
    comoFunciona: "Os assuntos viraram uma lista só (Assunto) com o total de conversas ao lado. O nome e o telefone ficam numa linha. A ficha do paciente virou um painel único e, quando falta espaço, fica guardada no botão Ficha.",
  },
  {
    id: "2026-12-14-financeiro-faturado",
    data: "2026-12-14",
    titulo: "Financeiro: entradas pelo faturado quando o MedX não tem baixas",
    tela: "/financeiro",
    paraQue: "Não ver as entradas zeradas quando a clínica não dá baixa dos pagamentos no MedX.",
    comoFunciona: "Se o MedX não tiver pagamentos baixados (ou muito poucos perto do faturado), as entradas mostram o valor das faturas (\"faturado\"), pela data da fatura, e a tela avisa. A leitura das faturas também foi corrigida.",
  },
  {
    id: "2026-12-14-busca-menu-listas",
    data: "2026-12-14",
    titulo: "Busca que entende erros, menu que recolhe e telas mais arrumadas",
    paraQue: "Achar pacientes mesmo digitando sem acento ou com uma letra errada, ganhar espaço na tela e não perder o lugar ao clicar.",
    comoFunciona:
      "A busca de conversa do topo mostra uma lista enquanto você digita e acha “Natália” escrevendo “Natalia”; nomes só parecidos vêm marcados como “parecido” para você escolher. A busca da Auditoria também ignora acentos e pequenos erros. O menu da esquerda pode ser recolhido (só os ícones) em “Recolher menu”. Na tela Conversas, arraste a barrinha entre os blocos para mudar a largura da lista e da ficha. Ao clicar num filtro, aba ou dia, a tela não volta mais para o topo. A Fila do Início mostra 5 itens e as listas do Estoque mostram 10, com o botão “Ver tudo”. As abas e botões das telas ficaram logo abaixo do título.",
  },
  {
    id: "2026-12-14-financeiro-visao",
    data: "2026-12-14",
    titulo: "Financeiro com visão geral para a direção",
    tela: "/financeiro",
    paraQue: "Ver numa tela só quanto entrou, quanto saiu, o que sobrou e para onde vai o caixa, sem abrir o MedX nem planilhas.",
    comoFunciona:
      "O Financeiro agora abre na Visão geral: entradas, saídas, lucro e margem do mês com a seta de alta ou baixa em relação ao mês passado, o gráfico dos últimos 12 meses, o caixa dos próximos 60 dias, os gastos por categoria comparados com a média, de onde veio o dinheiro e os indicadores de saúde. A nova aba A receber mostra quem está devendo e há quanto tempo, e os pacientes que mais pagaram. As outras partes ficaram nas abas Contas a pagar, Caixa, Relatórios e Ajustes, e o filtro Clínica, Sócia ou Tudo vale para todas. O resumo por e-mail para a direção também sai pelo Gmail.",
  },
  {
    id: "2026-12-14-previsao-numeros",
    data: "2026-12-14",
    titulo: "Números da previsão de caixa sempre dentro do bloco",
    tela: "/financeiro",
    paraQue: "Os valores grandes da Previsão de caixa passavam por cima do bloco ao lado.",
    comoFunciona: "Agora o número diminui um pouco quando o valor é grande ou a tela é estreita, e fica sempre inteiro dentro do seu bloco.",
  },
  {
    id: "2026-12-14-modulos",
    data: "2026-12-14",
    titulo: "Telas entram em operação aos poucos",
    paraQue: "Deixar em uso só o que a clínica já usa de verdade, começando pelo Financeiro.",
    comoFunciona:
      "A BMS agora liga cada parte do painel quando ela entra em operação. Uma tela que ainda não começou aparece no menu com o ícone de atualização e, ao abrir, mostra só o aviso “em atualização”; o que ela faz sozinha fica parado. Se precisar de alguma dessas telas, fale com a BMS.",
  },
  {
    id: "2026-12-11-uso-ia-porcentagem",
    data: "2026-12-11",
    titulo: "Barra da IA em porcentagem e demonstração só para a BMS",
    tela: "/integracoes",
    paraQue: "Ver de forma simples quanto do limite do mês a IA já usou, sem valores em dinheiro.",
    comoFunciona:
      "A barra de uso da IA agora mostra só porcentagens: quanto já foi usado, a estimativa até o fim do mês, o uso de hoje e a parte de cada tarefa. 100% é o custo de IA previsto na cotação do projeto para um mês normal. O quadro \"Dados de demonstração\" passou a aparecer só para a conta admin BMS, para ninguém apagar sem querer.",
  },
  {
    id: "2026-12-11-uso-ia",
    data: "2026-12-11",
    titulo: "Barra de uso da IA no mês",
    tela: "/integracoes",
    paraQue: "Acompanhar quanto a IA já gastou no mês e quanto falta para o limite, como a barra de uso do ChatGPT.",
    comoFunciona:
      "Em Integrações, a barra mostra o gasto real do mês (a soma de cada chamada, pelo preço oficial dos tokens), o limite mensal e, listrada, a estimativa até o fim do mês no ritmo atual. Mostra também o gasto de hoje, os tokens usados e para que a IA foi usada. Ao chegar no limite, a IA pausa sozinha até o dia 1º e o painel segue funcionando. O limite mensal fica na Base de regras (ia.limite_mensal_usd). O padrão é US$ 27,10, o custo previsto da IA na proposta (R$ 145 por mês).",
  },
  {
    id: "2026-12-11-contas-admin",
    data: "2026-12-11",
    titulo: "Contas de administrador iguais, 2FA por conta e lista em ordem",
    tela: "/usuarios",
    paraQue: "Todas as contas de administrador da BMS têm os mesmos botões, inclusive a sua própria.",
    comoFunciona:
      "O administrador muda o perfil, redefine, desativa ou exclui qualquer conta, inclusive a própria. A única trava: o painel nunca fica sem nenhum administrador ativo. Na coluna 2FA, \"Desativar 2FA\" faz a conta entrar só com e-mail e senha, e \"Ativar 2FA\" volta a pedir o código. A lista de usuários fica em ordem de nível (administrador, direção, recepção, comercial, enfermagem) e, dentro de cada nível, em ordem alfabética. Na Auditoria, a tela de antes voltou como aba \"Eventos\", e o registro com busca ficou na aba \"Registro de ações\".",
  },
  {
    id: "2026-12-11-senhas",
    data: "2026-12-11",
    titulo: "Senha inicial, redefinir e ver senha (administrador)",
    tela: "/usuarios",
    paraQue: "Facilitar a criação de contas e o atendimento a quem esqueceu a senha.",
    comoFunciona:
      "Ao criar uma conta, o administrador escolhe a senha inicial (o sistema sugere senhainicial123). No 1º acesso, o sistema pede para a pessoa criar a senha dela. Em cada conta, o administrador pode redefinir a senha (escolhendo uma ou gerando uma aleatória) e ver a senha atual. A senha de um administrador só é vista ou trocada por outro administrador. Por enquanto, novas contas entram só com e-mail e senha, sem o código de 2 etapas.",
  },
  {
    id: "2026-12-11-novidades-conta",
    data: "2026-12-11",
    titulo: "Novidades vistas por conta",
    paraQue: "Cada pessoa vê as suas novidades: o que uma conta já leu não some para as outras.",
    comoFunciona:
      "A marcação de \"já vi\" das Novidades agora fica gravada na conta, e não no navegador. Vale em qualquer computador ou celular em que a pessoa entrar.",
  },
  {
    id: "2026-12-11-ajuda",
    data: "2026-12-11",
    titulo: "Ajuda \"?\" em todas as telas",
    tela: "/inicio",
    paraQue: "Qualquer pessoa, mesmo sem nunca ter usado o sistema, entende o que cada botão faz e como usar.",
    comoFunciona:
      "Ao lado de cada botão, aba e funcionalidade há um pequeno \"?\". Clique nele e abre um balão explicando o que é, para que serve e o passo a passo para usar. Para fechar, clique fora do balão ou aperte Esc. Toda funcionalidade nova ou alterada vem com o seu \"?\" já atualizado.",
  },
  {
    id: "2026-12-11-auditoria",
    data: "2026-12-11",
    titulo: "Auditoria com busca e registro permanente",
    tela: "/auditoria",
    paraQue: "Saber quem fez o quê e quando, com a garantia de que o registro não some.",
    comoFunciona:
      "Cada linha mostra data, hora, quem fez (nome e perfil) e o que foi feito, em frase simples, com os detalhes embaixo. Filtre por pessoa (inclusive contas já excluídas, só pessoas ou só o sistema) e busque por palavras da ação, como \"aprovou pagamento\", \"senha\" ou o nome de um fornecedor. Ninguém consegue alterar nem apagar o registro pelo painel: o próprio banco de dados recusa.",
  },
  {
    id: "2026-12-11-contas",
    data: "2026-12-11",
    titulo: "Editar contas e trocar a própria senha",
    tela: "/usuarios",
    paraQue: "Corrigir nome, e-mail e perfil da equipe sem criar outra conta, e cada pessoa cuidar da própria senha.",
    comoFunciona:
      "Em Usuários e perfis, \"Editar\" abre nome, e-mail (que é o login), perfil e casos clínicos. A direção edita a equipe da clínica, mas não as contas de administrador da BMS. Em Meu perfil, \"Trocar senha\" pede a senha atual e a nova duas vezes (10 caracteres ou mais, com letras e números); os outros aparelhos conectados saem.",
  },
  {
    id: "2026-12-11-vidro",
    data: "2026-12-11",
    titulo: "Visual mais leve: blocos em vidro",
    paraQue: "Deixar as telas mais claras e destacar o que pede ação.",
    comoFunciona:
      "O fundo das telas ganhou um degradê bege suave. Os blocos (indicadores, listas, colunas da agenda) ficaram em branco translúcido, e os cartões de dentro deles, como os itens da fila e os pacientes do quadro do sinal, em branco vivo com sombra leve. A marca no menu passou a \"Clínica HE · Performance humana\".",
  },
  {
    id: "2026-12-11-perfil",
    data: "2026-12-11",
    titulo: "Meu perfil e foto",
    tela: "/perfil",
    paraQue: "Cada pessoa pode pôr a própria foto e conferir os dados da sua conta.",
    comoFunciona:
      "Clique no seu nome no rodapé do menu (ou no seu nome no topo › Meu perfil). Ali aparecem nome, e-mail, perfil, 2FA, último acesso e as telas que você acessa. Em \"Foto do perfil\", escolha uma imagem: ela é recortada em quadrado e passa a aparecer no menu e no topo. \"Remover\" volta para as iniciais.",
  },
  {
    id: "2026-12-11-excluir-conta",
    data: "2026-12-11",
    titulo: "Excluir contas de usuário",
    tela: "/usuarios",
    paraQue: "Permitir que o administrador apague de vez a conta de quem não deve mais ter acesso.",
    comoFunciona:
      "Em Usuários e perfis, o administrador vê o botão \"Excluir\" em cada pessoa (menos na própria conta). O sistema pede confirmação, encerra as sessões da pessoa e apaga a conta. O que ela fez continua registrado na Auditoria. Para só suspender o acesso, use \"Desativar\".",
  },
  {
    id: "2026-12-11-novidades",
    data: "2026-12-11",
    titulo: "Novidades e aviso de atualização",
    paraQue: "Mostrar o que mudou no sistema e garantir que todos usem a versão mais nova.",
    comoFunciona:
      "O botão ✦ no topo lista cada melhoria com a data, para que serve e como usar; a bolinha aparece quando há algo que você ainda não viu. Quando a equipe BMS publica uma atualização, aparece em até 1 minuto (ou na hora, ao voltar para a aba ou trocar de tela) o botão dourado \"Atualizar\" no topo e um aviso no rodapé: um clique recarrega a página já na versão nova (nada do que estava salvo se perde). Abas abertas antes desta função precisam ser recarregadas uma vez à mão.",
  },
  {
    id: "2026-12-11-sino",
    data: "2026-12-11",
    titulo: "Sino de avisos",
    paraQue: "Ver de uma vez tudo o que está esperando por você, sem abrir tela por tela.",
    comoFunciona:
      "Clique no sino: ele lista o que pede ação (conversas sem resposta, sinais pendentes, respostas para aprovar, contas vencendo, itens para repor…) só das telas do seu perfil. Cada linha leva direto para a tela. O número no sino é a soma; ele se atualiza sozinho a cada 30 segundos.",
  },
  {
    id: "2026-12-11-demo",
    data: "2026-12-11",
    titulo: "Dados de demonstração pelo painel",
    tela: "/integracoes",
    paraQue: "Apresentar e treinar a equipe com o sistema preenchido, sem usar dados de pacientes reais.",
    comoFunciona:
      "Em Integrações › Dados de demonstração, o administrador clica em \"Carregar demonstração\": entram pacientes, conversas, agenda, sinais, estoque, compras, contas, objeções e campanhas fictícios, marcados \"(demo)\". \"Remover demonstração\" apaga só o que tem essa marca.",
  },
  {
    id: "2026-12-11-design",
    data: "2026-12-11",
    titulo: "Design novo e logo oficial",
    paraQue: "Deixar o painel com a identidade da Clínica HE e mais fácil de ler.",
    comoFunciona:
      "Menu lateral com barra de rolagem fina e dourada, logo oficial, títulos em serifa, cartões de números, tabelas com cabeçalho bege e etiquetas coloridas. Funciona do celular ao monitor grande.",
  },
  {
    id: "2026-12-11-fixas",
    data: "2026-12-11",
    titulo: "Contas fixas do mês",
    tela: "/financeiro",
    paraQue: "Não esquecer aluguel, internet, contabilidade e outras contas que vêm todo mês.",
    comoFunciona:
      "Em Financeiro › Ajustes, no bloco Contas fixas do mês, cadastre a conta uma vez (fornecedor, valor e dia do vencimento). Dez dias antes, o sistema cria sozinho a conta do mês em Contas a pagar. Quando o boleto chega por e-mail, ele completa essa mesma conta em vez de criar outra.",
  },
  {
    id: "2026-12-11-categorias",
    data: "2026-12-11",
    titulo: "Categorias de despesa",
    tela: "/financeiro",
    paraQue: "Saber para onde vai o dinheiro do mês (pessoal, aluguel, insumos, marketing, impostos…).",
    comoFunciona:
      "Cada conta recebe uma categoria automática pelo fornecedor e pelo texto; dá para trocar na própria conta. Financeiro › Relatórios mostra o total de cada uma. Em Financeiro › Ajustes, no bloco Lançamento das contas pagas no MedX, cada categoria aponta para o subgrupo do plano de contas do MedX.",
  },
  {
    id: "2026-12-11-previsao",
    data: "2026-12-11",
    titulo: "Previsão de caixa (60 dias)",
    tela: "/financeiro",
    paraQue: "Ver com antecedência se o dinheiro em conta cobre as contas das próximas semanas.",
    comoFunciona:
      "Em Financeiro › Caixa, na Previsão de caixa, informe o saldo de hoje. O sistema soma o que vai entrar (a receber no MedX e consultas agendadas) e tira o que vai sair (contas a pagar e fixas), semana a semana, e avisa o dia de menor saldo.",
  },
  {
    id: "2026-12-11-fechamento",
    data: "2026-12-11",
    titulo: "Fechamento do mês e resumo para a direção",
    tela: "/financeiro",
    paraQue: "Mandar ao contador tudo do mês num arquivo só e manter a direção informada.",
    comoFunciona:
      "Em Financeiro › Relatórios, o bloco Fechamento do mês para o contador baixa um ZIP com a planilha (contas pagas, resumo por categoria, em aberto) e os boletos e comprovantes. O bloco Resumo por e-mail para a direção mostra a prévia; o resumo vai por e-mail para a direção todo dia de manhã ou toda semana, conforme Regras, assim que o envio de e-mail estiver conectado.",
  },
  {
    id: "2026-12-11-login",
    data: "2026-12-11",
    titulo: "Entrar mais rápido",
    paraQue: "Evitar digitar o código do celular a cada acesso durante a fase de testes.",
    comoFunciona:
      "Por enquanto o login pede só e-mail e senha. Quando o código do celular (2FA) voltar, a opção \"Lembrar este navegador por 30 dias\" evita pedir o código de novo no mesmo computador.",
  },
  {
    id: "2026-12-11-cobrancas",
    data: "2026-12-11",
    titulo: "Caixa de cobranças por e-mail",
    tela: "/financeiro",
    paraQue: "Transformar boletos e notas que chegam por e-mail em contas a pagar, sem digitar.",
    comoFunciona:
      "Com a caixa do financeiro conectada (Gmail ou Microsoft 365), a cada 30 minutos o sistema lê só os e-mails com palavras de cobrança. Ele tira fornecedor, valor, vencimento, linha digitável, Pix, nota e parcela; confere o código do boleto e marca \"revisar\" quando algo não bate. 2ª via não duplica a conta.",
  },
  {
    id: "2026-12-09-aplicacoes",
    data: "2026-12-09",
    titulo: "Aplicações: sessões de hoje e faltas",
    tela: "/aplicacoes",
    paraQue: "Acompanhar as sessões dos protocolos sem perder nenhuma.",
    comoFunciona:
      "A enfermagem vê as sessões de hoje com a situação que vem do MedX (agendada, chegou, em aplicação, aplicada ou faltou) e o painel lembra de dar a baixa da sessão no MedX. Remarcar a sessão e mandar a mensagem de falta ficam com a recepção e a direção, não com a enfermagem (a direção tem os botões na própria tela de Aplicações).",
  },
  {
    id: "2026-12-09-lgpd",
    data: "2026-12-09",
    titulo: "LGPD: direitos do paciente",
    tela: "/integracoes",
    paraQue: "Atender o paciente que pede os próprios dados, quer parar de receber mensagens ou ser esquecido.",
    comoFunciona: "Em Integrações › Direitos do titular: localizar a pessoa, exportar os dados, parar o contato ou anonimizar.",
  },
  {
    id: "2026-12-04-estoque",
    data: "2026-12-04",
    titulo: "Estoque e pedidos de compra",
    tela: "/estoque",
    paraQue: "Comprar antes de faltar, com aprovação da direção.",
    comoFunciona:
      "O saldo vem do MedX; o sistema calcula o consumo por dia e quantos dias o estoque cobre. Itens abaixo do mínimo viram sugestão de pedido; a direção aprova e o pedido vai ao fornecedor. Item controlado pede a receita anexada.",
  },
  {
    id: "2026-12-04-confirmacoes",
    data: "2026-12-04",
    titulo: "Confirmações, vagas e lista de espera",
    tela: "/confirmacoes",
    paraQue: "Diminuir faltas e preencher horários que ficaram livres.",
    comoFunciona:
      "Dois dias antes, o sistema monta o lote de lembretes (com o Pix do sinal para quem ainda não pagou) para aprovar e enviar. Quando alguém desmarca, a vaga é oferecida para a lista de espera.",
  },
  {
    id: "2026-12-04-direcao",
    data: "2026-12-04",
    titulo: "Painel da direção",
    tela: "/direcao",
    paraQue: "Acompanhar os resultados de cada etapa do projeto com números confiáveis.",
    comoFunciona: "Cada número tem \"como foi calculado\": de onde vem, a conta e o período (7, 30 ou 90 dias).",
  },
  {
    id: "2026-12-03-sinal",
    data: "2026-12-03",
    titulo: "Agenda e sinal pelo Pix",
    tela: "/agenda",
    paraQue: "Confirmar consultas novas só com o sinal pago, sem conferir Pix à mão.",
    comoFunciona:
      "A recepção faz a pré-reserva no horário livre do MedX e envia o Pix do sinal (50%). Quando o pagamento cai, a consulta é confirmada no MedX; sem pagamento em 24 h, o horário volta para a agenda.",
  },
];
