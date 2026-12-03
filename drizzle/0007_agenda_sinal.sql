ALTER TABLE "cobrancas" ADD COLUMN "paciente_medx_id" integer;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "paciente_nome" text;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "agenda_inicio" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "profissional_id" integer;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "profissional_nome" text;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "medx_situacao" text;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "medx_erro" text;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "confirmada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "cancelada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "conferida_em" timestamp with time zone;