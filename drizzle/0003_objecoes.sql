CREATE TABLE "objecao_ocorrencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversa_id" uuid,
	"mensagem_id" uuid,
	"categoria" text NOT NULL,
	"texto" text NOT NULL,
	"objecao_id" uuid,
	"situacao" text DEFAULT 'nova' NOT NULL,
	"em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "objecao_ocorrencias_mensagemId_unique" UNIQUE("mensagem_id")
);
--> statement-breakpoint
ALTER TABLE "objecoes" ALTER COLUMN "versao" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "objecao_versoes" ADD COLUMN "aprovada_por" uuid;--> statement-breakpoint
ALTER TABLE "objecoes" ADD COLUMN "numero" serial NOT NULL;--> statement-breakpoint
ALTER TABLE "objecoes" ADD COLUMN "proposta" text;--> statement-breakpoint
ALTER TABLE "objecoes" ADD COLUMN "origem" text;--> statement-breakpoint
ALTER TABLE "objecoes" ADD COLUMN "motivo_devolucao" text;--> statement-breakpoint
ALTER TABLE "objecoes" ADD COLUMN "enviada_por" uuid;--> statement-breakpoint
ALTER TABLE "objecoes" ADD COLUMN "enviada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "objecoes" ADD COLUMN "criada_por" uuid;--> statement-breakpoint
ALTER TABLE "objecao_ocorrencias" ADD CONSTRAINT "objecao_ocorrencias_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objecao_ocorrencias" ADD CONSTRAINT "objecao_ocorrencias_mensagem_id_mensagens_id_fk" FOREIGN KEY ("mensagem_id") REFERENCES "public"."mensagens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objecao_ocorrencias" ADD CONSTRAINT "objecao_ocorrencias_objecao_id_objecoes_id_fk" FOREIGN KEY ("objecao_id") REFERENCES "public"."objecoes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "objecao_ocorrencias_situacao_categoria_index" ON "objecao_ocorrencias" USING btree ("situacao","categoria");--> statement-breakpoint
ALTER TABLE "objecao_versoes" ADD CONSTRAINT "objecao_versoes_aprovada_por_usuarios_id_fk" FOREIGN KEY ("aprovada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objecoes" ADD CONSTRAINT "objecoes_enviada_por_usuarios_id_fk" FOREIGN KEY ("enviada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objecoes" ADD CONSTRAINT "objecoes_criada_por_usuarios_id_fk" FOREIGN KEY ("criada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objecoes" ADD CONSTRAINT "objecoes_numero_unique" UNIQUE("numero");