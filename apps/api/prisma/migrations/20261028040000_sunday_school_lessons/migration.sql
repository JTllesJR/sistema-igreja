-- CreateEnum
CREATE TYPE "sunday_school_lesson_status" AS ENUM ('OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "sunday_school_lesson" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" "sunday_school_lesson_status" NOT NULL,
    "closed_by" UUID,
    "closed_at" TIMESTAMPTZ(3),
    "reopen_reason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sunday_school_lesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sunday_school_lesson_class" (
    "organization_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "visitors" INTEGER NOT NULL,
    "offering_cents" INTEGER NOT NULL,

    CONSTRAINT "sunday_school_lesson_class_pkey" PRIMARY KEY ("lesson_id","class_id")
);

-- CreateTable
CREATE TABLE "sunday_school_attendance" (
    "organization_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,

    CONSTRAINT "sunday_school_attendance_pkey" PRIMARY KEY ("lesson_id","student_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_lesson_organization_id_id_key" ON "sunday_school_lesson"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_lesson_organization_id_congregation_id_date_key" ON "sunday_school_lesson"("organization_id", "congregation_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_lesson_class_organization_id_lesson_id_class__key" ON "sunday_school_lesson_class"("organization_id", "lesson_id", "class_id");

-- AddForeignKey
ALTER TABLE "sunday_school_lesson" ADD CONSTRAINT "sunday_school_lesson_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_lesson" ADD CONSTRAINT "sunday_school_lesson_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_lesson_class" ADD CONSTRAINT "sunday_school_lesson_class_organization_id_lesson_id_fkey" FOREIGN KEY ("organization_id", "lesson_id") REFERENCES "sunday_school_lesson"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_lesson_class" ADD CONSTRAINT "sunday_school_lesson_class_organization_id_class_id_fkey" FOREIGN KEY ("organization_id", "class_id") REFERENCES "sunday_school_class"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_attendance" ADD CONSTRAINT "sunday_school_attendance_organization_id_lesson_id_class_i_fkey" FOREIGN KEY ("organization_id", "lesson_id", "class_id") REFERENCES "sunday_school_lesson_class"("organization_id", "lesson_id", "class_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_attendance" ADD CONSTRAINT "sunday_school_attendance_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "sunday_school_student"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Regras do domínio que o banco também garante (ADR 0025). O Prisma não expressa CHECK no schema.
ALTER TABLE "sunday_school_lesson_class" ADD CONSTRAINT "sunday_school_lesson_class_not_negative" CHECK ("visitors" >= 0 AND "offering_cents" >= 0);
-- Fechado tem quem fechou e quando; aberto não tem.
ALTER TABLE "sunday_school_lesson" ADD CONSTRAINT "sunday_school_lesson_closed_has_author" CHECK (("status" = 'CLOSED') = ("closed_by" IS NOT NULL AND "closed_at" IS NOT NULL));
