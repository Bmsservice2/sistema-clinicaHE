CREATE TABLE "contas_fixas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fornecedor" text NOT NULL,
	"descricao" text,
	"valor" numeric(12, 2),
	"valor_variavel" boolean DEFAULT false NOT NULL,
	"dia_vencimento" integer NOT NULL,
	"categoria" text,
	"centro" text DEFAULT 'clinica' NOT NULL,
	"ativa" boolean DEFAULT true NOT NULL,
	"criada_por" uuid,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "categoria" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "fixa_id" uuid;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "competencia" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "comprovante_nome" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "comprovante_tipo" text;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD COLUMN "comprovante" text;--> statement-breakpoint
ALTER TABLE "contas_fixas" ADD CONSTRAINT "contas_fixas_criada_por_usuarios_id_fk" FOREIGN KEY ("criada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contas_pagar_paga_em_index" ON "contas_pagar" USING btree ("paga_em");--> statement-breakpoint
CREATE UNIQUE INDEX "contas_pagar_fixa_competencia" ON "contas_pagar" USING btree ("fixa_id","competencia") WHERE "contas_pagar"."fixa_id" is not null;