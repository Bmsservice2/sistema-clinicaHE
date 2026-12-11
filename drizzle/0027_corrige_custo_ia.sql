-- Recalcula o custo das chamadas já gravadas com a tabela oficial corrigida (leitura de cache com preço próprio por modelo).
UPDATE "ia_chamadas" SET "custo_usd" = round((
  coalesce("tokens_entrada", 0) * p.entrada
  + coalesce("tokens_cache_gravados", 0) * p.entrada * 1.25
  + coalesce("tokens_cache_lidos", 0) * p.cache_lido
  + coalesce("tokens_saida", 0) * p.saida
) / 1000000.0, 6)
FROM (VALUES
  ('claude-sonnet-5-5', 2.0, 10.0, 0.1),
  ('claude-haiku-4-5', 1.0, 5.0, 0.1),
  ('claude-opus-5-5', 4.0, 20.0, 0.2),
  ('claude-fable-5-2', 8.0, 40.0, 0.2)
) AS p(modelo, entrada, saida, cache_lido)
-- Só onde os 4 contadores de tokens foram gravados (as leituras de conta antigas não gravavam o cache: ficam como estão).
WHERE "ia_chamadas"."modelo" = p.modelo AND "ia_chamadas"."custo_usd" IS NOT NULL
  AND "tokens_cache_lidos" IS NOT NULL AND "tokens_cache_gravados" IS NOT NULL;
