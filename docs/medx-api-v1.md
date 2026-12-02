# MedX · API de Integração v1 — notas do conector

Base: `https://integracao-app.medx.med.br/api/integration/v1`. Swagger em `/swagger/v1/swagger.json`.
Conferido pelo navegador em **30/11/2026**: 78 operações e 133 schemas (em 16/11 eram 65 e 109).

## O que mudou desde a referência de 16/11

| Novidade | Rotas | Impacto no cronograma |
|---|---|---|
| **Estoque: leitura e saída** | `GET /estoque/itens` (saldo, mínimo, `abaixoDoMinimo`, próximo vencimento), `GET /estoque/lotes` (FEFO), `POST /estoque/saidas/preview\|executar` | T7a fica mais simples (saldo e mínimo direto do estoque). **T7b pode dar baixa pela API**: a referência de 16/11 dizia que não havia escrita de estoque. Revisar o desenho do E4 e a decisão D8 com a Dra. Renata. |
| Insumos na fatura | `CriarItemFaturaRequest.insumos` (até 50 por item) e `sessoesRealizadas` na criação | Fatura com saída de estoque na mesma operação. |
| Registro no prontuário e de exames | `POST /prontuario/registros/*`, `POST /exames/registros/*` | Fora do escopo do painel (a IA nunca vê prontuário). |
| Receita com assinatura digital | `/prontuario/receitas/*`, `/assinar/*` | Fora do escopo. |

Continua sem webhooks e sem rota para registrar a baixa de **sessão** (o andamento vem de `sessoes`/`sessoesRealizadas` nos itens da fatura).

## Regras que o conector segue

- `POST /token` com `{ integrationToken }` → `accessToken` (JWT, 15 min). O cliente renova 1 min antes e uma vez após 401. Token inválido responde `401 {"error":"invalid_client"}`.
- Escrita: `preview` (não grava, `operationId` válido 10 min) → `executar` com `{ operationId }` e `Idempotency-Key` = operationId. Repetir a execução não duplica (24 h). **Nunca** gerar nova prévia após 5xx/timeout/409 incerto: conferir o registro no MedX antes.
- Paginação por cursor opaco (`page.nextCursor`), `limit` até 100.
- Agenda em ISO 8601 com offset, início incluído e fim excluído; detalhes em janela de até 31 dias, disponibilidade até 14 dias e duração 5–240 min.
- Limite por minuto não publicado: o cliente limita a `MEDX_MAX_RPM` (60) e respeita `429` + `Retry-After`.
- `atualizar_agendamento` exige o `versao` lido nos detalhes, sem alteração.
- Contexto do paciente: blocos `cadastro, agenda, financeiro` para a IA. O bloco `prontuario` nunca é pedido para a ficha da IA (`connectors/claude/ficha.ts`).

## Status da agenda

0 Desmarcado · 1 Agendado · 2 Compareceu · 3 Faltou · 4 Restrição de horário · 5 Encaixe · 6 Primeira vez · 7 Retorno · 8 Reservado · 9 Reservado 1 · 10 Iniciado atendimento · 11 Finalizado atendimento · 12 Compareceu e desistiu. "Confirmado" não é status: é o campo `confirmacao`.

## Ainda a validar com o token real

- Troca do token do usuário "Integração Painel" e o `scope` concedido (a tela S12 mostra os escopos).
- Uma escrita completa em paciente e horário de teste (prévia → execução → leitura).
- Nome exato dos parâmetros de consulta: o swagger mostra `Inicio`, `Fim`, `Limit`…; o conector envia em camelCase (`inicio`, `fim`, `limit`), aceito pelo ASP.NET sem diferença de maiúsculas.
