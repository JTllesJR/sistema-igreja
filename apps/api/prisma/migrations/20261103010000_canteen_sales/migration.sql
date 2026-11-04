-- CreateEnum
CREATE TYPE "canteen_payment_method" AS ENUM ('CASH', 'PIX', 'CARD', 'CREDIT');

-- CreateTable
CREATE TABLE "canteen_cash_session" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "opening_cents" INTEGER NOT NULL,
    "opened_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "canteen_cash_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_sale" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "method" "canteen_payment_method" NOT NULL,
    "member_id" UUID,
    "sold_by" UUID NOT NULL,
    "sold_at" TIMESTAMPTZ(3) NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by" UUID,
    "cancel_reason" TEXT,

    CONSTRAINT "canteen_sale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_sale_item" (
    "organization_id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_cents" INTEGER NOT NULL,

    CONSTRAINT "canteen_sale_item_pkey" PRIMARY KEY ("sale_id","position")
);

-- CreateTable
CREATE TABLE "canteen_credit_payment" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "member_id" UUID NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "method" "canteen_payment_method" NOT NULL,
    "received_by" UUID NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by" UUID,
    "cancel_reason" TEXT,

    CONSTRAINT "canteen_credit_payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_credit_limit" (
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "limit_cents" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "canteen_credit_limit_pkey" PRIMARY KEY ("organization_id","congregation_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "canteen_cash_session_organization_id_id_key" ON "canteen_cash_session"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_cash_session_organization_id_congregation_id_id_key" ON "canteen_cash_session"("organization_id", "congregation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_cash_session_organization_id_congregation_id_date_key" ON "canteen_cash_session"("organization_id", "congregation_id", "date");

-- CreateIndex
CREATE INDEX "canteen_sale_organization_id_session_id_sold_at_idx" ON "canteen_sale"("organization_id", "session_id", "sold_at");

-- CreateIndex
CREATE INDEX "canteen_sale_organization_id_congregation_id_member_id_idx" ON "canteen_sale"("organization_id", "congregation_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_sale_organization_id_id_key" ON "canteen_sale"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_sale_item_sale_id_product_id_key" ON "canteen_sale_item"("sale_id", "product_id");

-- CreateIndex
CREATE INDEX "canteen_credit_payment_organization_id_session_id_received__idx" ON "canteen_credit_payment"("organization_id", "session_id", "received_at");

-- CreateIndex
CREATE INDEX "canteen_credit_payment_organization_id_congregation_id_memb_idx" ON "canteen_credit_payment"("organization_id", "congregation_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_credit_payment_organization_id_id_key" ON "canteen_credit_payment"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "canteen_cash_session" ADD CONSTRAINT "canteen_cash_session_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_cash_session" ADD CONSTRAINT "canteen_cash_session_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_sale" ADD CONSTRAINT "canteen_sale_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_sale" ADD CONSTRAINT "canteen_sale_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_sale" ADD CONSTRAINT "canteen_sale_organization_id_congregation_id_session_id_fkey" FOREIGN KEY ("organization_id", "congregation_id", "session_id") REFERENCES "canteen_cash_session"("organization_id", "congregation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_sale" ADD CONSTRAINT "canteen_sale_organization_id_member_id_fkey" FOREIGN KEY ("organization_id", "member_id") REFERENCES "member"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_sale_item" ADD CONSTRAINT "canteen_sale_item_organization_id_sale_id_fkey" FOREIGN KEY ("organization_id", "sale_id") REFERENCES "canteen_sale"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_sale_item" ADD CONSTRAINT "canteen_sale_item_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "canteen_product"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_credit_payment" ADD CONSTRAINT "canteen_credit_payment_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_credit_payment" ADD CONSTRAINT "canteen_credit_payment_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_credit_payment" ADD CONSTRAINT "canteen_credit_payment_organization_id_congregation_id_ses_fkey" FOREIGN KEY ("organization_id", "congregation_id", "session_id") REFERENCES "canteen_cash_session"("organization_id", "congregation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_credit_payment" ADD CONSTRAINT "canteen_credit_payment_organization_id_member_id_fkey" FOREIGN KEY ("organization_id", "member_id") REFERENCES "member"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_credit_limit" ADD CONSTRAINT "canteen_credit_limit_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_credit_limit" ADD CONSTRAINT "canteen_credit_limit_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Regras que o banco garante mesmo se o domínio falhar (ADR 0027, item 9).
ALTER TABLE "canteen_cash_session" ADD CONSTRAINT "canteen_cash_session_opening_not_negative" CHECK ("opening_cents" >= 0);
ALTER TABLE "canteen_sale_item" ADD CONSTRAINT "canteen_sale_item_quantity_range" CHECK ("quantity" BETWEEN 1 AND 99);
ALTER TABLE "canteen_sale_item" ADD CONSTRAINT "canteen_sale_item_price_positive" CHECK ("unit_price_cents" > 0);
ALTER TABLE "canteen_credit_payment" ADD CONSTRAINT "canteen_credit_payment_amount_positive" CHECK ("amount_cents" > 0);
ALTER TABLE "canteen_credit_limit" ADD CONSTRAINT "canteen_credit_limit_not_negative" CHECK ("limit_cents" >= 0);
-- Só o fiado leva membro; à vista é "cliente geral".
ALTER TABLE "canteen_sale" ADD CONSTRAINT "canteen_sale_member_only_on_credit" CHECK (("method" = 'CREDIT') = ("member_id" IS NOT NULL));
-- Recebimento de fiado nunca é "fiado".
ALTER TABLE "canteen_credit_payment" ADD CONSTRAINT "canteen_credit_payment_not_credit" CHECK ("method" <> 'CREDIT');
-- Cancelamento: as três colunas juntas, e com motivo.
ALTER TABLE "canteen_sale" ADD CONSTRAINT "canteen_sale_cancellation_complete" CHECK (
  ("cancelled_at" IS NULL AND "cancelled_by" IS NULL AND "cancel_reason" IS NULL)
  OR ("cancelled_at" IS NOT NULL AND "cancelled_by" IS NOT NULL AND btrim("cancel_reason") <> '')
);
ALTER TABLE "canteen_credit_payment" ADD CONSTRAINT "canteen_credit_payment_cancellation_complete" CHECK (
  ("cancelled_at" IS NULL AND "cancelled_by" IS NULL AND "cancel_reason" IS NULL)
  OR ("cancelled_at" IS NOT NULL AND "cancelled_by" IS NOT NULL AND btrim("cancel_reason") <> '')
);

-- Venda e recebimento são imutáveis: não se apagam, e a única mudança aceita é preencher o cancelamento, uma vez.
-- O mesmo código de erro dos outros gatilhos de imutabilidade (financial_entry, caixa da EBD).
CREATE FUNCTION "canteen_reject_change_except_cancellation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE'
     OR OLD."cancelled_at" IS NOT NULL
     OR NEW."cancelled_at" IS NULL
     OR (to_jsonb(NEW) - 'cancelled_at' - 'cancelled_by' - 'cancel_reason')
        IS DISTINCT FROM (to_jsonb(OLD) - 'cancelled_at' - 'cancelled_by' - 'cancel_reason') THEN
    RAISE EXCEPTION '% é imutável: só se cancela, uma vez (% recusado)', TG_TABLE_NAME, TG_OP
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "canteen_sale_immutable" BEFORE UPDATE OR DELETE ON "canteen_sale"
  FOR EACH ROW EXECUTE FUNCTION "canteen_reject_change_except_cancellation"();
CREATE TRIGGER "canteen_credit_payment_immutable" BEFORE UPDATE OR DELETE ON "canteen_credit_payment"
  FOR EACH ROW EXECUTE FUNCTION "canteen_reject_change_except_cancellation"();

-- Itens de venda nunca mudam.
CREATE FUNCTION "canteen_sale_item_reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'canteen_sale_item é imutável: % não é permitido', TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

CREATE TRIGGER "canteen_sale_item_immutable" BEFORE UPDATE OR DELETE ON "canteen_sale_item"
  FOR EACH ROW EXECUTE FUNCTION "canteen_sale_item_reject_change"();
