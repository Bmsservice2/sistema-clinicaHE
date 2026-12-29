import type { TextoAjuda } from "./tipo";

/** Ajuda (?) da área "geral": topo, menu, Início, Meu perfil, Usuários e Auditoria. Chaves com o prefixo "geral.". */
export const geral = {
  // ── Início ──
  "geral.inicio": {
    titulo: "Início",
    paraQue: "É a primeira tela do dia. Mostra, num lugar só, tudo o que precisa da sua atenção agora e a agenda de hoje.",
    comoUsar: [
      "Olhe os números do topo para ter uma ideia do dia.",
      "Trabalhe a \"Fila agora\" de cima para baixo: o mais urgente vem primeiro.",
      "Clique no botão de cada linha para ir direto à tela onde se resolve aquilo.",
    ],
    dica: "A tela se atualiza sozinha a cada 30 segundos. Não precisa recarregar.",
  },
  "geral.inicio.conversas": {
    titulo: "Conversas aguardando resposta",
    paraQue: "Quantos pacientes mandaram mensagem no WhatsApp e ainda não receberam resposta da clínica.",
    comoUsar: ["Abra a tela Conversas e responda começando pelas mais antigas."],
    dica: "Quando o quadrado fica com uma bolinha dourada, tem conversa atrasada.",
  },
  "geral.inicio.rascunhos": {
    titulo: "Rascunhos da IA prontos",
    paraQue: "Quantas respostas a inteligência artificial já deixou escritas para você conferir antes de enviar.",
    comoUsar: ["Abra a conversa, leia o rascunho, ajuste se quiser e clique em enviar."],
    dica: "Nada é enviado sozinho: a mensagem só sai quando alguém da equipe aprova.",
  },
  "geral.inicio.sinais": {
    titulo: "Sinais pendentes",
    paraQue: "Quantas pré-reservas de consulta estão esperando o paciente pagar o Pix do sinal.",
    comoUsar: ["Abra a tela Agenda e sinal para ver quem ainda não pagou e quando o Pix vence."],
    dica: "Quando aparece \"1 expira em…\", falta pouco para o horário voltar a ficar livre.",
  },
  "geral.inicio.confirmacoes": {
    titulo: "Consultas de amanhã sem confirmação",
    paraQue: "Quantos pacientes com consulta amanhã ainda não confirmaram presença.",
    comoUsar: ["Abra a tela Confirmações para ver a lista e mandar o lembrete."],
  },
  "geral.inicio.excecoes": {
    titulo: "Exceções para resolver",
    paraQue: "Coisas que o sistema tentou fazer sozinho e não conseguiu, e por isso precisam de uma pessoa.",
    comoUsar: ["Clique na linha da exceção na fila e siga o que ela pede."],
    dica: "Se não souber resolver, chame a equipe BMS.",
  },
  "geral.inicio.resposta": {
    titulo: "Tempo médio de resposta hoje",
    paraQue: "Quanto tempo, em média, a clínica levou hoje para responder a primeira mensagem de cada paciente.",
    comoUsar: ["Use como termômetro: quanto menor, melhor. O ideal é ficar dentro do prazo mostrado."],
  },
  "geral.inicio.fila": {
    titulo: "Fila agora",
    paraQue: "Lista de tudo o que precisa de ação, já em ordem de prazo: conversas, sinais, lembretes, aprovações, contas e exceções.",
    comoUsar: [
      "Comece pela primeira linha: ela é a mais urgente.",
      "A etiqueta colorida à esquerda diz o tipo do assunto.",
      "Clique no botão à direita (Responder, Aprovar, Ver horários…) para ir resolver.",
    ],
    dica: "Linhas com a borda vermelha estão atrasadas.",
  },
  "geral.inicio.filtros": {
    titulo: "Filtros da fila",
    paraQue: "Mostram só um tipo de assunto da fila, para você focar em uma coisa de cada vez.",
    comoUsar: ["Clique em Conversas, Sinais ou Lotes e exceções. Para ver tudo de novo, clique em Tudo."],
    dica: "O número em cada filtro mostra quantos itens tem ali.",
  },
  "geral.inicio.agenda": {
    titulo: "Agenda de hoje",
    paraQue: "As consultas de hoje, lidas do MedX, com a situação de cada paciente (confirmou, chegou, faltou…).",
    comoUsar: [
      "Só consulta: para marcar, desmarcar ou mudar algo, use o MedX ou as telas de Agenda e Confirmações.",
      "No computador e na tela larga, a agenda fica da altura da Fila: arraste a lista com o dedo (ou use a rodinha do mouse) para ver os outros horários.",
    ],
    dica: "Em cima, à direita, aparece há quanto tempo o painel leu o MedX pela última vez.",
  },
  // ── Topo e menu ──
  "geral.menu-recolher": {
    titulo: "Recolher o menu",
    paraQue: "Deixa o menu da esquerda só com os ícones, para sobrar mais espaço para a tela que você está usando.",
    comoUsar: [
      "Clique em \"Recolher menu\": ficam só os ícones.",
      "Passe o mouse em cima de um ícone para ver o nome da tela.",
      "Clique na setinha embaixo da logo para abrir o menu de novo.",
    ],
    dica: "O painel lembra a sua escolha neste computador.",
  },
  "geral.ver-tudo": {
    titulo: "Ver tudo",
    paraQue: "As listas longas mostram só os primeiros itens, para a tela não ficar comprida demais.",
    comoUsar: [
      "Clique em \"Ver tudo\" para abrir a lista inteira.",
      "Clique em \"Mostrar menos\" para voltar a ver só os primeiros.",
      "Com a lista inteira aberta, ela fica numa caixa com barra de rolagem: arraste a lista com o dedo (ou use a rodinha do mouse) para ver o resto. Os títulos das colunas ficam parados no alto.",
    ],
    dica: "A ordem não muda: os primeiros da lista são sempre os mais urgentes. Para rolar a página, arraste fora da caixa da lista.",
  },
  "geral.em-atualizacao": {
    titulo: "Em atualização",
    paraQue: "Avisa que esta parte do painel está sendo preparada e ainda não está em uso na clínica.",
    comoUsar: [
      "Use as outras telas do menu normalmente.",
      "Volte a esta tela mais tarde: quando a atualização terminar, ela abre sozinha com o conteúdo.",
    ],
    dica: "Nada foi perdido. Se precisar desta tela com urgência, fale com a BMS.",
  },
  "geral.busca": {
    titulo: "Buscar conversa",
    paraQue: "Encontra rápido a conversa de um paciente no WhatsApp, sem precisar procurar na lista.",
    comoUsar: [
      "Digite o nome ou o telefone do paciente (pode ser só um pedaço).",
      "Enquanto você digita, aparece uma lista com o que foi achado. Clique na pessoa certa para abrir a conversa.",
      "Ou aperte Enter para abrir a tela Conversas já filtrada com o que você digitou.",
    ],
    dica: "Não precisa acertar acento nem cada letra: \"Natalia\" acha \"Natália\", e \"Fernado\" acha \"Fernando\". Os nomes que só se parecem com o que você digitou vêm marcados como \"parecido\": confira antes de abrir.",
  },
  "geral.atualizar": {
    titulo: "Atualizar o sistema",
    paraQue: "Avisa que saiu uma versão nova do painel, com melhorias ou correções.",
    comoUsar: ["Clique em Atualizar. A página recarrega e você já fica com a versão nova."],
    dica: "Nada do que foi salvo se perde. Se estiver escrevendo uma mensagem, termine antes de clicar.",
  },
  "geral.novidades": {
    titulo: "Novidades",
    paraQue: "Mostra tudo o que foi criado ou mudado no sistema: quando, para que serve e como funciona.",
    comoUsar: [
      "Clique no ícone ao lado. O número em cima dele diz quantas novidades você ainda não viu.",
      "Leia a lista. Em cada item, \"Abrir a tela\" leva direto para onde a novidade está. Só aparece se a tela é do seu perfil.",
      "Para fechar, clique no X ou fora da janela.",
    ],
  },
  "geral.avisos": {
    titulo: "Avisos (sino)",
    paraQue: "Junta num lugar só tudo o que está esperando alguém fazer alguma coisa: conversas sem resposta, sinais sem pagamento, contas vencendo e mais.",
    comoUsar: [
      "O número no sino é o total de pendências.",
      "Clique no sino para ver a lista.",
      "Clique em um item para ir direto à tela onde se resolve.",
    ],
    dica: "Atualiza sozinho a cada 30 segundos. Mostra só os avisos das telas do seu perfil.",
  },
  "geral.medx": {
    titulo: "Situação do MedX",
    paraQue: "Mostra se o painel está em dia com o MedX (o sistema de agenda e prontuário da clínica) e quando leu os dados pela última vez.",
    comoUsar: [
      "\"MedX sincronizado\": está tudo em dia, pode confiar na agenda do painel.",
      "\"MedX desatualizado\": faz mais de 30 minutos que o painel não consegue ler o MedX. Confira a agenda direto no MedX e avise o suporte.",
      "O botão de baixo abre a agenda (ou a sua fila, se você não usa a agenda).",
    ],
  },

  // ── Meu perfil ──
  "geral.perfil": {
    titulo: "Meu perfil",
    paraQue: "É a página da sua conta: seus dados, sua foto e a troca da sua senha.",
    comoUsar: [
      "Para chegar aqui, clique no seu nome no canto de baixo do menu ou no seu nome no topo e depois em \"Meu perfil\".",
    ],
  },
  "geral.perfil.info": {
    titulo: "Informações da conta",
    paraQue: "Mostra quem você é no sistema: nome, e-mail de login, perfil, último acesso e quais telas você pode abrir.",
    comoUsar: [
      "Só para consulta.",
      "Se algum dado estiver errado, peça à direção para corrigir em Usuários e perfis.",
    ],
  },
  "geral.perfil.foto": {
    titulo: "Foto do perfil",
    paraQue: "Coloca a sua foto no menu e no topo, para a equipe reconhecer quem é quem.",
    comoUsar: [
      "Clique em \"Escolher foto\" (ou \"Trocar foto\").",
      "Escolha uma imagem do computador ou do celular.",
      "Pronto: ela é salva na hora. Para tirar, clique em \"Remover\".",
    ],
    dica: "A foto é cortada em quadrado. Prefira uma foto com o rosto no centro.",
  },
  "geral.perfil.senha": {
    titulo: "Trocar senha",
    paraQue: "Muda a senha que você usa para entrar no painel.",
    comoUsar: [
      "Digite a senha que você usa hoje.",
      "Digite a senha nova duas vezes (iguais), com pelo menos 10 caracteres.",
      "Clique em \"Trocar senha\".",
    ],
    dica: "Use uma senha que só você saiba e não a mesma de outros sites.",
  },

  // ── Usuários e perfis ──
  "geral.usuarios": {
    titulo: "Usuários e perfis",
    paraQue: "Aqui se cria e se cuida das contas de quem usa o painel. Cada pessoa tem a sua própria conta.",
    comoUsar: [
      "A tabela mostra todas as contas.",
      "Para criar uma conta, preencha o quadro \"Novo usuário\" ao lado.",
      "Para mudar uma conta, use os botões no fim da linha dela.",
    ],
    dica: "Nunca compartilhe a mesma conta entre duas pessoas: a auditoria registra tudo pelo nome de quem entrou.",
  },
  "geral.usuarios.2fa": {
    titulo: "2FA (verificação em 2 etapas)",
    paraQue: "Uma segurança a mais: além da senha, a pessoa digita um código de 6 números que aparece num aplicativo do celular. Por enquanto está desligada: o acesso pede só e-mail e senha.",
    comoUsar: [
      "\"ativo\": a pessoa já configurou o código no celular. \"pendente\": ainda não configurou. \"desativado\": o administrador dispensou o código para esta conta.",
      "Administrador: clique em \"Desativar 2FA\" para a conta entrar só com e-mail e senha (vale também para a sua). \"Ativar 2FA\" volta a pedir o código.",
      "Se a pessoa trocar de celular ou perder o aplicativo, use \"Redefinir\" na linha dela.",
    ],
  },
  "geral.usuarios.acoes": {
    titulo: "Botões de cada conta",
    paraQue: "Cada botão no fim da linha faz uma coisa com aquela conta.",
    comoUsar: [
      "Editar: muda nome, e-mail, perfil e se recebe casos clínicos.",
      "Ver senha (só administrador): mostra a senha atual da pessoa no topo da tela.",
      "Redefinir: dá uma senha nova para a pessoa (o administrador pode escolher qual ou gerar uma aleatória). Use quando a pessoa esquecer a senha.",
      "Desativar: a pessoa não consegue mais entrar, mas a conta continua guardada. \"Reativar\" devolve o acesso.",
      "Excluir (só administrador): apaga a conta de vez. O que a pessoa fez continua na auditoria.",
    ],
    dica: "Na dúvida entre Desativar e Excluir, prefira Desativar: dá para desfazer. O administrador usa os mesmos botões na própria conta; o sistema só não deixa ficar sem nenhum administrador ativo.",
  },
  "geral.usuarios.senhaInicial": {
    titulo: "Senha inicial",
    paraQue: "É a senha que a pessoa usa no primeiro acesso. Logo depois de entrar, o sistema pede para ela criar a senha dela.",
    comoUsar: [
      "Já vem preenchida com a senha sugerida: senhainicial123.",
      "Se quiser, troque por outra (pelo menos 10 caracteres, com letras e números).",
      "Se apagar o campo, o sistema cria uma senha aleatória.",
    ],
    dica: "Só o administrador da BMS escolhe a senha inicial.",
  },
  "geral.usuarios.redefinir": {
    titulo: "Redefinir senha",
    paraQue: "Dá uma senha nova para a conta, por exemplo quando a pessoa esqueceu a dela.",
    comoUsar: [
      "Para escolher a senha: digite no campo (já vem com senhainicial123) e clique em \"Usar esta senha\".",
      "Para o sistema inventar uma: clique em \"Gerar senha aleatória\".",
      "A senha nova aparece no topo da tela. Passe para a pessoa.",
      "No próximo acesso, o sistema pede para a pessoa criar a senha dela.",
    ],
    dica: "A pessoa sai de todos os aparelhos em que estava conectada.",
  },
  "geral.usuarios.novo": {
    titulo: "Novo usuário",
    paraQue: "Cria a conta de uma pessoa nova da equipe.",
    comoUsar: [
      "Preencha o nome e o e-mail da pessoa (o e-mail é o login dela).",
      "Escolha o perfil, que define as telas que ela vai ver.",
      "Confira a senha inicial (se você for administrador) e clique para criar a conta.",
      "Passe o e-mail e a senha para a pessoa. No 1º acesso, o sistema pede para ela criar a senha dela.",
    ],
    dica: "Se a senha se perder, use \"Redefinir\" na linha da pessoa.",
  },
  "geral.usuarios.editar": {
    titulo: "Editar conta",
    paraQue: "Corrige o nome, o e-mail, o perfil ou a opção de casos clínicos de uma conta.",
    comoUsar: [
      "Mude o que precisar.",
      "Clique em \"Salvar\". Para desistir, clique em \"Cancelar\".",
    ],
    dica: "Se mudar o e-mail, avise a pessoa: é com ele que ela entra no painel.",
  },
  "geral.usuarios.perfil": {
    titulo: "Perfil",
    paraQue: "Define o que a pessoa vê e pode fazer no painel.",
    comoUsar: [
      "Direção: vê tudo e responde todas as filas, inclusive casos clínicos. Pode cuidar das contas da equipe.",
      "Recepção: conversas, agenda e sinal, confirmações, objeções e reabordagem.",
      "Comercial: conversas, confirmações, objeções, reabordagem e reativação.",
      "Enfermagem: só aplicações e estoque.",
    ],
  },
  "geral.usuarios.casos": {
    titulo: "Recebe os casos clínicos",
    paraQue: "Quando a IA percebe uma dúvida de saúde que só um médico pode responder, ela manda o caso para a fila clínica. Quem tem esta opção marcada vê essa fila.",
    comoUsar: [
      "Marque só para quem deve responder dúvidas clínicas.",
      "Para a Direção não faz diferença: ela já vê todas as filas.",
    ],
  },

  // ── Auditoria ──
  "geral.auditoria": {
    titulo: "Auditoria",
    paraQue: "É o histórico de tudo o que foi feito no painel: dia, hora, quem fez e o que fez. Serve para tirar dúvidas do tipo \"quem mudou isso?\".",
    comoUsar: [
      "Escolha a aba: \"Eventos\" (lista por área) ou \"Registro de ações\" (o que cada pessoa fez, com busca).",
      "As ações mais recentes aparecem primeiro.",
      "No Registro de ações, \"Carregar mais\" (lá embaixo) mostra as mais antigas.",
    ],
    dica: "Ninguém consegue apagar ou alterar este histórico.",
  },
  "geral.auditoria.abas": {
    titulo: "Eventos e Registro de ações",
    paraQue: "A auditoria tem duas abas, cada uma com um jeito de olhar o histórico.",
    comoUsar: [
      "Eventos: a lista técnica de tudo o que aconteceu, com filtro por área (acessos, usuários, regras, conversas…).",
      "Registro de ações: o que cada pessoa fez, em frases simples, com data, hora, quem fez e busca por pessoa ou por palavras.",
    ],
  },
  "geral.auditoria.filtros": {
    titulo: "Filtros por área",
    paraQue: "Mostram só os eventos de uma parte do sistema.",
    comoUsar: [
      "Clique em uma área, por exemplo \"Acessos\" para ver quem entrou no painel.",
      "Clique em \"Tudo\" para ver todos de novo.",
    ],
  },
  "geral.auditoria.quem": {
    titulo: "Quem",
    paraQue: "Mostra só o que uma pessoa (ou o sistema) fez.",
    comoUsar: [
      "Escolha um nome na lista.",
      "\"Só sistema\" mostra o que foi feito sozinho: IA, rotinas automáticas e avisos de fora (WhatsApp, MedX).",
    ],
  },
  "geral.auditoria.busca": {
    titulo: "Buscar na ação",
    paraQue: "Acha uma ação pelas palavras que descrevem o que foi feito.",
    comoUsar: [
      "Digite uma ou mais palavras, por exemplo: senha, pagamento, remarcou.",
      "A lista filtra sozinha enquanto você digita. \"Limpar\" volta a mostrar tudo.",
    ],
    dica: "Não precisa acertar acento nem cada letra: \"remarcacao\" acha \"remarcação\" e \"pagamneto\" acha \"pagamento\". Também acha pelo nome de quem fez, mesmo com um erro de letra.",
  },
  "geral.auditoria.meus": {
    titulo: "Meus registros",
    paraQue: "Mostra o que a sua conta admin BMS fez no painel, para você apagar o que quiser. Só a conta admin BMS vê este link.",
    comoUsar: [
      "Clique em \"Meus registros\", no pé da tela.",
      "Na linha que quer apagar, clique em \"Remover\".",
      "Clique em \"Fechar\" para esconder a lista de novo.",
    ],
    dica: "Aparecem só os registros da sua própria conta. Os registros das outras pessoas nunca podem ser apagados. Remover apaga de vez, sem volta.",
  },
  // ── Menus suspensos (Financeiro, Aplicações, Estoque e Pedidos) ──
  "geral.suspenso.excel": {
    titulo: "Baixar em Excel",
    paraQue: "Guarda no seu aparelho uma planilha com a lista que está aberta neste menu, para abrir no Excel, imprimir ou mandar para alguém.",
    comoUsar: [
      "Espere a lista aparecer no menu.",
      "Clique em \"Baixar em Excel\".",
      "Abra o arquivo que foi baixado. O nome é o título do menu com a data de hoje.",
    ],
    dica: "A planilha tem as mesmas colunas, as mesmas linhas e o total do rodapé. Os valores em reais e as datas já vêm prontos para fazer contas no Excel.",
  },
} satisfies Record<`geral.${string}`, TextoAjuda>;
