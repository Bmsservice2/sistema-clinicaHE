# Financeiro (T8 · C1–C5) — como ligar

## O que roda

| Entrega | Como funciona | Depende de |
|---|---|---|
| C1 · contas do e-mail | A cada 30 min (7h–20h) o worker busca na caixa de cobranças os e-mails da regra `financeiro.email_busca`. Todo e-mail lido aparece em **Financeiro › Caixa de cobranças** (virou conta · não é cobrança · erro · ignorado), com "Virar conta" e "Ignorar". Com a Claude API, a IA extrai fornecedor, valor, vencimento, linha digitável e Pix (inclusive de PDF anexo); **sem a IA** (ou com o limite diário atingido) o painel lê do texto do e-mail a linha digitável, o Pix copia e cola, o valor e o vencimento escritos, e o fornecedor pelo remetente. Nos dois casos o servidor confere a linha digitável (dígitos, valor e vencimento): bate tudo = "conferida"; qualquer diferença = "revisar". | Gmail (D7); Claude opcional |
| C1 · sem e-mail | "Enviar boleto (PDF ou foto)" ou "+ Conta" na tela. Colar a linha digitável preenche valor e vencimento. | — |
| C2 · fila e calendário | Contas abertas por vencimento, separadas clínica × sócia; próximos 30 dias; contas vencendo aparecem no Início de quem cuida do financeiro. | — |
| C3 · conciliação | Relatório de liberações do Mercado Pago (CSV): importado 3× ao dia pela API ou enviado à mão. Pix com a referência de uma cobrança do painel = sinal conciliado; cartão = Point; saída com o mesmo valor de uma conta aberta (vencimento −5/+10 dias) = conta paga; tarifa e saque são ignorados; o resto vira divergência. | Token do Mercado Pago (conta PJ) |
| C4 · lançamento no MedX | Conta da clínica paga → `criar_lancamento` no MedX com a data de pagamento (prévia → execução). Contas da sócia não entram no MedX. Respeita `MEDX_ESCRITA`. | Token do MedX, `MEDX_ESCRITA=liberado`, regras `financeiro.medx_subgrupo_id` e `financeiro.medx_conta_id` |
| C5 · aprovação e Pix a fornecedor | A direção aprova; depois, com a chave Pix do fornecedor (sugerida pela última conta do mesmo fornecedor), "Pagar via Pix" envia pela API Payouts do Mercado Pago (`POST /v1/payouts`, idempotente, limite da regra `financeiro.payout_limite`). A cada 10 min, e quando chega o aviso em `/webhooks/mercadopago/payouts`, o painel consulta `GET /v1/payouts/{id}`: pago → conta paga → lançamento no MedX (C4); falhou → aviso na conta para tentar de novo. A saída do relatório concilia com a conta paga por Pix. Boleto continua no app (a API só faz Pix e transferência). | Conta PJ com Payouts habilitado e `MP_PAYOUT` |

## Pix a fornecedor (C5) · `MP_PAYOUT`

- `desligado` (padrão): o botão não aparece; pagar pelo app do Mercado Pago.
- `somente_teste`: envia com `X-enforce-signature: false` e `X-test-token: true` (ambiente de teste do Mercado Pago, nenhum dinheiro sai). Testado de ponta a ponta com um Mercado Pago simulado em 09/12.
- `liberado`: **bloqueado até a habilitação**. Em produção o Mercado Pago exige o cabeçalho `X-signature` (corpo assinado com o par de chaves entregue na habilitação dos Payouts); a documentação pública não descreve o algoritmo. Com a especificação em mãos, falta só implementar a função `assinar` no conector (`criarPayout`) e tirar o bloqueio em `pagarViaPix`.
- Pré-requisitos: conta PJ com Payouts habilitado e saldo na conta. Referência: [Payouts · Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/payouts/overview).

## Gmail da caixa de cobranças (D7)

Funciona com Google Workspace ou @gmail.com. O painel só **lê** (escopo `gmail.readonly`) e só os e-mails da busca.

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto, ative a **Gmail API** e crie uma credencial **OAuth client ID** do tipo *Web application* com o redirecionamento `https://developers.google.com/oauthplayground`.
2. Na tela de consentimento OAuth, deixe o app como **interno** (Workspace) ou adicione a caixa de cobranças como usuária de teste (@gmail.com) e publique quando for para produção.
3. No [OAuth Playground](https://developers.google.com/oauthplayground): engrenagem › *Use your own OAuth credentials* (cole client ID e secret) › escopo `https://www.googleapis.com/auth/gmail.readonly` › *Authorize APIs* entrando **com a conta da caixa de cobranças** › *Exchange authorization code for tokens* › copie o **refresh token**.
4. No Coolify: `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`. Reinicie. O status aparece em Integrações e LGPD (Gmail · cobranças).
5. Ajuste a regra `financeiro.email_busca` se precisar (ex.: `from:(light.com.br OR distribuidora.com) newer_than:45d`).

## Mercado Pago

- `MP_ACCESS_TOKEN` da conta PJ. A conciliação usa o relatório de liberações (`/v1/account/release_report`): o worker pede o relatório dos últimos 3 dias e importa os arquivos prontos às 7h, 13h e 19h.
- Para o Pix do sinal conciliar sozinho, a order é criada com `external_reference` = id da cobrança do painel (já é assim).
- Sem token: baixe o relatório de liberações no site do Mercado Pago (CSV) e use "Importar relatório do Mercado Pago".
