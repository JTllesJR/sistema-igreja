import type { PrismaService } from '../../src/platform/database/prisma.service.js';

/**
 * Esvazia as tabelas de negócio entre os testes (filhas antes das mães, por causa das chaves estrangeiras).
 * Só é seguro porque o vitest.config.integration.ts exige que o banco de testes termine em "_test".
 */
export async function cleanDatabase(prisma: PrismaService): Promise<void> {
  // `audit_log` é somente-anexação (gatilho recusa DELETE); só TRUNCATE a esvazia, e só um banco de testes permite isto.
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "audit_log"');
  // `financial_entry` também é imutável (gatilho recusa DELETE): só TRUNCATE a esvazia, e só em banco de testes.
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "financial_entry"');
  // O caixa da EBD também é imutável (gatilho recusa DELETE).
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "sunday_school_cash_entry"');
  // Caixa, vendas, itens, recebimentos e movimentos da Cantina também recusam DELETE (ADR 0027, itens 9 e 10): juntos,
  // por causa das chaves.
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "canteen_sale_item", "canteen_sale", "canteen_credit_payment", "canteen_cash_entry", "canteen_cash_session"',
  );
  // Pedidos depois das vendas (a venda aponta para o pedido) e antes de produtos e clientes (o pedido aponta para eles).
  await prisma.canteenOrderItem.deleteMany();
  await prisma.canteenOrder.deleteMany();
  await prisma.canteenCreditLimit.deleteMany();
  await prisma.canteenStockMovement.deleteMany();
  await prisma.canteenSupply.deleteMany();
  await prisma.canteenProduct.deleteMany();
  await prisma.canteenCategory.deleteMany();
  await prisma.canteenCustomer.deleteMany();
  await prisma.sundaySchoolMagazineMovement.deleteMany();
  await prisma.calendarEventOverride.deleteMany();
  await prisma.calendarEvent.deleteMany();
  await prisma.sundaySchoolAttendance.deleteMany();
  await prisma.sundaySchoolLessonClass.deleteMany();
  await prisma.sundaySchoolLesson.deleteMany();
  await prisma.sundaySchoolTerm.deleteMany();
  await prisma.sundaySchoolEnrollment.deleteMany();
  await prisma.sundaySchoolStudent.deleteMany();
  await prisma.sundaySchoolClass.deleteMany();
  await prisma.financialAccount.deleteMany();
  await prisma.financeCategory.deleteMany();
  await prisma.memberHistoryEvent.deleteMany();
  // Usuários apontam para membros (ADR 0026): desliga antes de apagar os membros.
  await prisma.userAccount.updateMany({ data: { memberId: null } });
  await prisma.member.deleteMany();
  await prisma.session.deleteMany();
  await prisma.userRoleAssignment.deleteMany();
  await prisma.rolePermission.deleteMany();
  await prisma.role.deleteMany();
  await prisma.userAccount.deleteMany();
  // Depois dos usuários: a foto de perfil aponta para cá (ADR 0029).
  await prisma.storedFile.deleteMany();
  await prisma.congregation.deleteMany();
  await prisma.organization.deleteMany();
}
