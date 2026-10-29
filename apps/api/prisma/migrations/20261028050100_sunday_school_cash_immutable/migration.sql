-- O caixa da EBD é dinheiro: imutável também no banco, como o financial_entry (ADR 0005 e 0025). Correção é por estorno,
-- um lançamento novo. Nem UPDATE nem DELETE passam, mesmo contornando o código.
CREATE FUNCTION "sunday_school_cash_entry_reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'sunday_school_cash_entry é imutável: % não é permitido', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "sunday_school_cash_entry_immutable"
  BEFORE UPDATE OR DELETE ON "sunday_school_cash_entry"
  FOR EACH ROW EXECUTE FUNCTION "sunday_school_cash_entry_reject_change"();
