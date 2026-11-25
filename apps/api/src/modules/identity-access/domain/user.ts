import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import type { Email } from './email.js';
import { AssignmentNotFoundError, RoleAlreadyAssignedError } from './errors.js';
import type { MemberRef, RoleId, UserId } from './ids.js';
import type { PasswordHash } from './password-hash.js';
import type { PersonName } from './person-name.js';
import { RoleAssignment } from './role-assignment.js';

export type UserStatus = 'ACTIVE' | 'DISABLED';

/** Política de bloqueio por tentativas de login (ADR 0010). */
export const LOGIN_LOCK = { maxAttempts: 5, durationMs: 15 * 60_000 } as const;

/**
 * Usuário do sistema. Agregado: contém os papéis atribuídos a ele (`RoleAssignment`).
 *
 * O domínio nunca lê o relógio: quem precisa de "agora" o recebe por parâmetro, o que torna o bloqueio testável.
 * `version` é o contador do travamento otimista, mantido pelo repositório ao gravar.
 */
export class User {
  readonly #assignments: RoleAssignment[];
  #status: UserStatus;
  #mustChangePassword: boolean;
  #passwordHash: PasswordHash;
  #failedLoginAttempts: number;
  #lockedUntil: Date | null;
  #lastLoginAt: Date | null;
  #name: PersonName | null;
  #memberId: MemberRef | null;
  #tutorialSeenAt: Date | null;
  // Fora do construtor de propósito: quem cria a conta nunca traz foto; só `restore` a preenche.
  #photoId: string | null = null;

  private constructor(
    readonly id: UserId,
    readonly organizationId: OrganizationId,
    readonly email: Email,
    passwordHash: PasswordHash,
    status: UserStatus,
    mustChangePassword: boolean,
    failedLoginAttempts: number,
    lockedUntil: Date | null,
    lastLoginAt: Date | null,
    assignments: readonly RoleAssignment[],
    readonly version: number,
    name: PersonName | null,
    memberId: MemberRef | null,
    tutorialSeenAt: Date | null,
  ) {
    this.#status = status;
    this.#mustChangePassword = mustChangePassword;
    this.#passwordHash = passwordHash;
    this.#failedLoginAttempts = failedLoginAttempts;
    this.#lockedUntil = lockedUntil;
    this.#lastLoginAt = lastLoginAt;
    this.#assignments = [...assignments];
    this.#name = name;
    this.#memberId = memberId;
    this.#tutorialSeenAt = tutorialSeenAt;
  }

  static register(input: {
    id: UserId;
    organizationId: OrganizationId;
    email: Email;
    passwordHash: PasswordHash;
    /** Criado por um administrador com senha temporária: a pessoa escolhe a própria no primeiro acesso (ADR 0014). */
    mustChangePassword?: boolean;
    /** Obrigatório para quem a tela cria; o administrador criado pela linha de comando pode vir sem (e preencher depois). */
    name?: PersonName | null;
    /** O membro que esta pessoa é (ADR 0026); opcional. */
    memberId?: MemberRef | null;
  }): User {
    return new User(
      input.id,
      input.organizationId,
      input.email,
      input.passwordHash,
      'ACTIVE',
      input.mustChangePassword ?? false,
      0,
      null,
      null,
      [],
      0,
      input.name ?? null,
      input.memberId ?? null,
      null,
    );
  }

  static restore(input: {
    id: UserId;
    organizationId: OrganizationId;
    email: Email;
    passwordHash: PasswordHash;
    status: UserStatus;
    mustChangePassword: boolean;
    failedLoginAttempts: number;
    lockedUntil: Date | null;
    lastLoginAt: Date | null;
    assignments: readonly RoleAssignment[];
    version: number;
    /** Nulo para quem foi criado antes de o sistema guardar nomes. */
    name: PersonName | null;
    /** Ausente = sem ligação (ADR 0026). */
    memberId?: MemberRef | null;
    /** Ausente = ainda não viu o tutorial de primeiro acesso (ADR 0030). */
    tutorialSeenAt?: Date | null;
    /** O arquivo da foto de perfil (ADR 0029); ausente = sem foto. */
    photoId?: string | null;
  }): User {
    const user = new User(
      input.id,
      input.organizationId,
      input.email,
      input.passwordHash,
      input.status,
      input.mustChangePassword,
      input.failedLoginAttempts,
      input.lockedUntil,
      input.lastLoginAt,
      input.assignments,
      input.version,
      input.name,
      input.memberId ?? null,
      input.tutorialSeenAt ?? null,
    );
    user.#photoId = input.photoId ?? null;
    return user;
  }

  /** O id do arquivo da foto de perfil (ADR 0029), ou `null` (a tela mostra as iniciais). */
  get photoId(): string | null {
    return this.#photoId;
  }

  /** Aponta para a foto nova. Apagar o arquivo antigo é com quem chama (depois de gravar). */
  changePhoto(fileId: string): void {
    this.#photoId = fileId;
  }

  removePhoto(): void {
    this.#photoId = null;
  }

  /** Quando a pessoa concluiu ou pulou o tutorial de primeiro acesso (ADR 0030); nulo = ainda vai vê-lo. */
  get tutorialSeenAt(): Date | null {
    return this.#tutorialSeenAt;
  }

  /** Guarda só a PRIMEIRA vez: rever o tutorial depois (em "Minha conta") não muda a data. */
  markTutorialSeen(now: Date): void {
    this.#tutorialSeenAt ??= now;
  }

  /** Como a pessoa quer ser chamada nas telas; nulo até ela (ou quem a criou) informar. */
  get name(): PersonName | null {
    return this.#name;
  }

  rename(name: PersonName): void {
    this.#name = name;
  }

  /** O membro que esta pessoa é (ADR 0026), ou `null` se a conta não está ligada a uma ficha. */
  get memberId(): MemberRef | null {
    return this.#memberId;
  }

  /** Liga a conta a uma ficha de membro, ou desliga (`null`). Que o membro exista e seja da igreja, o banco garante. */
  linkMember(memberId: MemberRef | null): void {
    this.#memberId = memberId;
  }

  get status(): UserStatus {
    return this.#status;
  }
  get mustChangePassword(): boolean {
    return this.#mustChangePassword;
  }
  get passwordHash(): PasswordHash {
    return this.#passwordHash;
  }
  get failedLoginAttempts(): number {
    return this.#failedLoginAttempts;
  }
  get lockedUntil(): Date | null {
    return this.#lockedUntil;
  }
  get lastLoginAt(): Date | null {
    return this.#lastLoginAt;
  }
  /** Cópia: quem recebe não altera a lista interna. */
  get assignments(): readonly RoleAssignment[] {
    return [...this.#assignments];
  }

  /** `congregationId` nulo = o papel vale para a igreja toda. */
  assignRole(
    roleId: RoleId,
    congregationId: CongregationId | null = null,
  ): RoleAssignment {
    const assignment = RoleAssignment.create({ roleId, congregationId });

    if (this.#assignments.some((existing) => existing.equals(assignment))) {
      throw new RoleAlreadyAssignedError();
    }
    this.#assignments.push(assignment);
    return assignment;
  }

  /** Remove a atribuição exata (papel + escopo). Lança `AssignmentNotFoundError` se o usuário não a tem. */
  revokeRole(roleId: RoleId, congregationId: CongregationId | null): void {
    const target = RoleAssignment.create({ roleId, congregationId });
    const index = this.#assignments.findIndex((a) => a.equals(target));
    if (index === -1) throw new AssignmentNotFoundError();
    this.#assignments.splice(index, 1);
  }

  /** Desativa a conta (não entra mais). Idempotente. Quem chama revoga as sessões abertas. */
  disable(): void {
    this.#status = 'DISABLED';
  }

  enable(): void {
    this.#status = 'ACTIVE';
  }

  /**
   * Conta como Administrador da igreja: está ATIVO e tem o papel de Administrador para a igreja TODA. É o que a
   * regra "a igreja nunca fica sem Administrador" (ADR 0014) conta.
   */
  isActiveAdministrator(administratorRoleId: RoleId): boolean {
    return (
      this.#status === 'ACTIVE' &&
      this.#assignments.some(
        (a) => a.roleId === administratorRoleId && a.isOrganizationWide,
      )
    );
  }

  isLockedAt(now: Date): boolean {
    return (
      this.#lockedUntil !== null && now.getTime() < this.#lockedUntil.getTime()
    );
  }

  canAuthenticateAt(now: Date): boolean {
    return this.status === 'ACTIVE' && !this.isLockedAt(now);
  }

  recordFailedLogin(now: Date): void {
    // Tentativas durante o bloqueio não o prolongam nem acumulam.
    if (this.isLockedAt(now)) return;

    // Um bloqueio que já expirou zera a contagem: recomeça do 1.
    if (this.#lockedUntil !== null) {
      this.#failedLoginAttempts = 0;
      this.#lockedUntil = null;
    }

    this.#failedLoginAttempts += 1;
    if (this.#failedLoginAttempts >= LOGIN_LOCK.maxAttempts) {
      this.#lockedUntil = new Date(now.getTime() + LOGIN_LOCK.durationMs);
    }
  }

  recordSuccessfulLogin(now: Date): void {
    this.#failedLoginAttempts = 0;
    this.#lockedUntil = null;
    this.#lastLoginAt = now;
  }

  /**
   * Só troca o hash, sem mexer em mais nada: é o re-hash silencioso do login (parâmetros do argon2 endurecidos).
   * Quem escolhe uma senha usa `choosePassword`; o administrador, `issueTemporaryPassword`.
   */
  changePasswordHash(passwordHash: PasswordHash): void {
    this.#passwordHash = passwordHash;
  }

  /** A própria pessoa escolheu a senha: encerra a obrigação de trocar. */
  choosePassword(passwordHash: PasswordHash): void {
    this.#passwordHash = passwordHash;
    this.#mustChangePassword = false;
  }

  /**
   * Um administrador definiu uma senha temporária: a pessoa precisa trocá-la no próximo acesso. Também destrava a
   * conta, pois quem pede uma senha nova costuma ser quem errou a antiga várias vezes.
   */
  issueTemporaryPassword(passwordHash: PasswordHash): void {
    this.#passwordHash = passwordHash;
    this.#mustChangePassword = true;
    this.#failedLoginAttempts = 0;
    this.#lockedUntil = null;
  }
}
