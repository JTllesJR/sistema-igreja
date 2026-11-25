-- Arquivos no banco (ADR 0029): os bytes ficam em `stored_file` (dono: módulo `files`); cada módulo guarda só o id.
CREATE TABLE "stored_file" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "content_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "bytes" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stored_file_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stored_file_organization_id_id_key" ON "stored_file"("organization_id", "id");

ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A foto de perfil: arquivo da MESMA igreja do usuário (chave composta, ADR 0003).
ALTER TABLE "user_account" ADD COLUMN "photo_file_id" UUID;

ALTER TABLE "user_account" ADD CONSTRAINT "user_account_organization_id_photo_file_id_fkey" FOREIGN KEY ("organization_id", "photo_file_id") REFERENCES "stored_file"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
