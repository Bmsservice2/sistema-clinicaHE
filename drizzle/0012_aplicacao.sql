CREATE TABLE "protocolos" (
	"procedimento_id" integer PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"sessoes_padrao" integer,
	"intervalo_dias" integer NOT NULL,
	"duracao_minutos" integer DEFAULT 30 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"atualizado_por" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tratamentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fatura_medx_id" integer NOT NULL,
	"fatura_item_id" integer NOT NULL,
	"paciente_medx_id" integer,
	"paciente_nome" text,
	"procedimento_id" integer NOT NULL,
	"procedimento" text,
	"data" timestamp with time zone NOT NULL,
	"sessoes" integer NOT NULL,
	"sessoes_realizadas" integer DEFAULT 0 NOT NULL,
	"valor" numeric(12, 2),
	"situacao" text DEFAULT 'em_andamento' NOT NULL,
	"fim_avisado_em" timestamp with time zone,
	"conversa_id" uuid,
	"lido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "protocolos" ADD CONSTRAINT "protocolos_atualizado_por_usuarios_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tratamentos" ADD CONSTRAINT "tratamentos_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tratamentos_fatura_medx_id_fatura_item_id_index" ON "tratamentos" USING btree ("fatura_medx_id","fatura_item_id");--> statement-breakpoint
CREATE INDEX "tratamentos_situacao_index" ON "tratamentos" USING btree ("situacao");--> statement-breakpoint
CREATE INDEX "tratamentos_paciente_medx_id_procedimento_id_index" ON "tratamentos" USING btree ("paciente_medx_id","procedimento_id");