import type { TextoAjuda } from "./tipo";

/** Ajuda (?) da área "sistema": Painel da direção, Integrações e LGPD, Direitos do titular, Regras e Roteiro. Chaves com o prefixo "sistema.". */
export const sistema = {
  // ── Painel da direção (S11) ──
  "sistema.direcao": {
    titulo: "Painel da direção",
    paraQue: "Mostra, em números, como cada etapa do projeto está indo: financeiro, aplicações, compras, atendimento e retorno de pacientes.",
    comoUsar: [
      "Escolha o período em cima, à direita (7, 30 ou 90 dias).",
      "Olhe o número grande de cada quadro: é o principal daquela etapa.",
      "Clique em \"como foi calculado\" embaixo de qualquer número para ver de onde ele vem e a conta feita.",
    ],
    dica: "A tela se atualiza sozinha a cada 5 minutos. É só consulta: nada aqui muda dados.",
  },
  "sistema.direcao.periodo": {
    titulo: "Período (7, 30 ou 90 dias)",
    paraQue: "Define quantos dias para trás entram na conta dos números da tela.",
    comoUsar: [
      "7 dias: como foi a última semana.",
      "30 dias: o último mês (é o que abre primeiro).",
      "90 dias: os últimos três meses, para ver a tendência.",
    ],
    dica: "Números que mostram \"agora\" (por exemplo, itens zerados) não mudam com o período.",
  },
  "sistema.direcao.etapa1": {
    titulo: "Etapa 1 · Financeiro",
    paraQue: "Mostra se as contas da clínica estão sendo lidas do e-mail, pagas no prazo, conferidas com o Mercado Pago e lançadas no MedX.",
    comoUsar: ["Veja primeiro \"Contas pagas em dia\". Depois confira se há contas vencidas ou divergências.", "Para resolver algo, abra a tela Financeiro."],
  },
  "sistema.direcao.etapa2": {
    titulo: "Etapa 2 · Aplicações e estoque",
    paraQue: "Mostra as sessões dos tratamentos (protocolos) feitas e marcadas, a baixa dos insumos usados e a situação do estoque.",
    comoUsar: ["Veja quantas sessões foram aplicadas no período.", "Se houver sessões sem baixa ou itens zerados, avise a enfermagem ou abra Aplicações e Estoque."],
  },
  "sistema.direcao.etapa3": {
    titulo: "Etapa 3 · Compras e painel da direção",
    paraQue: "Mostra se os pedidos de compra chegam no prazo e quanto dinheiro está guardado em estoque.",
    comoUsar: ["Veja a porcentagem de entregas no prazo.", "Olhe o capital parado: é dinheiro em produto que não sai há 30 dias."],
  },
  "sistema.direcao.etapa4": {
    titulo: "Etapa 4 · Atendimento e agenda",
    paraQue: "Mostra se a clínica responde rápido no WhatsApp, quantas faltas foram evitadas e quanto tempo da equipe o sistema poupou.",
    comoUsar: ["Veja o valor das faltas evitadas.", "Confira se as respostas estão saindo em até 15 minutos."],
  },
  "sistema.direcao.etapa5": {
    titulo: "Etapa 5 · Retorno e pós-venda",
    paraQue: "Mostra quantos pacientes antigos voltaram, quantas vagas foram reaproveitadas e quantos orçamentos viraram tratamento.",
    comoUsar: ["Veja a receita retomada.", "Depois compare os contatos enviados com os que voltaram a marcar."],
  },
  "sistema.direcao.contasEmDia": {
    titulo: "Contas pagas em dia",
    paraQue: "De todas as contas pagas no período, quantas (em %) foram pagas até o dia do vencimento.",
    comoUsar: ["Quanto mais perto de 100%, melhor."],
  },
  "sistema.direcao.contasLidas": {
    titulo: "Contas lidas do e-mail",
    paraQue: "Quantos boletos e cobranças o sistema leu sozinho da caixa de e-mail de cobranças.",
    comoUsar: ["Use para ver se a leitura automática está funcionando. Se ficar em zero, avise a BMS."],
  },
  "sistema.direcao.contasVencidas": {
    titulo: "Contas vencidas em aberto",
    paraQue: "Contas a pagar que já passaram do vencimento e ainda não foram pagas.",
    comoUsar: ["O ideal é zero. Se aparecer algum número, abra a tela Financeiro e veja quais são."],
  },
  "sistema.direcao.conciliados": {
    titulo: "Movimentos do Mercado Pago conciliados",
    paraQue: "Quantos (em %) dos movimentos do Mercado Pago (a conta que recebe os Pix) o sistema conseguiu ligar a um sinal, uma conta paga ou uma venda.",
    comoUsar: ["Quanto mais perto de 100%, melhor. O que sobra aparece em \"Divergências para conferir\"."],
  },
  "sistema.direcao.divergencias": {
    titulo: "Divergências para conferir",
    paraQue: "Movimentos do Mercado Pago que o sistema não achou a que se referem.",
    comoUsar: ["Abra a tela Financeiro e confira um por um."],
  },
  "sistema.direcao.lancadasMedx": {
    titulo: "Despesas lançadas no MedX",
    paraQue: "Quantas (em %) das contas da clínica pagas no período já foram registradas no MedX, o sistema oficial da clínica.",
    comoUsar: ["Quanto mais perto de 100%, melhor."],
    dica: "As contas pessoais da sócia não entram nesta conta.",
  },
  "sistema.direcao.sessoesAplicadas": {
    titulo: "Sessões aplicadas",
    paraQue: "Quantas sessões dos tratamentos (protocolos) foram feitas no período, ou seja, o paciente veio e foi atendido.",
    comoUsar: ["Compare de um período para o outro para ver se o movimento está subindo."],
  },
  "sistema.direcao.tratamentosAndamento": {
    titulo: "Tratamentos em andamento",
    paraQue: "Quantos protocolos vendidos ainda têm sessões para fazer.",
    comoUsar: ["Clique em \"como foi calculado\" para ver quantas sessões ainda faltam no total."],
  },
  "sistema.direcao.sessoesProgramadas": {
    titulo: "Sessões programadas à frente",
    paraQue: "Quantas sessões dos tratamentos já estão marcadas na agenda, de hoje em diante.",
    comoUsar: ["Se estiver baixo perto dos tratamentos em andamento, falta marcar sessões."],
  },
  "sistema.direcao.semBaixa": {
    titulo: "Sessões sem baixa de insumo",
    paraQue: "Sessões feitas em que ainda não foi registrado o material usado (a \"baixa\" do estoque).",
    comoUsar: ["O ideal é zero. Peça à enfermagem para registrar a baixa na tela Aplicações."],
  },
  "sistema.direcao.zerados": {
    titulo: "Itens zerados agora",
    paraQue: "Quantos produtos acompanhados estão com saldo zero no MedX neste momento.",
    comoUsar: ["Abra Estoque e compras para ver quais são e pedir reposição."],
  },
  "sistema.direcao.capitalVencido": {
    titulo: "Capital vencido",
    paraQue: "Quanto dinheiro está em produtos com a validade vencida.",
    comoUsar: ["Use para acompanhar a perda. O ideal é ficar perto de zero."],
  },
  "sistema.direcao.entregasPrazo": {
    titulo: "Entregas no prazo",
    paraQue: "Dos pedidos de compra que chegaram no período, quantos (em %) chegaram até a data prometida pelo fornecedor.",
    comoUsar: ["Quanto mais perto de 100%, melhor."],
  },
  "sistema.direcao.pedidosAprovados": {
    titulo: "Pedidos aprovados",
    paraQue: "Quantos pedidos de compra a direção aprovou no período.",
    comoUsar: ["Clique em \"como foi calculado\" para ver quantos estão esperando aprovação agora."],
  },
  "sistema.direcao.entregasAtrasadas": {
    titulo: "Entregas atrasadas agora",
    paraQue: "Pedidos já enviados ao fornecedor que passaram da data de entrega prevista.",
    comoUsar: ["Se houver, cobre o fornecedor. A lista fica em Estoque e compras."],
  },
  "sistema.direcao.tempoEntrega": {
    titulo: "Tempo médio de entrega",
    paraQue: "Quantos dias, em média, passam entre enviar o pedido ao fornecedor e receber o produto.",
    comoUsar: ["Use para saber com quanta antecedência pedir."],
  },
  "sistema.direcao.valorComprado": {
    titulo: "Valor recebido em compras",
    paraQue: "Quanto valem, em reais, os produtos que chegaram no período.",
    comoUsar: ["Só entram produtos com o custo cadastrado."],
  },
  "sistema.direcao.capitalEstoque": {
    titulo: "Capital em estoque",
    paraQue: "Quanto dinheiro está guardado hoje em produtos no estoque.",
    comoUsar: ["Clique em \"como foi calculado\" para ver quantos itens têm custo cadastrado."],
    dica: "Itens sem custo cadastrado não entram na soma.",
  },
  "sistema.direcao.capitalParado": {
    titulo: "Capital parado (30 dias sem saída)",
    paraQue: "Quanto dinheiro está em produtos que não saíram do estoque nos últimos 30 dias.",
    comoUsar: ["Use para evitar comprar de novo o que está parado."],
  },
  "sistema.direcao.faltasEvitadas": {
    titulo: "Faltas evitadas em reais",
    paraQue: "Quanto a clínica deixou de perder porque menos pacientes faltaram ou desmarcaram do que antes do painel.",
    comoUsar: ["É a quantidade de faltas evitadas vezes o valor médio de uma consulta (definido em Regras)."],
  },
  "sistema.direcao.respostas15": {
    titulo: "Respostas em até 15 min",
    paraQue: "Das vezes em que um paciente escreveu, quantas (em %) a clínica respondeu em até 15 minutos.",
    comoUsar: ["Quanto mais perto de 100%, melhor."],
  },
  "sistema.direcao.primeiraResposta": {
    titulo: "Tempo de 1ª resposta (mediana)",
    paraQue: "Tempo típico entre a mensagem do paciente e a primeira resposta da clínica.",
    comoUsar: ["Quanto menor, melhor. \"Mediana\" quer dizer o valor do meio: metade foi mais rápida, metade mais lenta."],
  },
  "sistema.direcao.perdaHorarios": {
    titulo: "Perda de horários",
    paraQue: "Quantos (em %) dos horários marcados se perderam por falta ou desmarcação sem que outro paciente ocupasse a vaga.",
    comoUsar: ["Quanto menor, melhor. Clique em \"como foi calculado\" para comparar com o número de antes do painel."],
  },
  "sistema.direcao.horasLiberadas": {
    titulo: "Horas liberadas",
    paraQue: "Quanto tempo da equipe o sistema poupou fazendo tarefas sozinho (lembretes, confirmações, leitura de contas e outras).",
    comoUsar: ["Clique em \"como foi calculado\" para ver cada tarefa e os minutos contados."],
    dica: "Os minutos poupados por tarefa são uma estimativa, ainda a confirmar com a equipe.",
  },
  "sistema.direcao.contatoConsulta": {
    titulo: "Primeiro contato → veio à consulta",
    paraQue: "Das pessoas que escreveram pela primeira vez no período, quantas (em %) chegaram a vir a uma consulta.",
    comoUsar: ["Quanto maior, melhor."],
  },
  "sistema.direcao.custoIa": {
    titulo: "Custo da IA",
    paraQue: "Quanto foi gasto, em dólares, com a inteligência artificial (Claude) no período: classificar e escrever rascunhos de mensagens, ler contas e outras tarefas.",
    comoUsar: ["Use para acompanhar o gasto. Clique em \"como foi calculado\" para ver quantas vezes a IA foi usada."],
  },
  "sistema.direcao.receitaRetomada": {
    titulo: "Receita retomada",
    paraQue: "Quanto voltou para a clínica com pacientes antigos que marcaram de novo depois da mensagem de reativação.",
    comoUsar: ["É o número de consultas retomadas vezes o valor médio de uma consulta (definido em Regras)."],
  },
  "sistema.direcao.reativados": {
    titulo: "Contatos reativados",
    paraQue: "Quantas mensagens de reativação (convite para voltar) foram enviadas a pacientes sem retorno.",
    comoUsar: ["Clique em \"como foi calculado\" para ver quantos responderam."],
  },
  "sistema.direcao.retornosAgendaram": {
    titulo: "Retornos no ciclo que agendaram",
    paraQue: "Pacientes em acompanhamento que receberam o lembrete de retorno e marcaram a consulta.",
    comoUsar: ["Quanto maior, melhor."],
  },
  "sistema.direcao.vagasReaproveitadas": {
    titulo: "Vagas reaproveitadas",
    paraQue: "Horários que foram desmarcados e acabaram ocupados por alguém da lista de espera.",
    comoUsar: ["Quanto maior, melhor."],
  },
  "sistema.direcao.posvendaTaxa": {
    titulo: "Pós-venda: indicado → fechado",
    paraQue: "Dos orçamentos registrados no MedX no período, quantos (em %) viraram tratamento fechado.",
    comoUsar: ["Quanto maior, melhor."],
  },
  "sistema.direcao.posvendaValor": {
    titulo: "Pós-venda: valor fechado",
    paraQue: "Soma, em reais, dos orçamentos que viraram tratamento fechado.",
    comoUsar: ["Clique em \"como foi calculado\" para comparar com o valor total indicado."],
  },

  // ── Integrações e LGPD (S12) ──
  "sistema.integracoes": {
    titulo: "Integrações e LGPD",
    paraQue: "Mostra se o painel está conversando bem com os outros sistemas (MedX, WhatsApp, IA, Mercado Pago, e-mail e cópia de segurança), o que deu erro e como os dados dos pacientes estão protegidos.",
    comoUsar: [
      "Olhe os quadrados dos sistemas: verde é funcionando, vermelho é erro.",
      "Confira a fila de erros e as leituras automáticas.",
      "Se algo estiver vermelho, clique em \"Verificar agora\" e, se continuar, avise a BMS.",
    ],
    dica: "\"Integração\" é a ligação automática entre o painel e outro sistema. Só a direção e a administração veem esta tela.",
  },
  "sistema.integracoes.verificar": {
    titulo: "Verificar agora",
    paraQue: "Pede para o sistema testar de novo, na hora, a ligação com todos os sistemas externos.",
    comoUsar: ["Clique no botão.", "Espere alguns segundos: os quadrados de cada sistema se atualizam sozinhos."],
    dica: "Use depois que a BMS disser que corrigiu algo. Não muda nada, só confere.",
  },
  "sistema.integracoes.demo": {
    titulo: "Dados de demonstração",
    paraQue: "Enche o painel com pacientes, conversas e contas inventados, para mostrar o sistema ou treinar a equipe sem usar dados reais.",
    comoUsar: ["Clique em \"Carregar demonstração\" para apresentar.", "Ao terminar, clique em \"Remover demonstração\"."],
    dica: "Só a conta admin BMS vê este quadro, para ninguém apagar sem querer. Tudo é marcado \"(demo)\": nada é enviado a ninguém nem gravado no MedX.",
  },
  "sistema.integracoes.demoCarregar": {
    titulo: "Carregar demonstração",
    paraQue: "Cria os dados fictícios de demonstração em todas as telas.",
    comoUsar: ["Clique no botão e espere a mensagem com o resumo do que foi criado."],
    dica: "Antes de começar a usar de verdade, remova a demonstração: a Prontidão avisa enquanto ela existir.",
  },
  "sistema.integracoes.demoRemover": {
    titulo: "Remover demonstração",
    paraQue: "Apaga todos os dados fictícios de demonstração.",
    comoUsar: ["Clique no botão e confirme na pergunta que aparece."],
    dica: "Apaga só o que tem a marca \"(demo)\". Os dados reais não são tocados.",
  },
  "sistema.integracoes.prontidao": {
    titulo: "Prontidão para a produção (22/12)",
    paraQue: "Lista de conferência do que ainda falta para ligar o sistema de verdade, com pacientes reais, no dia 22/12.",
    comoUsar: [
      "A etiqueta ao lado do título diz quantos itens ainda impedem a virada.",
      "\"falta\" (vermelho) impede a virada. \"aviso\" (amarelo) é recomendação ou coisa para depois.",
      "Clique em \"Ver todos os itens\" para ver também o que já está ok; \"Mostrar só o que falta\" volta à lista curta.",
      "\"PDF com senha das faturas\" diz se as senhas dos PDFs de cobrança (como a fatura da Light) estão cadastradas e quantos remetentes têm senha. A senha nunca aparece na tela.",
    ],
    dica: "A lista se atualiza sozinha a cada minuto. A maior parte dos itens é resolvida pela BMS.",
  },
  "sistema.integracoes.travas": {
    titulo: "Travas de saída deste ambiente",
    paraQue: "São chaves de segurança que dizem se o sistema pode mandar coisas para fora: gravar no MedX, enviar WhatsApp, cobrar Pix e pagar fornecedor por Pix.",
    comoUsar: [
      "Desligado: nada sai.",
      "Só teste: sai apenas para pacientes e números de teste.",
      "Produção: funciona de verdade, para todos.",
    ],
    dica: "Só a BMS muda as travas, no servidor (Coolify). Nos documentos técnicos aparecem com nomes como WA_ENVIO (WhatsApp) e MEDX_ESCRITA (MedX).",
  },
  "sistema.integracoes.leituras": {
    titulo: "Leituras automáticas",
    paraQue: "Mostra quando o painel buscou dados pela última vez em cada lugar (agenda e contatos do MedX, Mercado Pago, e-mail de cobranças…) e o resultado.",
    comoUsar: ["Confira a data e hora à direita de cada leitura.", "Se a etiqueta estiver vermelha, a última leitura falhou: avise a BMS."],
    dica: "Essas leituras rodam sozinhas. A agenda do MedX, por exemplo, é lida a cada 10 minutos.",
  },
  "sistema.integracoes.contatos": {
    titulo: "Carregar contatos do MedX agora",
    paraQue: "Traz agora do MedX os contatos dos pacientes (nome, telefones, e-mail, nascimento), que normalmente são trazidos toda madrugada.",
    comoUsar: ["Clique no botão.", "Espere alguns minutos e veja o resultado em \"MedX · contatos\" na lista."],
    dica: "Só aparece quando o MedX está funcionando. CPF e dados de saúde não são trazidos.",
  },
  "sistema.integracoes.conector.medx": {
    titulo: "MedX API v1",
    paraQue: "É a ligação com o MedX, o sistema oficial da clínica (agenda, cadastro, prontuário e financeiro).",
    comoUsar: ["Verde: o painel está lendo o MedX normalmente.", "Vermelho: a agenda do painel pode ficar desatualizada. Use o MedX direto e avise a BMS."],
  },
  "sistema.integracoes.conector.whatsapp": {
    titulo: "WhatsApp Cloud",
    paraQue: "É a ligação com o WhatsApp oficial da Meta (empresa dona do WhatsApp), por onde o painel recebe e envia as mensagens dos pacientes.",
    comoUsar: ["Verde: mensagens entrando e saindo.", "Vermelho: ligue para os pacientes urgentes e veja o Roteiro, aba Volta ao manual."],
  },
  "sistema.integracoes.conector.claude": {
    titulo: "Claude API",
    paraQue: "É a ligação com a inteligência artificial (Claude) que classifica as conversas e escreve os rascunhos de resposta.",
    comoUsar: ["Vermelho: as conversas chegam sem rascunho. Responda digitando normalmente; o resto continua funcionando."],
  },
  "sistema.integracoes.conector.mercadopago": {
    titulo: "Mercado Pago",
    paraQue: "É a ligação com o Mercado Pago, onde são gerados e conferidos os Pix (por exemplo, o sinal da consulta).",
    comoUsar: ["Vermelho: gere o Pix pelo aplicativo do Mercado Pago e confira depois no Financeiro."],
  },
  "sistema.integracoes.conector.email": {
    titulo: "Gmail · cobranças",
    paraQue: "É a ligação com a caixa de e-mail onde chegam os boletos e cobranças, que o painel lê sozinho.",
    comoUsar: ["Vermelho: as contas novas não entram sozinhas no Financeiro. Avise a BMS."],
  },
  "sistema.integracoes.conector.backup": {
    titulo: "Backup S3",
    paraQue: "É a cópia de segurança (backup) diária dos dados do painel, guardada fora do servidor.",
    comoUsar: ["Confira se a data do último backup é de hoje ou de ontem. Se não for, avise a BMS."],
  },
  "sistema.integracoes.excecoes": {
    titulo: "Fila de erros",
    paraQue: "Lista das \"exceções\": tarefas que o sistema tentou fazer sozinho e não conseguiu (por exemplo, enviar uma mensagem ou gravar no MedX).",
    comoUsar: [
      "Leia o evento e o detalhe de cada linha.",
      "\"Tentativas\" mostra quantas vezes o sistema já tentou.",
      "Resolva a causa (ou peça à BMS) e depois use os botões da linha.",
      "Quando a mesma tarefa volta a funcionar, a exceção sai da fila sozinha (fica na auditoria).",
    ],
    dica: "O número ao lado do título é quantas exceções estão abertas. \"Tempo esgotado\" quer dizer que uma rotina demorou demais e foi interrompida; ela roda de novo no próximo horário.",
  },
  "sistema.integracoes.excecoesAcoes": {
    titulo: "Reprocessar e Resolvido",
    paraQue: "Botões para dar destino a cada exceção da fila de erros.",
    comoUsar: [
      "Reprocessar: manda o sistema tentar de novo aquela tarefa. Use depois que a causa foi corrigida (por exemplo, o WhatsApp voltou).",
      "Resolvido: tira a linha da fila, quando o problema já foi tratado de outro jeito (por exemplo, à mão).",
    ],
    dica: "Só a administração (BMS) vê estes botões. Tudo fica registrado na auditoria.",
  },
  "sistema.integracoes.lgpd": {
    titulo: "LGPD e acesso",
    paraQue: "Resumo de como os dados dos pacientes estão protegidos. LGPD é a lei que protege os dados pessoais das pessoas.",
    comoUsar: ["Confira cada linha. Todas devem estar em ordem antes de usar o sistema de verdade."],
  },
  "sistema.integracoes.lgpd.prontuario": {
    titulo: "Prontuário enviado à IA",
    paraQue: "Mostra se alguma informação do prontuário (dados de saúde) foi mandada para a inteligência artificial.",
    comoUsar: ["Deve sempre mostrar \"nunca\": a IA não recebe prontuário, diagnóstico, exames nem CPF."],
  },
  "sistema.integracoes.lgpd.chamadas": {
    titulo: "Chamadas à IA hoje",
    paraQue: "Quantas vezes o sistema usou a inteligência artificial hoje. Cada uso fica registrado.",
    comoUsar: ["Use para acompanhar o movimento do dia."],
  },
  "sistema.integracoes.lgpd.custo": {
    titulo: "Custo da IA hoje",
    paraQue: "Quanto foi gasto hoje, em dólares, com a inteligência artificial.",
    comoUsar: ["Use para acompanhar o gasto. O total por período está no Painel da direção."],
  },
  "sistema.integracoes.lgpd.optouts": {
    titulo: "Opt-outs nos últimos 30 dias",
    paraQue: "\"Opt-out\" é quando a pessoa pede para não receber mais mensagens da clínica. Aqui aparece quantas pessoas pediram isso nos últimos 30 dias.",
    comoUsar: ["Se o número subir muito, reveja o tom e a quantidade das mensagens enviadas."],
    dica: "O sistema respeita o pedido sozinho: a pessoa não recebe mais mensagens iniciadas pela clínica.",
  },
  "sistema.integracoes.lgpd.2fa": {
    titulo: "Acessos com 2FA",
    paraQue: "Quantos usuários ativos já usam a verificação em duas etapas (2FA): além da senha, um código no celular para entrar.",
    comoUsar: ["O ideal é todos. Quem ainda não tem ativa no primeiro acesso."],
  },
  "sistema.integracoes.lgpd.backup": {
    titulo: "Backup diário",
    paraQue: "Data e hora da última cópia de segurança (backup) dos dados do painel.",
    comoUsar: ["Deve ser de hoje ou de ontem. Se aparecer \"configurar no Coolify\", o backup ainda não está ligado: avise a BMS."],
  },

  // ── Direitos do titular (LGPD) ──
  "sistema.titular": {
    titulo: "Direitos do titular (LGPD)",
    paraQue: "Atende pedidos de pacientes sobre os próprios dados, como manda a LGPD (lei de proteção de dados). \"Titular\" é a pessoa dona dos dados.",
    comoUsar: [
      "Digite o telefone ou o número do paciente no MedX e clique em Localizar.",
      "Veja o que o painel guarda dessa pessoa.",
      "Faça o que ela pediu: exportar, parar o contato ou anonimizar.",
    ],
    dica: "Vale só para o que fica no painel. Cadastro, prontuário e financeiro oficiais ficam no MedX. Toda consulta fica registrada na auditoria.",
  },
  "sistema.titular.localizar": {
    titulo: "Localizar",
    paraQue: "Procura tudo o que o painel guarda de uma pessoa.",
    comoUsar: ["Digite o telefone com DDD ou o número (ID) do paciente no MedX.", "Clique em Localizar e veja o resumo que aparece embaixo."],
    dica: "Cada busca fica registrada na auditoria, com quem fez.",
  },
  "sistema.titular.consentimentos": {
    titulo: "Consentimentos e oposições",
    paraQue: "Mostra o que a pessoa já autorizou ou recusou receber da clínica, e quando.",
    comoUsar: ["\"não quer\" significa que ela pediu para não receber aquele tipo de mensagem."],
  },
  "sistema.titular.exportar": {
    titulo: "Exportar dados (JSON)",
    paraQue: "Baixa um arquivo com tudo o que o painel guarda da pessoa, para entregar a ela quando pedir.",
    comoUsar: ["Clique no botão.", "O arquivo é salvo no computador. Envie à pessoa por um canal seguro."],
    dica: "JSON é um tipo de arquivo de texto. A exportação fica registrada na auditoria.",
  },
  "sistema.titular.pararContato": {
    titulo: "Parar todo contato",
    paraQue: "Registra que a pessoa não quer mais receber mensagens da clínica (pedido de \"opt-out\").",
    comoUsar: ["Clique no botão e confirme na pergunta que aparece."],
    dica: "Vale para todos os telefones dela. A pessoa ainda pode escrever para a clínica e ser respondida; o que para são as mensagens que a clínica inicia.",
  },
  "sistema.titular.anonimizar": {
    titulo: "Anonimizar no painel",
    paraQue: "Apaga do painel o nome, os telefones e os textos das conversas da pessoa, trocando por \"removido\" ou \"Anonimizado\". Também para todo contato com ela.",
    comoUsar: ["Use só quando a pessoa pedir para ser apagada.", "Preencha o motivo, digite ANONIMIZAR e clique no botão."],
    dica: "Não dá para desfazer. Não funciona se ela tiver consulta marcada ou tratamento em andamento: resolva isso no MedX antes, ou use só \"Parar todo contato\".",
  },
  "sistema.titular.anonimizarConfirmar": {
    titulo: "Motivo, confirmação e Anonimizar",
    paraQue: "Dois campos de segurança para ninguém anonimizar por engano.",
    comoUsar: [
      "No motivo, escreva como e quando a pessoa pediu (ex.: pedido por e-mail em 09/12).",
      "No segundo campo, digite ANONIMIZAR em letras maiúsculas.",
      "O botão só acende com os dois preenchidos. Clique para apagar.",
    ],
    dica: "Não dá para desfazer. O motivo fica guardado na auditoria.",
  },

  // ── Base de regras ──
  "sistema.regras": {
    titulo: "Base de regras",
    paraQue: "Aqui ficam os valores que o sistema usa para trabalhar: valor e percentual do sinal, prazos de lembrete, o que a IA pode ver, a voz do Dr. João, regras do financeiro e da reativação.",
    comoUsar: [
      "Leia a explicação embaixo do nome de cada regra.",
      "Mude o valor no campo do quadro.",
      "Clique em Salvar no mesmo quadro. Aparece \"Salvo.\" quando deu certo.",
    ],
    dica: "Mude uma regra por vez e só se tiver certeza: vale na hora para todo o sistema. A etiqueta mostra se é a recomendação inicial ou quando foi ajustada. Toda mudança fica na auditoria. Só a direção e a administração veem o botão Salvar; os outros perfis só consultam.",
  },

  // ── Módulos (só admin BMS) ──
  "sistema.modulos": {
    titulo: "Módulos",
    paraQue: "Liga e desliga cada parte do painel, para a clínica usar só o que já está em operação. Ex.: só o Financeiro ligado na primeira semana.",
    comoUsar: [
      "Veja na lista quais módulos estão ligados.",
      "Clique na caixinha do módulo que quer ligar ou desligar.",
      "Confirme na pergunta que aparece.",
    ],
    dica: "Só a conta admin BMS vê esta tela. Nada é apagado ao desligar: ao ligar de novo, tudo volta como estava.",
  },
  "sistema.modulos.chave": {
    titulo: "Ligar e desligar",
    paraQue: "Mostra o que acontece com cada módulo quando ele fica desligado.",
    comoUsar: [
      "Desligado: a tela continua no menu da equipe, com o ícone de atualização, e abre só um aviso de que está em atualização.",
      "Desligado: o que roda sozinho (coluna \"O que roda sozinho\") para, e os itens dele saem da fila do Início.",
      "A conta admin BMS continua vendo a tela de verdade, riscada no menu, para testar antes de ligar.",
      "Ligado: tudo volta a funcionar na hora para quem tem acesso pelo perfil.",
    ],
    dica: "A coluna \"Última mudança\" mostra quando e quem mudou. A auditoria guarda o histórico completo.",
  },

  // ── Roteiro de operação ──
  "sistema.roteiro": {
    titulo: "Roteiro de operação",
    paraQue: "Mostra o passo a passo do dia de cada função da clínica e o que fazer se alguma parte do sistema parar.",
    comoUsar: [
      "A tela abre no roteiro do seu perfil.",
      "Siga os passos na ordem do dia (ao chegar, durante o dia, antes de sair…).",
      "Clique em \"abrir\" ao lado de um passo para ir direto à tela dele.",
    ],
  },
  "sistema.roteiro.imprimir": {
    titulo: "Imprimir",
    paraQue: "Imprime a aba aberta, para deixar uma cópia em papel na recepção.",
    comoUsar: ["Abra a aba que quer imprimir e clique em Imprimir."],
    dica: "Vale imprimir a aba \"Volta ao manual\": ela ajuda justamente quando o painel não abre.",
  },
  "sistema.roteiro.abas": {
    titulo: "Abas do roteiro",
    paraQue: "Cada aba mostra um roteiro diferente.",
    comoUsar: [
      "Recepção, Comercial, Enfermagem, Direção e Administração: o que cada função faz no dia.",
      "Volta ao manual: o que fazer se o painel, o MedX, o WhatsApp, a IA ou o Mercado Pago pararem.",
      "Ensaio cronometrado: um treino da volta ao manual, com cronômetro (só para direção e administração).",
    ],
  },
  "sistema.roteiro.perfil": {
    titulo: "Roteiro do perfil",
    paraQue: "Os passos do dia desta função, separados por momento do dia.",
    comoUsar: ["Siga de cima para baixo.", "Clique em \"abrir\" para ir à tela do passo. O \"abrir\" só aparece nas telas do seu perfil."],
  },
  "sistema.roteiro.manual.painel": {
    titulo: "Painel fora do ar",
    paraQue: "O que fazer quando o próprio painel não abre ou dá erro.",
    comoUsar: ["Se passar de 15 minutos, siga os passos do quadro: agenda e cobrança direto no MedX e no app do Mercado Pago."],
    dica: "As mensagens do WhatsApp não se perdem: chegam quando o painel voltar.",
  },
  "sistema.roteiro.manual.medx": {
    titulo: "MedX fora ou sem integração",
    paraQue: "O que fazer quando o painel não consegue falar com o MedX (o sistema oficial da clínica).",
    comoUsar: ["Você percebe pelo MedX vermelho em Integrações ou pela agenda \"desatualizada\".", "Siga os passos do quadro."],
  },
  "sistema.roteiro.manual.whatsapp": {
    titulo: "WhatsApp (Meta) fora",
    paraQue: "O que fazer quando o WhatsApp oficial para de enviar ou receber.",
    comoUsar: ["Ligue para os pacientes da fila de hoje e de amanhã.", "Quando voltar, peça para reprocessar a fila de erros em Integrações."],
  },
  "sistema.roteiro.manual.ia": {
    titulo: "IA (Claude) fora",
    paraQue: "O que fazer quando a inteligência artificial para e as conversas chegam sem rascunho.",
    comoUsar: ["Responda digitando normalmente. Lembretes, sinal e agenda continuam funcionando."],
  },
  "sistema.roteiro.manual.mercadopago": {
    titulo: "Mercado Pago fora",
    paraQue: "O que fazer quando o Pix do sinal não é gerado.",
    comoUsar: ["Siga os passos do quadro: mande a chave Pix da clínica na conversa e dê baixa do sinal no MedX à mão."],
  },
  "sistema.roteiro.ensaio": {
    titulo: "Ensaio da volta ao manual",
    paraQue: "Um treino com cronômetro: a equipe finge que o sistema caiu e mede quanto tempo leva para trabalhar só com o MedX e o telefone.",
    comoUsar: [
      "Clique em \"Começar o ensaio\". O relógio começa a contar.",
      "A cada passo cumprido, clique em \"Feito\" na linha dele.",
      "No fim, escreva o que travou e clique em \"Salvar o ensaio\".",
    ],
  },
  "sistema.roteiro.ensaioComecar": {
    titulo: "Começar o ensaio",
    paraQue: "Liga o cronômetro e mostra a lista de passos do ensaio.",
    comoUsar: ["Avise a equipe antes e clique no botão. Depois marque cada passo com \"Feito\"."],
    dica: "É só um treino: o botão não desliga nada sozinho. Os passos que pedem mudar travas são feitos pela BMS.",
  },
  "sistema.roteiro.ensaioObs": {
    titulo: "O que travou?",
    paraQue: "Espaço para anotar o que deu errado ou demorou no ensaio.",
    comoUsar: ["Escreva em poucas palavras. Pode deixar em branco se tudo correu bem."],
  },
  "sistema.roteiro.ensaioSalvar": {
    titulo: "Salvar o ensaio",
    paraQue: "Guarda o tempo total, o tempo de cada passo e a anotação.",
    comoUsar: ["Clique depois de marcar todos os passos. O ensaio aparece em \"Ensaios anteriores\"."],
    dica: "Fica registrado na auditoria.",
  },
  "sistema.roteiro.ensaios": {
    titulo: "Ensaios anteriores",
    paraQue: "Lista dos ensaios já feitos, com data, tempo total, quem registrou e o que travou.",
    comoUsar: ["Compare os tempos para ver se a equipe está ficando mais rápida."],
  },
  "sistema.integracoes.usoIa": {
    titulo: "Uso da IA no mês",
    paraQue:
      "Mostra, em porcentagem, quanto do limite do mês a inteligência artificial (Claude) já usou, como a barra de uso do ChatGPT.",
    comoUsar: [
      "A parte cheia da barra é o que já foi usado de verdade: a soma de cada chamada feita à IA, pelo preço oficial.",
      "A parte listrada é a estimativa até o fim do mês, no ritmo de uso dos dias que já passaram. É uma previsão, não um gasto.",
      "100% é o custo de IA previsto na cotação do projeto para um mês normal. Ao chegar nele (ou no limite do dia), a IA pausa sozinha e o painel continua funcionando sem ela. No dia 1º volta a zero.",
      "A tabela mostra que parte do uso foi para cada tarefa da IA.",
    ],
    dica: "Os limites ficam na Base de regras: \"ia.limite_mensal_usd\" (mês) e \"ia.limite_diario_usd\" (dia).",
  },
} satisfies Record<`sistema.${string}`, TextoAjuda>;
