CREATE TABLE "lista_espera" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"paciente_medx_id" integer,
	"paciente_id" uuid,
	"conversa_id" uuid,
	"nome" text NOT NULL,
	"telefone" text,
	"profissional_id" integer,
	"profissional_nome" text,
	"preferencia" text,
	"agendamento_atual_medx_id" integer,
	"situacao" text DEFAULT 'aguardando' NOT NULL,
	"vaga_id" uuid,
	"motivo" text,
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retornos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"paciente_medx_id" integer NOT NULL,
	"ultima_consulta_em" timestamp with time zone NOT NULL,
	"paciente_id" uuid,
	"nome" text NOT NULL,
	"telefone" text,
	"devido_em" date NOT NULL,
	"situacao" text DEFAULT 'devido' NOT NULL,
	"motivo" text,
	"adiado_ate" date,
	"conversa_id" uuid,
	"mensagem_id" uuid,
	"enviado_em" timestamp with time zone,
	"respondeu_em" timestamp with time zone,
	"agendou_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vagas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agendamento_medx_id" integer NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fim" timestamp with time zone NOT NULL,
	"profissional_id" integer,
	"profissional" text,
	"origem" text NOT NULL,
	"situacao" text DEFAULT 'aberta' NOT NULL,
	"espera_id" uuid,
	"novo_agendamento_medx_id" integer,
	"preenchida_em" timestamp with time zone,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lista_espera" ADD CONSTRAINT "lista_espera_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lista_espera" ADD CONSTRAINT "lista_espera_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lista_espera" ADD CONSTRAINT "lista_espera_criado_por_usuarios_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retornos" ADD CONSTRAINT "retornos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retornos" ADD CONSTRAINT "retornos_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retornos" ADD CONSTRAINT "retornos_mensagem_id_mensagens_id_fk" FOREIGN KEY ("mensagem_id") REFERENCES "public"."mensagens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lista_espera_situacao_criado_em_index" ON "lista_espera" USING btree ("situacao","criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "retornos_paciente_medx_id_ultima_consulta_em_index" ON "retornos" USING btree ("paciente_medx_id","ultima_consulta_em");--> statement-breakpoint
CREATE INDEX "retornos_situacao_devido_em_index" ON "retornos" USING btree ("situacao","devido_em");--> statement-breakpoint
CREATE UNIQUE INDEX "vagas_agendamento_medx_id_inicio_index" ON "vagas" USING btree ("agendamento_medx_id","inicio");--> statement-breakpoint
CREATE INDEX "vagas_situacao_inicio_index" ON "vagas" USING btree ("situacao","inicio");