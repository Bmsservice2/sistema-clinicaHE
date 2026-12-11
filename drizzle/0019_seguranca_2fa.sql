ALTER TABLE "usuarios" ADD COLUMN "totp_ultimo_codigo" text;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "totp_ultimo_em" timestamp with time zone;