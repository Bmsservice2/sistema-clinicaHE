-- Modelos de mensagem sugeridos (rascunho): não saem até a aprovação da Meta e do Dr. João.
-- Textos para o Dr. João ajustar e aprovar na tela Reabordagem → Modelos de mensagem.
INSERT INTO "templates_whatsapp" ("nome", "idioma", "categoria", "corpo", "status_meta", "aprovado_dr_joao", "uso") VALUES
('reabordagem_dia2', 'pt_BR', 'marketing', 'Oi, {{1}}! Tudo bem? Passando para saber se ficou alguma dúvida sobre a consulta na Clínica HE. Se quiser, vejo os horários disponíveis para você. Se não quiser mais receber mensagens como esta, responda PARAR.', NULL, false, 'reabordagem'),
('reabordagem_dia5', 'pt_BR', 'marketing', 'Oi, {{1}}! Lembrei de você aqui na Clínica HE. A consulta é conjunta, com endocrinologia e nutrição no mesmo dia, e os exames são pedidos antes para você chegar com tudo pronto. Quer que eu mande os próximos horários? Para não receber mais, responda PARAR.', NULL, false, 'reabordagem'),
('reabordagem_dia15', 'pt_BR', 'marketing', 'Oi, {{1}}! Esta é a última mensagem sobre a sua consulta, para não incomodar. Quando fizer sentido para você, é só responder aqui que a gente agenda. Para não receber mais mensagens, responda PARAR.', NULL, false, 'reabordagem'),
('reativacao_acompanhamento', 'pt_BR', 'marketing', 'Oi, {{1}}! Aqui é da Clínica HE. {{2}} Que tal retomar o seu acompanhamento? Responda esta mensagem que a gente vê um horário para você. Se não quiser mais receber, responda PARAR.', NULL, false, 'reativacao'),
('lembrete_consulta', 'pt_BR', 'utility', 'Oi, {{1}}! Passando para lembrar da sua consulta na Clínica HE {{2}}. {{3}} Se não quiser mais receber lembretes, responda PARAR.', NULL, false, 'lembrete'),
('vaga_liberada', 'pt_BR', 'utility', 'Oi, {{1}}! Abriu um horário {{2}} na Clínica HE. Quer que a gente marque para você? Responda SIM para reservar.', NULL, false, 'vaga'),
('retorno_ciclo', 'pt_BR', 'utility', 'Oi, {{1}}! Tudo bem? Pelo seu acompanhamento na Clínica HE, {{2}}. Quer que a gente veja um horário? Se não quiser mais receber lembretes, responda PARAR.', NULL, false, 'retorno'),
('lembrete_aplicacao', 'pt_BR', 'utility', 'Oi, {{1}}! Lembrete da sua sessão na Clínica HE {{2}}. {{3}} Se tiver algum imprevisto, responda REMARCAR.', NULL, false, 'aplicacao'),
('fim_tratamento', 'pt_BR', 'marketing', 'Oi, {{1}}! Você está chegando ao fim do seu {{2}} na Clínica HE. Que tal marcar uma consulta de reavaliação para ver os resultados e os próximos passos? Responda aqui que a gente agenda.', NULL, false, 'fim_tratamento')
ON CONFLICT ("nome") DO NOTHING;
