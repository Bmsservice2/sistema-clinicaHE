# Treinamento por perfil (18 a 21/12)

Na **homologação**, com os dados de demonstração carregados (`DEMO_PERMITIDO=1 npm run demo -- carregar`) e as travas em "desligado": dá para clicar em tudo sem nada sair para paciente nem gravar no MedX. Cada pessoa entra com o próprio usuário (senha + 2FA no celular dela). O roteiro do dia a dia de cada perfil está no painel (menu do usuário → Roteiro) e em `roteiro-operacao.md`.

| Sessão | Quem | Duração | Quando |
|---|---|---|---|
| 1 · Recepção | Michele e Thaís | 90 min | 18/12 |
| 2 · Comercial | Thaís (e quem fizer reativação) | 45 min | 18/12 |
| 3 · Enfermagem | enfermeira responsável (tablet) | 45 min | 19/12 |
| 4 · Direção | Dr. João e Dra. Renata | 60 min | 19/12 |
| 5 · Repasse geral + volta ao manual | todos | 30 min | 21/12 |

Ao final de cada sessão, a pessoa faz sozinha os exercícios do seu perfil. Só marca ✔ o que fez sem ajuda.

## 1 · Recepção (Michele e Thaís)

- [ ] Entrar, ativar o 2FA no celular e trocar a senha temporária (passo a passo em `primeiro-acesso-recepcao.md`).
- [ ] Início: dizer qual item está mais atrasado e abrir direto nele.
- [ ] Conversas: abrir a conversa da Mariana (anúncio), ajustar o rascunho e enviar. Pedir "outra versão" com uma instrução.
- [ ] Conversas: identificar uma pergunta clínica e ver que ela foi para o Dr. João (a recepção não responde caso clínico).
- [ ] Ficha da conversa: conferir a origem do contato e colocar o paciente na lista de espera.
- [ ] Agenda e sinal: fazer uma pré-reserva com sinal num horário livre e achar o Pix gerado na conversa.
- [ ] Confirmações: revisar o lote de lembretes, tirar um paciente e aprovar.
- [ ] Confirmações → Vagas: oferecer um horário desmarcado a quem está na lista de espera.
- [ ] "Amanhã sem confirmação": imprimir a lista.
- [ ] Volta ao manual: dizer o que fazer se o WhatsApp do painel cair (Roteiro → Volta ao manual).

## 2 · Comercial

Primeiro acesso (senha, 2FA e as telas): passo a passo em `primeiro-acesso-comercial.md`.

- [ ] Conversas da fila comercial: responder uma objeção de preço usando o rascunho (que já cita a resposta aprovada).
- [ ] Reabordagem: aprovar, pular e adiar um envio do dia.
- [ ] Pós-venda: achar um orçamento que não fechou e marcar "não fechou" com o motivo.
- [ ] Reativação: revisar o lote do dia e ver o limite da Meta.
- [ ] Objeções: achar a resposta aprovada para uma objeção de preço. Objeção nova: avisar a direção (quem escreve e aprova as respostas é a direção).
- [ ] Paciente que quer marcar: passar para a recepção (quem marca na agenda e gera o Pix do sinal é a recepção).

## 3 · Enfermagem (tablet)

Primeiro acesso (senha, 2FA e as telas): passo a passo em `primeiro-acesso-enfermagem.md`.

- [ ] Aplicações → Hoje: dizer de cada paciente qual sessão é ("sessão k de N").
- [ ] Dar a baixa no Controle de Sessões do MedX (lote, validade, local, biometria) — no MedX, como hoje.
- [ ] Baixa por dose: confirmar os insumos de uma sessão.
- [ ] Tratamentos: programar as sessões que faltam de um paciente e ver os atrasados.
- [ ] Estoque: achar os zerados e os lotes vencidos.
- [ ] Pedidos de compra: gerar o pedido sugerido e mandar para aprovação; registrar uma entrega.

## 4 · Direção (Dr. João e Dra. Renata)

Primeiro acesso (senha, 2FA, as telas e o que deixar pronto antes de 22/12): passo a passo em `primeiro-acesso-direcao.md`.

- [ ] Dr. João: responder um caso da fila clínica; aprovar e ajustar uma resposta de objeção.
- [ ] Dr. João: ler e aprovar (ou ajustar) a **voz da clínica** e os **9 modelos de mensagem** (Reabordagem → Modelos).
- [ ] Dra. Renata: aprovar um pedido de compra (item controlado só com receita anexada).
- [ ] Dra. Renata: aprovar contas a pagar da semana; ver o calendário clínica × sócia e a caixa de cobranças.
- [ ] Painel da direção: abrir "como foi calculado" de um número.
- [ ] Regras: conferir valor da consulta, sinal, lembrete, retorno (valores padrão em `valores-padrao.md`).
- [ ] Usuários: criar um acesso e redefinir o 2FA de alguém que trocou de celular.

## 5 · Repasse geral (21/12)

- [ ] `npm run demo -- limpar` **antes** da sessão (a partir daqui, dados reais).
- [ ] Ensaio cronometrado da volta ao manual (Roteiro → Ensaio), resultado na auditoria.
- [ ] Quem chamar quando algo travar: BMS (contato e horário de plantão na operação assistida até 08/01).
