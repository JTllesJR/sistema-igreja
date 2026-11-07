-- CreateEnum
CREATE TYPE "canteen_cash_entry_kind" AS ENUM ('SUPPLY', 'WITHDRAWAL', 'EXPENSE');

-- AlterTable
ALTER TABLE "canteen_cash_session" ADD COLUMN     "closed_at" TIMESTAMPTZ(3),
ADD COLUMN     "closed_by" UUID,
ADD COLUMN     "closing_note" TEXT,
ADD COLUMN     "counted_cents" INTEGER,
ADD COLUMN     "expected_cents" INTEGER;

-- CreateTable
CREATE TABLE "canteen_cash_entry" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "kind" "canteen_cash_entry_kind" NOT NULL,
    "method" "canteen_payment_method" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "reverses_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "canteen_cash_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "canteen_cash_entry_reverses_id_key" ON "canteen_cash_entry"("reverses_id");

-- CreateIndex
CREATE INDEX "canteen_cash_entry_organization_id_session_id_created_at_idx" ON "canteen_cash_entry"("organization_id", "session_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_cash_entry_organization_id_id_key" ON "canteen_cash_entry"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "canteen_cash_entry" ADD CONSTRAINT "canteen_cash_entry_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_cash_entry" ADD CONSTRAINT "canteen_cash_entry_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_cash_entry" ADD CONSTRAINT "canteen_cash_entry_organization_id_congregation_id_session_fkey" FOREIGN KEY ("organization_id", "congregation_id", "session_id") REFERENCES "canteen_cash_session"("organization_id", "congregation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_cash_entry" ADD CONSTRAINT "canteen_cash_entry_organization_id_reverses_id_fkey" FOREIGN KEY ("organization_id", "reverses_id") REFERENCES "canteen_cash_entry"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Regras que o banco garante mesmo se o domínio falhar (ADR 0027, item 10).
ALTER TABLE "canteen_cash_entry" ADD CONSTRAINT "canteen_cash_entry_amount_positive" CHECK ("amount_cents" > 0);
ALTER TABLE "canteen_cash_entry" ADD CONSTRAINT "canteen_cash_entry_not_credit" CHECK ("method" <> 'CREDIT');
-- Reforço e sangria são sempre em dinheiro.
ALTER TABLE "canteen_cash_entry" ADD CONSTRAINT "canteen_cash_entry_drawer_is_cash" CHECK ("kind" = 'EXPENSE' OR "method" = 'CASH');
ALTER TABLE "canteen_cash_entry" ADD CONSTRAINT "canteen_cash_entry_description_present" CHECK (btrim("description") <> '');
-- Fechamento: quando, quem, esperado e contado juntos (a observação é opcional); contado nunca negativo.
ALTER TABLE "canteen_cash_session" ADD CONSTRAINT "canteen_cash_session_closing_complete" CHECK (
  ("closed_at" IS NULL AND "closed_by" IS NULL AND "expected_cents" IS NULL AND "counted_cents" IS NULL AND "closing_note" IS NULL)
  OR ("closed_at" IS NOT NULL AND "closed_by" IS NOT NULL AND "expected_cents" IS NOT NULL AND "counted_cents" IS NOT NULL)
);
ALTER TABLE "canteen_cash_session" ADD CONSTRAINT "canteen_cash_session_counted_not_negative" CHECK ("counted_cents" >= 0);

-- O caixa não se apaga; a única mudança aceita é fechar, uma vez.
CREATE FUNCTION "canteen_cash_session_reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE'
     OR OLD."closed_at" IS NOT NULL
     OR NEW."closed_at" IS NULL
     OR (to_jsonb(NEW) - 'closed_at' - 'closed_by' - 'expected_cents' - 'counted_cents' - 'closing_note')
        IS DISTINCT FROM (to_jsonb(OLD) - 'closed_at' - 'closed_by' - 'expected_cents' - 'counted_cents' - 'closing_note') THEN
    RAISE EXCEPTION 'canteen_cash_session é imutável: só se fecha, uma vez (% recusado)', TG_OP
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "canteen_cash_session_immutable" BEFORE UPDATE OR DELETE ON "canteen_cash_session"
  FOR EACH ROW EXECUTE FUNCTION "canteen_cash_session_reject_change"();

-- Movimento do caixa nunca muda: errou, estorna.
CREATE FUNCTION "canteen_cash_entry_reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'canteen_cash_entry é imutável: % não é permitido', TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

CREATE TRIGGER "canteen_cash_entry_immutable" BEFORE UPDATE OR DELETE ON "canteen_cash_entry"
  FOR EACH ROW EXECUTE FUNCTION "canteen_cash_entry_reject_change"();
