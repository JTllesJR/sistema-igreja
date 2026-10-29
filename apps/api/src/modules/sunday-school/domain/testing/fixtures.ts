import { CalendarDate } from '../../../../shared/domain/calendar-date.js';
import {
  ActorId,
  CongregationId,
  OrganizationId,
} from '../../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../../shared/testing/uuid-for.js';
import { CashEntry, type CashDirection } from '../cash.js';
import {
  CashEntryId,
  ClassId,
  LessonId,
  MagazineMovementId,
  MemberRef,
  StudentId,
  TermId,
} from '../ids.js';
import { Lesson } from '../lesson.js';
import { MagazineMovement, type MagazineKind } from '../magazine.js';
import { SchoolClass } from '../school-class.js';
import { Student } from '../student.js';
import { Term, type TermRole } from '../term.js';

export const orgId = (n = 1): OrganizationId => OrganizationId.of(uuidFor(n));
export const congId = (n: number): CongregationId =>
  CongregationId.of(uuidFor(1000 + n));
export const classId = (n: number): ClassId => ClassId.of(uuidFor(6000 + n));
export const studentId = (n: number): StudentId =>
  StudentId.of(uuidFor(7000 + n));
export const termId = (n: number): TermId => TermId.of(uuidFor(8000 + n));
/** Membros do seed do banco: os de 1 a 3 congregam na congregação 1 da igreja 1; o 10, na congregação 10 da igreja 2. */
export const memberRef = (n: number): MemberRef =>
  MemberRef.of(uuidFor(3000 + n));

export const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'date');

/** Onde nasce: igreja 1, congregação 1, salvo pedido. */
interface Where {
  organization?: number;
  congregation?: number;
}

export const aClass = (n: number, name = `Classe ${n}`, where: Where = {}) =>
  SchoolClass.create({
    id: classId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    name,
  });

/** Aluno membro (o membro `n`) na classe 1, desde 01/02/2026. */
export const aMember = (
  n: number,
  options: { member?: number; classId?: ClassId; from?: string } = {},
  where: Where = {},
) =>
  Student.create({
    id: studentId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    identity: { kind: 'MEMBER', memberId: memberRef(options.member ?? n) },
    classId: options.classId ?? classId(1),
    from: day(options.from ?? '2026-02-01'),
  });

export const aGuest = (
  n: number,
  options: { name?: string; phone?: string | null; classId?: ClassId } = {},
  where: Where = {},
) =>
  Student.create({
    id: studentId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    identity: {
      kind: 'GUEST',
      name: options.name ?? 'Visitante Teste',
      phone: options.phone ?? null,
    },
    classId: options.classId ?? classId(1),
    from: day('2026-02-01'),
  });

/** Por padrão: secretário da EBD (membro 1), vigente desde 01/01/2026. */
export const aTerm = (
  n: number,
  options: {
    role?: TermRole;
    memberId?: MemberRef;
    classId?: ClassId | null;
    from?: string;
    until?: string;
  } = {},
  where: Where = {},
) =>
  Term.create({
    id: termId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    role: options.role ?? 'SECRETARY',
    memberId: options.memberId ?? memberRef(1),
    classId: options.classId ?? null,
    from: day(options.from ?? '2026-01-01'),
    until: options.until ? day(options.until) : null,
  });

export const lessonId = (n: number): LessonId => LessonId.of(uuidFor(9500 + n));

/** Um domingo aberto (igreja 1, congregação 1 salvo pedido). */
export const aLesson = (n: number, date = '2026-10-04', where: Where = {}) =>
  Lesson.open({
    id: lessonId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    date: day(date),
  });

export const cashEntryId = (n: number): CashEntryId =>
  CashEntryId.of(uuidFor(9700 + n));
export const actorId = ActorId.of(uuidFor(900));

/** Por padrão: oferta avulsa de R$ 10,00 em 04/10/2026, na congregação 1. */
export const aCashEntry = (
  n: number,
  options: {
    direction?: CashDirection;
    amountCents?: number;
    date?: string;
    description?: string;
  } = {},
  where: Where = {},
) =>
  CashEntry.record({
    id: cashEntryId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    date: day(options.date ?? '2026-10-04'),
    direction: options.direction ?? 'IN',
    amountCents: options.amountCents ?? 1000,
    description: options.description ?? 'Oferta avulsa',
    createdBy: actorId,
  });

export const movementId = (n: number): MagazineMovementId =>
  MagazineMovementId.of(uuidFor(9800 + n));

/** Por padrão: chegaram 20 "Lições Bíblicas Adultos" no 2026-T4. */
export const aMovement = (
  n: number,
  options: {
    kind?: MagazineKind;
    title?: string;
    quantity?: number;
    classId?: ClassId | null;
    quarter?: string;
  } = {},
  where: Where = {},
) =>
  MagazineMovement.create({
    id: movementId(n),
    organizationId: orgId(where.organization ?? 1),
    congregationId: congId(where.congregation ?? 1),
    quarter: options.quarter ?? '2026-T4',
    title: options.title ?? 'Lições Bíblicas Adultos',
    kind: options.kind ?? 'RECEIVED',
    classId: options.classId ?? null,
    quantity: options.quantity ?? 20,
    date: day('2026-10-04'),
  });
