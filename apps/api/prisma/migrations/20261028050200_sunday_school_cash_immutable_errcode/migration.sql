-- Corrige o código de erro do gatilho do caixa da EBD: 'restrict_violation' (23001) é lido pelo Prisma como violação de chave
-- estrangeira e esconde a mensagem. Usa o mesmo dos outros gatilhos de imutabilidade (financial_entry, audit_log).
CREATE OR REPLACE FUNCTION "sunday_school_cash_entry_reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'sunday_school_cash_entry é imutável: % não é permitido', TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
