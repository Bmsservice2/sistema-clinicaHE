import type { TextoAjuda } from "./tipo";

/** Ajuda (?) da área "financeiro": tela Financeiro e as abas de gestão. Chaves com o prefixo "financeiro.". */
export const financeiro = {
  // ── Topo da tela ──
  "financeiro.tela": {
    titulo: "Financeiro",
    paraQue:
      "É onde a clínica controla as contas que precisa pagar: boletos, faturas e notas. Mostra o que vence, quem aprovou, o que já foi pago e confere tudo com o extrato do Mercado Pago.",
    comoUsar: [
      'As contas chegam sozinhas pelo e-mail de cobranças. Se alguma chegou de outro jeito, use "Enviar boleto" ou "+ Conta".',
      "Clique numa conta da lista para conferir os dados e corrigir o que estiver errado.",
      "A direção aprova o pagamento.",
      "Pague (pelo app do Mercado Pago ou pelo banco) e marque a conta como paga.",
      "Depois de paga, a conta da clínica é lançada no MedX sozinha.",
    ],
    dica: "Rotina sugerida: olhar a tela todo dia e aprovar as contas da semana. A tela se atualiza sozinha a cada 30 segundos.",
  },
  "financeiro.lerEmail": {
    titulo: "Ler e-mail agora",
    paraQue:
      "Manda o painel olhar a caixa de e-mail de cobranças agora, sem esperar a leitura automática, que acontece a cada 30 minutos (das 7h às 20h).",
    comoUsar: [
      "Clique no botão e aguarde alguns instantes.",
      'As cobranças novas aparecem em "Contas a pagar" e na "Caixa de cobranças", lá embaixo.',
    ],
    dica: "Só são lidos os e-mails com palavras de cobrança no assunto ou no começo do texto (boleto, fatura, nota fiscal, vencimento…).",
  },
  "financeiro.importarMp": {
    titulo: "Importar relatório do Mercado Pago",
    paraQue:
      'Traz para o painel a lista de tudo o que entrou e saiu da conta do Mercado Pago (o "relatório de liberações"). Com ela, o painel confere sozinho o que foi pago e o que foi recebido.',
    comoUsar: [
      "No site do Mercado Pago, baixe o relatório de liberações em arquivo CSV.",
      "Clique neste botão e escolha o arquivo baixado.",
      "O painel mostra quantos movimentos leu e quantas contas deu como pagas.",
    ],
    dica: "Quando o Mercado Pago está ligado ao painel, essa importação já acontece sozinha 3 vezes por dia (7h, 13h e 19h). Importar de novo o mesmo arquivo não duplica nada.",
  },
  "financeiro.enviarBoleto": {
    titulo: "Enviar boleto (PDF ou foto)",
    paraQue:
      "Para cadastrar uma conta que não veio pelo e-mail de cobranças: você manda o arquivo do boleto ou da nota e a inteligência artificial lê os dados.",
    comoUsar: [
      "Clique no botão e escolha o PDF ou a foto (PNG ou JPG, até 8 MB).",
      "A conta abre na lista já preenchida.",
      "Confira fornecedor, valor e vencimento e clique em Salvar.",
    ],
    dica: "Se a inteligência artificial não estiver ligada, a conta entra só com o nome do arquivo e você preenche os dados à mão.",
  },
  "financeiro.novaConta": {
    titulo: "+ Conta",
    paraQue:
      "Abre um formulário para cadastrar uma conta a pagar à mão, quando você não tem o arquivo do boleto.",
    comoUsar: [
      'Clique em "+ Conta".',
      "Preencha pelo menos o fornecedor, o valor e o vencimento.",
      "Clique em Salvar.",
    ],
    dica: "Se colar a linha digitável do boleto, o valor e o vencimento se preenchem sozinhos.",
  },
  "financeiro.abas": {
    titulo: "Abas do Financeiro",
    paraQue: "Cada aba é uma parte do financeiro. Clique para trocar.",
    comoUsar: [
      "Contas a pagar: a lista do dia a dia, para conferir, aprovar e pagar.",
      "Contas fixas: as contas que se repetem todo mês (aluguel, energia, contador…).",
      "Previsão de caixa: quanto deve entrar e sair nos próximos 60 dias.",
      "Categorias do mês: em que tipo de despesa o dinheiro foi gasto.",
      "Fechamento e resumo: o arquivo do mês para o contador e o e-mail de resumo para a direção.",
      "Lançamento no MedX: em que lugar do MedX cada conta paga é registrada.",
    ],
  },

  // ── Indicadores ──
  "financeiro.kpi.vencem7": {
    titulo: "Vencem em 7 dias",
    paraQue:
      "Quantas contas ainda não pagas vencem nos próximos 7 dias, e quanto elas somam.",
    comoUsar: [
      "Use para planejar os pagamentos da semana. A direção deve aprovar essas contas a tempo.",
    ],
  },
  "financeiro.kpi.vencidas": {
    titulo: "Vencidas",
    paraQue:
      "Contas que já passaram do vencimento e ainda não foram marcadas como pagas.",
    comoUsar: [
      "Abra cada uma na lista (a data aparece em vermelho).",
      "Se já foi paga, marque como paga. Se não, pague o quanto antes.",
    ],
    dica: "Pagar atrasado costuma gerar multa e juros.",
  },
  "financeiro.kpi.revisar": {
    titulo: "Para revisar a leitura",
    paraQue:
      "Contas que o painel leu sozinho, mas em que algum dado não bateu (por exemplo, o valor do e-mail diferente do valor do boleto), ou que parecem repetidas.",
    comoUsar: [
      'Procure na lista as contas com a etiqueta laranja "revisar" ou "Possível duplicada".',
      "Abra, confira com o boleto e corrija ou cancele.",
    ],
  },
  "financeiro.kpi.semMedx": {
    titulo: "Pagas sem lançamento no MedX",
    paraQue:
      "Contas da clínica que já foram pagas, mas ainda não foram registradas no MedX (o sistema da clínica).",
    comoUsar: [
      "Abra a conta paga e veja o aviso do MedX.",
      'Se precisar, clique em "Lançar no MedX".',
    ],
    dica: 'Enquanto a gravação no MedX estiver desligada (fase de testes), elas ficam aqui com o aviso "gravação bloqueada". Isso é esperado.',
  },
  "financeiro.kpi.conciliado": {
    titulo: "Do mês conciliado",
    paraQue:
      '"Conciliar" é conferir cada movimento do extrato do Mercado Pago com o que está no painel. Este número mostra quanto do mês já foi conferido.',
    comoUsar: [
      "Quanto mais perto de 100%, melhor. Para subir, importe o relatório do Mercado Pago e resolva as divergências.",
    ],
  },
  "financeiro.kpi.divergencias": {
    titulo: "Divergências na conciliação",
    paraQue:
      "Movimentos do extrato do Mercado Pago que o painel não conseguiu ligar a nada: um dinheiro que entrou sem cobrança conhecida, ou que saiu sem conta a pagar do mesmo valor.",
    comoUsar: [
      'Veja a lista no quadro "Conciliação Mercado Pago", ao lado.',
      "Descubra o que é cada um. Se estiver tudo certo, clique em Ignorar.",
    ],
  },

  // ── Contas a pagar ──
  "financeiro.contas": {
    titulo: "Contas a pagar",
    paraQue:
      "A lista de todas as contas da clínica e da sócia, em ordem de vencimento.",
    comoUsar: [
      "Clique numa linha para abrir a conta e ver os botões.",
      "Confira os dados e corrija o que precisar.",
      "Aprove, pague e marque como paga.",
    ],
    dica: 'Uma conta da lista: etiqueta "fixa" = veio das contas fixas; etiqueta "sócia" = é da sócia, não da clínica.',
  },
  "financeiro.filtroCentro": {
    titulo: "Clínica e sócia / Clínica / Sócia",
    paraQue:
      "Separa as contas da clínica das contas da sócia, que são controladas aqui mas não são despesas da clínica.",
    comoUsar: [
      'Clique em Clínica ou Sócia para ver só um tipo. "Clínica e sócia" mostra tudo.',
    ],
  },
  "financeiro.filtroStatus": {
    titulo: "Abertas / Pagas / Todas",
    paraQue: "Escolhe quais contas aparecem na lista.",
    comoUsar: [
      "Abertas: as que ainda precisam ser pagas.",
      "Pagas: as que já foram pagas.",
      "Todas: inclusive as canceladas.",
    ],
  },
  "financeiro.colLeitura": {
    titulo: "Leitura",
    paraQue: "Diz se os dados da conta foram conferidos.",
    comoUsar: [
      "conferida (verde): o painel conferiu os números do boleto e bateu tudo.",
      "revisar (laranja): algo não bateu. Abra e confira com o boleto.",
      "conferida à mão (cinza): conta cadastrada ou corrigida por uma pessoa.",
    ],
    dica: 'Passe o mouse em cima da etiqueta para ver o motivo do "revisar".',
  },
  "financeiro.colSituacao": {
    titulo: "Situação",
    paraQue: "Em que ponto a conta está.",
    comoUsar: [
      "A pagar: chegou, falta a direção aprovar.",
      "Pagamento aprovado: a direção aprovou, falta pagar.",
      "Paga: já foi paga. Embaixo aparece se já foi lançada no MedX.",
      "Possível duplicada: parece repetida. Confira e cancele se for.",
      "Cancelada: não será paga.",
    ],
  },

  // ── Editor da conta (ao clicar numa linha) ──
  "financeiro.aprovar": {
    titulo: "Aprovar pagamento",
    paraQue:
      "É a autorização da direção para a conta ser paga. Só quem é da direção vê este botão.",
    comoUsar: [
      "Confira fornecedor, valor e vencimento.",
      'Clique em "Aprovar pagamento".',
      "Depois, pague pelo app do Mercado Pago (ou pelo Pix do painel, quando estiver ligado).",
    ],
    dica: "A conta precisa ter valor e vencimento preenchidos para poder ser aprovada.",
  },
  "financeiro.chavePix": {
    titulo: "Chave Pix do fornecedor",
    paraQue:
      "A chave Pix para onde o dinheiro vai quando a conta é paga pelo painel. O painel já sugere a chave usada da última vez para o mesmo fornecedor.",
    comoUsar: [
      "Confira ou digite a chave Pix (CPF, CNPJ, e-mail, telefone ou chave aleatória).",
      'Clique em "Salvar chave".',
      'Aí aparece o botão "Pagar via Pix".',
    ],
    dica: "Confira a chave com cuidado: Pix enviado para a chave errada é difícil de recuperar.",
  },
  "financeiro.pagarPix": {
    titulo: "Pagar via Pix",
    paraQue:
      "Envia o Pix ao fornecedor direto do painel, pela conta do Mercado Pago da clínica. Só funciona para conta já aprovada pela direção.",
    comoUsar: [
      'Clique em "Pagar via Pix" e confirme o valor e a chave na janela que abre.',
      'Aguarde: quando o Mercado Pago confirmar, a conta vira "Paga" sozinha.',
      'Se aparecer "não saiu", confira a chave e tente de novo, ou pague pelo app.',
    ],
    dica: "Por enquanto este pagamento está em fase de teste e nenhum dinheiro sai. Existe um valor máximo por Pix (regra financeiro.payout_limite): acima dele, pague pelo app do Mercado Pago. Boleto continua sendo pago pelo app.",
  },
  "financeiro.marcarPaga": {
    titulo: "Marcar paga",
    paraQue:
      "Registra que a conta já foi paga (pelo app, pelo banco ou em dinheiro).",
    comoUsar: ["Escolha a data em que foi paga.", 'Clique em "Marcar paga".'],
    dica: "Se for conta da clínica, ela é lançada no MedX logo depois, sozinha. Quando o relatório do Mercado Pago mostra o pagamento, a conta já é dada como paga sem precisar deste botão.",
  },
  "financeiro.lancarMedx": {
    titulo: "Lançar no MedX",
    paraQue:
      "Registra no MedX (o sistema da clínica) a despesa desta conta paga. Normalmente isso já acontece sozinho; o botão serve para tentar de novo quando não deu certo.",
    comoUsar: [
      'Clique em "Lançar no MedX".',
      'Em alguns instantes o aviso da conta muda para "MedX: lançada".',
    ],
    dica: 'Só contas da clínica vão para o MedX, e só depois de pagas. Enquanto a gravação no MedX estiver desligada (fase de testes), nada é gravado e aparece "gravação bloqueada neste ambiente".',
  },
  "financeiro.copiarLinha": {
    titulo: "Copiar linha digitável",
    paraQue:
      "Copia os números do boleto para você colar no app do banco ou do Mercado Pago na hora de pagar.",
    comoUsar: ["Clique no botão e cole (Ctrl+V) no app de pagamento."],
  },
  "financeiro.copiarPix": {
    titulo: "Copiar Pix",
    paraQue:
      'Copia o código "Pix copia e cola" que veio na cobrança, para pagar no app do banco ou do Mercado Pago.',
    comoUsar: [
      'Clique no botão e cole (Ctrl+V) na opção "Pix copia e cola" do app.',
    ],
  },
  "financeiro.verArquivo": {
    titulo: "Ver arquivo",
    paraQue:
      "Abre o boleto, a nota ou a fatura original desta conta (o PDF ou a foto que chegou).",
    comoUsar: [
      "Clique para abrir o arquivo numa nova aba e conferir os dados.",
    ],
  },
  "financeiro.comprovante": {
    titulo: "Anexar / Ver comprovante",
    paraQue:
      "Guarda o comprovante do pagamento junto da conta. Ele vai no arquivo de fechamento do mês para o contador.",
    comoUsar: [
      'Clique em "Anexar comprovante" e escolha o PDF ou a foto (PNG ou JPG).',
      'Depois de anexado, o botão vira "Ver comprovante".',
    ],
  },
  "financeiro.cancelarConta": {
    titulo: "Cancelar conta",
    paraQue:
      "Tira a conta da lista de pagamentos, porque não deve ser paga (repetida, enviada por engano, etc.).",
    comoUsar: [
      'Clique em "Cancelar conta". Ela continua visível na aba "Todas".',
    ],
    dica: "Conta já paga não pode ser cancelada.",
  },

  // ── Formulário da conta ──
  "financeiro.formConta": {
    titulo: "Nova conta",
    paraQue: "Formulário para cadastrar uma conta a pagar à mão.",
    comoUsar: [
      "Preencha o fornecedor (quem vai receber).",
      "Cole a linha digitável, se for boleto: valor e vencimento se preenchem sozinhos.",
      "Confira categoria e centro (clínica ou sócia).",
      "Clique em Salvar.",
    ],
  },
  "financeiro.campo.documento": {
    titulo: "Nº da nota / documento",
    paraQue:
      "O número da nota fiscal ou do documento da cobrança. Ajuda o contador e evita pagar a mesma nota duas vezes.",
    comoUsar: [
      "Copie o número que aparece na nota ou no boleto. Pode deixar em branco se não tiver.",
    ],
  },
  "financeiro.campo.parcela": {
    titulo: "Parcela",
    paraQue: "Quando a compra foi dividida, diz qual parcela é esta.",
    comoUsar: [
      "Escreva no formato 1/3 (parcela 1 de 3). Deixe em branco se não for parcelado.",
    ],
  },
  "financeiro.campo.categoria": {
    titulo: "Categoria",
    paraQue:
      "O tipo de despesa (aluguel, insumos, marketing, impostos…). Serve para saber para onde vai o dinheiro e para o lançamento no MedX.",
    comoUsar: [
      "Escolha a categoria na lista.",
      'Se deixar em "Automática", o painel usa a última escolhida para o mesmo fornecedor ou adivinha pelas palavras da conta.',
    ],
    dica: "Pode corrigir a qualquer momento, até em conta já paga. A próxima conta do mesmo fornecedor já vem com a categoria escolhida.",
  },
  "financeiro.campo.centro": {
    titulo: "Centro: clínica ou sócia",
    paraQue:
      "Diz de quem é a conta. Conta da clínica vai para o MedX e para a previsão de caixa. Conta da sócia é controlada aqui, mas fica fora do MedX e da previsão.",
    comoUsar: ["Escolha Clínica ou Sócia."],
    dica: "A próxima conta do mesmo fornecedor já vem com a escolha que você fizer aqui.",
  },
  "financeiro.campo.linha": {
    titulo: "Linha digitável",
    paraQue:
      "É a sequência de números que fica em cima do código de barras do boleto. É com ela que se paga o boleto no app do banco.",
    comoUsar: [
      "Copie os números do boleto e cole aqui.",
      "Ao sair do campo, o painel confere se os números estão certos e preenche o valor e o vencimento.",
    ],
    dica: 'Se aparecer "Linha inválida", algum número foi digitado errado.',
  },
  "financeiro.campo.pix": {
    titulo: "Pix copia e cola",
    paraQue:
      "O código Pix que algumas cobranças trazem no lugar do boleto. Colado no app do banco, ele já preenche quem recebe e o valor.",
    comoUsar: [
      "Se a cobrança veio com um código Pix, cole aqui. Se não, deixe em branco.",
    ],
  },

  // ── Lateral: calendário e conciliação ──
  "financeiro.calendario": {
    titulo: "Próximos 30 dias",
    paraQue:
      "Mostra em que dias vencem as contas do próximo mês e quanto vence em cada dia.",
    comoUsar: [
      "Cada barrinha é um dia: quanto mais alta, mais dinheiro vence nele.",
      "A cor escura é da clínica e a dourada é da sócia.",
      "Embaixo aparecem os primeiros dias com vencimento e o total de cada um.",
    ],
    dica: "Passe o mouse em cima de uma barra para ver a data e os valores.",
  },
  "financeiro.conciliacao": {
    titulo: "Conciliação Mercado Pago",
    paraQue:
      "Mostra o que entrou e saiu da conta do Mercado Pago neste mês, separado por tipo (Pix recebidos, cartão, contas pagas, tarifas…), e quanto disso já foi conferido com o painel.",
    comoUsar: [
      "Importe o relatório do Mercado Pago (ou espere a importação automática).",
      "O painel liga cada movimento ao sinal de consulta ou à conta paga do mesmo valor.",
      'O que não bateu aparece em "Divergências para conferir".',
    ],
    dica: "Quando uma saída bate com uma conta aberta (mesmo valor e data perto do vencimento), a conta é dada como paga sozinha.",
  },
  "financeiro.divergencias": {
    titulo: "Divergências para conferir",
    paraQue:
      "Movimentos do Mercado Pago que o painel não soube explicar: dinheiro que entrou sem uma cobrança do painel, ou que saiu sem uma conta a pagar com o mesmo valor.",
    comoUsar: [
      "Veja a data, a descrição e o valor de cada um.",
      "Se for uma conta que não estava no painel, cadastre a conta.",
      'Se estiver tudo certo, clique em "Ignorar" na linha para tirá-lo da lista.',
    ],
  },

  // ── Caixa de cobranças ──
  "financeiro.caixa": {
    titulo: "Caixa de cobranças",
    paraQue:
      "Mostra todos os e-mails de cobrança que o painel leu nos últimos 60 dias e o que ele decidiu sobre cada um: virou conta, não era cobrança, era comprovante ou deu erro.",
    comoUsar: [
      "Confira se algum e-mail de cobrança ficou sem virar conta.",
      "Clique no nome do fornecedor para abrir a conta criada.",
    ],
    dica: "O endereço de e-mail lido é escolhido na tela Regras. A leitura acontece a cada 30 minutos, das 7h às 20h.",
  },
  "financeiro.caixa.filtros": {
    titulo: "Todos / Viraram conta / Não viraram conta",
    paraQue: "Filtra os e-mails da caixa de cobranças.",
    comoUsar: [
      'Use "Não viraram conta" para achar cobranças que o painel deixou passar.',
    ],
  },
  "financeiro.caixa.acoes": {
    titulo: "Virar conta / Ignorar",
    paraQue: "Botões de cada e-mail que não virou conta.",
    comoUsar: [
      "Virar conta: o painel lê o e-mail de novo e cria a conta a pagar. Confira os dados depois.",
      'Ignorar: marca o e-mail como sem importância. Ele continua na lista, como "ignorado".',
    ],
  },

  // ── Contas fixas ──
  "financeiro.fixas": {
    titulo: "Contas fixas do mês",
    paraQue:
      'As contas que se repetem todo mês: aluguel, energia, internet, salários, contador… Cadastradas uma vez, elas entram sozinhas em "Contas a pagar" alguns dias antes de vencer (10 dias, ajustável na tela Regras).',
    comoUsar: [
      'Cadastre cada conta fixa uma vez, com "+ Conta fixa".',
      "Todo mês ela aparece em Contas a pagar para aprovar e pagar como as outras.",
    ],
    dica: "Conta de valor que muda (energia, água) entra com um valor estimado. Quando o boleto do mês chega, ele completa essa mesma conta, sem criar outra.",
  },
  "financeiro.fixas.nova": {
    titulo: "+ Conta fixa",
    paraQue:
      "Abre o formulário para cadastrar uma nova conta que se repete todo mês.",
    comoUsar: [
      "Preencha fornecedor, valor, dia do vencimento, categoria e centro.",
      "Clique em Salvar. Se já estiver perto do vencimento, a conta do mês entra na hora em Contas a pagar.",
    ],
  },
  "financeiro.fixas.variavel": {
    titulo: "Valor muda todo mês",
    paraQue: "Marque para contas que não têm valor fixo, como energia e água.",
    comoUsar: [
      "Marque a caixinha e coloque um valor aproximado. Ele é só uma estimativa: confira quando o boleto do mês chegar.",
    ],
  },
  "financeiro.fixas.dia": {
    titulo: "Vence todo dia",
    paraQue: "O dia do mês em que a conta vence.",
    comoUsar: ["Digite um número de 1 a 31."],
    dica: "Se colocar 31, nos meses mais curtos vale o último dia do mês.",
  },
  "financeiro.fixas.esteMes": {
    titulo: "Este mês",
    paraQue: "Mostra se a conta fixa já entrou na lista deste mês.",
    comoUsar: [
      "na fila: já está em Contas a pagar.",
      "paga: a deste mês já foi paga.",
      "entra perto de…: ainda vai entrar, alguns dias antes do vencimento.",
      "pausada: não está sendo gerada.",
    ],
  },
  "financeiro.fixas.acoes": {
    titulo: "Editar / Pausar / Retomar",
    paraQue: "Botões de cada conta fixa.",
    comoUsar: [
      "Editar: muda valor, dia, categoria ou centro. Vale para os próximos meses.",
      "Pausar: para de gerar a conta todo mês (por exemplo, um contrato suspenso).",
      "Retomar: volta a gerar.",
    ],
  },

  // ── Previsão de caixa ──
  "financeiro.previsao": {
    titulo: "Previsão de caixa",
    paraQue:
      "Uma estimativa de quanto dinheiro deve entrar e sair da clínica nos próximos 60 dias, para ver com antecedência se vai faltar.",
    comoUsar: [
      "Informe o saldo que a clínica tem hoje em conta.",
      "Olhe os números do topo e a tabela por semana.",
      "Se o saldo previsto ficar negativo, antecipe recebimentos ou adie pagamentos.",
    ],
    dica: "Só entram contas da clínica. As da sócia ficam de fora.",
  },
  "financeiro.previsao.saldo": {
    titulo: "Saldo em conta hoje",
    paraQue:
      "Quanto dinheiro a clínica tem hoje na conta. A previsão parte desse valor para calcular os saldos futuros.",
    comoUsar: [
      "Veja o saldo no banco ou no Mercado Pago.",
      'Digite o valor e clique em "Salvar saldo".',
    ],
    dica: "Atualize de tempos em tempos (por exemplo, toda semana): a previsão fica melhor quanto mais recente for o saldo.",
  },
  "financeiro.previsao.entradas": {
    titulo: "Entradas previstas em 30 dias",
    paraQue:
      "Quanto deve entrar nos próximos 30 dias: o que o MedX tem para receber (parcelas e faturas em aberto) mais as consultas já agendadas, descontado o sinal já pago.",
    comoUsar: [
      "É uma estimativa. Paciente que falta ou desmarca diminui esse valor.",
    ],
  },
  "financeiro.previsao.saidas": {
    titulo: "Saídas previstas em 30 dias",
    paraQue:
      "Quanto deve sair nos próximos 30 dias: as contas a pagar da clínica em aberto e as contas fixas que ainda vão entrar.",
    comoUsar: ["Contas já vencidas e não pagas contam como saída de hoje."],
  },
  "financeiro.previsao.saldoFuturo": {
    titulo: "Saldo previsto",
    paraQue:
      "Quanto a clínica deve ter em conta no fim do período, somando as entradas e tirando as saídas do saldo de hoje.",
    comoUsar: [
      "Se o saldo de hoje não foi informado, aparece só o resultado do período (entradas menos saídas).",
    ],
  },
  "financeiro.previsao.menor": {
    titulo: "Menor saldo",
    paraQue:
      "O dia, nos próximos 60 dias, em que o dinheiro em conta deve ficar mais baixo, e quanto.",
    comoUsar: [
      "Se estiver negativo (fica destacado), planeje antes dessa data: antecipe recebimentos ou adie pagamentos.",
    ],
  },
  "financeiro.previsao.tabela": {
    titulo: "Tabela por semana",
    paraQue:
      "Mostra, semana a semana, de onde vem e para onde vai o dinheiro previsto.",
    comoUsar: [
      "A receber no MedX e Consultas agendadas: o que deve entrar.",
      "Contas a pagar e Contas fixas: o que deve sair (com sinal de menos).",
      "Última coluna: como fica o saldo no fim da semana. Em vermelho, negativo.",
    ],
  },

  // ── Categorias do mês ──
  "financeiro.categorias": {
    titulo: "Para onde vai o dinheiro",
    paraQue:
      "Mostra quanto a clínica gastou no mês em cada tipo de despesa (aluguel, insumos, marketing…).",
    comoUsar: [
      "Escolha o mês no seletor à direita.",
      "Pago: o que já foi pago no mês. Em aberto: o que vence no mês e ainda não foi pago.",
      "A coluna Sócia mostra à parte as contas da sócia.",
    ],
    dica: "Se uma conta está na categoria errada, abra a conta em Contas a pagar e troque a categoria.",
  },

  // ── Fechamento e resumo ──
  "financeiro.fechamento": {
    titulo: "Fechamento do mês para o contador",
    paraQue:
      "Gera um arquivo único com tudo o que o contador precisa do mês: uma planilha com as contas pagas, o resumo por categoria, o que ficou em aberto, e os boletos, notas e comprovantes.",
    comoUsar: [
      "Escolha o mês (já vem o mês passado).",
      'Clique em "Baixar fechamento".',
      "Envie o arquivo para o contador.",
    ],
    dica: 'Antes de baixar, anexe o comprovante em cada conta paga (botão "Anexar comprovante" na conta).',
  },
  "financeiro.fechamento.baixar": {
    titulo: "Baixar fechamento",
    paraQue:
      "Baixa o arquivo ZIP (uma pasta compactada) com a planilha do mês e os documentos.",
    comoUsar: [
      "Clique e salve o arquivo no computador. Para abrir, clique duas vezes nele.",
    ],
  },
  "financeiro.resumo": {
    titulo: "Resumo por e-mail para a direção",
    paraQue:
      "Um e-mail automático para a direção com as contas vencidas, as que vão vencer, as que esperam aprovação, as pagas sem lançamento no MedX e a previsão de 30 dias.",
    comoUsar: [
      "Confira a frequência (diário, nos dias úteis às 7h10, ou semanal, às segundas) e quem recebe.",
      "Para mudar, use a tela Regras.",
    ],
    dica: "Se ninguém estiver cadastrado para receber, o e-mail vai para a direção e a administração.",
  },
  "financeiro.resumo.previa": {
    titulo: "Ver prévia do e-mail",
    paraQue: "Mostra como está o e-mail de resumo agora, sem enviar nada.",
    comoUsar: ["Clique para abrir a prévia. Clique de novo para esconder."],
  },
  "financeiro.resumo.enviar": {
    titulo: "Enviar agora",
    paraQue: "Envia o resumo na hora, sem esperar o horário automático.",
    comoUsar: [
      'Clique em "Enviar agora". Aparece para quantas pessoas foi enviado.',
    ],
    dica: "O envio usa a mesma caixa de e-mail de cobranças. Se não houver ninguém para receber, nada é enviado.",
  },

  // ── Lançamento no MedX ──
  "financeiro.medx": {
    titulo: "Lançamento das contas pagas no MedX",
    paraQue:
      'Quando uma conta da clínica é paga, o painel registra a despesa no MedX sozinho. Aqui você escolhe em que lugar do MedX ela é registrada: de qual conta saiu o dinheiro e em qual item do "plano de contas" (a lista de tipos de despesa do MedX) ela entra.',
    comoUsar: [
      "Escolha a conta corrente e o subgrupo padrão.",
      "Na tabela, ligue cada categoria do painel a um subgrupo do MedX.",
      "Clique em Salvar.",
    ],
    dica: "Enquanto a gravação no MedX estiver desligada (fase de testes), nenhuma despesa é gravada lá, mesmo com tudo configurado.",
  },
  "financeiro.medx.reler": {
    titulo: "Ler o MedX de novo",
    paraQue:
      "Busca de novo no MedX a lista de contas correntes e subgrupos, caso alguém tenha criado um novo lá.",
    comoUsar: ["Clique e aguarde as listas carregarem."],
  },
  "financeiro.medx.sugestao": {
    titulo: "Usar a sugestão",
    paraQue:
      "Preenche os campos vazios com a conta e o subgrupo mais usados nas despesas lançadas no MedX nos últimos 90 dias.",
    comoUsar: [
      "Clique no botão.",
      "Confira os campos preenchidos.",
      "Clique em Salvar.",
    ],
    dica: "Só preenche o que está vazio: o que você já escolheu não muda.",
  },
  "financeiro.medx.conta": {
    titulo: "Conta corrente",
    paraQue:
      "A conta bancária, cadastrada no MedX, de onde sai o dinheiro dos pagamentos.",
    comoUsar: [
      "Escolha na lista a conta que a clínica usa para pagar as contas.",
    ],
  },
  "financeiro.medx.subgrupo": {
    titulo: "Subgrupo padrão",
    paraQue:
      "O tipo de despesa do MedX usado quando a categoria da conta não tem um subgrupo escolhido na tabela abaixo.",
    comoUsar: ['Escolha um subgrupo genérico, como "Outras despesas".'],
  },
  "financeiro.medx.depara": {
    titulo: "Categoria do painel → subgrupo do MedX",
    paraQue:
      "Liga cada categoria de despesa do painel ao tipo de despesa equivalente no MedX, para que cada conta paga caia no lugar certo lá.",
    comoUsar: [
      "Para cada categoria, escolha o subgrupo do MedX.",
      'Deixe "Usar o subgrupo padrão" se não houver um equivalente.',
    ],
  },
  "financeiro.medx.salvar": {
    titulo: "Salvar",
    paraQue:
      "Guarda a conta corrente, o subgrupo padrão e a ligação das categorias.",
    comoUsar: [
      "Clique em Salvar. Vale para as próximas contas pagas da clínica.",
    ],
    dica: "Contas já lançadas no MedX não mudam.",
  },
} satisfies Record<`financeiro.${string}`, TextoAjuda>;
