# Andamento por entrega

Referência: cronograma revisão 1 (30/11/2026). Atualizar a cada publicação em homologação.

Legenda: ✅ pronto e testado · 🟡 pronto, falta validar com credencial real · ⏳ próximo · — não iniciado

## Fundação

| Código | Entrega | Situação | Observação |
|---|---|---|---|
| B1 | Criar o projeto do zero | ✅ | Repositório, Nixpacks, `APP_ROLE` web/worker, health check `/api/saude` |
| B2 | Modelo de dados único | ✅ | 21 tabelas (migração `drizzle/0000_fundacao.sql`) |
| B3 | Perfis, permissões e 2FA | ✅ | Argon2, TOTP obrigatório, bloqueio após 5 erros, troca de senha no 1º acesso, 5 perfis × 12 telas |
| B4 | Fila de tarefas e auditoria | ✅ | pg-boss no Postgres, retentativa com espera crescente, exceção no S12 ao esgotar |
| UX1 | Padrão visual e interativo | ✅ | Computador, tablet e celular (menu lateral recolhível) |
| B11 | Backup e monitoramento | 🟡 | Saúde dos conectores a cada 5 min; backup diário pelo agendador do Coolify (configurar o bucket) |
| B10 | Base de regras escrita | 🟡 | 12 regras com validação e recomendações D1–D8; falta o texto da voz do Dr. João (03/12) |
| B5 | Conector MedX v1 | 🟡 | Cliente completo e testado com respostas simuladas; trava de escrita só para pacientes de teste. Falta o token do usuário "Integração Painel" |
| B7 | Conector WhatsApp Cloud API | 🟡 | Webhook assinado testado de ponta a ponta (deduplicação, janela de 24 h, opt-out). Falta o número de teste da Meta |
| B9 | Claude API e ficha de contexto | 🟡 | Classificação (Haiku 5.5) e rascunho (Sonnet 5.5, com fallback do servidor), custo registrado por chamada. Falta a chave |
| B8 | Conector Mercado Pago | 🟡 | Orders API (Pix) e webhook assinado. Falta conferir com as credenciais de teste |
| B6 | Sincronização com o MedX | 🟡 | Agenda (ontem → +30 dias) a cada 10 min; contatos pela busca por telefone. Carga inicial de contatos ⏳ |
| S12 | Integrações e LGPD | ✅ | Status, travas de saída, fila de erros com reprocessar, indicadores de LGPD |

## Atendimento e etapas

| Código | Entrega | Situação |
|---|---|---|
| S1 | Início · fila do dia | ✅ fila única por prazo (conversas pela classificação da IA, sinais, reabordagens, lote de confirmações, exceções), agenda de hoje do espelho do MedX, tempo de resposta do dia |
| S2 | Conversas com rascunho da IA | ✅ filas por perfil (clínico só o Dr. João responde), classificação visível, rascunho no campo com trechos da base, enviar como está / editado, outra versão com instrução, descartar, janela de 24 h, ficha lateral (consultas, sinal, consentimento, reabordagem), encaminhar e encerrar. Falta testar com a chave da Claude e o número da Meta |
| S5 | Banco de quebra de objeções | ✅ curadoria (BMS/direção) → aprovação do Dr. João (pode ajustar ou devolver com motivo), versões, IA usa só o aprovado, revisão não tira a versão do ar, ocorrências detectadas nas conversas, usos e fechamento por resposta, aviso de conteúdo clínico, sugestão da IA, exportação para treinamento |
| S6 | Reabordagem | ✅ cadência por regra (2, 5, 15 dias), aprovação por envio (modelo aprovado pela Meta e pelo Dr. João, ou texto livre dentro da janela), pular/adiar/encerrar, entrada automática (objeção sem resposta e sinal expirado) ou pela conversa, para quando o paciente responde, "voltou" com sinal pago ou consulta marcada, opt-out encerra; cadastro e aprovação dos modelos de mensagem com sincronização da Meta (WA_WABA_ID) |
| I1 | Roteiro de operação | — |
| R1–R4 | Reativação | ✅ base sem retorno pela agenda do MedX (12 meses atrás × 6 meses à frente), segmentos A/B/C e prioridade pela última consulta, exclusões com motivo (consulta marcada, consultou há pouco, sem telefone, opt-out, conversa recente); lote do dia com modelo aprovado e frase da IA (ou padrão), edição e retirada por contato, aprovação do lote, limite diário da Meta, base legal registrada em cada envio (D4); respostas classificadas; funil e consultas retomadas × ticket médio. Testado com MedX simulado; falta o token real |
| A2 | Agenda e sinal pelo Pix (S3) | ✅ horários livres do MedX (a partir de ~10 dias), contato novo cadastrado no MedX (vincular), pré-reserva, Pix do sinal pela regra com prazo e mensagem na conversa; pago (webhook ou conferência a cada 5 min) → confirmação no MedX e mensagem de confirmação pronta para a atendente; Pix vencido → pré-reserva cancelada no MedX, order cancelada e contato na reabordagem; quadro em quatro colunas. Testado com MedX e Mercado Pago simulados |
| A1 | Primeiro contato registrado | ✅ data do 1º contato desde a 1ª mensagem; origem pelo anúncio "clique para o WhatsApp" (referral da Meta), pela 1ª mensagem (Instagram, indicação com o nome de quem indicou, Google, site, paciente da casa) ou pela atendente na ficha da conversa; funil por origem (conversou → pré-reserva → sinal pago/agendou → veio) e tempo até a 1ª resposta, na tela Agenda e sinal |
| A3 | Lembretes e sinal da casa (S4) | ✅ lote diário (7h30 e 12h) das consultas de D+N sem confirmação, pelo espelho da agenda; 1ª consulta × paciente da casa; Pix do sinal na própria mensagem para quem não pagou (regras `lembrete.cobrar_sinal` e `retorno.valor`; vence antes da consulta e não desmarca); tirar/incluir e ligar/desligar o Pix por linha; aprovação do lote com modelo de uso "lembrete"; "sim" confirma e grava no MedX, Pix pago confirma no MedX, "remarcar" fica para a atendente; "amanhã sem confirmação". Testado com MedX e Mercado Pago simulados |
| P4 | Pós-venda de protocolo (T9) | ✅ orçamentos (indicado) e faturas (fechado) lidos do MedX 2×/dia (`orcamentoOrigemId` ou `convertido`); sem fechar em N dias (regra `posvenda.dias_para_sequencia`) entra na sequência = reabordagem "protocolo" com aprovação de cada envio; fechou → sequência para; conversão por profissional e por protocolo, valor indicado × fechado; aba Pós-venda na Reabordagem. Testado com MedX simulado |
| A4 | Remarcação, vaga liberada e lista de espera (S4) | ✅ remarcar pelo horário livre do MedX (operação "remarcar" do mesmo agendamento, a partir do lembrete ou da ficha da conversa); horário antigo e desmarcados no MedX viram vaga; lista de espera (pela conversa ou pelo lembrete, inclusive quem quer antecipar); sugestão de quem chamar por profissional e ordem de chegada; oferta por texto na janela de 24 h ou modelo de uso "vaga"; "quero" do paciente → marcar no MedX com um clique (remarca a consulta que já tinha ou cria uma nova); mensagem de confirmação pronta na conversa; vaga ocupada direto no MedX ou que passou sai sozinha. Testado com MedX simulado |
| A5 | Lembrete de retorno no ciclo | ✅ toda madrugada, com a leitura da agenda da reativação: quem está a N dias de vencer o retorno (regras `retorno.ciclo_dias` e `retorno.antecedencia_dias`) e não tem consulta marcada; envio aprovado com modelo de uso "retorno"; adiar, tirar, incluir; quem marca sai sozinho; quem está no ciclo não entra na reativação |
| A6 | Medição de faltas evitadas × ticket | ✅ perda de horários (faltas + desmarcados não reaproveitados) × base do diagnóstico (21,8%, regra `medicao.perda_base_pct`), faltas evitadas em consultas e em reais pelo ticket; confirmação e faltas entre quem recebeu lembrete e entre quem pagou sinal |
| E1 | Estoque × mínimo × consumo (S9 · T7a) | ✅ itens e lotes lidos do MedX (`/estoque/itens`, `/estoque/lotes`) a cada 2 h e às 23h50; saldo de fim de dia guardado no painel (o MedX não expõe as movimentações) e consumo médio pela queda do saldo (entradas ignoradas; aparece com 7 dias de leitura); cobertura em dias; mínimo sugerido = consumo × (prazo de entrega + margem), com prazo por item; situação zerado / abaixo do mínimo / repor / ok; lotes FEFO e alertas de vencimento; contador no menu. Testado com MedX simulado |
| E2–E3 | Pedido de compra e fornecedor (S9) | ✅ cadastro de fornecedores (contato, WhatsApp, e-mail, prazo) e, por item, fornecedor, custo e "controlado"; pedido sugerido por fornecedor (mínimo + 30 dias de consumo − saldo − o que já está pedido); ajuste de itens no rascunho; aprovação pela direção (Dra. Renata) com devolução; item controlado sem receita/notificação anexada bloqueia a aprovação; texto do pedido pronto para WhatsApp/e-mail; previsão pelo prazo do fornecedor, atraso, recebimento total/parcial e a entrada percebida no saldo do MedX. Testado com MedX simulado |
| E4 · P1–P3 | Baixa por dose e aplicação | — |
| C1–C5 | Financeiro | ✅ contas lidas do Gmail pela IA com conferência da linha digitável (valor e vencimento), envio de boleto em PDF/foto e cadastro manual; fila e calendário clínica × sócia; conciliação pelo relatório de liberações do Mercado Pago (Pix de sinal, Point, contas pagas, divergências); lançamento no MedX só depois de pago, com a data de pagamento; aprovação do pagamento pela direção. Payouts (C5) liga com a conta PJ. Guia em `docs/financeiro.md` |
| S11 | Painel da direção | — |
