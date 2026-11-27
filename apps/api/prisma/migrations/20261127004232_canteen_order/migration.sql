-- Cantina, fatia 3 (ADR 0033): pedidos. "Recebido" é derivado: ter uma venda não cancelada com o order_id.
-- Não toca nos índices manuais de congregation (ADR 0009).

-- CreateEnum
CREATE TYPE "CanteenOrderStatus" AS ENUM ('OPEN', 'CANCELLED');

-- AlterTable
ALTER TABLE "canteen_sale" ADD COLUMN     "order_id" UUID;

-- CreateTable
CREATE TABLE "canteen_order" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "member_id" UUID,
    "customer_id" UUID,
    "customer_name" TEXT,
    "status" "CanteenOrderStatus" NOT NULL DEFAULT 'OPEN',
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "cancelled_by" UUID,
    "cancelled_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "canteen_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_order_item" (
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_cents" INTEGER NOT NULL,

    CONSTRAINT "canteen_order_item_pkey" PRIMARY KEY ("order_id","position")
);

-- CreateIndex
CREATE INDEX "canteen_order_organization_id_congregation_id_status_idx" ON "canteen_order"("organization_id", "congregation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_order_organization_id_id_key" ON "canteen_order"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_order_organization_id_congregation_id_number_key" ON "canteen_order"("organization_id", "congregation_id", "number");

-- AddForeignKey
ALTER TABLE "canteen_order" ADD CONSTRAINT "canteen_order_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_order" ADD CONSTRAINT "canteen_order_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_order" ADD CONSTRAINT "canteen_order_organization_id_member_id_fkey" FOREIGN KEY ("organization_id", "member_id") REFERENCES "member"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_order" ADD CONSTRAINT "canteen_order_organization_id_customer_id_fkey" FOREIGN KEY ("organization_id", "customer_id") REFERENCES "canteen_customer"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_order_item" ADD CONSTRAINT "canteen_order_item_organization_id_order_id_fkey" FOREIGN KEY ("organization_id", "order_id") REFERENCES "canteen_order"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_order_item" ADD CONSTRAINT "canteen_order_item_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "canteen_product"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_sale" ADD CONSTRAINT "canteen_sale_organization_id_order_id_fkey" FOREIGN KEY ("organization_id", "order_id") REFERENCES "canteen_order"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Manual (o Prisma não expressa): no máximo UMA venda valendo por pedido. Dois toques em "Receber" ao mesmo tempo: o
-- segundo bate aqui e vira "Este pedido já foi recebido.". Cancelar a venda libera o pedido para ser recebido de novo.
CREATE UNIQUE INDEX "canteen_sale_order_id_active_key" ON "canteen_sale"("order_id")
  WHERE "order_id" IS NOT NULL AND "cancelled_at" IS NULL;

-- Manual: exatamente um comprador (membro, cliente da Cantina ou nome digitado).
ALTER TABLE "canteen_order" ADD CONSTRAINT "canteen_order_one_buyer"
  CHECK (num_nonnulls("member_id", "customer_id", "customer_name") = 1);

-- Manual: as mesmas faixas do item da venda.
ALTER TABLE "canteen_order_item" ADD CONSTRAINT "canteen_order_item_quantity_range" CHECK ("quantity" BETWEEN 1 AND 99);
ALTER TABLE "canteen_order_item" ADD CONSTRAINT "canteen_order_item_price_positive" CHECK ("unit_price_cents" > 0);
