CREATE TABLE "fornecedor_ocorrencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fornecedor_id" uuid NOT NULL,
	"pedido_id" uuid,
	"tipo" text NOT NULL,
	"descricao" text,
	"automatica" boolean DEFAULT false NOT NULL,
	"registrada_por" uuid,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "estoque_itens" ADD COLUMN "fornecedor_alternativo_id" uuid;--> statement-breakpoint
ALTER TABLE "fornecedores" ADD COLUMN "bloqueado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fornecedores" ADD COLUMN "motivo_bloqueio" text;--> statement-breakpoint
ALTER TABLE "fornecedores" ADD COLUMN "bloqueado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fornecedores" ADD COLUMN "canal_pedido" text;--> statement-breakpoint
ALTER TABLE "fornecedores" ADD COLUMN "receita_no_pedido" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fornecedores" ADD COLUMN "pedido_minimo" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "fornecedores" ADD COLUMN "dias_entrega" integer[];--> statement-breakpoint
ALTER TABLE "fornecedor_ocorrencias" ADD CONSTRAINT "fornecedor_ocorrencias_fornecedor_id_fornecedores_id_fk" FOREIGN KEY ("fornecedor_id") REFERENCES "public"."fornecedores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fornecedor_ocorrencias" ADD CONSTRAINT "fornecedor_ocorrencias_pedido_id_pedidos_compra_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos_compra"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fornecedor_ocorrencias" ADD CONSTRAINT "fornecedor_ocorrencias_registrada_por_usuarios_id_fk" FOREIGN KEY ("registrada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fornecedor_ocorrencias_fornecedor_id_em_index" ON "fornecedor_ocorrencias" USING btree ("fornecedor_id","em");--> statement-breakpoint
CREATE UNIQUE INDEX "fornecedor_ocorrencias_automatica_uq" ON "fornecedor_ocorrencias" USING btree ("pedido_id","tipo") WHERE "fornecedor_ocorrencias"."automatica";