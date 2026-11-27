-- Cantina, fatia 2 (ADR 0033): clientes da Cantina (quem compra e não é membro). Dado pessoal: nome e telefone.
-- Sem nome único (homônimos existem). Não toca nos índices manuais de congregation (ADR 0009).

-- CreateTable
CREATE TABLE "canteen_customer" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "phone" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "canteen_customer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "canteen_customer_organization_id_congregation_id_name_key_idx" ON "canteen_customer"("organization_id", "congregation_id", "name_key");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_customer_organization_id_id_key" ON "canteen_customer"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "canteen_customer" ADD CONSTRAINT "canteen_customer_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_customer" ADD CONSTRAINT "canteen_customer_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
