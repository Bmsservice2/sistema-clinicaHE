-- Limite mensal da IA = custo previsto da Claude API na cotação do projeto (dia Base: R$ 145/mês, dólar a R$ 5,35 → US$ 27,10).
-- Só troca se ainda estiver no padrão antigo (100); um valor escolhido na Base de regras é mantido.
UPDATE "regras" SET "valor" = '27.1'::jsonb WHERE "chave" = 'ia.limite_mensal_usd' AND "valor" = '100'::jsonb;
