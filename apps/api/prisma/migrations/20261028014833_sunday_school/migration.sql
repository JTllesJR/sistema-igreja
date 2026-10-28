-- CreateEnum
CREATE TYPE "sunday_school_term_role" AS ENUM ('SUPERINTENDENT_1', 'SUPERINTENDENT_2', 'SUPERINTENDENT_3', 'SECRETARY', 'TEACHER');

-- CreateTable
CREATE TABLE "sunday_school_class" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sunday_school_class_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sunday_school_student" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "member_id" UUID,
    "guest_name" TEXT,
    "guest_phone" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sunday_school_student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sunday_school_enrollment" (
    "organization_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,

    CONSTRAINT "sunday_school_enrollment_pkey" PRIMARY KEY ("student_id","starts_on")
);

-- CreateTable
CREATE TABLE "sunday_school_term" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "congregation_id" UUID NOT NULL,
    "role" "sunday_school_term_role" NOT NULL,
    "member_id" UUID NOT NULL,
    "class_id" UUID,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sunday_school_term_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_class_organization_id_id_key" ON "sunday_school_class"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_class_organization_id_congregation_id_name_ke_key" ON "sunday_school_class"("organization_id", "congregation_id", "name_key");

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_student_organization_id_id_key" ON "sunday_school_student"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sunday_school_student_organization_id_congregation_id_membe_key" ON "sunday_school_student"("organization_id", "congregation_id", "member_id");

-- CreateIndex
CREATE INDEX "sunday_school_enrollment_organization_id_class_id_idx" ON "sunday_school_enrollment"("organization_id", "class_id");

-- CreateIndex
CREATE INDEX "sunday_school_term_organization_id_congregation_id_starts_o_idx" ON "sunday_school_term"("organization_id", "congregation_id", "starts_on");

-- AddForeignKey
ALTER TABLE "sunday_school_class" ADD CONSTRAINT "sunday_school_class_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_class" ADD CONSTRAINT "sunday_school_class_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_student" ADD CONSTRAINT "sunday_school_student_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_student" ADD CONSTRAINT "sunday_school_student_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_student" ADD CONSTRAINT "sunday_school_student_organization_id_member_id_fkey" FOREIGN KEY ("organization_id", "member_id") REFERENCES "member"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_enrollment" ADD CONSTRAINT "sunday_school_enrollment_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "sunday_school_student"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_enrollment" ADD CONSTRAINT "sunday_school_enrollment_organization_id_class_id_fkey" FOREIGN KEY ("organization_id", "class_id") REFERENCES "sunday_school_class"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_term" ADD CONSTRAINT "sunday_school_term_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_term" ADD CONSTRAINT "sunday_school_term_organization_id_congregation_id_fkey" FOREIGN KEY ("organization_id", "congregation_id") REFERENCES "congregation"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_term" ADD CONSTRAINT "sunday_school_term_organization_id_member_id_fkey" FOREIGN KEY ("organization_id", "member_id") REFERENCES "member"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sunday_school_term" ADD CONSTRAINT "sunday_school_term_organization_id_class_id_fkey" FOREIGN KEY ("organization_id", "class_id") REFERENCES "sunday_school_class"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Regras do domínio que o banco também garante (ADR 0025). O Prisma não expressa CHECK no schema.
-- Aluno é membro (só member_id) OU não membro (guest_name), nunca os dois nem nenhum.
ALTER TABLE "sunday_school_student" ADD CONSTRAINT "sunday_school_student_member_or_guest" CHECK (("member_id" IS NULL) = ("guest_name" IS NOT NULL));
ALTER TABLE "sunday_school_enrollment" ADD CONSTRAINT "sunday_school_enrollment_ends_after_starts" CHECK ("ends_on" IS NULL OR "ends_on" >= "starts_on");
-- Só professor tem classe.
ALTER TABLE "sunday_school_term" ADD CONSTRAINT "sunday_school_term_class_only_for_teacher" CHECK (("role" = 'TEACHER') = ("class_id" IS NOT NULL));
ALTER TABLE "sunday_school_term" ADD CONSTRAINT "sunday_school_term_ends_after_starts" CHECK ("ends_on" IS NULL OR "ends_on" >= "starts_on");
