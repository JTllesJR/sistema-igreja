import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type { Email } from '../email.js';
import type { OrganizationId } from '../../../../shared/domain/identifiers.js';
import {
  EmailAlreadyRegisteredError,
  LastAdministratorError,
  MemberAlreadyLinkedError,
  UserNotFoundError,
} from '../errors.js';
import type { RoleId, UserId } from '../ids.js';
import { User } from '../user.js';
import type { UserRepository } from '../user.repository.js';

/** Repositório em memória para testes: guarda e devolve CÓPIAS e aplica o travamento otimista por versão. */
export class InMemoryUserRepository implements UserRepository {
  readonly #store = new Map<string, User>();

  findById(id: UserId): Promise<User | null> {
    const stored = this.#store.get(id);
    return Promise.resolve(stored ? copyOf(stored, stored.version) : null);
  }

  findByEmail(email: Email): Promise<User | null> {
    const stored = [...this.#store.values()].find((u) => u.email.equals(email));
    return Promise.resolve(stored ? copyOf(stored, stored.version) : null);
  }

  add(user: User): Promise<void> {
    if ([...this.#store.values()].some((u) => u.email.equals(user.email))) {
      return Promise.reject(new EmailAlreadyRegisteredError());
    }
    if (this.#memberTaken(user)) {
      return Promise.reject(new MemberAlreadyLinkedError());
    }
    this.#store.set(user.id, copyOf(user, user.version));
    return Promise.resolve();
  }

  /** O mesmo membro em outro usuário da igreja (o índice único do banco). */
  #memberTaken(user: User): boolean {
    return (
      user.memberId !== null &&
      [...this.#store.values()].some(
        (other) =>
          other.id !== user.id &&
          other.organizationId === user.organizationId &&
          other.memberId === user.memberId,
      )
    );
  }

  listByOrganization(organizationId: OrganizationId): Promise<User[]> {
    return Promise.resolve(
      [...this.#store.values()]
        .filter((u) => u.organizationId === organizationId)
        .map((u) => copyOf(u, u.version)),
    );
  }

  findManyByIds(
    organizationId: OrganizationId,
    ids: readonly UserId[],
  ): Promise<User[]> {
    const wanted = new Set<string>(ids);
    return Promise.resolve(
      [...this.#store.values()]
        .filter((u) => u.organizationId === organizationId && wanted.has(u.id))
        .map((u) => copyOf(u, u.version)),
    );
  }

  /** Sem `await` entre conferir e gravar, o JavaScript já serializa: a operação é atômica por construção. */
  saveGuardingLastAdministrator(
    user: User,
    administratorRoleId: RoleId,
  ): Promise<void> {
    const stored = this.#store.get(user.id);
    if (!stored) return Promise.reject(new UserNotFoundError());
    if (stored.version !== user.version) {
      return Promise.reject(new ConcurrencyConflictError());
    }

    const stillHasAdministrator =
      user.isActiveAdministrator(administratorRoleId) ||
      [...this.#store.values()].some(
        (other) =>
          other.id !== user.id &&
          other.organizationId === user.organizationId &&
          other.isActiveAdministrator(administratorRoleId),
      );
    if (!stillHasAdministrator) {
      return Promise.reject(new LastAdministratorError());
    }
    return this.save(user);
  }

  save(user: User): Promise<void> {
    const stored = this.#store.get(user.id);
    if (!stored) return Promise.reject(new UserNotFoundError());
    if (stored.version !== user.version) {
      return Promise.reject(new ConcurrencyConflictError());
    }
    if (this.#memberTaken(user)) {
      return Promise.reject(new MemberAlreadyLinkedError());
    }
    this.#store.set(user.id, copyOf(user, user.version + 1));
    return Promise.resolve();
  }
}

function copyOf(user: User, version: number): User {
  return User.restore({
    id: user.id,
    organizationId: user.organizationId,
    email: user.email,
    passwordHash: user.passwordHash,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    failedLoginAttempts: user.failedLoginAttempts,
    lockedUntil: user.lockedUntil,
    lastLoginAt: user.lastLoginAt,
    assignments: user.assignments,
    version,
    name: user.name,
    memberId: user.memberId,
    tutorialSeenAt: user.tutorialSeenAt,
    photoId: user.photoId,
  });
}
