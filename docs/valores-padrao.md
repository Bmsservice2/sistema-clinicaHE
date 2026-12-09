# Valores padrão e de onde vieram

Levantados em 09/12 na pasta do projeto no SharePoint (CLINICA HE › ME21). Todo valor aqui é **padrão até a clínica confirmar**: muda em Regras (ou Aplicações › Protocolos) sem deploy. Nada sai para paciente antes da aprovação.

| Regra | Padrão | Fonte | Quem confirma |
|---|---|---|---|
| `consulta.valor` | R$ 1.200 | Reunião de dores; faixa R$ 1.050–1.200 (resumo 28/10); sinal de R$ 525–600 no doc. de conexões | Dr. João |
| `sinal.percentual` | 50% | Resumo do fluxo (28/10) | Dra. Renata |
| `sinal.validade_horas` | 24 h | Não definido (Mercado Pago aceita 30 min a 30 dias) | Dra. Renata |
| `lembrete.antecedencia_dias` | 2 dias (48 h) | Resumo do fluxo (28/10) | Recepção |
| `agenda.sugerir_a_partir_dias` | 10 dias | Resumo do fluxo: 1ª consulta ~10 dias à frente (exames) | Recepção |
| `retorno.ciclo_dias` | 75 dias | Recepção: "a cada 2 a 3 meses" | Dr. João |
| `retorno.valor` | vazio (recepção informa) | Não encontrado | Dr. João |
| `medicao.ticket_medio` | R$ 2.500 | Gasto médio por visita R$ 2.500–3.000 | Dra. Renata |
| `voz.dr_joao` | texto provisório | Levantamento: mensagens curtas, consulta conjunta, exames antes, dúvida clínica vai para a consulta | Dr. João |
| `reativacao.limite_diario` | 250/dia | Limite da Meta até a verificação da empresa | — |
| `ia.ficha.campos` | sem CPF, diagnóstico, exame, prontuário | Doc. de conexões §4 | Dr. João |
| `aplicacao.profissional_id` | vazio → agenda do MedX com "enfermagem" no nome (*ENFERMAGEM HE) | Agenda real lida em 09/12 | Enfermagem |
| `estoque.prazo_padrao_dias` | 7 dias | Compras: "de 1 a 20 dias" por fornecedor | Dra. Renata |
| `financeiro.payout_limite` | R$ 5.000 | Não encontrado | Dra. Renata |

## Protocolos (sugestão ao cadastrar em Aplicações › Protocolos)

| Procedimento (pelo nome) | Intervalo | Sessões* | Duração | Fonte do intervalo |
|---|---|---|---|---|
| Vitamina D | 30 dias | 6 | 15 min | Sessão de campo 20/10 |
| Metilcobalamina (B12) | 15 dias | 6 | 15 min | Sessão de campo 20/10 |
| Testosterona (enantato/cipionato), nandrolona | 15 dias | 6 | 15 min | Sessão de campo 20/10 |
| Tirzepatida / semaglutida | 7 dias | 4 | 15 min | Levantamento 30/10 |
| Soroterapia | 7 dias | 10 | 60 min | Duração: ~1 h de sala |
| Implante hormonal | 180 dias | 1 | 30 min | Não encontrado |

\* Nº de sessões não está nos documentos (o MedX registra 1 por protocolo): padrão até o Dr. João definir.

## Não encontrado nos documentos (ficam como estão)

Objeções e respostas aprovadas, textos dos modelos de mensagem, fornecedores e mínimos por item, contas da clínica × sócia, subgrupo/conta do MedX, e-mail de cobranças, horário de funcionamento e sábado (padrão: não atende), banco de recebimentos.
