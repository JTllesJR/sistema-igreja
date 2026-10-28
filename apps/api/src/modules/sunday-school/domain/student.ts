import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { collapseWhitespace } from '../../../shared/domain/text.js';
import type { ClassId, MemberRef, StudentId } from './ids.js';

/** O que fica no lugar do nome de um aluno não membro depois de anonimizado (ADR 0025, item 2). */
export const REMOVED_STUDENT_NAME = 'Aluno removido';

/**
 * Quem é o aluno. Membro: só o id (o nome vem do `members`). Não membro: nome e telefone, e só isso (LGPD, ADR 0006).
 */
export type StudentIdentity =
  | { kind: 'MEMBER'; memberId: MemberRef }
  | { kind: 'GUEST'; name: string; phone: string | null };

/** Uma matrícula: o aluno esteve na classe de `from` até `until` (inclusive; `null` = continua). */
export interface Enrollment {
  classId: ClassId;
  from: CalendarDate;
  until: CalendarDate | null;
}

const MIN_NAME = 2;
const MAX_NAME = 150;

function guestName(raw: string): string {
  const value = collapseWhitespace(raw);
  if (
    value.length < MIN_NAME ||
    value.length > MAX_NAME ||
    /\p{Cc}/u.test(value) ||
    !/\p{L}/u.test(value)
  ) {
    throw new ValidationError(
      'name',
      `Informe o nome do aluno (de ${MIN_NAME} a ${MAX_NAME} caracteres).`,
    );
  }
  return value;
}

/** Telefone brasileiro com DDD, guardado só com dígitos (a mesma regra do cadastro de membros). */
function guestPhone(raw: string | null): string | null {
  if (raw === null || raw.trim() === '') return null;
  let digits = raw.replace(/\D/g, '');
  if (
    digits.startsWith('55') &&
    (digits.length === 12 || digits.length === 13)
  ) {
    digits = digits.slice(2);
  }
  if (digits.length < 10 || digits.length > 11) {
    throw new ValidationError(
      'phone',
      'O telefone deve ter DDD e 8 ou 9 dígitos.',
    );
  }
  return digits;
}

function identityOf(identity: StudentIdentity): StudentIdentity {
  return identity.kind === 'MEMBER'
    ? identity
    : {
        kind: 'GUEST',
        name: guestName(identity.name),
        phone: guestPhone(identity.phone),
      };
}

const dayBefore = (date: CalendarDate): CalendarDate => {
  const d = date.toDate();
  d.setUTCDate(d.getUTCDate() - 1);
  return CalendarDate.fromStoredDate(d);
};

/**
 * Aluno da EBD de uma congregação, com o histórico de matrículas. Está em uma classe por vez: mudar de classe encerra a
 * matrícula atual na véspera e abre outra. O histórico nunca se reescreve (os domingos antigos contam quem estava lá).
 */
export class Student {
  #identity: StudentIdentity;
  readonly #enrollments: Enrollment[];

  private constructor(
    readonly id: StudentId,
    readonly organizationId: OrganizationId,
    readonly congregationId: CongregationId,
    identity: StudentIdentity,
    enrollments: Enrollment[],
    readonly version: number,
  ) {
    this.#identity = identity;
    this.#enrollments = enrollments;
  }

  /** Todo aluno nasce matriculado numa classe. */
  static create(input: {
    id: StudentId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    identity: StudentIdentity;
    classId: ClassId;
    from: CalendarDate;
  }): Student {
    return new Student(
      input.id,
      input.organizationId,
      input.congregationId,
      identityOf(input.identity),
      [{ classId: input.classId, from: input.from, until: null }],
      0,
    );
  }

  static restore(input: {
    id: StudentId;
    organizationId: OrganizationId;
    congregationId: CongregationId;
    identity: StudentIdentity;
    enrollments: readonly Enrollment[];
    version: number;
  }): Student {
    return new Student(
      input.id,
      input.organizationId,
      input.congregationId,
      input.identity,
      [...input.enrollments].sort((a, b) =>
        a.from.value.localeCompare(b.from.value),
      ),
      input.version,
    );
  }

  get identity(): StudentIdentity {
    return this.#identity;
  }

  get enrollments(): readonly Enrollment[] {
    return this.#enrollments;
  }

  /** A matrícula em aberto, se houver. */
  get current(): Enrollment | null {
    const last = this.#enrollments.at(-1);
    return last && last.until === null ? last : null;
  }

  /** A classe em que estava NAQUELE dia (para os matriculados de um domingo). */
  classOn(date: CalendarDate): ClassId | null {
    return (
      this.#enrollments.find(
        (e) =>
          e.from.value <= date.value &&
          (e.until === null || e.until.value >= date.value),
      )?.classId ?? null
    );
  }

  /** Muda de classe (ou volta para a EBD) a partir de `from`. */
  enroll(classId: ClassId, from: CalendarDate): void {
    const current = this.current;
    if (current?.classId === classId) {
      throw new ValidationError('classId', 'O aluno já está nesta classe.');
    }
    // No mesmo dia em que a matrícula começou ela ainda não tem histórico: é correção (classe errada), troca a classe.
    if (current && from.value === current.from.value) {
      current.classId = classId;
      return;
    }
    const last = this.#enrollments.at(-1);
    const startsAfter = current ? current.from : last?.until;
    if (startsAfter && from.value <= startsAfter.value) {
      throw new ValidationError(
        'from',
        `A nova matrícula deve começar depois de ${startsAfter.value}.`,
      );
    }
    if (current) current.until = dayBefore(from);
    this.#enrollments.push({ classId, from, until: null });
  }

  /** Sai da EBD: `on` é o último dia na classe. */
  leave(on: CalendarDate): void {
    const current = this.current;
    if (!current) {
      throw new ValidationError('until', 'O aluno não está em nenhuma classe.');
    }
    if (on.value < current.from.value) {
      throw new ValidationError(
        'until',
        'A saída não pode ser antes do começo da matrícula.',
      );
    }
    current.until = on;
  }

  /** Corrige nome e telefone de quem não é membro (o membro se corrige no cadastro de membros). */
  updateGuest(name: string, phone: string | null): void {
    if (this.#identity.kind !== 'GUEST') {
      throw new ValidationError(
        'name',
        'Os dados de um membro se corrigem no cadastro de membros.',
      );
    }
    this.#identity = {
      kind: 'GUEST',
      name: guestName(name),
      phone: guestPhone(phone),
    };
  }

  /** LGPD: o nome vira "Aluno removido" e o telefone some; as matrículas ficam, para as contas dos domingos. */
  anonymize(): void {
    if (this.#identity.kind !== 'GUEST') {
      throw new ValidationError(
        'name',
        'Membro se anonimiza no cadastro de membros.',
      );
    }
    this.#identity = { kind: 'GUEST', name: REMOVED_STUDENT_NAME, phone: null };
  }
}
