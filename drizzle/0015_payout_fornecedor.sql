ALTER TABLE "contas_pagar" ADD COLUMN "pix_chave_tipo" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "pix_chave" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "payout_id" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "payout_status" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "payout_detalhe" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "payout_tentativas" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "payout_enviado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "payout_enviado_por" uuid;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD CONSTRAINT "contas_pagar_payout_enviado_por_usuarios_id_fk" FOREIGN KEY ("payout_enviado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;