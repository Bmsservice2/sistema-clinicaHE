ALTER TABLE "emails_lidos" ADD COLUMN "recebido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "emails_lidos" ADD COLUMN "situacao" text;--> statement-breakpoint
ALTER TABLE "emails_lidos" ADD COLUMN "leitura" text;--> statement-breakpoint
UPDATE "emails_lidos" SET "situacao" = CASE WHEN "erro" IS NOT NULL THEN 'erro' WHEN "conta_id" IS NOT NULL THEN 'conta' ELSE 'nao_cobranca' END, "leitura" = 'ia' WHERE "situacao" IS NULL;
