CREATE TABLE "baixas_dose" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agendamento_medx_id" integer NOT NULL,
	"paciente_medx_id" integer,
	"paciente_nome" text,
	"procedimento_id" integer NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"situacao" text DEFAULT 'pendente' NOT NULL,
	"itens" jsonb,
	"medx_operacao_id" uuid,
	"erro" text,
	"registrada_por" uuid,
	"registrada_em" timestamp with time zone,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "baixas_dose_agendamentoMedxId_unique" UNIQUE("agendamento_medx_id")
);
--> statement-breakpoint
CREATE TABLE "protocolo_insumos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"procedimento_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"nome" text NOT NULL,
	"quantidade" numeric(14, 3) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "estoque_lotes" ADD COLUMN "validade_texto" text;--> statement-breakpoint
ALTER TABLE "baixas_dose" ADD CONSTRAINT "baixas_dose_registrada_por_usuarios_id_fk" FOREIGN KEY ("registrada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "baixas_dose_situacao_inicio_index" ON "baixas_dose" USING btree ("situacao","inicio");--> statement-breakpoint
CREATE UNIQUE INDEX "protocolo_insumos_procedimento_id_item_id_index" ON "protocolo_insumos" USING btree ("procedimento_id","item_id");