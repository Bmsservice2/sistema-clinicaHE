CREATE TABLE "estoque_itens" (
	"item_id" integer PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"apresentacao" text,
	"marca" text,
	"minimo_medx" numeric(14, 3),
	"saldo" numeric(14, 3) NOT NULL,
	"abaixo_do_minimo" boolean DEFAULT false NOT NULL,
	"proximo_vencimento" date,
	"oculto" boolean DEFAULT false NOT NULL,
	"saldos" jsonb,
	"prazo_entrega_dias" integer,
	"observacao" text,
	"lido_em" timestamp with time zone,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "estoque_lotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" integer NOT NULL,
	"lote" text,
	"validade" date,
	"saldo" numeric(14, 3) NOT NULL,
	"vencido" boolean DEFAULT false NOT NULL,
	"sugerido_fefo" boolean DEFAULT false NOT NULL,
	"lido_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "estoque_saldos" (
	"item_id" integer NOT NULL,
	"dia" date NOT NULL,
	"saldo" numeric(14, 3) NOT NULL,
	"lido_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "estoque_lotes_item_id_index" ON "estoque_lotes" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "estoque_lotes_validade_index" ON "estoque_lotes" USING btree ("validade");--> statement-breakpoint
CREATE UNIQUE INDEX "estoque_saldos_item_id_dia_index" ON "estoque_saldos" USING btree ("item_id","dia");