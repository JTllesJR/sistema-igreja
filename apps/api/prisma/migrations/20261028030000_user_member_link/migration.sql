-- AlterTable
ALTER TABLE "user_account" ADD COLUMN     "member_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "user_account_organization_id_member_id_key" ON "user_account"("organization_id", "member_id");

-- AddForeignKey
ALTER TABLE "user_account" ADD CONSTRAINT "user_account_organization_id_member_id_fkey" FOREIGN KEY ("organization_id", "member_id") REFERENCES "member"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

