-- CreateEnum
CREATE TYPE "canteen_movement_reason" AS ENUM ('PURCHASE', 'CONSUMPTION', 'LOSS');

-- CreateTable
CREATE TABLE "canteen_product" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "canteen_product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_supply" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "cost_cents" INTEGER NOT NULL,
    "minimum_milli" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "canteen_supply_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_stock_movement" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "supply_id" UUID NOT NULL,
    "reason" "canteen_movement_reason" NOT NULL,
    "quantity_milli" INTEGER NOT NULL,
    "note" TEXT,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "canteen_stock_movement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "canteen_product_organization_id_id_key" ON "canteen_product"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_product_organization_id_congregation_id_name_key_key" ON "canteen_product"("organization_id", "congregation_id", "name_key");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_supply_organization_id_id_key" ON "canteen_supply"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_supply_organization_id_congregation_id_name_key_key" ON "canteen_supply"("organization_id", "congregation_id", "name_key");

-- CreateIndex
CREATE INDEX "canteen_stock_movement_organization_id_congregation_id_idx" ON "canteen_stock_movement"("organization_id", "congregation_id");

-- AddForeignKey
ALTER TABLE "canteen_product" ADD CONSTRAINT "canteen_product_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_product" ADD CONSTRAINT "canteen_product_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_supply" ADD CONSTRAINT "canteen_supply_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_supply" ADD CONSTRAINT "canteen_supply_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_stock_movement" ADD CONSTRAINT "canteen_stock_movement_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_stock_movement" ADD CONSTRAINT "canteen_stock_movement_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_stock_movement" ADD CONSTRAINT "canteen_stock_movement_organization_id_supply_id_fkey" FOREIGN KEY ("organization_id", "supply_id") REFERENCES "canteen_supply"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Regras que o banco garante mesmo se o domínio falhar (ADR 0027): preço positivo, custo e mínimo não negativos,
-- unidade da lista, movimento com quantidade positiva e perda sempre com o motivo.
ALTER TABLE "canteen_product" ADD CONSTRAINT "canteen_product_price_positive" CHECK ("price_cents" > 0);
ALTER TABLE "canteen_supply" ADD CONSTRAINT "canteen_supply_cost_not_negative" CHECK ("cost_cents" >= 0);
ALTER TABLE "canteen_supply" ADD CONSTRAINT "canteen_supply_minimum_not_negative" CHECK ("minimum_milli" >= 0);
ALTER TABLE "canteen_supply" ADD CONSTRAINT "canteen_supply_unit_known" CHECK ("unit" IN ('un', 'kg', 'g', 'l', 'ml', 'pct', 'cx'));
ALTER TABLE "canteen_stock_movement" ADD CONSTRAINT "canteen_stock_movement_quantity_positive" CHECK ("quantity_milli" > 0);
ALTER TABLE "canteen_stock_movement" ADD CONSTRAINT "canteen_stock_movement_loss_has_note" CHECK ("reason" <> 'LOSS' OR btrim(coalesce("note", '')) <> '');
