# Financeiro (T8 · C1–C5) — como ligar

## O que roda

| Entrega | Como funciona | Depende de |
|---|---|---|
| C1 · contas do e-mail | A cada 30 min (7h–20h) o worker busca na caixa de cobranças os e-mails da regra `financeiro.email_busca`, a IA extrai fornecedor, valor, vencimento, linha digitável e Pix, e o servidor confere a linha digitável (dígitos, valor e vencimento). Bate tudo = "conferida"; qualquer diferença = "revisar". | Gmail (D7) e Claude |
| C1 · sem e-mail | "Enviar boleto (PDF ou foto)" ou "+ Conta" na tela. Colar a linha digitável preenche valor e vencimento. | — |
| C2 · fila e calendário | Contas abertas por vencimento, separadas clínica × sócia; próximos 30 dias; contas vencendo aparecem no Início de quem cuida do financeiro. | — |
| C3 · conciliação | Relatório de liberações do Mercado Pago (CSV): importado 3× ao dia pela API ou enviado à mão. Pix com a referência de uma cobrança do painel = sinal conciliado; cartão = Point; saída com o mesmo valor de uma conta aberta (vencimento −5/+10 dias) = conta paga; tarifa e saque são ignorados; o resto vira divergência. | Token do Mercado Pago (conta PJ) |
| C4 · lançamento no MedX | Conta da clínica paga → `criar_lancamento` no MedX com a data de pagamento (prévia → execução). Contas da sócia não entram no MedX. Respeita `MEDX_ESCRITA`. | Token do MedX, `MEDX_ESCRITA=liberado`, regras `financeiro.medx_subgrupo_id` e `financeiro.medx_conta_id` |
| C5 · aprovação | A Dra. Renata (direção) aprova o pagamento; o pagamento é feito no app do Mercado Pago e a baixa vem pela conciliação. O Pix automático pela API Payouts liga quando a conta PJ for liberada para isso (item da lista de corte). | Conta PJ com Payouts |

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
