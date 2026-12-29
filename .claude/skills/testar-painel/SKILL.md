---
name: testar-painel
description: Bateria de testes do Painel Clínica HE — código (tipos, testes, build), permissões de cada perfil, funcionalidades (senhas, contas admin, auditoria, barra da IA, demonstração), todas as telas no computador e no celular com todos os "?", e a conferência só de leitura da produção depois de um Redeploy. Use quando pedirem para testar, retestar, conferir o deploy, "refazer os testes", ou antes de entregar uma mudança.
---

# Testar o painel

Bateria repetível. Rode sempre **da raiz do repositório**. Os scripts ficam em
`.claude/skills/testar-painel/scripts/`. Cada um imprime ✅/❌ por item e termina com código 1 se algo falhou.

## Regras que não mudam

- **Produção é só leitura.** Em produção rode apenas `producao.mjs`, `permissoes.mjs` (que lá confere só a conta
  admin, só com GET) e `telas.cjs` (que só abre e fecha os "?"). Nunca rode `funcional-local.mjs` em produção:
  ele recusa sozinho, não contorne. Não crie contas, não aprove, não envie, não apague nada em produção.
- **Senha nunca no repositório.** Endereço e login vão por variável de ambiente: `PAINEL_URL`, `PAINEL_EMAIL`,
  `PAINEL_SENHA`. Para produção, use a conta admin BMS que o usuário informou na conversa. Se não houver,
  pergunte. Não escreva a senha em arquivo nenhum.
- Entrar em produção grava "entrou no painel" na conta admin (fica escondido e pode ser apagado em
  Auditoria › Meus registros). O login tem limite de 10 entradas por minuto. Os scripts esperam sozinhos.
- MedX, WhatsApp e IA: nenhum teste grava no MedX, manda mensagem ou chama a IA paga.
- Fotos e saídas temporárias vão para o scratchpad da sessão, não para o repositório.

## Etapas

### 1. Código (sempre)
```bash
npx tsc --noEmit -p tsconfig.web.json && npx tsc --noEmit -p tsconfig.server.json && npm test && npm run build
```
`npm test` inclui `src/server/ajuda.test.ts`: toda página com `<Ajuda>` e nenhum texto de "?" sem uso.

### 2. Painel local
```bash
source .claude/skills/testar-painel/scripts/subir-local.sh
```
Sobe o Postgres, cria o banco `he` se faltar, compila, liga o MedX simulado (porta 4555) e o servidor (porta 3999)
e garante o admin local `teste@exemplo.com / SenhaLocal12345`. As migrações novas são aplicadas ao subir.
Deixa as variáveis `PAINEL_*` e `DATABASE_URL` prontas para as próximas etapas.

### 3. Permissões (local: todos os perfis)
```bash
node .claude/skills/testar-painel/scripts/permissoes.mjs
```
Lê **do código** todas as rotas GET e a permissão de cada uma, e confere contra a MATRIZ de
`src/server/auth/permissoes.ts`: cada perfil (admin, direção, recepção, comercial, enfermagem) precisa ter
acesso ao que pode e 403 no que não pode. Também confere que conta nova fica bloqueada até trocar a senha.
Cria uma conta de teste por perfil (`@teste.local`) e apaga no fim.
Rota nova com trava própria só para admin → acrescente em `SO_ADMIN` no script.
**Enfermagem** (só Aplicações e Estoque, HE-01/02/04): com a conta de teste da enfermagem confere ainda que o
`/api/auth/eu` traz exatamente as telas `aplicacoes` e `estoque` (sem `estoque:aprovar_pedido` nem `agenda:*`);
`/api/aplicacoes`, `/api/aplicacoes/baixas`, `/api/estoque` e `/api/compras` dão 200 (com `podeAprovar` falso); e
dão 403 aprovar/devolver pedido, receita, fornecedor, cadastro do item (prazo, deixar de acompanhar, compra),
protocolos e doses, aviso de fim, e as rotas de agenda, confirmações, vagas, retornos, conversas, financeiro,
regras, usuários, auditoria, reativação, módulos, direção e integrações. Todas recusam antes de ler o corpo ou o
banco: nada é gravado. O mesmo vale como teste de unidade, sem banco, em `src/server/web/enfermagem.test.ts`
(toda rota da API fora de Aplicações/Estoque responde 403 a uma sessão de enfermagem) e em
`src/server/fundacao.test.ts` (permissões exatas da enfermagem). No navegador, a enfermagem que abre outra tela
pela barra de endereço (ex.: `/financeiro`) vê "sem acesso para o seu perfil"; a tela inicial é Aplicações.
Para todos os perfis, o script confere que o `/api/menu` (contadores do menu e do sino) só traz telas do perfil.
A mesma regra das rotas (`web/src/acesso.ts`) esconde os links do sino, de "Abrir a tela ›" das Novidades e do
"abrir" do Roteiro que levariam a "sem acesso" (teste de unidade em `src/server/acesso.test.ts`). As mudanças de
pedido que continuam com a enfermagem (mandar para aprovação, marcar envio, registrar entrega, cancelar o que
ainda não foi aprovado) têm teste em `src/server/services/compras.test.ts` e na rota em `enfermagem.test.ts`.

### 4. Funcionalidades (só local, grava dados de teste)
```bash
node .claude/skills/testar-painel/scripts/funcional-local.mjs
```
Senha sugerida, ver, redefinir (escolhida e aleatória), troca obrigatória no 1º acesso, bloqueio após 5 erros,
novidades vistas por conta, o que a direção não pode (senha, 2FA, demonstração, Meus registros), contas admin
iguais e trava do último admin, ordem da lista de usuários, auditoria (admin escondido, filtro, busca, Meus
registros, banco recusando apagar/alterar/esvaziar), módulos (só admin liga e desliga; desligado fica no menu como "em atualização", a API recusa e a fila do Início esconde), barra da IA (soma exata, estimativa, tabela por tarefa), Financeiro › Visão geral e A receber (recepção barrada, Atualizar agora, resultado = entradas − saídas no mês e em cada um dos 12 meses, sócia sem receitas, Tudo ≥ Clínica, centro inválido 400, faixas de atraso somam o vencido, ranking em ordem), busca que tolera erros (conversa achada sem acento e com duas letras trocadas, marcada "parecido" e depois das exatas; auditoria pelo nome com uma letra errada e pela ação sem acento), Estoque › leitura completa (pede a leitura ao worker e espera até 6 min: o cliente MedX faz no máximo 60 consultas por minuto; item oculto fica de fora, saldo negativo, zerado e zerado parado, número do menu sem os parados, "deixar de acompanhar" não volta na leitura seguinte). Estoque › exceções por fornecedor (grava dois itens 9201/9202 com saldo negativo e dois fornecedores de teste: bloquear exige motivo; alternativo igual ao principal recusado; não abre pedido nem move item para fornecedor bloqueado; move o item para outro fornecedor livre e traz de volta; o sugerido manda o item do bloqueado para o alternativo e o que não tem alternativo para "sem fornecedor" com o motivo; avisos de pedido mínimo e de receita junto; recusa aprovar pedido de fornecedor bloqueado; enfermagem registra ocorrência manual, não apaga, e a direção apaga; o fornecedor traz o resumo das ocorrências e os itens alternativos; no fim apaga os itens de pedido e os pedidos que o teste criou — inclusive os que "gerar sugeridos" pôs em rascunhos que já existiam —, as ocorrências, os fornecedores e os itens de teste). As regras puras (prazo do item, próxima data de entrega, alternativo, pedido mínimo, atraso médio, ocorrência automática sem duplicar, recusa de aprovar bloqueado, mover item e somar, previsão pelo maior prazo, trocar para bloqueado, parcial no prazo e total atrasada) têm teste de unidade em `src/server/services/fornecedorRegras.test.ts`. Aplicações › fatura apagada no MedX (o simulador responde 404 para a fatura 9990001): a leitura dos tratamentos termina, conta a fatura pulada e não abre exceção. Aplicações › protocolos em lote (salva todos com sessões e tipo da agenda; procedimento repetido ou uma linha inválida recusa o lote inteiro, sem salvar nada). Aplicações › leitura que continua de onde parou (protocolo novo acha as vendas antigas; as faturas lidas ficam guardadas; leitura interrompida pula as já lidas; lista de protocolos mudou = lê a janela toda de novo). Exceções que se resolvem sozinhas (a exceção da mesma tarefa sai da fila quando ela volta a funcionar; a de outra tarefa fica aberta). Estoque não gasta busca no MedX com itens de demonstração (sem "não encontrados pelo nome"). A exceção "Tempo esgotado" tem teste de unidade (`src/server/services/excecoes.test.ts`). A conta duplicada com o nome do fornecedor escrito de outro jeito tem teste de unidade (`fornecedorParecido` em `src/server/services/financeiro.test.ts`). Estoque › excluir fornecedor (só com rascunho: sai junto com o rascunho; com pedido aprovado: 409 "use Bloquear"; auditoria). Demonstração › remover só os fornecedores "(demo)" (`POST /api/demo/limpar-fornecedores`, só admin: fornecedores, pedidos e ocorrências deles saem; pacientes e itens da demonstração ficam; auditoria). WhatsApp › webhook da Meta e coexistência (mensagem do paciente abre a conversa com 1 não lida; resposta mandada pelo app do celular entra como saída "celular da clínica", zera as não lidas e descarta o rascunho da IA; reentrega da Meta não duplica; eco para número novo cria a conversa; assinatura errada 401 e gravada). Testes de unidade do WhatsApp (`src/server/connectors/whatsapp/cliente.test.ts`: todos os tipos de mensagem, status com erro, payload estranho, ecos do celular; `src/server/web/webhooks.test.ts`: cadastro do webhook e assinatura) e do Gmail (`src/server/connectors/gmail/cliente.test.ts`: token, refresh token vencido, busca, leitura com anexos, HTML, envio do resumo com acento e sem escopo de envio). Financeiro › quadrados clicáveis com menu suspenso (em Clínica, Sócia e Tudo: a lista de entradas, de saídas e de cada categoria soma o número do quadrado; cada quadrado de Contas a pagar — vencem em 7 dias, vencidas, revisar, sem MedX — tem o mesmo número de contas que a lista filtrada `?filtro=`; parcelas vencidas, próximos 30 dias e as parcelas de um paciente somam o quadrado e a linha de Quem deve; Relatórios › Para onde vai o dinheiro: Total e Pago de cada categoria = a lista; na tela, em 1440 e 810, o quadrado abre o menu logo abaixo dele, dentro da tela, com o total igual ao número, fecha no Esc e no segundo clique, e "Ver na lista" filtra a lista). Se a foto do MedX for antiga (sem as listas), avisa para clicar em "Atualizar agora". As regras puras (totais = quadrados com faturas e com recebimentos, sócia, foto antiga sem listas, cartões × filtros por centro, coluna do mês) têm teste de unidade em `src/server/services/detalheFinanceiro.test.ts`, e as permissões da rota nova (enfermagem, recepção e comercial levam 403; pedido inválido 400) em `src/server/web/routes/financeiroDetalhe.test.ts`. A parte da tela usa o playwright instalado global (o mesmo do `telas.cjs`). Financeiro › gráficos e tabelas clicáveis, segunda leva (cada mês do gráfico mês a mês: a lista de entradas e de saídas do mês inteiro soma as barras; cada barra de "De onde veio o dinheiro" — tipo, conta, profissional, procedimento e "Outros" — soma o valor; cada semana da previsão soma as colunas e o saldo da linha, e os 30 dias e o dia do menor saldo somam os quadrados; cada dia do calendário "Próximos 30 dias" `?dia=` soma a barra; cada tipo da Conciliação Mercado Pago `/api/financeiro/movimentos` soma a linha; a conta do mês das contas fixas está em Contas a pagar; na tela, em 1440, 1080 e 810, o mês do gráfico, a linha de "Ver em tabela", o dia da curva, a barra de "De onde veio", a semana da aba Caixa, o tipo da Conciliação e o dia do calendário abrem o menu com o total igual ao número, e "Ver na lista" do dia filtra a lista; o menu do último indicador da Saúde financeira cabe na tela com o Total visível e o foco no Fechar; com foto antiga simulada, o menu não mostra rodapé de total; cada faixa de atraso de A receber abre as parcelas da faixa com o total da barra). As regras puras têm teste em `src/server/services/detalheGraficos.test.ts` (totais, foto antiga sem as listas novas, parcelas até 60 dias) e as rotas novas, 403 para enfermagem, recepção e comercial, em `src/server/web/routes/financeiroDetalhe.test.ts`. Menu suspenso › cabeçalho fixo e "Baixar em Excel" (em 810 e 1440: no menu das entradas, ao rolar a lista o cabeçalho das colunas fica colado no topo, com fundo opaco; o botão "Baixar em Excel" e o "?" estão no topo do menu e cabem nele; o .xlsx baixado tem o nome "Entradas-<mês>-ate-<dia>-AAAA-MM-DD.xlsx", as mesmas linhas da tela, valores como número, datas como data e a linha de total igual ao rodapé; no Estoque, o menu do primeiro quadrado baixa um .xlsx, ou deixa o botão desligado se a lista estiver vazia) e Financeiro › A receber sem espaço vazio (em 1440, "Pacientes com mais faturas" logo abaixo de "Há quanto tempo está vencido" e "Quem deve" da altura da coluna da esquerda; em 810, uma coluna só na ordem faixas → Quem deve → ranking). A conversão do texto para número/data/porcentagem e o nome do arquivo têm teste de unidade em `src/server/baixarExcel.test.ts`. Financeiro › duplicadas, resumo da direção e conferência com o MedX (29/12; cria contas "Skill<marca>" e apaga no fim): as 5 faturas diferentes da Light (mesmo vencimento, números e valores diferentes) entram a pagar e o Fwd vira duplicada da original (critério `numero_valor`); nome escrito de outro jeito com "0230120" × "230120" casa e a mesma nota com outro valor não; aprovar e marcar paga uma duplicada dão 409 com mensagem; salvar não tira a marca; a lista traz "Duplicada de" e o critério; "Não é duplicada" devolve para a pagar e grava na auditoria; cancelar a original devolve a duplicada para a pagar em "revisar" com o aviso; "reconferir duplicadas" (`POST /api/financeiro/reconferir-duplicadas`, só admin, direção 403; `?simular=1` não muda nada) marca a 2ª a pagar da mesma nota, devolve a falsa duplicada "Provedor" × "Provedor", não mexe nas Light nem em pagas e grava na auditoria; o e-mail da direção põe as contas em revisar em "A revisar antes de aprovar", separadas de "Esperando aprovação", e não lista a duplicada; depois de "Atualizar agora", a conferência do a receber com o MedX (`/api/financeiro/conferencia-medx`, recepção 403) fica guardada com os 4 itens e aparece no A receber e na Visão geral; na tela (1440) a linha da duplicada mostra "Duplicada de: fornecedor · valor · vencimento", ao abrir aparecem o critério, o link (que abre a original) e o botão "Não é duplicada" com "?", e o rodapé do A receber mostra "Conferido com o MedX às HH:MM". Com `FOTOS_DIR`, salva `duplicada-aberta.png` e `a-receber-conferido.png`. As regras puras (Light, Fwd, Tecnoponto, zeros à esquerda, valor diferente, linha digitável, "Provedor da Barra", nota fiscal, fornecedor parecido sem palavra de ramo, plano da reconferência e a comparação com o MedX) têm teste em `src/server/services/duplicadas.test.ts`. Tabelas da tela › botão "Excel" e lista longa (29/12; em 810 e 1440: grava 9 contas de teste `Excel Skill<marca>` para passar de 6, apagadas no fim; o botão "Excel" com o "?" fica ao lado do título de Contas a pagar; o .xlsx "Contas-pagar-abertas-AAAA-MM-DD.xlsx" traz todas as contas da lista da API, não só as 6 da tela, com valor como número e vencimento como data; depois do "Ver mais" a lista fica numa caixa de no máximo 60% da altura da tela, que rola, com o título das colunas fixo; o Excel de Quem deve tem as mesmas linhas da tela e o total = soma; o do Estoque, todos os itens da API com saldo como número, ou o botão desligado se o estoque estiver vazio). A montagem das linhas da planilha a partir dos dados da tabela tem teste de unidade em `src/server/baixarExcel.test.ts`. Estes passos esperam o worker e levam uns 15 minutos no total. Precisa do `mock-medx.mjs` rodando e do servidor com `APP_ROLE=all` e `MEDX_BASE_URL=http://localhost:4555`.
Limpa tudo no fim (contas `@teste.local` e chamadas de IA `erro='teste-skill'`).

### 5. Telas (local e produção)
```bash
node .claude/skills/testar-painel/scripts/telas.cjs <pasta-no-scratchpad>
```
Confere também que o cartão em destaque mostra a bolinha de atenção (um CSS de design já a escondeu) e as cores de aviso que o design já anulou: linha atrasada da fila com a faixa ou a borda vermelha, todo `.texto-vermelho` visível em vermelho (negativo, vencido, atraso) e, quando há as duas na tela, a etiqueta laranja (urgente) com cor diferente da amarela. Abre todas as telas do menu e as internas, no computador (1440), no **tablet em pé (810) e deitado (1080)**, que é como a equipe usa o painel, e no celular (390). No tablet também confere que a tela não vaza para o lado e que as tabelas ocupam a largura do bloco. Em cada uma: erro de
JavaScript, erro no console, API com erro 5xx ou acesso negado, título, **todos** os "?" abrindo o balão, e no
celular se a tela vaza para o lado, se alguma etiqueta passa da borda do bloco e se há blocos colados
(menos de 10px entre eles). No fim abre uma conversa em 1370 px (menu aberto: a ficha tem de ficar
na gaveta do botão Ficha, abrir e fechar, e o nome não pode quebrar) e em 1700 px (a ficha aparece como
terceira coluna). Em Financeiro (só lendo): Contas a pagar e Caixa de cobranças mostram no máximo 6 linhas,
"Ver mais" acrescenta até 6 e "Ver menos" volta a 6; A receber › Quem deve tem as colunas Paciente, Valor,
Parcelas e Vencido desde (data · há N dias) e cabe no bloco sem rolar para o lado, a busca sem resultado avisa e o filtro "mais de 90 dias" só mostra atraso maior que 90, "1 parcela" só mostra quem tem 1 parcela, vencimento "Há mais de 3 meses" só mostra parcelas mais antigas, os filtros ficam numa linha só sem passar da borda e "Limpar filtros" volta a mostrar todos. Em Estoque › Fornecedores (só lendo; computador e tablet em pé e deitado): a lista tem as colunas "6 meses" e "Ações", o botão Ocorrências abre o painel com "+ Registrar ocorrência" e fecha, e (para quem edita) Editar abre o cadastro com Canal do pedido, Pedido mínimo, Receita junto do pedido e os 7 dias de entrega com pelo menos 40 px de altura, sem nada passar da borda; fecha em Cancelar, sem salvar. As abas Pedidos de compra e Fornecedores do Estoque (botões, não abas) entram como telas próprias (`estoque?aba=…`), com todos os "?". No tablet em pé e deitado, acusa se a lista de Fornecedores ou um cartão de pedido rola para o lado dentro do bloco (fotos `tablet-*-estoque-*-largura.png`). Ainda no celular, abre os formulários Agenda › Nova pré-reserva, Aplicações › Programar sessões (com um tratamento simulado só no navegador, nada é gravado) e Aplicações › Protocolos: cada campo com pelo menos 120 px e nada passando da borda do bloco. Reunião de 29/12 (em 1440, 1080 e 810): **buracos** — em Financeiro (as 6 abas), Aplicações (4 abas), Estoque (3), Integrações e Início, nenhuma grade de blocos tem um bloco mais de 120 px mais baixo que o vizinho da mesma linha nem uma linha de quadrados pela metade (mais de 200 px vazios à direita); **listas longas** — depois do "Ver mais"/"Ver tudo" (Contas a pagar, Estoque, fila do Início) e na lista de Tratamentos, a lista fica numa caixa de no máximo 60% da altura da tela, que rola com o dedo (toque simulado), com o título das colunas parado no alto e de fundo opaco; **Excel** — botão "Excel" com o "?" dentro do bloco em Contas a pagar, Quem deve, Estoque, Pedidos e Tratamentos. Na lista de Fornecedores, o "rola para o lado" mede também a caixa da lista. Salva uma foto de página inteira por tela. Demora alguns minutos:
rode em segundo plano. Olhe as fotos das telas que mudaram, de verdade, antes de dizer que está bom.

### 6. Produção, depois do Redeploy (só leitura)
```bash
export PAINEL_URL=https://simulador2.bmsservice.com.br PAINEL_EMAIL=<admin BMS> PAINEL_SENHA=<senha>
node .claude/skills/testar-painel/scripts/producao.mjs
node .claude/skills/testar-painel/scripts/permissoes.mjs
node .claude/skills/testar-painel/scripts/telas.cjs <pasta-no-scratchpad>
```
`producao.mjs` confere: servidor e banco no ar; **a versão no ar é a do código** (procura o id da novidade
mais nova de `web/src/novidades.ts` dentro do pacote publicado; se não achar, o Redeploy não pegou);
a página pública `/privacidade` (política de privacidade usada na autorização do Gmail) abre sem login; caixa de cobranças (conector verde, caixa da regra, lida nas últimas 2 h sem erro, resumo da direção enviado, aviso se ainda é a caixa da BMS); WhatsApp (webhook recusa código errado; com o número real: conector verde, número, nome, qualidade e limite na Meta, modo de envio);
login admin; usuários (ordem, 2FA, nenhuma conta de teste esquecida); auditoria (admin escondido, filtro,
Meus registros); barra da IA (limite = regra, contas fecham); prontidão e integrações.

## Ao terminar

Responda ao usuário em português simples com uma tabela por etapa (o que foi testado, ✅/❌) e, para cada ❌,
o que está errado e o que vai fazer. Mande as fotos que mostram mudanças visuais. Se algo falhou por causa
do ambiente (sem Postgres, host bloqueado), diga isso em vez de marcar como falha do painel.

## Manter a skill viva

Toda funcionalidade nova ganha um teste aqui na mesma entrega: no `funcional-local.mjs` (o que grava), no
`producao.mjs` (o que dá para conferir só lendo), em `EXTRAS` do `telas.cjs` (tela fora do menu) ou em
`SO_ADMIN` do `permissoes.mjs`.
