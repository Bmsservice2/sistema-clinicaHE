CREATE TYPE "public"."fila_conversa" AS ENUM('recepcao', 'comercial', 'clinico');--> statement-breakpoint
CREATE TYPE "public"."perfil" AS ENUM('admin', 'direcao', 'recepcao', 'comercial', 'enfermagem');--> statement-breakpoint
CREATE TABLE "agendamentos" (
	"medx_id" integer PRIMARY KEY NOT NULL,
	"paciente_medx_id" integer,
	"profissional_id" integer,
	"profissional" text,
	"setor_id" integer,
	"tipo_id" integer,
	"procedimento_id" integer,
	"inicio" timestamp with time zone NOT NULL,
	"fim" timestamp with time zone NOT NULL,
	"status" integer NOT NULL,
	"status_nome" text,
	"confirmacao" text,
	"descricao" text,
	"versao" text,
	"atualizado_em_medx" timestamp with time zone,
	"sincronizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auditoria" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"em" timestamp with time zone DEFAULT now() NOT NULL,
	"ator_tipo" text NOT NULL,
	"usuario_id" uuid,
	"acao" text NOT NULL,
	"entidade" text,
	"entidade_id" text,
	"dados" jsonb,
	"ip" text
);
--> statement-breakpoint
CREATE TABLE "cobrancas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"finalidade" text NOT NULL,
	"paciente_id" uuid,
	"conversa_id" uuid,
	"agendamento_medx_id" integer,
	"valor" numeric(12, 2) NOT NULL,
	"mp_order_id" text,
	"status" text DEFAULT 'criada' NOT NULL,
	"pix_copia_e_cola" text,
	"expira_em" timestamp with time zone,
	"paga_em" timestamp with time zone,
	"payload" jsonb,
	"criada_por" uuid,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cobrancas_mpOrderId_unique" UNIQUE("mp_order_id")
);
--> statement-breakpoint
CREATE TABLE "consentimentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"paciente_id" uuid,
	"telefone" text NOT NULL,
	"finalidade" text NOT NULL,
	"situacao" text NOT NULL,
	"base_legal" text,
	"origem" text NOT NULL,
	"registrado_por" uuid,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"telefone" text NOT NULL,
	"nome_whatsapp" text,
	"paciente_id" uuid,
	"fila" "fila_conversa" DEFAULT 'recepcao' NOT NULL,
	"status" text DEFAULT 'aberta' NOT NULL,
	"classificacao" text,
	"classificada_em" timestamp with time zone,
	"ultima_entrada_em" timestamp with time zone,
	"ultima_mensagem_em" timestamp with time zone,
	"janela_ate" timestamp with time zone,
	"nao_lidas" integer DEFAULT 0 NOT NULL,
	"atribuida_a" uuid,
	"opt_out" boolean DEFAULT false NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversas_telefone_unique" UNIQUE("telefone")
);
--> statement-breakpoint
CREATE TABLE "excecoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origem" text NOT NULL,
	"titulo" text NOT NULL,
	"detalhe" text,
	"fila" text,
	"dados_job" jsonb,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'aberta' NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"resolvida_em" timestamp with time zone,
	"resolvida_por" uuid
);
--> statement-breakpoint
CREATE TABLE "ia_chamadas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"finalidade" text NOT NULL,
	"modelo" text NOT NULL,
	"conversa_id" uuid,
	"tokens_entrada" integer,
	"tokens_saida" integer,
	"tokens_cache_lidos" integer,
	"tokens_cache_gravados" integer,
	"custo_usd" numeric(12, 6),
	"duracao_ms" integer,
	"stop_reason" text,
	"campos_ficha" text[],
	"erro" text,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integracoes_status" (
	"conector" text PRIMARY KEY NOT NULL,
	"ok" boolean,
	"ultimo_ok_em" timestamp with time zone,
	"ultimo_erro_em" timestamp with time zone,
	"ultimo_erro" text,
	"detalhes" jsonb,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medx_operacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area" text NOT NULL,
	"acao" text,
	"pedido" jsonb NOT NULL,
	"operation_id" text,
	"previa" jsonb,
	"expira_em" timestamp with time zone,
	"status" text NOT NULL,
	"resultado" jsonb,
	"erro" text,
	"solicitado_por" uuid,
	"motivo" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"executada_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "mensagens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversa_id" uuid NOT NULL,
	"direcao" text NOT NULL,
	"wa_message_id" text,
	"tipo" text NOT NULL,
	"texto" text,
	"payload" jsonb,
	"status" text,
	"erro" text,
	"enviada_por" uuid,
	"rascunho_id" uuid,
	"em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mensagens_waMessageId_unique" UNIQUE("wa_message_id")
);
--> statement-breakpoint
CREATE TABLE "objecao_versoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"objecao_id" uuid NOT NULL,
	"versao" integer NOT NULL,
	"resposta" text NOT NULL,
	"autor_id" uuid,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "objecoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"categoria" text NOT NULL,
	"gatilho" text NOT NULL,
	"resposta" text,
	"versao" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'curadoria' NOT NULL,
	"regra" text,
	"aprovada_por" uuid,
	"aprovada_em" timestamp with time zone,
	"usos" integer DEFAULT 0 NOT NULL,
	"fechamentos" integer DEFAULT 0 NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pacientes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medx_id" integer,
	"nome" text NOT NULL,
	"nome_social" text,
	"numero_ficha" integer,
	"telefones" text[] DEFAULT '{}'::text[] NOT NULL,
	"email" text,
	"nascimento" date,
	"ultima_consulta_em" timestamp with time zone,
	"proxima_consulta_em" timestamp with time zone,
	"origem" text,
	"indicado_por" text,
	"sincronizado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pacientes_medxId_unique" UNIQUE("medx_id")
);
--> statement-breakpoint
CREATE TABLE "rascunhos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversa_id" uuid NOT NULL,
	"mensagem_origem_id" uuid,
	"modelo" text NOT NULL,
	"texto_ia" text NOT NULL,
	"texto_final" text,
	"instrucao" text,
	"base_usada" jsonb,
	"status" text DEFAULT 'pendente' NOT NULL,
	"decidido_por" uuid,
	"decidido_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reabordagens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversa_id" uuid,
	"paciente_id" uuid,
	"origem" text NOT NULL,
	"objecao_id" uuid,
	"passo" integer DEFAULT 0 NOT NULL,
	"total_passos" integer DEFAULT 3 NOT NULL,
	"proximo_envio_em" timestamp with time zone,
	"status" text DEFAULT 'ativa' NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "regras" (
	"chave" text PRIMARY KEY NOT NULL,
	"valor" jsonb NOT NULL,
	"descricao" text,
	"atualizado_por" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"usuario_id" uuid NOT NULL,
	"mfa_ok" boolean DEFAULT false NOT NULL,
	"ip" text,
	"agente" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"vista_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	CONSTRAINT "sessoes_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "sincronizacoes" (
	"chave" text PRIMARY KEY NOT NULL,
	"valor" jsonb,
	"executada_em" timestamp with time zone,
	"ok" boolean,
	"resumo" text
);
--> statement-breakpoint
CREATE TABLE "templates_whatsapp" (
	"nome" text PRIMARY KEY NOT NULL,
	"idioma" text DEFAULT 'pt_BR' NOT NULL,
	"categoria" text NOT NULL,
	"corpo" text NOT NULL,
	"status_meta" text,
	"aprovado_dr_joao" boolean DEFAULT false NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"perfil" "perfil" NOT NULL,
	"recebe_casos_clinicos" boolean DEFAULT false NOT NULL,
	"totp_segredo_cifrado" text,
	"totp_ativo" boolean DEFAULT false NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"trocar_senha" boolean DEFAULT true NOT NULL,
	"tentativas_falhas" integer DEFAULT 0 NOT NULL,
	"bloqueado_ate" timestamp with time zone,
	"ultimo_acesso" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "webhook_eventos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origem" text NOT NULL,
	"externo_id" text,
	"assinatura_ok" boolean NOT NULL,
	"payload" jsonb NOT NULL,
	"recebido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"processado_em" timestamp with time zone,
	"erro" text
);
--> statement-breakpoint
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD CONSTRAINT "cobrancas_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD CONSTRAINT "cobrancas_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD CONSTRAINT "cobrancas_criada_por_usuarios_id_fk" FOREIGN KEY ("criada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimentos" ADD CONSTRAINT "consentimentos_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimentos" ADD CONSTRAINT "consentimentos_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversas" ADD CONSTRAINT "conversas_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversas" ADD CONSTRAINT "conversas_atribuida_a_usuarios_id_fk" FOREIGN KEY ("atribuida_a") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "excecoes" ADD CONSTRAINT "excecoes_resolvida_por_usuarios_id_fk" FOREIGN KEY ("resolvida_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ia_chamadas" ADD CONSTRAINT "ia_chamadas_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medx_operacoes" ADD CONSTRAINT "medx_operacoes_solicitado_por_usuarios_id_fk" FOREIGN KEY ("solicitado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensagens" ADD CONSTRAINT "mensagens_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensagens" ADD CONSTRAINT "mensagens_enviada_por_usuarios_id_fk" FOREIGN KEY ("enviada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objecao_versoes" ADD CONSTRAINT "objecao_versoes_objecao_id_objecoes_id_fk" FOREIGN KEY ("objecao_id") REFERENCES "public"."objecoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objecao_versoes" ADD CONSTRAINT "objecao_versoes_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objecoes" ADD CONSTRAINT "objecoes_aprovada_por_usuarios_id_fk" FOREIGN KEY ("aprovada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rascunhos" ADD CONSTRAINT "rascunhos_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rascunhos" ADD CONSTRAINT "rascunhos_mensagem_origem_id_mensagens_id_fk" FOREIGN KEY ("mensagem_origem_id") REFERENCES "public"."mensagens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rascunhos" ADD CONSTRAINT "rascunhos_decidido_por_usuarios_id_fk" FOREIGN KEY ("decidido_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD CONSTRAINT "reabordagens_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD CONSTRAINT "reabordagens_paciente_id_pacientes_id_fk" FOREIGN KEY ("paciente_id") REFERENCES "public"."pacientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD CONSTRAINT "reabordagens_objecao_id_objecoes_id_fk" FOREIGN KEY ("objecao_id") REFERENCES "public"."objecoes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regras" ADD CONSTRAINT "regras_atualizado_por_usuarios_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes" ADD CONSTRAINT "sessoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agendamentos_inicio_index" ON "agendamentos" USING btree ("inicio");--> statement-breakpoint
CREATE INDEX "agendamentos_paciente_medx_id_index" ON "agendamentos" USING btree ("paciente_medx_id");--> statement-breakpoint
CREATE INDEX "auditoria_em_index" ON "auditoria" USING btree ("em");--> statement-breakpoint
CREATE INDEX "auditoria_entidade_entidade_id_index" ON "auditoria" USING btree ("entidade","entidade_id");--> statement-breakpoint
CREATE INDEX "auditoria_usuario_id_index" ON "auditoria" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "cobrancas_status_expira_em_index" ON "cobrancas" USING btree ("status","expira_em");--> statement-breakpoint
CREATE INDEX "consentimentos_telefone_finalidade_em_index" ON "consentimentos" USING btree ("telefone","finalidade","em");--> statement-breakpoint
CREATE INDEX "conversas_fila_status_ultima_mensagem_em_index" ON "conversas" USING btree ("fila","status","ultima_mensagem_em");--> statement-breakpoint
CREATE INDEX "excecoes_status_criada_em_index" ON "excecoes" USING btree ("status","criada_em");--> statement-breakpoint
CREATE INDEX "ia_chamadas_em_index" ON "ia_chamadas" USING btree ("em");--> statement-breakpoint
CREATE INDEX "medx_operacoes_criada_em_index" ON "medx_operacoes" USING btree ("criada_em");--> statement-breakpoint
CREATE INDEX "medx_operacoes_status_index" ON "medx_operacoes" USING btree ("status");--> statement-breakpoint
CREATE INDEX "mensagens_conversa_id_em_index" ON "mensagens" USING btree ("conversa_id","em");--> statement-breakpoint
CREATE INDEX "pacientes_telefones_gin" ON "pacientes" USING gin ("telefones");--> statement-breakpoint
CREATE INDEX "rascunhos_conversa_id_criado_em_index" ON "rascunhos" USING btree ("conversa_id","criado_em");--> statement-breakpoint
CREATE INDEX "reabordagens_status_proximo_envio_em_index" ON "reabordagens" USING btree ("status","proximo_envio_em");--> statement-breakpoint
CREATE INDEX "sessoes_usuario_id_index" ON "sessoes" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_eventos_origem_externo_id_index" ON "webhook_eventos" USING btree ("origem","externo_id");--> statement-breakpoint
CREATE INDEX "webhook_eventos_recebido_em_index" ON "webhook_eventos" USING btree ("recebido_em");