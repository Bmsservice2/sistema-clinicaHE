# Validação com a equipe (semana 2 · 15/12) e homologação (15–16/12)

Roteiro para mostrar cada tela com os dados de demonstração e o que cada pessoa precisa aprovar. Antes de começar:

```bash
DEMO_PERMITIDO=1 npm run demo -- carregar   # ou, sem terminal: Integrações › Dados de demonstração › Carregar (admin)
```

Cada pessoa entra com o próprio usuário (senha + 2FA). Nada sai para paciente: as travas de envio ficam em "desligado" ou "somente teste" (tela Integrações).

## Roteiro de demonstração (≈ 60 min)

| # | Tela | O que mostrar (com a demonstração) | Tempo |
|---|---|---|---|
| 1 | Início | Fila do dia por prazo: conversas atrasadas, sinal vencendo, lote de lembretes, exceção. Agenda de hoje. | 5 min |
| 2 | Conversas | Mariana (anúncio): rascunho pronto → ajustar → enviar. Rafael (objeção, fila comercial). Pergunta clínica cai na fila do Dr. João. Ficha: origem, consultas, sinal, lista de espera, remarcar. | 10 min |
| 3 | Agenda e sinal | Quadro do sinal (aguardando, pago, confirmado, expirado). Nova pré-reserva: horário livre → Pix na conversa. Primeiros contatos por origem. | 5 min |
| 4 | Confirmações | Lote de lembretes do dia (com e sem Pix), tirar/incluir, aprovar. Vagas: horário desmarcado → oferecer à lista de espera. Retornos. Faltas evitadas. | 8 min |
| 5 | Objeções · Reabordagem | Objeção aguardando o Dr. João. Cadência de reabordagem e aba Pós-venda (indicado × fechado). Modelos de mensagem em rascunho. | 6 min |
| 6 | Reativação | Base sem retorno, lote do dia, limite da Meta, base legal. | 4 min |
| 7 | Aplicações | Hoje (tablet): sessão k de N. Tratamentos: programar sessões, atrasados, sem baixa. Baixa por dose. Protocolos e tipos da agenda. | 7 min |
| 8 | Estoque e compras | Zerados, abaixo do mínimo, consumo/dia, lotes vencidos. Pedido sugerido → aprovação → texto ao fornecedor → recebimento. | 6 min |
| 9 | Financeiro | Contas (clínica × sócia), aprovação, Pix a fornecedor (modo teste), conciliação, divergência. | 5 min |
| 10 | Direção · Integrações | Painel da direção por etapa (abrir "como foi calculado"). Integrações: travas, leituras, backup, LGPD. | 4 min |

## O que cada pessoa aprova

### Dr. João
- [ ] Voz da clínica (Regras → `voz.dr_joao`) — texto que a IA usa nos rascunhos.
- [ ] Valor da consulta e do retorno (Regras).
- [ ] Respostas do banco de objeções (Objeções → aprovar/ajustar).
- [ ] Os 9 modelos de mensagem em rascunho (Reabordagem → Modelos): aprovar ou ajustar o texto.
- [ ] Protocolos: nº de sessões, intervalo, duração e tipos da agenda (Aplicações → Protocolos); dose de cada protocolo.
- [ ] Intervalo de retorno do paciente em acompanhamento (Regras `retorno.ciclo_dias`).
- [ ] Campos da ficha que a IA pode ver (Regras `ia.ficha.campos`).

### Dra. Renata
- [ ] Regra do sinal (% , validade do Pix, antecedência do lembrete, lista de espera).
- [ ] Decisão D8: a baixa da sessão no MedX já tira os insumos? (Regras `estoque.baixa_pelo_painel`).
- [ ] Itens acompanhados, mínimos, custos, itens controlados (Estoque).
- [ ] Fornecedores e prazos (Estoque → Fornecedores).
- [ ] Contas da clínica × da sócia; subgrupo e conta corrente do MedX (Regras `financeiro.*`).
- [ ] Limite do Pix a fornecedor (Regras `financeiro.payout_limite`).

### Michele e Thaís (recepção)
- [ ] Roteiro da recepção (menu do usuário → Roteiro): horários e passos.
- [ ] Lote de lembretes: antecedência e texto.
- [ ] Parar de usar o botão "Confirmação" do MedX a partir da operação.
- [ ] Registrar o orçamento do protocolo no MedX na saída da consulta (pós-venda).

### Enfermagem
- [ ] Fila de hoje no tablet e a baixa no Controle de Sessões do MedX.
- [ ] Baixa por dose (conforme a D8).

### BMS
- [ ] Credenciais: token novo do MedX, número de teste da Meta, chave da Claude, Mercado Pago (teste), e-mail de cobranças.
- [ ] Bucket do backup + `BACKUP_S3_*`; restauração de teste.
- [ ] `npm run demo -- limpar` antes de ligar o MedX real.

## Homologação com dados reais (15–16/12)

1. Limpar a demonstração; colocar o token do MedX; `MEDX_ESCRITA=somente_teste` com o paciente de teste em `MEDX_PACIENTES_TESTE`.
2. Integrações → "Carregar contatos do MedX agora"; conferir agenda, estoque e tratamentos lidos.
3. 1ª gravação no paciente de teste: pré-reserva, confirmação, remarcação, sessão programada.
4. Pessoas-chave usam o painel no dia a dia, sem envio a paciente (`WA_ENVIO=somente_teste`).
5. Anotar o que travou no Roteiro → Ensaio (fase de segurança, 17/12).
