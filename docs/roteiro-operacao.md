# Roteiro de operação e volta ao manual (I1)

Gerado de `web/src/roteiro.ts` (`npm run roteiro:md`). No painel: menu do usuário → Roteiro.

## Recepção · Michele e Thaís

**Ao chegar (8h)**

1. Abrir o Início: a fila do dia vem ordenada pelo prazo. Começar pelos itens em vermelho (atrasados). _(tela /inicio)_
2. Confirmações → Lembretes: revisar o lote montado às 7h30 (tirar quem já confirmou por telefone, ligar/desligar o Pix) e clicar em “Aprovar e enviar”. _(tela /confirmacoes)_
3. Na mesma tela, “Amanhã sem confirmação”: ligar ou mandar mensagem para quem ainda não confirmou. _(tela /confirmacoes)_

**Durante o dia**

1. Conversas: responder cada mensagem em até 15 minutos. O rascunho da IA já vem no campo; ler, ajustar se precisar e enviar. Nada sai sem o seu clique. _(tela /conversas)_
2. Contato novo: conferir a origem na ficha (anúncio, Instagram, indicação…). _(tela /conversas)_
3. Quem quer marcar: “Agendar e cobrar sinal” na ficha → escolher o horário livre do MedX → pré-reserva e Pix vão juntos na conversa. _(tela /agenda)_
4. “Quer remarcar” na lista de lembretes: Remarcar → escolher o novo horário. O horário antigo vira vaga. _(tela /confirmacoes)_
5. Vagas e lista de espera: oferecer a vaga a quem está na lista; quando a pessoa responder “quero”, clicar em “Marcar no MedX”. _(tela /confirmacoes)_
6. Dúvida clínica: a IA encaminha para o Dr. João. Não responder conteúdo clínico. _(tela /conversas)_

**Antes de sair (17h)**

1. Início sem nada atrasado. Pix vencendo hoje: lembrar o paciente na conversa. _(tela /inicio)_
2. Retornos: aprovar o envio dos lembretes de retorno do dia. _(tela /confirmacoes)_

## Comercial · Equipe comercial

**Todo dia**

1. Conversas da fila comercial (preço, objeção, protocolo): responder com o rascunho, que já usa as respostas aprovadas pelo Dr. João. _(tela /conversas)_
2. Reabordagem: aprovar (ou pular/adiar) os envios do dia. Quem respondeu volta para a conversa. _(tela /reabordagem)_
3. Reativação: revisar o lote do dia e aprovar. O limite diário da Meta é respeitado sozinho. _(tela /reativacao)_
4. Pós-venda: orçamentos que não fecharam entram na sequência; acompanhar e marcar “não fechou” quando for o caso. _(tela /reabordagem?aba=posvenda)_
5. Objeções: consultar as respostas aprovadas. Objeção nova, sem resposta aprovada: avisar a direção, que escreve e aprova a resposta. _(tela /objecoes)_

## Enfermagem · Enfermagem (tablet)

**Ao chegar**

1. Aplicações → Hoje: as sessões do dia com “sessão k de N”. _(tela /aplicacoes)_
2. Estoque: conferir zerados e lotes vencendo antes das aplicações. Usar primeiro o lote marcado “usar primeiro”. _(tela /estoque)_

**A cada aplicação**

1. Dar a baixa da sessão no Controle de Sessões do MedX (lote, validade, local, biometria). É ela que conta a sessão.
2. Baixa por dose: confirmar os insumos usados (“Já baixei no MedX” ou “Dar baixa no MedX”, conforme a regra D8). _(tela /aplicacoes?aba=baixas)_

**Fim do dia**

1. Tratamentos: programar as sessões que faltam e olhar os atrasados e os “sem baixa”. _(tela /aplicacoes?aba=tratamentos)_
2. Pedidos de compra: gerar o pedido sugerido e mandar para aprovação; registrar o que chegou. _(tela /estoque?aba=pedidos)_

## Direção · Dr. João e Dra. Renata

**Todo dia (10 min)**

1. Fila clínica (Dr. João): responder os casos encaminhados pela IA. _(tela /conversas)_
2. Objeções aguardando aprovação: aprovar, ajustar ou devolver com o motivo. _(tela /objecoes)_
3. Pedidos de compra aguardando aprovação (Dra. Renata). Item controlado só com a receita anexada. _(tela /estoque?aba=pedidos)_
4. Financeiro: aprovar as contas a pagar da semana. _(tela /financeiro)_

**Toda semana**

1. Painel da direção: medição de cada etapa. Cada número abre a base de cálculo. _(tela /direcao)_
2. Base de regras: sinal, lembrete, ciclo de retorno, intervalos dos protocolos. _(tela /regras)_

## Administração (BMS) · BMS Service

**Todo dia**

1. Integrações: MedX, WhatsApp, Claude, Mercado Pago e e-mail no verde; fila de erros vazia (reprocessar ou resolver). _(tela /integracoes)_
2. Auditoria: conferir gravações no MedX e envios fora do padrão. _(tela /auditoria)_

**Toda semana**

1. Backup: conferir no Coolify que o backup diário do Postgres rodou; restaurar um backup de teste por mês.
2. Usuários: desativar quem saiu; 2FA ativo em todos. _(tela /usuarios)_

## Volta ao manual

### Painel fora do ar

Sinal: A tela não abre ou dá erro por mais de 15 minutos.

- Avisar no grupo da equipe e a BMS.
- Agenda, confirmação e cobrança direto no MedX e no app do Mercado Pago (Pix com QR pelo app).
- Mensagens do WhatsApp: a Meta guarda e reenvia as notificações por até 7 dias; nada se perde. Para urgência, usar o número reserva (WhatsApp Business no celular da recepção).
- Lista de amanhã: usar a impressão do fim do dia anterior (Confirmações → Amanhã sem confirmação) e ligar.

### MedX fora ou sem integração

Sinal: Integrações: MedX vermelho; agenda “desatualizada” no menu.

- Pré-reserva e remarcação direto no MedX quando ele voltar; o painel continua com conversas e Pix.
- Sinal pago sem confirmação no MedX: a rotina confirma sozinha quando o MedX voltar (S3 mostra “confirmando no MedX”).

### WhatsApp (Meta) fora

Sinal: Integrações: WhatsApp vermelho; mensagens “falhou”.

- Ligar para os pacientes da fila de hoje e de amanhã.
- Quando voltar: reprocessar na fila de erros (S12); as mensagens recebidas chegam sozinhas.

### IA (Claude) fora

Sinal: Conversas sem rascunho e sem classificação.

- Responder normalmente digitando; a fila continua por ordem de chegada.
- Nada mais muda: lembretes, sinal e agenda não dependem da IA.

### Mercado Pago fora

Sinal: Pré-reserva dá erro ao gerar o Pix.

- Pré-reservar no MedX e mandar a chave Pix da clínica na conversa; dar baixa do sinal no MedX à mão.
- Quando voltar: conferir na conciliação (Financeiro).

## Ensaio cronometrado (17/12)

Marcar o tempo de cada passo na tela Roteiro → Ensaio. O resultado fica na auditoria.

1. Equipe avisada no grupo
2. Travas de envio ligadas (WA_ENVIO, MP_COBRANCA, MEDX_ESCRITA = desligado)
3. Recepção atendendo pelo MedX e pelo número reserva
4. 1º agendamento feito direto no MedX
5. 1º Pix cobrado pelo app do Mercado Pago
6. Lista de amanhã confirmada por telefone
7. Painel de volta: fila de erros conferida e reprocessada
