-- Cantina, fatia 1 (ADR 0033): categorias do cardápio e foto do produto.
-- A categoria é por congregação; a chave composta impede produto apontar para categoria de outra congregação.
-- A foto aponta para stored_file como a foto de perfil (ADR 0029). Não toca nos índices manuais de congregation (ADR 0009).

-- AlterTable
ALTER TABLE "canteen_product" ADD COLUMN     "category_id" UUID,
ADD COLUMN     "photo_file_id" UUID;

-- CreateTable
CREATE TABLE "canteen_category" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "canteen_category_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "canteen_category_organization_id_id_key" ON "canteen_category"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_category_organization_id_congregation_id_id_key" ON "canteen_category"("organization_id", "congregation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_category_organization_id_congregation_id_name_key_key" ON "canteen_category"("organization_id", "congregation_id", "name_key");

-- CreateIndex
CREATE INDEX "canteen_product_organization_id_category_id_idx" ON "canteen_product"("organization_id", "category_id");

-- AddForeignKey
ALTER TABLE "canteen_product" ADD CONSTRAINT "canteen_product_organization_id_congregation_id_category_i_fkey" FOREIGN KEY ("organization_id", "congregation_id", "category_id") REFERENCES "canteen_category"("organization_id", "congregation_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_product" ADD CONSTRAINT "canteen_product_organization_id_photo_file_id_fkey" FOREIGN KEY ("organization_id", "photo_file_id") REFERENCES "stored_file"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_category" ADD CONSTRAINT "canteen_category_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_category" ADD CONSTRAINT "canteen_category_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
