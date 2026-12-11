-- A auditoria continua imutável. Única exceção: a conta admin BMS pode apagar os próprios registros
-- (linhas gravadas com perfil "admin"). Alterar continua proibido, e apagar registro de qualquer outro perfil também.
CREATE OR REPLACE FUNCTION auditoria_somente_inserir() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD."usuario_perfil" = 'admin' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'A auditoria não pode ser alterada nem apagada.';
END;
$$;
