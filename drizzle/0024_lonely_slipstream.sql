ALTER TABLE "auditoria" DROP CONSTRAINT "auditoria_usuario_id_usuarios_id_fk";
--> statement-breakpoint
ALTER TABLE "auditoria" ADD COLUMN "usuario_nome" text;--> statement-breakpoint
ALTER TABLE "auditoria" ADD COLUMN "usuario_perfil" text;--> statement-breakpoint
UPDATE "auditoria" a SET "usuario_nome" = u."nome", "usuario_perfil" = u."perfil"::text FROM "usuarios" u WHERE u."id" = a."usuario_id";--> statement-breakpoint
CREATE OR REPLACE FUNCTION auditoria_somente_inserir() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A auditoria não pode ser alterada nem apagada.';
END;
$$;--> statement-breakpoint
DROP TRIGGER IF EXISTS auditoria_imutavel ON "auditoria";--> statement-breakpoint
CREATE TRIGGER auditoria_imutavel BEFORE UPDATE OR DELETE ON "auditoria" FOR EACH ROW EXECUTE FUNCTION auditoria_somente_inserir();--> statement-breakpoint
DROP TRIGGER IF EXISTS auditoria_sem_truncate ON "auditoria";--> statement-breakpoint
CREATE TRIGGER auditoria_sem_truncate BEFORE TRUNCATE ON "auditoria" FOR EACH STATEMENT EXECUTE FUNCTION auditoria_somente_inserir();
