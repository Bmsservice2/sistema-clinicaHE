CREATE TABLE "reabordagem_envios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reabordagem_id" uuid NOT NULL,
	"passo" integer NOT NULL,
	"situacao" text NOT NULL,
	"mensagem_id" uuid,
	"template" text,
	"texto" text,
	"decidido_por" uuid,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reabordagens" ADD COLUMN "objecao_categoria" text;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD COLUMN "resposta_numero" integer;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD COLUMN "cobranca_id" uuid;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD COLUMN "cadencia_dias" integer[];--> statement-breakpoint
ALTER TABLE "reabordagens" ADD COLUMN "ultimo_envio_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD COLUMN "encerrada_motivo" text;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD COLUMN "automatica" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reabordagens" ADD COLUMN "criada_por" uuid;--> statement-breakpoint
ALTER TABLE "templates_whatsapp" ADD COLUMN "uso" text DEFAULT 'reabordagem' NOT NULL;--> statement-breakpoint
ALTER TABLE "templates_whatsapp" ADD COLUMN "aprovado_por" uuid;--> statement-breakpoint
ALTER TABLE "reabordagem_envios" ADD CONSTRAINT "reabordagem_envios_reabordagem_id_reabordagens_id_fk" FOREIGN KEY ("reabordagem_id") REFERENCES "public"."reabordagens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reabordagem_envios" ADD CONSTRAINT "reabordagem_envios_mensagem_id_mensagens_id_fk" FOREIGN KEY ("mensagem_id") REFERENCES "public"."mensagens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reabordagem_envios" ADD CONSTRAINT "reabordagem_envios_decidido_por_usuarios_id_fk" FOREIGN KEY ("decidido_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reabordagem_envios_reabordagem_id_index" ON "reabordagem_envios" USING btree ("reabordagem_id");--> statement-breakpoint
ALTER TABLE "reabordagens" ADD CONSTRAINT "reabordagens_criada_por_usuarios_id_fk" FOREIGN KEY ("criada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates_whatsapp" ADD CONSTRAINT "templates_whatsapp_aprovado_por_usuarios_id_fk" FOREIGN KEY ("aprovado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reabordagens_conversa_id_index" ON "reabordagens" USING btree ("conversa_id");