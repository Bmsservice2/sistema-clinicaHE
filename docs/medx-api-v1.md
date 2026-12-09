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

## Conferido com o token real (04/12/2026)

Leituras feitas com o token do usuário de integração (sem nenhuma gravação). Escopos devolvidos: `agenda:read/write`, `contatos:read/write`, `financas:read/write`, `faturas:read`, `lancamentos:read`, `estoque:read/write`, `prontuario:*:read`.

| Rota | O que o contrato não dizia | Como o painel trata |
|---|---|---|
| `GET /estoque/itens` | `limit` máximo 50; exige `query` (2 a 100 letras, busca por nome) **ou** `somenteAbaixoDoMinimo=true` — não lista o estoque inteiro | Acompanha todos os itens abaixo do mínimo + os escolhidos pela equipe na busca (tela S9); cada um é relido pelo nome |
| `GET /estoque/lotes` | Exige exatamente um: `itemId` ou `alerta` (`vencendo`, `vencidos`, `saldo_negativo`); `limit` ≤ 50 | Lotes por item acompanhado + os dois alertas |
| Lote `validade` | Texto digitado ("04/27"); `vencimento` vem em ISO | Usa `vencimento`; senão interpreta o texto (mês/ano = último dia do mês) |
| `GET /financas/faturas` | Período máximo de 90 dias; `tipo` = `fatura` ou `orcamento`; `limit` ≤ 50 | Lê em janelas de 89 dias, orçamentos e faturas separados |
| IDs de itens | Negativos existem (ex.: -1123275605) | Preservados |
| Acesso | Chamadas de scripts genéricos levam 403 do firewall; o conector do painel (Node) passa | — |

Retrato da clínica no dia: 4 profissionais; tipos Consulta, Retorno, Implante Hormonal, Injetável, On line, Soroterapia; últimos 30 dias 218 agendamentos (44 desmarcados, 8 faltas, 161 atendidos); **nenhum orçamento registrado nos últimos 89 dias** (o P4 depende da recepção registrar); estoque: 67 itens acompanhados, 54 zerados e 12 abaixo do mínimo no MedX, 12 lotes vencidos com saldo — o saldo do MedX hoje não reflete o uso (sem baixa por aplicação, T7b).

### Conferido em 09/12/2026 (aplicação)

- `GET /agenda/agendamentos/paciente/{id}`: janela de no máximo 31 dias (fim exclusivo).
- Nenhum agendamento traz `procedimentoId` (0 de 95 na quinzena) e todos os itens de fatura vêm com `sessoesRealizadas = 0` e `sessoes` 0 ou 1. A agenda da enfermagem existe ("*ENFERMAGEM HE"); as aplicações aparecem pelos tipos Soroterapia, Injetável e Implante Hormonal.
- O painel reconhece a sessão pelo tipo da agenda cadastrado no protocolo (tela Aplicações → Protocolos) e conta o comparecimento quando a baixa não existe. As sessões criadas pelo painel já vão com o `procedimentoId`.

### Contatos (09/12/2026)

- `GET /contatos/search` sem filtro lista todos: 6.210 contatos, `limit` até 100, cursor até o fim (≈2 min no ritmo de 50 req/min). 138 IDs negativos (preservados).
- `ultimaConsultaInicio`/`ultimaConsultaFim` aceitam só data (`AAAA-MM-DD`, até 10 caracteres); `tipo` é um código de 0 a 9.
