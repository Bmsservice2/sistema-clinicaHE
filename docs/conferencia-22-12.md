# Lista de conferência da virada (22/12)

Marque cada item. A virada só acontece com tudo da parte **A** e **B** feito e com **zero itens "falta"** em
Integrações → Prontidão para a produção. O roteiro de horários e como voltar atrás estão em `producao.md`.

Situação em 17/12 (prontidão em produção): 11 itens "falta" e 7 avisos, todos listados abaixo.

## A. Até 19/12 (sexta): o que depende da clínica e da BMS

### Credenciais no Coolify (nunca por chat nem no repositório)
- [ ] WhatsApp · número real verificado: `WA_PHONE_NUMBER_ID` e `WA_ACCESS_TOKEN` (prontidão: "falta")
- [ ] WhatsApp · webhook: `WA_APP_SECRET` e `WA_VERIFY_TOKEN`, e o endereço do webhook cadastrado na Meta (prontidão: "falta"; sem isso as mensagens dos pacientes não entram)
- [ ] Backup diário no bucket: `BACKUP_S3_*` (prontidão: "falta")
- [ ] Claude API: `ANTHROPIC_API_KEY` do workspace de produção, com crédito; conferir `CLAUDE_MODELO_CLASSIFICACAO`
- [ ] `APP_SECRET` novo, gerado só para a produção (nunca mais muda)
- [ ] `MEDX_INTEGRATION_TOKEN` do usuário "Integração Painel"
- [ ] `PUBLIC_URL` com o domínio definitivo (https)

### Aprovações e conteúdo
- [ ] Voz do Dr. João aprovada: Regras → `voz.dr_joao` (prontidão: "falta", ainda o texto provisório)
- [ ] Valor da consulta confirmado: Regras (prontidão: "falta", ainda R$ 1.200 do levantamento)
- [ ] Modelo de lembrete aprovado na Meta e pelo Dr. João (prontidão: "falta", 0 prontos)
- [ ] Modelos de reabordagem aprovados na Meta (prontidão: "falta", 0 prontos)
- [ ] Campos da ficha da IA confirmados (prontidão: aviso, ainda o padrão)

### Acessos
- [ ] Usuário da recepção criado (prontidão: "falta"; falta o nome e o e-mail)
- [ ] Usuário da enfermagem criado (prontidão: aviso; opcional)
- [ ] Cada pessoa sabe a própria senha inicial (vista em Usuários e perfis, entregue pessoalmente)

## B. 21/12 (segunda): véspera, BMS

- [ ] Ligar a verificação em duas etapas no código (`DOIS_FATORES_LIGADO = true` em `src/server/auth/sessoes.ts`), passar os testes e publicar (prontidão: "falta")
- [ ] Marcar a versão: `git tag -a v1.0.0` e `git push origin v1.0.0`; web e worker do Coolify apontando para ela
- [ ] Produção com `APP_ROLE=web` e `APP_ROLE=worker` (dois recursos)
- [ ] `MEDX_ESCRITA=somente_teste` (não `liberado`: isso só em 19/01)
- [ ] `MP_COBRANCA=desligado` e `MP_PAYOUT=desligado`
- [ ] `WA_ENVIO` continua `desligado` até a manhã do dia 22
- [ ] Bateria da skill `testar-painel` em produção (só leitura) sem falha

## C. 22/12 (terça): o dia

### 7h00 · BMS, antes de abrir
- [ ] Backup manual do Postgres no Coolify
- [ ] Remover os dados de demonstração: Integrações → Dados de demonstração → Remover (10 pacientes e 11 contas; prontidão: "falta"). Só com o ok do responsável
- [ ] `npm run producao:conferir` (ou a tela de Prontidão) com **zero "falta"**
- [ ] Integrações: MedX, WhatsApp, Claude e backup verdes; fila de Exceções vazia

### 7h15 · BMS, liberar o envio
- [ ] `WA_ENVIO=liberado` e redeploy do web e do worker
- [ ] Mandar uma mensagem de teste para um número da BMS e conferir que ela entra e sai pelo painel

### 7h30 · Recepção com a BMS
- [ ] Recepção entra pela primeira vez: troca a senha e ativa a verificação em duas etapas
- [ ] Direção e administradores ativam a verificação em duas etapas no próximo acesso (prontidão: "4 de 4 ainda sem 2FA")
- [ ] Revisar e aprovar juntos o primeiro lote de lembretes (montado às 7h30)

### 8h00 em diante
- [ ] Recepção atende pelo painel
- [ ] A cada hora, BMS olha Exceções e Auditoria
- [ ] Primeira resposta da IA conferida numa conversa real (rascunho, ficha do paciente, custo na barra da IA)
- [ ] Primeira pré-reserva continua em teste: `MEDX_ESCRITA=somente_teste` e Mercado Pago desligado

### 17h00 · Fechamento
- [ ] Reunião de 15 minutos: o que travou e o que corrigir (cada correção vira `v1.0.x`)

## Se algo der errado
- Parar tudo o que sai na hora: `WA_ENVIO=desligado` (e `MEDX_ESCRITA=desligado`) e redeploy. O painel continua no ar para consulta; a recepção segue o Roteiro → Volta ao manual.
- Versão com problema: apontar o Coolify para a tag anterior e redeploy.
- Banco com problema: restaurar o backup das 7h00 (`seguranca.md`).

## Fica para depois da virada (não bloqueia o dia 22)
- Mercado Pago e lançamento no MedX (conta e subgrupo): etapa 2, 19/01
- `MEDX_ESCRITA=liberado`: 19/01
- Caixa de cobranças do financeiro (Gmail ou Microsoft 365) da clínica (hoje lê a caixa da BMS)
- Protocolos e doses com o Dr. João, fornecedores, custos e mínimos, os 3 saldos negativos no MedX
