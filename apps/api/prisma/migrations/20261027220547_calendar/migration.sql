-- CreateEnum
CREATE TYPE "calendar_event_category" AS ENUM ('WORSHIP', 'MEETING', 'REHEARSAL', 'CONFERENCE', 'CELEBRATION', 'SUNDAY_SCHOOL', 'OTHER');

-- CreateEnum
CREATE TYPE "calendar_event_status" AS ENUM ('PLANNED', 'CONFIRMED', 'POSTPONED', 'CANCELLED', 'DONE');

-- CreateEnum
CREATE TYPE "recurrence_frequency" AS ENUM ('WEEKLY', 'MONTHLY', 'YEARLY');

-- CreateTable
CREATE TABLE "calendar_event" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "responsible" TEXT,
    "department" TEXT,
    "department_key" TEXT,
    "category" "calendar_event_category" NOT NULL,
    "is_public" BOOLEAN NOT NULL,
    "status" "calendar_event_status" NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "recurrence_frequency" "recurrence_frequency",
    "recurrence_until" DATE,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "calendar_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_event_override" (
    "organization_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "occurrence_date" DATE NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "location" TEXT,
    "status" "calendar_event_status" NOT NULL,

    CONSTRAINT "calendar_event_override_pkey" PRIMARY KEY ("event_id","occurrence_date")
);

-- CreateIndex
CREATE INDEX "calendar_event_organization_id_congregation_id_starts_at_idx" ON "calendar_event"("organization_id", "congregation_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_event_organization_id_id_key" ON "calendar_event"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "calendar_event" ADD CONSTRAINT "calendar_event_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_event" ADD CONSTRAINT "calendar_event_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_event_override" ADD CONSTRAINT "calendar_event_override_organization_id_event_id_fkey" FOREIGN KEY ("organization_id", "event_id") REFERENCES "calendar_event"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- O banco também garante a regra do domínio (ADR 0024): o fim vem depois do início. O Prisma não expressa CHECK no schema.
ALTER TABLE "calendar_event" ADD CONSTRAINT "calendar_event_ends_after_starts" CHECK ("ends_at" > "starts_at");
ALTER TABLE "calendar_event_override" ADD CONSTRAINT "calendar_event_override_ends_after_starts" CHECK ("ends_at" > "starts_at");
