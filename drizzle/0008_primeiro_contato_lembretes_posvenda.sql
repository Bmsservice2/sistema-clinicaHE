CREATE TABLE "lembretes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agendamento_medx_id" integer NOT NULL,
	"dia" date NOT NULL,
	"paciente_medx_id" integer,
	"paciente_id" uuid,
	"nome" text NOT NULL,
	"telefone" text,
	"inicio" timestamp with time zone NOT NULL,
	"profissional" text,
	"tipo_nome" text,
	"perfil" text NOT NULL,
	"com_sinal" boolean DEFAULT false NOT NULL,
	"valor_sinal" numeric(12, 2),
	"cobranca_id" uuid,
	"template" text,
	"parametros" text[],
	"situacao" text DEFAULT 'no_lote' NOT NULL,
	"motivo" text,
	"conversa_id" uuid,
	"mensagem_id" uuid,
	"enviado_em" timestamp with time zone,
	"respondeu_em" timestamp with time zone,
	"resposta" text,
	"medx_situacao" text,
	"medx_erro" text,
	"aprovado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lembretes_agendamentoMedxId_unique" UNIQUE("agendamento_medx_id")
);
--> statement-breakpoint
CREATE TABLE "posvenda" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"orcamento_medx_id" integer NOT NULL,
	"data" timestamp with time zone NOT NULL,
	"paciente_medx_id" integer,
	"paciente_id" uuid,
	"paciente_nome" text,
	"profissional" text,
	"valor" numeric(12, 2) NOT NULL,
	"itens" jsonb,
	"status_medx" text,
	"situacao" text DEFAULT 'indicado' NOT NULL,
	"fatura_medx_id" integer,
	"valor_fechado" numeric(12, 2),
	"fechado_em" timestamp with time zone,
	"reabordagem_id" uuid,
	"motivo" text,
	"lido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posvenda_orcamentoMedxId_unique" UNIQUE("orcamento_medx_id")
);
--> statement-breakpoint
ALTER TABLE "conversas" ADD COLUMN "origem" text;--> statement-breakpoint
ALTER TABLE "conversas" ADD COLUMN "origem_detalhe" jsonb;--> statement-breakpoint
ALTER TABLE "conversas" ADD COLUMN "primeiro_contato_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lembretes" ADD CONSTRAINT "lembretes_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lembretes" ADD CONSTRAINT "lembretes_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lembretes" ADD CONSTRAINT "lembretes_mensagem_id_mensagens_id_fk" FOREIGN KEY ("mensagem_id") REFERENCES "public"."mensagens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lembretes" ADD CONSTRAINT "lembretes_aprovado_por_usuarios_id_fk" FOREIGN KEY ("aprovado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posvenda" ADD CONSTRAINT "posvenda_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lembretes_dia_situacao_index" ON "lembretes" USING btree ("dia","situacao");--> statement-breakpoint
CREATE INDEX "lembretes_conversa_id_index" ON "lembretes" USING btree ("conversa_id");--> statement-breakpoint
CREATE INDEX "posvenda_situacao_data_index" ON "posvenda" USING btree ("situacao","data");--> statement-breakpoint
CREATE INDEX "posvenda_paciente_medx_id_index" ON "posvenda" USING btree ("paciente_medx_id");--> statement-breakpoint
CREATE INDEX "conversas_primeiro_contato_em_index" ON "conversas" USING btree ("primeiro_contato_em");--> statement-breakpoint
UPDATE "conversas" c SET "primeiro_contato_em" = coalesce((SELECT min(m."em") FROM "mensagens" m WHERE m."conversa_id" = c."id"), c."criada_em") WHERE c."primeiro_contato_em" IS NULL;
