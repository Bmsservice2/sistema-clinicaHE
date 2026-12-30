import type { TextoAjuda } from "./tipo";

/** Ajuda (?) da área "financeiro": tela Financeiro e as abas de gestão. Chaves com o prefixo "financeiro.". */
export const financeiro = {
  // ── Topo da tela ──
  "financeiro.tela": {
    titulo: "Financeiro",
    paraQue:
      "Mostra a saúde do dinheiro da clínica: quanto entrou, quanto saiu e quanto sobrou, para onde foi e de onde veio. Também é onde a equipe controla as contas a pagar, vê quem deve à clínica e acompanha o caixa dos próximos dias.",
    comoUsar: [
      "Comece pela aba Visão geral: ela resume o mês e compara com o mês passado.",
      "Use Contas a pagar no dia a dia: conferir, aprovar e pagar os boletos.",
      "Em A receber, veja quem está com parcela vencida e quem mais paga.",
      "Em Caixa, informe o saldo da conta e veja se vai faltar dinheiro nos próximos dias.",
      "Use a chave Clínica / Sócia / Tudo, ao lado das abas, para escolher de quem são os números.",
    ],
    dica: "As entradas vêm do MedX e são lidas a cada 3 horas. As contas a pagar se atualizam sozinhas a cada 30 segundos.",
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
  "financeiro.emailLido": {
    titulo: "E-mail lido às…",
    paraQue: "Mostra a hora em que a caixa de cobranças foi lida pela última vez e quantas contas novas vieram dessa leitura.",
    comoUsar: [
      "A caixa é lida sozinha a cada 30 minutos, das 7h às 20h.",
      'Se chegou um boleto agora e você não quer esperar, clique em "Ler e-mail agora".',
    ],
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
      "Visão geral: o resumo para o dono da clínica: entradas, saídas, lucro, gráficos e indicadores.",
      "Contas a pagar: a lista do dia a dia, para conferir, aprovar e pagar. Os botões de enviar boleto, cadastrar conta e importar o relatório do Mercado Pago ficam nela.",
      "A receber: quem está devendo à clínica e quem mais pagou nos últimos 12 meses.",
      "Caixa: o saldo em conta, a previsão dos próximos 60 dias e a conciliação do Mercado Pago.",
      "Relatórios: os gastos por categoria, o fechamento do mês para o contador e o resumo por e-mail.",
      "Ajustes: as contas fixas do mês e onde cada conta paga é lançada no MedX.",
    ],
  },

  // ── Indicadores ──
  "financeiro.kpi.vencem7": {
    titulo: "Vencem em 7 dias",
    paraQue:
      "Quantas contas ainda não pagas vencem nos próximos 7 dias, e quanto elas somam.",
    comoUsar: [
      "Use para planejar os pagamentos da semana. A direção deve aprovar essas contas a tempo.",
      "Clique no quadrado para abrir o menu com a lista dessas contas. Clique em \"Ver na lista\" para a lista de baixo mostrar só elas (Limpar volta a mostrar todas).",
      "O número conta só as contas do filtro escolhido no alto (Clínica, Sócia ou Tudo).",
    ],
  },
  "financeiro.kpi.vencidas": {
    titulo: "Vencidas",
    paraQue:
      "Contas que já passaram do vencimento e ainda não foram marcadas como pagas.",
    comoUsar: [
      "Clique no quadrado para abrir o menu com a lista das vencidas. Clique numa conta para abri-la, ou em \"Ver na lista\" para a lista de baixo mostrar só elas (a data aparece em vermelho).",
      "Se já foi paga, marque como paga. Se não, pague o quanto antes.",
      "Clique em Limpar, em cima da lista, para voltar a ver todas.",
    ],
    dica: "Pagar atrasado costuma gerar multa e juros.",
  },
  "financeiro.kpi.revisar": {
    titulo: "Para revisar a leitura",
    paraQue:
      "Contas que o painel leu sozinho, mas em que algum dado não bateu (por exemplo, o valor do e-mail diferente do valor do boleto), ou que parecem repetidas.",
    comoUsar: [
      'Clique no quadrado para abrir o menu com as contas de etiqueta laranja "revisar" ou "Possível duplicada" (ou clique em "Ver na lista").',
      "Abra, confira com o boleto e corrija ou cancele.",
    ],
  },
  "financeiro.kpi.semMedx": {
    titulo: "Pagas sem lançamento no MedX",
    paraQue:
      "Contas da clínica que já foram pagas, mas ainda não foram registradas no MedX (o sistema da clínica).",
    comoUsar: [
      "Clique no quadrado para abrir o menu com a lista dessas contas pagas (ou clique em \"Ver na lista\").",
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
      "Clique no quadrado para ir ao quadro da conciliação, na aba Caixa.",
    ],
  },
  "financeiro.kpi.divergencias": {
    titulo: "Divergências na conciliação",
    paraQue:
      "Movimentos do extrato do Mercado Pago que o painel não conseguiu ligar a nada: um dinheiro que entrou sem cobrança conhecida, ou que saiu sem conta a pagar do mesmo valor.",
    comoUsar: [
      'Clique no quadrado para ir à lista "Divergências para conferir", no quadro "Conciliação Mercado Pago" da aba Caixa.',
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
  "financeiro.contas.verMais": {
    titulo: "Ver mais / Ver menos",
    paraQue: "A lista de contas mostra 6 contas por vez, para a tela não ficar comprida.",
    comoUsar: [
      'Clique em "Ver mais" para mostrar mais 6 contas.',
      'Clique em "Ver menos" para voltar a mostrar só 6.',
      "Ao trocar Abertas / Pagas / Todas ou Clínica / Sócia / Tudo, a lista volta a mostrar 6.",
      "Com mais de 6 contas à vista, a lista fica numa caixa com barra de rolagem: arraste com o dedo (ou use a rodinha do mouse) para ver as outras. Os títulos das colunas ficam parados no alto. Ao abrir uma conta, a caixa se solta para mostrar a conta inteira; feche a conta para a caixa voltar.",
    ],
    dica: "Ao abrir uma conta pela Caixa de cobranças, ela aparece na lista mesmo que esteja depois das 6 primeiras.",
  },
  "financeiro.contas.excel": {
    titulo: "Baixar as contas em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com as contas a pagar que estão na lista agora, para abrir no Excel, imprimir ou mandar para o contador.",
    comoUsar: [
      "Escolha Abertas, Pagas ou Todas (e Clínica, Sócia ou Tudo) para deixar na lista só o que você quer.",
      "Clique no botão \"Excel\", ao lado do título Contas a pagar.",
      "Abra o arquivo que foi baixado. O nome é o título da lista com a data de hoje.",
    ],
    dica: "A planilha traz todas as contas da lista, mesmo as que estão escondidas atrás do \"Ver mais\". Valores em reais e datas já vêm prontos para fazer contas.",
  },
  "financeiro.receber.excel": {
    titulo: "Baixar quem deve em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com os pacientes que devem, para fazer a cobrança fora do painel ou mandar para alguém.",
    comoUsar: [
      "Use a busca e os filtros (Atraso, Parcelas, Vencimento) se quiser só uma parte dos pacientes.",
      "Clique no botão \"Excel\", ao lado do título Quem deve.",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "A planilha traz todos os pacientes da lista com o filtro de agora, na mesma ordem da tela, com o valor, as parcelas e desde quando está vencido.",
  },
  "financeiro.receber.ranking.excel": {
    titulo: "Baixar o ranking de pacientes em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com os pacientes que mais faturaram (ou pagaram) nos últimos 12 meses.",
    comoUsar: [
      "Clique no botão \"Excel\", ao lado do título da lista de pacientes.",
      "Abra o arquivo que foi baixado. O nome é o título da lista com a data de hoje.",
    ],
    dica: "A planilha traz a lista inteira, na mesma ordem da tela, com o total, a quantidade e a última data. No fim vem a linha de total.",
  },
  "financeiro.caixa.excel": {
    titulo: "Baixar a caixa de cobranças em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com os e-mails de cobrança lidos e o que o painel fez com cada um.",
    comoUsar: [
      "Escolha Todos, Viraram conta ou Não viraram conta para deixar na lista só o que você quer.",
      "Clique no botão \"Excel\", ao lado do título Caixa de cobranças.",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "A planilha traz todos os e-mails da lista, mesmo os escondidos atrás do \"Ver mais\", com a data, o assunto, quem mandou, a situação e a conta criada.",
  },
  "financeiro.calendario.excel": {
    titulo: "Baixar os próximos 30 dias em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com quanto vence em cada dia dos próximos 30 dias.",
    comoUsar: [
      "Clique no botão \"Excel\", ao lado do título Próximos 30 dias.",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "Traz todos os dias com conta a vencer (não só os 8 que aparecem na tela), separando clínica e sócia, e o total no fim.",
  },
  "financeiro.conciliacao.excel": {
    titulo: "Baixar a conciliação em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com o resumo do Mercado Pago deste mês: cada tipo de movimento, quantos foram, quantos já bateram com o painel e o valor.",
    comoUsar: [
      "Clique no botão \"Excel\", ao lado do título Conciliação Mercado Pago.",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "No fim vem a linha de total. Para ver cada movimento, clique no tipo na própria tela.",
  },
  "financeiro.divergencias.excel": {
    titulo: "Baixar as divergências em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com os movimentos do Mercado Pago que ainda não bateram com nada do painel.",
    comoUsar: [
      "Clique no botão \"Excel\", ao lado de Divergências para conferir.",
      "Abra o arquivo que foi baixado e confira cada linha.",
    ],
    dica: "Traz a data, a hora, o movimento, o que falta (cobrança ou conta a pagar) e o valor, com o total no fim.",
  },
  "financeiro.previsao.excel": {
    titulo: "Baixar a previsão por semana em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com a previsão de caixa dos próximos 60 dias, semana a semana.",
    comoUsar: [
      "Clique no botão \"Excel\", ao lado do título Previsão de caixa.",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "Cada linha é uma semana: o que entra (MedX e consultas), o que sai (contas a pagar e fixas, com sinal de menos) e o saldo no fim. A última linha soma os 60 dias.",
  },
  "financeiro.categorias.excel": {
    titulo: "Baixar \"Para onde vai o dinheiro\" em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com os gastos do mês por categoria.",
    comoUsar: [
      "Escolha o mês no seletor ao lado do título.",
      "Clique no botão \"Excel\".",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "Traz o pago, o em aberto, o total da clínica e o da sócia de cada categoria, com a linha de total no fim.",
  },
  "financeiro.fixas.excel": {
    titulo: "Baixar as contas fixas em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com todas as contas fixas cadastradas (aluguel, energia, salários…).",
    comoUsar: [
      "Clique no botão \"Excel\", ao lado do título Contas fixas do mês.",
      "Abra o arquivo que foi baixado.",
    ],
    dica: "Traz também as pausadas, com o dia do vencimento, o valor, se é estimado e a situação deste mês. No fim vem o total por mês das ativas.",
  },
  "financeiro.filtroCentro": {
    titulo: "Clínica / Sócia / Tudo",
    paraQue:
      "Escolhe de quem são os números da tela: só da clínica, só da sócia (contas pessoais controladas aqui, que não vão para o MedX) ou os dois juntos.",
    comoUsar: [
      "Clínica: as entradas dos pacientes e as despesas da clínica. É a visão certa para saber o lucro da clínica.",
      "Sócia: só as contas da sócia.",
      "Tudo: soma as duas. A lista de contas a pagar mostra as duas juntas.",
      "A escolha vale para a Visão geral e para a lista de Contas a pagar.",
    ],
  },
  // ── Visão geral (para o dono da clínica) ──
  "financeiro.visao.blocos": {
    titulo: "Resumo do mês",
    paraQue: "Mostra quanto entrou, quanto saiu, quanto sobrou e a margem no mês até hoje, comparando com o mesmo período do mês passado.",
    comoUsar: [
      "Entradas: o que os pacientes pagaram, pela data do pagamento registrado no MedX. Se o MedX não tiver pagamentos baixados (ou tiver muito poucos perto do que foi faturado), as entradas mostram o valor das faturas (\"faturado\") e a tela avisa.",
      "Saídas: as despesas pagas (as do MedX e as pagas aqui no painel que ainda não foram lançadas nele).",
      "Resultado: entradas menos saídas. Margem: quanto do que entrou virou sobra.",
      "A seta mostra a mudança contra o mês passado até o mesmo dia. Verde é bom, vermelho é ruim. Atenção: despesa subindo fica vermelha.",
      "O último bloco é o saldo previsto daqui a 30 dias (vem da aba Caixa).",
      "Clique no quadrado para abrir o menu com a lista: entradas e saídas mostram cada lançamento; resultado e margem mostram as duas listas e a conta; o saldo previsto leva à tabela por semana da aba Caixa.",
    ],
    dica: "Comparar até o mesmo dia é mais justo: no dia 14, compara 14 dias com 14 dias.",
  },
  "financeiro.visao.meses": {
    titulo: "Entradas × saídas, mês a mês",
    paraQue: "Mostra os últimos 12 meses lado a lado: se a clínica está ganhando mais ou menos e se o lucro está subindo ou caindo.",
    comoUsar: [
      "A barra verde é o que entrou; a azul, o que saiu.",
      "A linha dourada, com pontos brancos, é o resultado (entradas menos saídas). Abaixo da linha do zero, o mês deu prejuízo.",
      "Passe o mouse num mês para ver os valores.",
      "Clique (ou toque) num mês para abrir o menu com a lista: as entradas e as saídas daquele mês, uma por uma. O total de cada lista é o valor da barra.",
      'Clique em "Ver em tabela" para ver os números de todos os meses, com a margem. Clique numa linha da tabela para abrir o mesmo menu.',
    ],
    dica: "O mês atual aparece mais claro porque ainda não terminou.",
  },
  "financeiro.visao.caixa": {
    titulo: "Caixa nos próximos 60 dias",
    paraQue: "Mostra, dia a dia, quanto deve ter na conta, para ver antes se vai faltar dinheiro.",
    comoUsar: [
      "A linha é o saldo previsto. A faixa vermelha, abaixo do zero, é quando falta dinheiro.",
      "O ponto marcado é o dia de menor saldo.",
      "Passe o mouse pela linha para ver as entradas, as saídas e o saldo de cada dia.",
      "Clique (ou toque) num dia para abrir o menu com a lista do que entra e do que sai nele. Os totais são os mesmos da linha.",
      "Para a linha partir do valor certo, informe o saldo em conta na aba Caixa.",
    ],
    dica: "Se a linha entra no vermelho, antecipe recebimentos ou combine novo prazo com fornecedores antes do dia.",
  },
  "financeiro.visao.categorias": {
    titulo: "Para onde foi o dinheiro",
    paraQue: "Mostra em que tipo de despesa o dinheiro está indo neste mês e se algum gasto está acima do normal.",
    comoUsar: [
      "Cada barra é o gasto do mês numa categoria (o que já foi pago e o que ainda vence no mês). As cores só separam uma categoria da outra.",
      "A marca escura sobre a barra é a média dos 3 meses anteriores.",
      'Quando a barra passa muito da marca, aparece "acima do normal" em vermelho.',
      "Clique na categoria para abrir o menu com a lista das contas pagas e a pagar que formam o valor.",
      "Na tela larga, este bloco fica da altura de \"De onde veio o dinheiro\": arraste a lista com o dedo (ou use a rodinha do mouse) para ver as outras categorias.",
    ],
    dica: "A categoria de cada conta pode ser corrigida na própria conta, em Contas a pagar.",
  },
  "financeiro.visao.origem": {
    titulo: "De onde veio o dinheiro",
    paraQue: "Mostra o que mais gera receita para a clínica.",
    comoUsar: [
      "Tipo de receita: consultas, protocolos e o que mais estiver lançado no MedX.",
      "Por onde entrou: a conta onde o dinheiro caiu (Mercado Pago, banco, caixa).",
      "Profissional: quanto cada profissional faturou nos últimos 90 dias.",
      "Procedimento: os procedimentos que mais faturaram nos últimos 30 dias.",
      'Clique numa barra para abrir o menu com a lista das entradas que formam o valor. A barra "Outros" mostra as que não couberam no gráfico.',
    ],
    dica: "Os números vêm do MedX: se algo estiver faltando aqui, confira se foi lançado lá.",
  },
  "financeiro.visao.saude": {
    titulo: "Saúde financeira",
    paraQue: "Indicadores que mostram se a clínica está equilibrada, com base nos 3 últimos meses completos.",
    comoUsar: [
      "Ponto de equilíbrio: quanto precisa entrar por mês para não ter prejuízo.",
      "Custo fixo ÷ receita: quanto da receita já está comprometido com custos fixos.",
      "Insumos ÷ receita: quanto da receita vai para insumos e medicamentos.",
      "Ticket médio: quanto cada paciente deixa, em média, por mês.",
      'Clique em "como foi calculado" em cada número para ver a conta.',
      'Clique em "ver os números" para ver a lista dos lançamentos usados na conta.',
    ],
  },
  "financeiro.visao.atualizar": {
    titulo: "Atualizar agora",
    paraQue: "Lê de novo, no MedX, os pagamentos recebidos, as despesas pagas, as parcelas em aberto e as faturas.",
    comoUsar: [
      "A leitura acontece sozinha a cada 3 horas, das 6h às 21h.",
      'Se acabou de lançar algo no MedX e quer ver aqui, clique em "Atualizar agora".',
      "Espere de 1 a 3 minutos: a tela se atualiza sozinha.",
    ],
  },
  "financeiro.conferenciaMedx": {
    titulo: "Conferido com o MedX",
    paraQue:
      "Mostra se os números do a receber do painel são os mesmos do MedX. A cada leitura, o painel soma as parcelas uma a uma e depois pede ao próprio MedX os totais dele, para comparar.",
    comoUsar: [
      '"bate": o total vencido, o total a vencer em 30 dias e a quantidade de parcelas são iguais nos dois.',
      '"diferença de R$ X em ...": um dos números não bate. Clique em "Atualizar agora" e espere a nova leitura.',
      "Se a diferença continuar, avise o suporte: pode ser uma parcela lançada de um jeito diferente no MedX.",
    ],
    dica: "Diferença de até R$ 1,00 é arredondamento e conta como igual. O número de pacientes devedores e o faturado do mês não têm como ser conferidos assim: o MedX não dá esses totais prontos. Se aparecer \"desatualizada\", a última leitura não conseguiu conferir: clique em \"Atualizar agora\".",
  },
  "financeiro.conferenciaMedxVisao": {
    titulo: "Conferido com o MedX (entradas e despesas)",
    paraQue:
      "Mostra se as entradas e as despesas pagas no MedX que o painel somou são as mesmas que o próprio MedX calcula. A cada leitura, o painel soma os lançamentos um a um e depois pede ao MedX o total dele, para comparar.",
    comoUsar: [
      "A conferência olha os lançamentos pagos com vencimento do dia 1º do mês até hoje (o MedX só dá o total pelo vencimento).",
      "Os quadrados lá em cima contam pela data do pagamento e as saídas incluem contas pagas aqui no painel: por isso os números deles podem ser diferentes desta conferência. Ela confirma que o painel leu tudo do MedX.",
      "No filtro Sócia ela não aparece (as contas da sócia não estão no MedX).",
      '"bate": o valor e a quantidade de lançamentos de entrada e de despesa são iguais nos dois.',
      '"diferença de R$ X em ...": um dos números não bate. Clique em "Atualizar agora" e espere a nova leitura. Se continuar, avise o suporte.',
      '"desatualizada": a última leitura não conseguiu conferir. O que aparece é de uma leitura anterior.',
    ],
    dica: "As despesas conferidas são só as pagas no MedX. As contas pagas pelo painel e ainda não lançadas no MedX não entram. Quando as entradas vêm do faturado (as faturas), elas não são conferidas: o MedX não dá esse total pronto. Diferença de até R$ 1,00 conta como igual.",
  },
  // ── A receber ──
  "financeiro.receber.vencido": {
    titulo: "Vencido e não recebido",
    paraQue: "Soma das parcelas de pacientes que já venceram e ainda estão em aberto no MedX.",
    comoUsar: [
      "Clique no quadrado para abrir o menu com a lista das parcelas vencidas.",
      "Clique em \"a receber nos próximos 30 dias\" para abrir o menu com as parcelas que vão vencer, e em \"pacientes com parcela vencida\" para ir à lista Quem deve.",
      "Depois de receber, dê a baixa no MedX: o valor sai daqui na próxima leitura.",
    ],
    dica: "Se a clínica não dá baixa dos pagamentos no MedX, parcelas já pagas continuam aparecendo aqui como vencidas. Confira com a equipe antes de cobrar.",
  },
  "financeiro.receber.faixas": {
    titulo: "Há quanto tempo está vencido",
    paraQue: "Separa o valor vencido pelo tempo de atraso.",
    comoUsar: [
      "Cada barra é uma faixa de atraso, com o valor e quantos pacientes estão nela.",
      "Clique numa faixa para abrir o menu com a lista das parcelas vencidas há esse tempo (pela data de cada parcela). O total é o valor da faixa.",
      "Para ver os pacientes pela parcela mais antiga, use o filtro Atraso em Quem deve.",
      "Priorize a cobrança das faixas mais antigas.",
    ],
  },
  "financeiro.receber.devedores": {
    titulo: "Quem deve",
    paraQue: "Lista todos os pacientes com parcela vencida, do maior valor para o menor.",
    comoUsar: [
      "Cada linha é um paciente: o valor em aberto, quantas parcelas, desde quando está vencido e há quantos dias (coluna Vencido desde).",
      "Em vermelho, atrasos de mais de 60 dias.",
      "Use os filtros acima da tabela para achar alguém ou um grupo de atraso.",
      "Clique num paciente para abrir o menu com as parcelas vencidas dele.",
    ],
    dica: "Use a lista para combinar a cobrança com a recepção.",
  },
  "financeiro.receber.filtros": {
    titulo: "Filtros de quem deve",
    paraQue: "Ajudam a achar um paciente ou um grupo de pacientes na lista de quem deve.",
    comoUsar: [
      "Digite parte do nome do paciente no campo Buscar.",
      "Atraso: escolha 1–30 dias, 31–60 dias, 61–90 dias ou 90+ dias (mais de 90 dias) para ver só quem está atrasado há esse tempo. Olha a parcela mais antiga de cada paciente, por isso a conta pode ser diferente do cartão ao lado, que soma parcela por parcela.",
      "Parcelas: veja só quem tem 1 parcela, 2 parcelas ou 3 ou mais parcelas vencidas.",
      "Vencimento: veja só quem tem a parcela mais antiga vencida este mês, no mês passado, há 2 a 3 meses ou há mais de 3 meses (3+ meses).",
      "Na última lista, escolha a ordem: por valor (maior primeiro), por atraso (mais atrasado primeiro) ou por nome.",
      'Os filtros funcionam juntos. Embaixo deles aparece quantos pacientes estão sendo mostrados, por exemplo "5 de 32", e o link "Limpar filtros" para voltar a ver todos.',
    ],
    dica: "Para começar a cobrança, escolha 90+ dias e Por valor.",
  },
  "financeiro.receber.ranking": {
    titulo: "Pacientes que mais pagaram",
    paraQue: "Mostra os 30 pacientes que mais pagaram à clínica nos últimos 12 meses.",
    comoUsar: ["Veja o total pago, quantos pagamentos e a data do último.", "Role a tabela para ver os 30 pacientes.", "Use para cuidar melhor de quem mais confia na clínica."],
    dica: "Se o MedX não tiver pagamentos baixados (ou muito poucos), a lista usa as faturas: mostra quem mais faturou, quantas faturas e a data da última.",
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
      "Possível duplicada: é a mesma cobrança de outra conta da lista (o mesmo boleto; ou o mesmo número de nota com o mesmo valor; ou o mesmo fornecedor, valor e vencimento; ou a nota fiscal de um boleto que já está na lista). Embaixo do nome aparece de qual conta ela é cópia. Ela não entra nos totais e não pode ser aprovada nem paga. Abra a conta para ver o motivo: cancele se for repetida ou clique em \"Não é duplicada\". Se a conta original for cancelada, a cópia volta sozinha para a lista, marcada para revisar.",
      "Cancelada: não será paga.",
    ],
  },

  // ── Editor da conta (ao clicar numa linha) ──
  "financeiro.naoDuplicada": {
    titulo: "Não é duplicada",
    paraQue:
      "O painel achou que esta conta é a mesma cobrança de outra (mostrada em \"Duplicada de\"). Se você conferiu e são contas diferentes, este botão devolve a conta para a lista como a pagar.",
    comoUsar: [
      "Clique no nome da conta em \"Duplicada de\" para abrir a original e comparar.",
      "Se forem a mesma cobrança, clique em Cancelar nesta conta.",
      "Se forem cobranças diferentes, clique em \"Não é duplicada\".",
      "A conta volta como a pagar e o painel não junta mais essas duas.",
    ],
    dica: "Salvar a conta não tira a marca de duplicada. Só este botão tira. Fica anotado no histórico quem clicou.",
  },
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
      "Clique numa barra ou num dia da lista para abrir o menu com as contas que vencem nele. Clique numa conta para abri-la.",
      'No menu, clique em "Ver na lista" para a lista de contas mostrar só as daquele dia.',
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
      "Clique num tipo (Pix recebidos, Point, Contas pagas…) para abrir o menu com a lista dos movimentos dele neste mês: data, descrição, valor e situação.",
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
      "Boleto em PDF com senha (como a fatura da Light, que abre com o CPF ou CNPJ): o painel abre o PDF sozinho com a senha cadastrada para aquele remetente e lê como os outros. O arquivo fica guardado já aberto na conta.",
      "Se nenhuma senha cadastrada abrir o PDF, o painel lê só o texto do e-mail e a conta entra como \"revisar\" com o aviso \"PDF com senha\". Abra o PDF com a senha e confira o valor e o vencimento, ou peça ao suporte para cadastrar a senha daquele remetente.",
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
  "financeiro.caixa.verMais": {
    titulo: "Ver mais / Ver menos",
    paraQue: "A lista mostra 6 e-mails por vez, para a tela não ficar comprida.",
    comoUsar: [
      'Clique em "Ver mais" para mostrar mais 6.',
      'Clique em "Ver menos" para voltar a mostrar só 6.',
      "Ao trocar o filtro, a lista volta a mostrar 6.",
      "Com mais de 6 e-mails à vista, a lista fica numa caixa com barra de rolagem: arraste com o dedo (ou use a rodinha do mouse) para ver os outros.",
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
      'Clique em "na fila" ou "paga" para ir até a conta deste mês em Contas a pagar.',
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
      "Clique no quadrado para abrir o menu com a lista: cada parcela a receber no MedX e cada consulta agendada.",
    ],
  },
  "financeiro.previsao.saidas": {
    titulo: "Saídas previstas em 30 dias",
    paraQue:
      "Quanto deve sair nos próximos 30 dias: as contas a pagar da clínica em aberto e as contas fixas que ainda vão entrar.",
    comoUsar: ["Contas já vencidas e não pagas contam como saída de hoje.", "Clique no quadrado para abrir o menu com a lista das contas a pagar e das contas fixas. Clique em \"Abrir conta\" para ir até a conta."],
  },
  "financeiro.previsao.saldoFuturo": {
    titulo: "Saldo previsto",
    paraQue:
      "Quanto a clínica deve ter em conta no fim do período, somando as entradas e tirando as saídas do saldo de hoje.",
    comoUsar: [
      "Se o saldo de hoje não foi informado, aparece só o resultado do período (entradas menos saídas).",
      "Clique no quadrado para abrir o menu com tudo o que entra e sai no período e a conta do saldo no rodapé.",
    ],
  },
  "financeiro.previsao.menor": {
    titulo: "Menor saldo",
    paraQue:
      "O dia, nos próximos 60 dias, em que o dinheiro em conta deve ficar mais baixo, e quanto.",
    comoUsar: [
      "Se estiver negativo (fica destacado), planeje antes dessa data: antecipe recebimentos ou adie pagamentos.",
      "Clique no quadrado para abrir o menu da semana desse dia, com o que entra e o que sai.",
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
      "Clique numa semana para abrir o menu com a lista: contas a pagar, contas fixas, consultas agendadas e o que há a receber no MedX. Os totais são os da linha.",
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
      "Clique no nome da categoria, em qualquer valor ou no Total para abrir o menu com a lista das contas. Em cada conta, clique em \"Abrir conta\" para ir até ela em Contas a pagar.",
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
      "Um e-mail automático para a direção com as contas vencidas, as que vão vencer, as que precisam ser revisadas (valor ou vencimento a conferir, como a fatura em PDF com senha), as que esperam aprovação, as pagas sem lançamento no MedX e a previsão de 30 dias. Contas duplicadas nunca aparecem no e-mail.",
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
  // ── Gavetas: a lista por trás de cada número ──
  "financeiro.detalhe.entradas": {
    titulo: "Lista das entradas",
    paraQue: "Menu que abre ao clicar no quadrado das entradas: mostra, uma por uma, as entradas que formam o número.",
    comoUsar: [
      "Cada linha é uma fatura (ou um pagamento recebido, quando o MedX tem os pagamentos baixados): data, paciente e valor.",
      "Role a lista para ver todas. O total no rodapé é o mesmo número do quadrado.",
      "Para fechar, clique em Fechar (X), aperte Esc, toque fora do menu ou toque de novo no quadrado.",
    ],
    dica: "Se faltar alguma entrada, confira se ela foi lançada no MedX e clique em \"Atualizar agora\" no fim da tela.",
  },
  "financeiro.detalhe.saidas": {
    titulo: "Lista das saídas",
    paraQue: "Menu que abre ao clicar no quadrado das saídas: mostra, uma por uma, as despesas pagas que formam o número.",
    comoUsar: [
      "Cada linha é uma despesa paga: data do pagamento, fornecedor ou descrição, categoria e valor.",
      "A coluna Origem diz de onde veio: MedX (despesa lançada lá) ou Painel (conta paga aqui que ainda não foi lançada no MedX).",
      "Nas contas do Painel, clique em \"abrir conta\" para ver a conta em Contas a pagar.",
      "O total no rodapé é o mesmo número do quadrado.",
    ],
  },
  "financeiro.detalhe.resultado": {
    titulo: "Conta do resultado",
    paraQue: "Mostra as entradas e as saídas do mês, lado a lado, e a conta do resultado e da margem.",
    comoUsar: [
      "Em cima, a lista das entradas. Embaixo, a lista das saídas.",
      "No rodapé: entradas menos saídas é o resultado (lucro). Resultado dividido pelas entradas é a margem.",
    ],
  },
  "financeiro.detalhe.categoria": {
    titulo: "Contas da categoria",
    paraQue: "Mostra o que forma o valor de uma categoria de despesa neste mês.",
    comoUsar: [
      "Aparecem as despesas já pagas no mês (do MedX e do painel) e as contas do painel em aberto que vencem no mês.",
      "A coluna Situação diz se a conta está Paga, A pagar ou Vencida.",
      "Nas contas do Painel, clique em \"abrir conta\" para corrigir a categoria ou pagar.",
      "O total no rodapé é o mesmo valor da barra.",
    ],
  },
  "financeiro.detalhe.saude": {
    titulo: "Números do indicador",
    paraQue: "Mostra os lançamentos usados para calcular o indicador de saúde financeira.",
    comoUsar: [
      "A base são os 3 últimos meses completos, como no indicador.",
      "Custos: cada despesa paga, marcada como custo fixo ou variável (variável = insumos, impostos e tarifas).",
      "Ticket médio e pacientes: cada paciente que pagou, com o valor do mês.",
      "O rodapé mostra a conta feita com esses números.",
    ],
  },
  "financeiro.detalhe.parcelas": {
    titulo: "Lista das parcelas",
    paraQue: "Mostra as parcelas de pacientes que formam o número do quadrado (vencidas, ou a vencer nos próximos 30 dias).",
    comoUsar: [
      "Cada linha é uma parcela em aberto no MedX: paciente, vencimento, há quantos dias venceu (ou em quantos vence), valor e descrição.",
      "O total no rodapé é o mesmo número do quadrado.",
    ],
    dica: "Os dados são da última leitura do MedX. Depois de dar baixa lá, clique em \"Atualizar agora\".",
  },
  "financeiro.detalhe.paciente": {
    titulo: "Parcelas do paciente",
    paraQue: "Mostra as parcelas vencidas de um paciente da lista Quem deve.",
    comoUsar: ["Cada linha é uma parcela vencida: vencimento, há quantos dias, valor e descrição.", "O total no rodapé é o valor da linha do paciente em Quem deve."],
    dica: "Use a lista para combinar a cobrança com o paciente.",
  },
  "financeiro.detalhe.contasCategoria": {
    titulo: "Contas do número",
    paraQue: "Mostra as contas do painel que formam o valor clicado em \"Para onde vai o dinheiro\".",
    comoUsar: [
      "Cada linha é uma conta: fornecedor, descrição ou nota fiscal, vencimento, data do pagamento, valor e situação.",
      "Clique em \"Abrir conta\" para ir até a conta em Contas a pagar.",
      "O total no rodapé é o mesmo valor da tabela.",
    ],
  },
  "financeiro.detalhe.mes": {
    titulo: "Entradas e saídas do mês",
    paraQue: "Menu que abre ao clicar num mês do gráfico \"Entradas × saídas, mês a mês\": mostra o que formou as barras daquele mês.",
    comoUsar: [
      "Em cima, a lista das entradas. Embaixo, a lista das saídas (MedX e contas pagas aqui no painel).",
      "No rodapé: o total das entradas e das saídas é o valor de cada barra; entradas menos saídas é o resultado (a linha do gráfico).",
      "Nas contas do Painel, clique em \"abrir conta\" para ver a conta em Contas a pagar.",
    ],
    dica: "O mês atual ainda não terminou: a lista mostra o que já aconteceu até agora.",
  },
  "financeiro.detalhe.origem": {
    titulo: "Entradas da barra",
    paraQue: "Menu que abre ao clicar numa barra de \"De onde veio o dinheiro\": mostra as entradas que formam o valor.",
    comoUsar: [
      "Tipo de receita e Por onde entrou: cada pagamento (ou fatura) dos 3 últimos meses e do mês atual.",
      "Profissional: cada fatura dos últimos 90 dias. Procedimento: cada item vendido nas faturas dos últimos 30 dias.",
      "O total no rodapé é o mesmo valor da barra.",
    ],
    dica: "Se aparecer o aviso da próxima leitura do MedX, clique em \"Atualizar agora\" no fim da tela e espere de 1 a 3 minutos.",
  },
  "financeiro.detalhe.caixa": {
    titulo: "O que entra e o que sai",
    paraQue: "Menu da previsão de caixa: mostra, para o dia, a semana ou o período clicado, cada valor que deve entrar e sair.",
    comoUsar: [
      "A receber no MedX: as parcelas em aberto de cada dia. Consultas agendadas: o valor da consulta menos o sinal já pago.",
      "Contas a pagar: as contas da clínica em aberto (as vencidas contam hoje). Clique em \"Abrir conta\" para ir até a conta.",
      "Contas fixas: as dos meses que ainda não entraram em Contas a pagar.",
      "No rodapé, o total de cada grupo é o da tabela, e o saldo no fim é o da linha.",
    ],
    dica: "Quando a lista de parcelas do MedX ainda não bate com o MedX de agora, aparece o total do dia, somado pelo MedX.",
  },
  "financeiro.detalhe.contasDia": {
    titulo: "Contas do dia",
    paraQue: "Mostra as contas ainda não pagas que vencem no dia clicado em \"Próximos 30 dias\", da clínica e da sócia.",
    comoUsar: [
      "Clique numa conta para abri-la.",
      'Clique em "Ver na lista" para a lista de contas mostrar só as desse dia. Clique em "Limpar" para voltar a ver todas.',
      "O total no rodapé é o mesmo valor do dia no calendário.",
    ],
  },
  "financeiro.detalhe.movimentos": {
    titulo: "Movimentos do Mercado Pago",
    paraQue: "Mostra os movimentos deste mês do tipo clicado na Conciliação (Pix recebidos, Point, Contas pagas…).",
    comoUsar: [
      "Cada linha é um movimento do relatório do Mercado Pago: data, descrição, valor e situação.",
      "Conciliado: já foi ligado ao painel. Divergente: ainda não bateu com nada. Ignorado: alguém marcou para não conferir.",
      "Quando o movimento pagou uma conta, clique em \"Abrir conta\" para ir até ela.",
      "O total no rodapé é o mesmo valor da linha da Conciliação.",
    ],
  },
  "financeiro.contas.filtroCartao": {
    titulo: "Contas do quadrado",
    paraQue: "Mostra só as contas do quadrado que você clicou: primeiro no menu que abre embaixo do quadrado e, se quiser, na lista de baixo.",
    comoUsar: [
      "O número do quadrado é a quantidade de contas no menu (e na lista filtrada). Ele conta só as contas do filtro Clínica, Sócia ou Tudo.",
      "No menu, clique numa conta para abri-la.",
      'Clique em "Ver na lista" para a lista de baixo mostrar só essas contas. Clique em "Limpar" para voltar a ver a lista toda.',
    ],
  },
} satisfies Record<`financeiro.${string}`, TextoAjuda>;
