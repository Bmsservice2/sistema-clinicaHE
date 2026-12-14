CREATE TABLE "modulos" (
	"chave" text PRIMARY KEY NOT NULL,
	"ativo" boolean NOT NULL,
	"atualizado_por" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "modulos" ADD CONSTRAINT "modulos_atualizado_por_usuarios_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;