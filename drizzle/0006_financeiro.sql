CREATE TABLE "contas_pagar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origem" text NOT NULL,
	"email_id" text,
	"remetente" text,
	"assunto" text,
	"recebido_em" timestamp with time zone,
	"fornecedor" text NOT NULL,
	"descricao" text,
	"valor" numeric(12, 2),
	"vencimento" date,
	"linha_digitavel" text,
	"pix_copia_e_cola" text,
	"centro" text DEFAULT 'clinica' NOT NULL,
	"leitura" text DEFAULT 'revisar' NOT NULL,
	"leitura_detalhe" jsonb,
	"arquivo_nome" text,
	"arquivo_tipo" text,
	"arquivo" text,
	"status" text DEFAULT 'a_pagar' NOT NULL,
	"aprovada_por" uuid,
	"aprovada_em" timestamp with time zone,
	"paga_em" date,
	"paga_como" text,
	"movimento_id" uuid,
	"medx_status" text,
	"medx_operacao_id" uuid,
	"medx_erro" text,
	"criada_por" uuid,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contas_pagar_emailId_unique" UNIQUE("email_id")
);
--> statement-breakpoint
CREATE TABLE "emails_lidos" (
	"email_id" text PRIMARY KEY NOT NULL,
	"assunto" text,
	"remetente" text,
	"eh_cobranca" boolean,
	"conta_id" uuid,
	"erro" text,
	"lido_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mp_movimentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chave" text NOT NULL,
	"data" timestamp with time zone NOT NULL,
	"tipo" text NOT NULL,
	"descricao" text,
	"referencia" text,
	"valor" numeric(12, 2) NOT NULL,
	"meio" text,
	"situacao" text DEFAULT 'divergente' NOT NULL,
	"cobranca_id" uuid,
	"conta_id" uuid,
	"importado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mp_movimentos_chave_unique" UNIQUE("chave")
);
--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD CONSTRAINT "contas_pagar_aprovada_por_usuarios_id_fk" FOREIGN KEY ("aprovada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contas_pagar" ADD CONSTRAINT "contas_pagar_criada_por_usuarios_id_fk" FOREIGN KEY ("criada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contas_pagar_status_vencimento_index" ON "contas_pagar" USING btree ("status","vencimento");--> statement-breakpoint
CREATE INDEX "contas_pagar_linha_digitavel_index" ON "contas_pagar" USING btree ("linha_digitavel");--> statement-breakpoint
CREATE INDEX "mp_movimentos_data_index" ON "mp_movimentos" USING btree ("data");--> statement-breakpoint
CREATE INDEX "mp_movimentos_situacao_index" ON "mp_movimentos" USING btree ("situacao");