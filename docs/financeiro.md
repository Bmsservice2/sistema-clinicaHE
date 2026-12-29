# Financeiro (T8 · C1–C5) — como ligar

## O que roda

| Entrega | Como funciona | Depende de |
|---|---|---|
| C1 · contas do e-mail | A cada 30 min (7h–20h) o worker lê a caixa da regra **`financeiro.email_caixa`** (tela Regras; em teste `suporte02@bmsservice.com.br`). O provedor sai do endereço: Microsoft 365/Outlook (Graph) ou Gmail. Só os e-mails com uma palavra de **`financeiro.email_palavras`** no assunto ou no início do texto são lidos — os outros (ex.: chamados de suporte) nem são gravados nem vão para a IA. A IA (Claude Haiku 5.5) extrai fornecedor, valor, vencimento, linha digitável, Pix, **tipo (boleto, nota fiscal, fatura, comprovante), nº da nota e parcela ("1/3")** e sugere clínica × sócia, inclusive de PDF anexo. **Comprovante** de pagamento não vira conta. **Duplicada** (29/12; `acharDuplicada`, critério em `leituraDetalhe.duplicadaCriterio`): `linha` (linha digitável idêntica); `numero_valor` (nº da nota normalizado — só letras/dígitos, sem "NF" e sem zeros à esquerda — e parcela iguais, com o mesmo valor, ou sem valor o mesmo vencimento, de fornecedor parecido; nome diferente só se valor e vencimento também batem); `valor_vencimento` (fornecedor parecido, mesmo valor e vencimento, salvo números ou linhas diferentes dos dois lados — ex.: as faturas de cada instalação da Light); `nota_fiscal` (nota sem linha, Pix e vencimento do mesmo fornecedor e valor de uma conta com boleto; se o boleto chega depois, a nota a pagar vira a duplicada). Fornecedor parecido = palavras significativas contidas uma na outra (palavras de ramo como "Provedor", "Aluguel", "Distribuidora" não contam; o nome entre parênteses também vale). Duplicada não entra nos totais, não é aprovada nem paga; "Não é duplicada" (`POST /contas/:id/nao-duplicada`) devolve para a pagar e grava o par para não casar de novo; editar não tira a marca; cancelar a original devolve a cópia mais antiga para a pagar/revisar. `POST /api/financeiro/reconferir-duplicadas` (só admin; `?simular=1` só mostra) reaplica a regra às contas em aberto, sem apagar nem mexer em pagas/aprovadas. **Clínica × sócia**: vale o que a equipe decidiu na última conta do mesmo fornecedor; a sugestão da IA só vale para fornecedor novo. Sem a IA (ou com o limite diário atingido) o painel lê do texto a linha digitável, o Pix, valor, vencimento, NF e parcela. O servidor confere a linha digitável (dígitos, valor e vencimento): bate tudo = "conferida"; qualquer diferença = "revisar". Todo e-mail lido aparece em **Financeiro › Caixa de cobranças**. | Microsoft 365 ou Gmail; Claude opcional |
| C1 · sem e-mail | "Enviar boleto (PDF ou foto)" ou "+ Conta" na tela. Colar a linha digitável preenche valor e vencimento. | — |
| C2 · fila e calendário | Contas abertas por vencimento, separadas clínica × sócia; próximos 30 dias; contas vencendo aparecem no Início de quem cuida do financeiro. | — |
| C3 · conciliação | Relatório de liberações do Mercado Pago (CSV): importado 3× ao dia pela API ou enviado à mão. Pix com a referência de uma cobrança do painel = sinal conciliado; cartão = Point; saída com o mesmo valor de uma conta aberta (vencimento −5/+10 dias) = conta paga; tarifa e saque são ignorados; o resto vira divergência. | Token do Mercado Pago (conta PJ) |
| C4 · lançamento no MedX | Conta da clínica paga → `criar_lancamento` no MedX com a data de pagamento (prévia → execução). Contas da sócia não entram no MedX. Respeita `MEDX_ESCRITA`. | Token do MedX, `MEDX_ESCRITA=liberado`, regras `financeiro.medx_subgrupo_id` e `financeiro.medx_conta_id` |
| C5 · aprovação e Pix a fornecedor | A direção aprova; depois, com a chave Pix do fornecedor (sugerida pela última conta do mesmo fornecedor), "Pagar via Pix" envia pela API Payouts do Mercado Pago (`POST /v1/payouts`, idempotente, limite da regra `financeiro.payout_limite`). A cada 10 min, e quando chega o aviso em `/webhooks/mercadopago/payouts`, o painel consulta `GET /v1/payouts/{id}`: pago → conta paga → lançamento no MedX (C4); falhou → aviso na conta para tentar de novo. A saída do relatório concilia com a conta paga por Pix. Boleto continua no app (a API só faz Pix e transferência). | Conta PJ com Payouts habilitado e `MP_PAYOUT` |

## Gestão (12/12): categorias, contas fixas, previsão de caixa, fechamento e resumo

| Função | Como funciona | Onde |
|---|---|---|
| Categorias | Toda conta tem categoria (pessoal, aluguel, consumo, insumos, marketing, impostos, serviços, manutenção, sistemas, tarifas, outros). Vem da última escolhida para o mesmo fornecedor; senão das palavras do fornecedor/descrição; senão "outros". Corrigível a qualquer momento, inclusive em conta paga. | Financeiro › Relatórios (e em cada conta) |
| Lançamento no MedX (C4) | Conta corrente (de onde sai o dinheiro) e subgrupo do plano de contas por categoria, escolhidos nas listas lidas da API do MedX (`/financas/contas-correntes`, `/financas/subgrupos`). A sugestão sai das despesas pagas no próprio MedX nos últimos 90 dias. Regras `financeiro.medx_conta_id`, `financeiro.medx_subgrupo_id` (padrão) e `financeiro.categorias_medx`. | Financeiro › Ajustes |
| Contas fixas | Aluguel, energia, internet, salários, contador… entram sozinhas em Contas a pagar `financeiro.fixas_antecedencia_dias` (10) dias antes do vencimento (rotina às 6h20 e ao salvar). Dia 31 vira o último dia do mês. Valor variável entra estimado para revisar; o boleto do mês (e-mail ou arquivo) do mesmo fornecedor completa essa conta em vez de criar outra. | Financeiro › Ajustes |
| Previsão de caixa | 60 dias, dia a dia (tabela por semana), só centro clínica. Entradas: a receber em aberto no MedX (`/financas/resumo` agrupado por dia — parcelas de protocolos e faturas) e consultas já agendadas pelo valor da consulta/retorno menos o sinal pago (sem sessões de aplicação). Saídas: contas a pagar abertas (vencidas contam hoje) e contas fixas dos meses ainda não gerados. Parte do saldo em conta informado (`financeiro.saldo_atual`). O a receber vencido e o a pagar lançado direto no MedX aparecem como informação, sem somar. | Financeiro › Caixa |
| Fechamento do mês | ZIP com `contas-pagas-AAAA-MM.xlsx` (Contas pagas, Resumo por categoria, Em aberto no mês), `documentos/` (boleto/nota) e `comprovantes/` (anexados na conta com "Anexar comprovante"). | Financeiro › Relatórios |
| Resumo da direção | E-mail com vencidas, vencendo (7 dias; 14 no semanal), a revisar (a pagar com leitura "revisar") separado de esperando aprovação (a pagar já conferidas; duplicadas nunca entram), pagas sem MedX e a previsão de 30 dias. `financeiro.resumo_frequencia` (diario = dias úteis 7h10; semanal = segunda) e `financeiro.resumo_destinatarios` (vazio = direção e admin). Sai pela própria caixa da regra `financeiro.email_caixa`, no provedor dela: no **Gmail**, o refresh token precisa dos escopos `gmail.readonly` **e** `gmail.send`; no **Microsoft 365**, o app precisa da permissão de aplicativo **Mail.Send** (consentida). Sem a permissão de envio, a prévia mostra o conteúdo. | Financeiro › Relatórios |

## Visão geral e A receber (14/12)

A tela abre em abas: **Visão geral** · Contas a pagar · **A receber** · Caixa · Relatórios · Ajustes, com o filtro Clínica / Sócia / Tudo no topo (vale para todas). Os botões de importar, enviar boleto e “+ Conta” aparecem só em Contas a pagar.

| Parte | De onde vem |
|---|---|
| Blocos do mês (entradas, saídas, resultado, margem, saldo em 30 dias) | Mês até hoje × o mesmo período do mês passado, com ▲/▼ (verde = melhorou). Entradas = recebido no MedX (`/financas/lancamentos` tipo receber, status pago, pela data do pagamento; valor = valorPago ou, se vier zerado, valorOriginal). Se o recebido baixado no MedX for menos de 20% do faturado no mesmo período (ou zero), as entradas usam as faturas (`/financas/faturas`, janelas de 89 dias, sem as canceladas) pela data da fatura — o painel mostra “entradas (faturado)” e um aviso; o ranking do A receber passa a ser por valor faturado. Saídas = pago no MedX (tipo pagar) + contas pagas no painel ainda não lançadas no MedX (as da sócia sempre). |
| Entradas × saídas, mês a mês | 11 meses fechados + o atual (parcial, mais claro), barras + linha do resultado, com “Ver em tabela”. |
| Caixa nos próximos 60 dias | A mesma previsão da aba Caixa, em curva; a faixa vermelha é o saldo abaixo de zero. |
| Para onde foi o dinheiro | Categoria do mês (pago + a vencer) × a média dos 3 meses anteriores; “acima do normal” quando passa de 1,2× e de R$ 200. Despesas do MedX entram pela categoria do de-para (`financeiro.categorias_medx`) ou pelo nome do subgrupo. |
| De onde veio | Recebido nos 3 meses anteriores + o atual por tipo de receita e por conta corrente (o MedX não informa a forma de pagamento); por profissional (faturas dos últimos 90 dias) e por procedimento (itens de até 150 faturas dos últimos 30 dias). |
| Saúde financeira | Base: média dos 3 meses completos. Ponto de equilíbrio = custo fixo ÷ (1 − custo variável ÷ receita), com custo variável = insumos + impostos + tarifas; custo fixo ÷ receita; insumos ÷ receita; ticket médio por paciente; pacientes que pagaram no mês. Cada número abre “como foi calculado”. Não aparece no filtro Sócia. |
| A receber | Parcelas em aberto do MedX (vencimento de 12 meses atrás a 30 dias à frente): total vencido em faixas (1–30, 31–60, 61–90, 90+ dias), quem deve e os 30 pacientes que mais pagaram nos últimos 12 meses. |
| Conferência com o MedX (29/12) | A cada leitura da foto, `conferirComMedx` pede ao MedX os totais prontos (`/financas/resumo`, natureza receber, situação aberto, janelas de 89 dias) e compara com o painel: total vencido, quantidade de parcelas vencidas, a vencer em 30 dias e quantidade. Até R$ 1,00 conta como igual. Guardado em `sincronizacoes` `financeiro.conferencia_medx`; `GET /api/financeiro/conferencia-medx` e no rodapé do A receber e da Visão geral. Pacientes devedores e faturado do mês não têm total independente no MedX. |

**Leitura do MedX:** a rotina `financeiro.visao` lê tudo a cada 3 horas (6h25–21h25) e no início do worker, e guarda em `sincronizacoes` (`financeiro.visao`). Leva cerca de 1 minuto por causa do limite de 50 chamadas/min do MedX. O botão **Atualizar agora** pede uma leitura na hora. Rotas: `GET /api/financeiro/visao?centro=clinica|socia|tudo`, `GET /api/financeiro/a-receber`, `POST /api/financeiro/visao/atualizar`.

## Pix a fornecedor (C5) · `MP_PAYOUT`

- `desligado` (padrão): o botão não aparece; pagar pelo app do Mercado Pago.
- `somente_teste`: envia com `X-enforce-signature: false` e `X-test-token: true` (ambiente de teste do Mercado Pago, nenhum dinheiro sai). Testado de ponta a ponta com um Mercado Pago simulado em 09/12.
- `liberado`: **bloqueado até a habilitação**. Em produção o Mercado Pago exige o cabeçalho `X-signature` (corpo assinado com o par de chaves entregue na habilitação dos Payouts); a documentação pública não descreve o algoritmo. Com a especificação em mãos, falta só implementar a função `assinar` no conector (`criarPayout`) e tirar o bloqueio em `pagarViaPix`.
- Pré-requisitos: conta PJ com Payouts habilitado e saldo na conta. Referência: [Payouts · Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/payouts/overview).

## Caixa de cobranças no Microsoft 365 / Outlook (teste: suporte02@bmsservice.com.br)

O painel só **lê** (permissão `Mail.Read`) e só os e-mails que parecem cobrança. Quem faz é o administrador do Microsoft 365 da BMS (ou da clínica):

1. [Entra ID](https://entra.microsoft.com) › **Registros de aplicativo** › Novo registro: "Painel Clínica HE – cobranças", conta deste diretório. Anote o **ID do diretório (tenant)** e o **ID do aplicativo (client)**.
2. **Permissões de API** › Microsoft Graph › **Permissões de aplicativo** › `Mail.Read` e `Mail.Send` (para o resumo da direção) › **Conceder consentimento do administrador**.
3. **Certificados e segredos** › Novo segredo do cliente (validade de 12 ou 24 meses; anotar quando vence). Copie o **valor** na hora.
4. **Restringir o app à caixa de cobranças** (recomendado — sem isso o app pode ler qualquer caixa do domínio). No PowerShell do Exchange Online:
   ```powershell
   New-DistributionGroup -Name "Painel-Cobrancas" -Type Security -Members suporte02@bmsservice.com.br
   New-ApplicationAccessPolicy -AppId <client-id> -PolicyScopeGroupId Painel-Cobrancas -AccessRight RestrictAccess -Description "Painel Clínica HE só lê a caixa de cobranças"
   Test-ApplicationAccessPolicy -Identity suporte02@bmsservice.com.br -AppId <client-id>
   ```
   Para trocar a caixa depois (ex.: o e-mail da clínica), inclua a nova caixa no grupo e mude a regra.
5. No Coolify (web e worker): `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`. Redeploy.
6. No painel: **Regras › Financeiro: e-mail da caixa de cobranças** = `suporte02@bmsservice.com.br` (já é o padrão). Integrações › "Gmail · cobranças"/e-mail fica verde; Financeiro › "Ler e-mail agora".

Para testar: mande para a suporte02 um e-mail com "boleto" ou "fatura" no assunto e o PDF de um boleto anexo.

## Gmail da caixa de cobranças (D7)

Funciona com Google Workspace ou @gmail.com. O painel **lê** só os e-mails da busca (escopo `gmail.readonly`) e **envia** o resumo da direção pela mesma conta (escopo `gmail.send`). Nada é apagado nem marcado na caixa.

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto, ative a **Gmail API** e crie uma credencial **OAuth client ID** do tipo *Web application* com o redirecionamento `https://developers.google.com/oauthplayground`.
2. Na tela de consentimento OAuth, deixe o app como **interno** (Workspace) ou adicione a caixa de cobranças como usuária de teste (@gmail.com) e publique quando for para produção.
3. No [OAuth Playground](https://developers.google.com/oauthplayground): engrenagem › *Use your own OAuth credentials* (cole client ID e secret) › escopos `https://www.googleapis.com/auth/gmail.readonly` e `https://www.googleapis.com/auth/gmail.send` (cole os dois, separados por espaço) › *Authorize APIs* entrando **com a conta da caixa de cobranças** › *Exchange authorization code for tokens* › copie o **refresh token**.
4. No Coolify: `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`. Reinicie. O status aparece em Integrações e LGPD (Gmail · cobranças).
5. Na tela Regras: `financeiro.email_caixa` = o mesmo endereço que autorizou (o painel confere); palavras e dias em `financeiro.email_palavras` e `financeiro.email_dias`.

## Mercado Pago

- `MP_ACCESS_TOKEN` da conta PJ. A conciliação usa o relatório de liberações (`/v1/account/release_report`): o worker pede o relatório dos últimos 3 dias e importa os arquivos prontos às 7h, 13h e 19h.
- Para o Pix do sinal conciliar sozinho, a order é criada com `external_reference` = id da cobrança do painel (já é assim).
- Sem token: baixe o relatório de liberações no site do Mercado Pago (CSV) e use "Importar relatório do Mercado Pago".
