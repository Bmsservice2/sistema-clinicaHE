CREATE TABLE "reativacao_contatos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"paciente_medx_id" integer NOT NULL,
	"paciente_id" uuid,
	"nome" text NOT NULL,
	"telefone" text,
	"segmento" text NOT NULL,
	"prioridade" integer NOT NULL,
	"ultima_consulta_em" timestamp with time zone,
	"ultimo_agendamento_em" timestamp with time zone,
	"ultimo_status" integer,
	"vezes_compareceu" integer DEFAULT 0 NOT NULL,
	"situacao" text DEFAULT 'elegivel' NOT NULL,
	"motivo_exclusao" text,
	"lote_id" uuid,
	"parametros" text[],
	"conversa_id" uuid,
	"mensagem_id" uuid,
	"enviado_em" timestamp with time zone,
	"respondeu_em" timestamp with time zone,
	"resposta_categoria" text,
	"agendou_em" timestamp with time zone,
	"montado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reativacao_contatos_pacienteMedxId_unique" UNIQUE("paciente_medx_id")
);
--> statement-breakpoint
CREATE TABLE "reativacao_lotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"numero" serial NOT NULL,
	"template" text NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"quantidade" integer DEFAULT 0 NOT NULL,
	"enviados" integer DEFAULT 0 NOT NULL,
	"nao_enviados" integer DEFAULT 0 NOT NULL,
	"personalizado_por_ia" boolean DEFAULT false NOT NULL,
	"criado_por" uuid,
	"aprovado_por" uuid,
	"aprovado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reativacao_lotes_numero_unique" UNIQUE("numero")
);
--> statement-breakpoint
ALTER TABLE "reativacao_contatos" ADD CONSTRAINT "reativacao_contatos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reativacao_contatos" ADD CONSTRAINT "reativacao_contatos_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reativacao_contatos" ADD CONSTRAINT "reativacao_contatos_mensagem_id_mensagens_id_fk" FOREIGN KEY ("mensagem_id") REFERENCES "public"."mensagens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reativacao_lotes" ADD CONSTRAINT "reativacao_lotes_criado_por_usuarios_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reativacao_lotes" ADD CONSTRAINT "reativacao_lotes_aprovado_por_usuarios_id_fk" FOREIGN KEY ("aprovado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reativacao_contatos_situacao_prioridade_index" ON "reativacao_contatos" USING btree ("situacao","prioridade");--> statement-breakpoint
CREATE INDEX "reativacao_contatos_conversa_id_index" ON "reativacao_contatos" USING btree ("conversa_id");--> statement-breakpoint
CREATE INDEX "reativacao_contatos_lote_id_index" ON "reativacao_contatos" USING btree ("lote_id");