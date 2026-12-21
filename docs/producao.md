# Congelamento e virada para a produção (21 e 22/12)

## Congelamento (a partir de 19/12)

- Só entram correções. Nada de tela ou regra nova até 08/01 (fim da operação assistida).
- Cada correção passa pelo CI (tipos, testes, build, auditoria) antes do deploy.
- Na véspera, marque a versão que vai para a produção:
  ```bash
  git tag -a v1.0.0 -m "Fundação em produção (22/12)"
  ```
  ```bash
  git push origin v1.0.0
  ```
  No Coolify, os recursos de produção (web e worker) apontam para essa versão. Uma correção vira `v1.0.1`, e assim por diante.

## Conferência antes da virada

Em **Integrações → Prontidão para a produção** (ou `npm run producao:conferir` no terminal do container web). A virada só acontece com **zero itens "falta"**. Os avisos são de etapas seguintes (Mercado Pago em 19/01, Gmail de cobranças). A lista marcável está em `conferencia-22-12.md`.

## Variáveis no Coolify (web e worker)

| Variável | Homologação | Produção em 22/12 | Muda em |
|---|---|---|---|
| `APP_ROLE` | `all` | `web` e `worker` (dois recursos) | — |
| `PUBLIC_URL` | simulador2 | domínio definitivo (https) | — |
| `APP_SECRET` | de teste | **novo**, gerado só para a produção; nunca mais muda | — |
| `MEDX_INTEGRATION_TOKEN` | token de teste | token do usuário "Integração Painel" | — |
| `MEDX_ESCRITA` | `desligado` | `somente_teste` | `liberado` em 19/01 (etapa 2) |
| `WA_PHONE_NUMBER_ID`, `WA_ACCESS_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN` | número de teste | número real verificado | — |
| `WA_ENVIO` | `desligado` | `liberado` | — |
| `ANTHROPIC_API_KEY` | — | chave do workspace de produção | — |
| `MP_COBRANCA` | `desligado` | `desligado` | `liberado` em 19/01 (etapa 2, conta PJ) |
| `MP_PAYOUT` | `desligado` | `desligado` | depende da assinatura do Mercado Pago |
| `BACKUP_S3_*` | — | bucket de produção (chave só leitura) | — |

### WhatsApp: número da recepção também no celular (coexistência)

O número (21) 98460-6091 é o da recepção e está no app do celular. Se a direção escolher mantê-lo no
**WhatsApp Business** do celular e ligá-lo também ao painel (coexistência da Meta):

- O app do celular precisa ser o **WhatsApp Business** (o comum pode ser migrado mantendo as conversas).
- No app da Meta (developers.facebook.com › WhatsApp › Configuração), webhook em
  `https://<domínio do painel>/webhooks/meta` com o `WA_VERIFY_TOKEN`, assinando os campos **`messages`** e
  **`smb_message_echoes`**. Sem o segundo, as respostas dadas pelo celular não aparecem no painel.
- O painel grava cada resposta do celular na conversa como saída "celular da clínica", zera as não lidas e
  descarta o rascunho da IA que ficou sem sentido. Teste: etapa "WhatsApp" do `funcional-local.mjs`.
- O histórico antigo do celular não é importado pelo painel; as conversas começam a aparecer a partir da ligação.
- Antes de qualquer mudança no número, confirmar com a direção. Nunca apagar a conta do WhatsApp do celular
  sem essa decisão.

## Sequência do dia 22/12

1. **7h00** · BMS: backup manual do Postgres no Coolify e `npm run producao:conferir` sem "falta".
2. **7h15** · BMS: `WA_ENVIO=liberado` e redeploy (web e worker). Integrações tudo verde.
3. **7h30** · Recepção: o lote de lembretes é montado; revisar e aprovar o primeiro com a BMS junto.
4. **8h00** · Recepção atende pelo painel. BMS acompanha a fila de erros e a auditoria a cada hora.
5. **17h00** · Reunião de 15 min: o que travou, o que corrigir (vira `v1.0.x`).

## Como voltar atrás

- **Parar tudo o que sai, na hora:** `WA_ENVIO=desligado` (e `MEDX_ESCRITA=desligado`) + redeploy. O painel continua de pé para consulta; a recepção segue o Roteiro → Volta ao manual.
- **Versão com problema:** no Coolify, apontar para a tag anterior e redeploy. As migrações do banco só acrescentam colunas e tabelas, então a versão anterior roda no mesmo banco.
- **Banco com problema:** restaurar o backup das 7h00 (passo a passo em `seguranca.md`).
