# Claude API — instalação

O painel usa a Claude API em 5 pontos. Em todos, a IA só produz texto ou dados para alguém da equipe revisar; nada sai sozinho para paciente.

| Uso | Modelo | Quando roda | Custo típico |
|---|---|---|---|
| Classificar mensagem recebida (S2) | Haiku 5.5 | cada mensagem do WhatsApp | ~US$ 0,0002 |
| Rascunho de resposta na voz do Dr. João (S2) | Sonnet 5.5 | após a classificação, ou "outra versão" | ~US$ 0,005–0,01 (menos com cache) |
| Sugestão de resposta a objeção (S5) | Sonnet 5.5 | botão na tela Objeções | ~US$ 0,005 |
| Frase do lote de reativação (R2) | Sonnet 5.5 | ao montar o lote (50 contatos por chamada) | ~US$ 0,02 por chamada |
| Ler conta a pagar do e-mail/arquivo (C1) | Haiku 5.5 | a cada 30 min / upload | ~US$ 0,0005–0,002 |

Cada chamada fica em `ia_chamadas` (modelo, tokens, custo, campos da ficha enviados — nomes, não valores). Prontuário nunca vai para a IA (regra `ia.ficha.campos`).

## Travas de gasto

1. **No painel**: regra `ia.limite_diario_usd` (padrão US$ 5/dia). Atingiu, as chamadas param até o dia seguinte e o painel segue sem IA (a recepção digita). `0` = IA pausada.
2. **No Console da Anthropic**: limite mensal da organização (passo 4 abaixo). É a trava que vale mesmo se o painel errar a conta.

## Passo a passo (BMS)

1. **Conta**: entrar em <https://platform.claude.com> com o e-mail da BMS (ou da clínica, se ela for pagar direto) e criar a organização "Clínica HE".
2. **Workspace**: criar o workspace `painel-producao` (e, se quiser, `painel-homologacao`). Uma chave por workspace separa o gasto.
3. **Crédito** ⚠️ — *parar aqui e combinar com a direção*: forma de pagamento, valor inicial e quem paga (BMS repassa ou cartão da clínica). Sem crédito a chave existe, mas toda chamada volta com erro 400.
4. **Limite**: em *Limits*, definir o teto mensal da organização (sugestão para o 1º mês: US$ 30) e um e-mail de alerta.
5. **Chave**: em *API keys*, criar a chave no workspace `painel-producao`. Ela aparece uma vez; colar direto nas variáveis do Coolify — não mandar por WhatsApp/e-mail.
6. **Coolify**: em web **e** worker, `ANTHROPIC_API_KEY=<chave>` e redeploy. `CLAUDE_MODELO_CLASSIFICACAO` e `CLAUDE_MODELO_RASCUNHO` já vêm com o padrão.
7. **Teste** (terminal do container web):
   ```bash
   npm run ia:teste                # grátis: chave, modelos e custo estimado
   npm run ia:teste -- --chamar    # ≈ US$ 0,01: 1 classificação + 1 rascunho numa conversa fictícia
   ```
8. **Integrações**: o cartão "Claude" fica verde (confere a chave e os dois modelos sem gastar).

## Erros comuns

| Mensagem | Causa |
|---|---|
| 401 chave recusada | chave copiada pela metade ou com espaço |
| 400 pedido recusado | quase sempre falta de crédito |
| 404 modelo | `CLAUDE_MODELO_*` com nome errado |
| 429 | limite de uso por minuto da conta; o painel tenta de novo |
| "Limite diário da IA atingido" | regra `ia.limite_diario_usd` |
