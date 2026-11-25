import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../platform/database/prisma.service.js';
import { ConcurrencyConflictError } from '../../../shared/domain/concurrency-conflict.error.js';
import {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { Email } from '../domain/email.js';
import { PersonName } from '../domain/person-name.js';
import {
  EmailAlreadyRegisteredError,
  LastAdministratorError,
  LinkedMemberNotFoundError,
  MemberAlreadyLinkedError,
  UserNotFoundError,
} from '../domain/errors.js';
import { MemberRef, RoleId, UserId } from '../domain/ids.js';
import { PasswordHash } from '../domain/password-hash.js';
import { RoleAssignment } from '../domain/role-assignment.js';
import { User } from '../domain/user.js';
import type { UserRepository } from '../domain/user.repository.js';

type UserRow = Prisma.UserAccountGetPayload<{ include: { assignments: true } }>;

/**
 * Repositório do agregado `User` sobre PostgreSQL. Cumpre o mesmo contrato do repositório em memória.
 *
 * `save` roda em UMA transação: a conta e as atribuições são gravadas juntas ou não são. O travamento otimista é um
 * `UPDATE ... WHERE version = ?`; com duas gravações simultâneas, a segunda espera a primeira confirmar, reavalia a
 * condição, não acha a linha e falha com conflito.
 */
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: UserId): Promise<User | null> {
    const row = await this.prisma.userAccount.findUnique({
      where: { id },
      include: { assignments: true },
    });
    return row ? toDomain(row) : null;
  }

  async findByEmail(email: Email): Promise<User | null> {
    // O e-mail é gravado sempre normalizado (CHECK no banco), então a busca é por igualdade simples e usa o índice.
    const row = await this.prisma.userAccount.findUnique({
      where: { email: email.value },
      include: { assignments: true },
    });
    return row ? toDomain(row) : null;
  }

  async add(user: User): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      try {
        await tx.userAccount.create({
          data: {
            id: user.id,
            organizationId: user.organizationId,
            email: user.email.value,
            name: user.name?.value ?? null,
            memberId: user.memberId,
            passwordHash: user.passwordHash.value,
            status: user.status,
            mustChangePassword: user.mustChangePassword,
            failedLoginAttempts: user.failedLoginAttempts,
            lockedUntil: user.lockedUntil,
            lastLoginAt: user.lastLoginAt,
            tutorialSeenAt: user.tutorialSeenAt,
            version: user.version,
          },
        });
      } catch (error) {
        throwIfMemberLinkViolated(error);
        if (isUniqueViolation(error)) throw new EmailAlreadyRegisteredError();
        throw error;
      }

      await tx.userRoleAssignment.createMany({
        data: user.assignments.map((assignment) => ({
          organizationId: user.organizationId,
          userId: user.id,
          roleId: assignment.roleId,
          congregationId: assignment.congregationId,
        })),
      });
    });
  }

  async listByOrganization(organizationId: OrganizationId): Promise<User[]> {
    const rows = await this.prisma.userAccount.findMany({
      where: { organizationId },
      include: { assignments: true },
    });
    return rows.map(toDomain);
  }

  async findManyByIds(
    organizationId: OrganizationId,
    ids: readonly UserId[],
  ): Promise<User[]> {
    if (ids.length === 0) return [];
    // A igreja está na própria consulta: id de outra igreja não acha nada.
    const rows = await this.prisma.userAccount.findMany({
      where: { organizationId, id: { in: [...ids] } },
      include: { assignments: true },
    });
    return rows.map(toDomain);
  }

  async save(user: User): Promise<void> {
    await this.prisma.$transaction((tx) => write(tx, user));
  }

  async saveGuardingLastAdministrator(
    user: User,
    administratorRoleId: RoleId,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Trava a linha do papel Administrador DA igreja. Quem chega depois espera aqui até a primeira transação
      // confirmar e só então conta: sem isso, dois administradores se removendo ao mesmo tempo passariam os dois,
      // porque a versão otimista é por usuário e não enxerga essa corrida.
      await tx.$queryRaw`SELECT id FROM "role" WHERE id = ${administratorRoleId}::uuid FOR UPDATE`;

      await write(tx, user);

      const remaining = await tx.userRoleAssignment.count({
        where: {
          organizationId: user.organizationId,
          roleId: administratorRoleId,
          congregationId: null,
          user: { status: 'ACTIVE' },
        },
      });
      if (remaining === 0) throw new LastAdministratorError();
    });
  }
}

/** Grava o agregado inteiro (dados + atribuições) com travamento otimista, dentro da transação recebida. */
async function write(tx: Prisma.TransactionClient, user: User): Promise<void> {
  const updated = await tx.userAccount
    .updateMany({
      where: { id: user.id, version: user.version },
      data: {
        name: user.name?.value ?? null,
        memberId: user.memberId,
        passwordHash: user.passwordHash.value,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
        failedLoginAttempts: user.failedLoginAttempts,
        lockedUntil: user.lockedUntil,
        lastLoginAt: user.lastLoginAt,
        tutorialSeenAt: user.tutorialSeenAt,
        photoFileId: user.photoId,
        version: { increment: 1 },
      },
    })
    .catch((error: unknown) => {
      throwIfMemberLinkViolated(error);
      throw error;
    });

  if (updated.count === 0) {
    const exists = await tx.userAccount.findUnique({
      where: { id: user.id },
      select: { id: true },
    });
    throw exists ? new ConcurrencyConflictError() : new UserNotFoundError();
  }

  await syncAssignments(tx, user);
}

/** Compara o que está gravado com o agregado: apaga o que saiu e cria o que entrou. */
async function syncAssignments(
  tx: Prisma.TransactionClient,
  user: User,
): Promise<void> {
  const stored = await tx.userRoleAssignment.findMany({
    where: { userId: user.id },
  });
  const keyOf = (roleId: string, congregationId: string | null) =>
    `${roleId}|${congregationId ?? ''}`;

  const wanted = new Map(
    user.assignments.map((a) => [keyOf(a.roleId, a.congregationId), a]),
  );
  const present = new Set(
    stored.map((row) => keyOf(row.roleId, row.congregationId)),
  );

  const toDelete = stored.filter(
    (row) => !wanted.has(keyOf(row.roleId, row.congregationId)),
  );
  if (toDelete.length > 0) {
    await tx.userRoleAssignment.deleteMany({
      where: { id: { in: toDelete.map((row) => row.id) } },
    });
  }

  const toCreate = [...wanted.entries()].filter(([key]) => !present.has(key));
  if (toCreate.length > 0) {
    await tx.userRoleAssignment.createMany({
      data: toCreate.map(([, assignment]) => ({
        organizationId: user.organizationId,
        userId: user.id,
        roleId: assignment.roleId,
        congregationId: assignment.congregationId,
      })),
    });
  }
}

/**
 * A ligação com o membro (ADR 0026) é garantida pelo banco: chave estrangeira composta (o membro existe NESTA igreja) e
 * índice único (um usuário por membro). Traduz as duas violações para erros de domínio.
 */
function throwIfMemberLinkViolated(error: unknown): void {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return;
  const detail = `${JSON.stringify(error.meta ?? {})} ${error.message}`;
  // Há duas chaves estrangeiras compostas (membro e foto, ADR 0029): só a do membro vira "membro não encontrado".
  if (error.code === 'P2003' && detail.includes('member_id')) {
    throw new LinkedMemberNotFoundError();
  }
  if (error.code === 'P2002' && detail.includes('member_id')) {
    throw new MemberAlreadyLinkedError();
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function toDomain(row: UserRow): User {
  return User.restore({
    id: UserId.of(row.id),
    organizationId: OrganizationId.of(row.organizationId),
    email: Email.create(row.email),
    passwordHash: PasswordHash.of(row.passwordHash),
    status: row.status,
    mustChangePassword: row.mustChangePassword,
    failedLoginAttempts: row.failedLoginAttempts,
    lockedUntil: row.lockedUntil,
    lastLoginAt: row.lastLoginAt,
    assignments: row.assignments.map((assignment) =>
      RoleAssignment.create({
        roleId: RoleId.of(assignment.roleId),
        congregationId: assignment.congregationId
          ? CongregationId.of(assignment.congregationId)
          : null,
      }),
    ),
    version: row.version,
    // Lido do banco, já validado na gravação; vazio = criado antes de o sistema guardar nomes.
    name: row.name === null ? null : PersonName.create(row.name),
    memberId: row.memberId === null ? null : MemberRef.of(row.memberId),
    tutorialSeenAt: row.tutorialSeenAt,
    photoId: row.photoFileId,
  });
}
