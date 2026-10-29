-- CreateEnum
CREATE TYPE "sunday_school_cash_direction" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "sunday_school_magazine_kind" AS ENUM ('RECEIVED', 'DISTRIBUTED');

-- CreateTable
CREATE TABLE "sunday_school_cash_entry" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "direction" "sunday_school_cash_direction" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "reverses_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sunday_school_cash_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sunday_school_magazine_movement" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "quarter" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "sunday_school_magazine_kind" NOT NULL,
    "class_id" UUID,
    "quantity" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sunday_school_magazine_movement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_cash_entry_reverses_id_key" ON "sunday_school_cash_entry"("reverses_id");

-- CreateIndex
CREATE INDEX "sunday_school_cash_entry_organization_id_congregation_id_da_idx" ON "sunday_school_cash_entry"("organization_id", "congregation_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_cash_entry_organization_id_id_key" ON "sunday_school_cash_entry"("organization_id", "id");

-- CreateIndex
CREATE INDEX "sunday_school_magazine_movement_organization_id_congregatio_idx" ON "sunday_school_magazine_movement"("organization_id", "congregation_id", "quarter");

-- AddForeignKey
ALTER TABLE "sunday_school_cash_entry" ADD CONSTRAINT "sunday_school_cash_entry_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_cash_entry" ADD CONSTRAINT "sunday_school_cash_entry_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_cash_entry" ADD CONSTRAINT "sunday_school_cash_entry_organization_id_reverses_id_fkey" FOREIGN KEY ("organization_id", "reverses_id") REFERENCES "sunday_school_cash_entry"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_magazine_movement" ADD CONSTRAINT "sunday_school_magazine_movement_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_magazine_movement" ADD CONSTRAINT "sunday_school_magazine_movement_organization_id_congregati_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_magazine_movement" ADD CONSTRAINT "sunday_school_magazine_movement_organization_id_class_id_fkey" FOREIGN KEY ("organization_id", "class_id") REFERENCES "sunday_school_class"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Regras do domínio que o banco também garante (ADR 0025). O Prisma não expressa CHECK no schema.
ALTER TABLE "sunday_school_cash_entry" ADD CONSTRAINT "sunday_school_cash_entry_positive" CHECK ("amount_cents" > 0);
ALTER TABLE "sunday_school_magazine_movement" ADD CONSTRAINT "sunday_school_magazine_movement_positive" CHECK ("quantity" > 0);
-- Só a entrega tem classe.
ALTER TABLE "sunday_school_magazine_movement" ADD CONSTRAINT "sunday_school_magazine_movement_class_on_delivery" CHECK (("kind" = 'DISTRIBUTED') = ("class_id" IS NOT NULL));
