CREATE TABLE "fornecedores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"contato" text,
	"telefone" text,
	"email" text,
	"prazo_entrega_dias" integer,
	"observacao" text,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pedido_itens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pedido_id" uuid NOT NULL,
	"item_id" integer NOT NULL,
	"nome" text NOT NULL,
	"apresentacao" text,
	"quantidade_sugerida" numeric(14, 3),
	"quantidade" numeric(14, 3) NOT NULL,
	"custo_unitario" numeric(12, 2),
	"controlado" boolean DEFAULT false NOT NULL,
	"recebido" numeric(14, 3) DEFAULT '0' NOT NULL,
	"saldo_no_envio" numeric(14, 3)
);
--> statement-breakpoint
CREATE TABLE "pedidos_compra" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"numero" serial NOT NULL,
	"fornecedor_id" uuid,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"observacao" text,
	"receita_nome" text,
	"receita_tipo" text,
	"receita" text,
	"criado_por" uuid,
	"enviado_para_aprovacao_em" timestamp with time zone,
	"aprovado_por" uuid,
	"aprovado_em" timestamp with time zone,
	"motivo_devolucao" text,
	"enviado_em" timestamp with time zone,
	"enviado_como" text,
	"enviado_por" uuid,
	"previsao_entrega" date,
	"entregue_em" timestamp with time zone,
	"cancelado_motivo" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pedidos_compra_numero_unique" UNIQUE("numero")
);
--> statement-breakpoint
ALTER TABLE "estoque_itens" ADD COLUMN "fornecedor_id" uuid;--> statement-breakpoint
ALTER TABLE "estoque_itens" ADD COLUMN "controlado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "estoque_itens" ADD COLUMN "custo_unitario" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "pedido_itens" ADD CONSTRAINT "pedido_itens_pedido_id_pedidos_compra_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos_compra"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_compra" ADD CONSTRAINT "pedidos_compra_fornecedor_id_fornecedores_id_fk" FOREIGN KEY ("fornecedor_id") REFERENCES "public"."fornecedores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_compra" ADD CONSTRAINT "pedidos_compra_criado_por_usuarios_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_compra" ADD CONSTRAINT "pedidos_compra_aprovado_por_usuarios_id_fk" FOREIGN KEY ("aprovado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_compra" ADD CONSTRAINT "pedidos_compra_enviado_por_usuarios_id_fk" FOREIGN KEY ("enviado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pedido_itens_pedido_id_index" ON "pedido_itens" USING btree ("pedido_id");--> statement-breakpoint
CREATE INDEX "pedido_itens_item_id_index" ON "pedido_itens" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "pedidos_compra_status_index" ON "pedidos_compra" USING btree ("status");