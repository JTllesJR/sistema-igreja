import { beforeEach, describe, expect, it } from 'vitest';
import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import { ActorId } from '../../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../../shared/testing/uuid-for.js';
import {
  ClassNameInUseError,
  ClassNotFoundError,
  LessonNotFoundError,
  StudentAlreadyExistsError,
  StudentNotFoundError,
  TermNotFoundError,
} from '../errors.js';
import type { Lesson } from '../lesson.js';
import type { Student } from '../student.js';
import type {
  ClassRepository,
  LessonRepository,
  StudentRepository,
  TermRepository,
} from '../sunday-school.repositories.js';
import {
  aClass,
  aGuest,
  aLesson,
  aMember,
  aTerm,
  classId,
  congId,
  day,
  lessonId,
  orgId,
  studentId,
  termId,
} from './fixtures.js';

export interface SundaySchoolRepositories {
  classes: ClassRepository;
  students: StudentRepository;
  terms: TermRepository;
  lessons: LessonRepository;
}

const studentSnapshot = (s: Student) => ({
  id: s.id,
  congregationId: s.congregationId,
  identity: s.identity,
  enrollments: s.enrollments.map((e) => ({
    classId: e.classId,
    from: e.from.value,
    until: e.until?.value ?? null,
  })),
});

/**
 * Contrato que TODA implementação dos repositórios da EBD cumpre (em memória e PostgreSQL).
 *
 * Requisitos do ambiente: igrejas `orgId(1)` e `orgId(2)`; congregações `congId(1)` a `congId(3)` da igreja 1 e `congId(10)`
 * da 2; membros `memberRef(1)` a `memberRef(3)` na congregação 1 da igreja 1. `make` devolve repositórios VAZIOS.
 */
export function describeSundaySchoolRepositoriesContract(
  label: string,
  make: () => SundaySchoolRepositories | Promise<SundaySchoolRepositories>,
): void {
  describe(`Repositórios da EBD (${label})`, () => {
    let repos: SundaySchoolRepositories;

    beforeEach(async () => {
      repos = await make();
      // As classes 1 e 2 existem em toda bateria (matrícula e professor apontam para elas).
      await repos.classes.add(aClass(1, 'Adultos'));
      await repos.classes.add(aClass(2, 'Jovens'));
    });

    describe('classes', () => {
      it('add + findById; lista em ordem de nome, só da igreja e do escopo', async () => {
        await repos.classes.add(aClass(3, 'Crianças', { congregation: 2 }));
        await repos.classes.add(
          aClass(4, 'Outra igreja', { organization: 2, congregation: 10 }),
        );

        const found = await repos.classes.findById(orgId(1), classId(1));
        expect(found).toMatchObject({
          name: 'Adultos',
          active: true,
          version: 0,
        });
        expect(await repos.classes.findById(orgId(2), classId(1))).toBeNull();

        const all = await repos.classes.list(orgId(1), null);
        expect(all.map((c) => c.name)).toEqual([
          'Adultos',
          'Crianças',
          'Jovens',
        ]);
        const scoped = await repos.classes.list(orgId(1), [congId(2)]);
        expect(scoped.map((c) => c.name)).toEqual(['Crianças']);
        expect(await repos.classes.list(orgId(1), [])).toEqual([]);
      });

      it('nome repetido na congregação (sem caixa nem acento) é recusado; noutra congregação, não', async () => {
        await expect(
          repos.classes.add(aClass(3, 'ADULTOS')),
        ).rejects.toBeInstanceOf(ClassNameInUseError);
        await repos.classes.add(aClass(3, 'Adultos', { congregation: 2 }));

        const jovens = (await repos.classes.findById(orgId(1), classId(2)))!;
        jovens.rename('adultos');
        await expect(repos.classes.save(jovens)).rejects.toBeInstanceOf(
          ClassNameInUseError,
        );
      });

      it('save grava nome e situação, incrementa a versão e recusa versão velha', async () => {
        const first = (await repos.classes.findById(orgId(1), classId(1)))!;
        const second = (await repos.classes.findById(orgId(1), classId(1)))!;
        first.rename('Adultos A');
        first.setActive(false);
        await repos.classes.save(first);

        expect(
          await repos.classes.findById(orgId(1), classId(1)),
        ).toMatchObject({ name: 'Adultos A', active: false, version: 1 });
        second.rename('Adultos B');
        await expect(repos.classes.save(second)).rejects.toBeInstanceOf(
          ConcurrencyConflictError,
        );
        await expect(
          repos.classes.save(aClass(9, 'Nova')),
        ).rejects.toBeInstanceOf(ClassNotFoundError);
      });
    });

    describe('alunos', () => {
      it('membro e não membro voltam iguais, com as matrículas em ordem', async () => {
        const member = aMember(1);
        member.enroll(classId(2), day('2026-06-07'));
        const guest = aGuest(2, { phone: '81999998888' });
        await repos.students.add(member);
        await repos.students.add(guest);

        const found = await repos.students.findById(orgId(1), studentId(1));
        expect(found && studentSnapshot(found)).toEqual(
          studentSnapshot(member),
        );
        expect(found?.version).toBe(0);
        const foundGuest = await repos.students.findById(
          orgId(1),
          studentId(2),
        );
        expect(foundGuest && studentSnapshot(foundGuest)).toEqual(
          studentSnapshot(guest),
        );
        expect(
          await repos.students.findById(orgId(2), studentId(1)),
        ).toBeNull();
      });

      it('o mesmo membro duas vezes na congregação é recusado', async () => {
        await repos.students.add(aMember(1, { member: 1 }));
        await expect(
          repos.students.add(aMember(2, { member: 1 })),
        ).rejects.toBeInstanceOf(StudentAlreadyExistsError);
      });

      it('save grava matrícula nova e anonimização; versão velha é conflito', async () => {
        await repos.students.add(aGuest(1, { phone: '81999998888' }));
        const first = (await repos.students.findById(orgId(1), studentId(1)))!;
        const stale = (await repos.students.findById(orgId(1), studentId(1)))!;
        first.enroll(classId(2), day('2026-06-07'));
        first.leave(day('2026-11-29'));
        first.anonymize();
        await repos.students.save(first);

        const again = (await repos.students.findById(orgId(1), studentId(1)))!;
        expect(again.version).toBe(1);
        expect(studentSnapshot(again)).toEqual(studentSnapshot(first));

        stale.updateGuest('Outro nome', null);
        await expect(repos.students.save(stale)).rejects.toBeInstanceOf(
          ConcurrencyConflictError,
        );
        await expect(repos.students.save(aGuest(9))).rejects.toBeInstanceOf(
          StudentNotFoundError,
        );
      });

      it('lista só da igreja e do escopo', async () => {
        await repos.classes.add(aClass(3, 'Crianças', { congregation: 2 }));
        await repos.students.add(aGuest(1));
        await repos.students.add(
          aGuest(2, { classId: classId(3) }, { congregation: 2 }),
        );
        const ids = async (scope: Parameters<StudentRepository['list']>[1]) =>
          (await repos.students.list(orgId(1), scope)).map((s) => s.id).sort();
        expect(await ids(null)).toEqual([studentId(1), studentId(2)].sort());
        expect(await ids([congId(2)])).toEqual([studentId(2)]);
        expect(await ids([])).toEqual([]);
        expect(await repos.students.list(orgId(2), null)).toEqual([]);
      });
    });

    describe('mandatos', () => {
      it('add + findById, lista em ordem de início; encerrar grava e versão velha é conflito', async () => {
        await repos.terms.add(aTerm(2, { from: '2026-07-01' }));
        await repos.terms.add(
          aTerm(1, {
            from: '2026-01-01',
            role: 'TEACHER',
            classId: classId(1),
          }),
        );
        await repos.terms.add(
          aTerm(3, { from: '2026-03-01' }, { congregation: 2 }),
        );

        const list = await repos.terms.list(orgId(1), [congId(1)]);
        expect(list.map((t) => t.id)).toEqual([termId(1), termId(2)]);
        expect(list[0]).toMatchObject({ role: 'TEACHER', classId: classId(1) });
        expect(await repos.terms.findById(orgId(2), termId(1))).toBeNull();

        const first = (await repos.terms.findById(orgId(1), termId(2)))!;
        const stale = (await repos.terms.findById(orgId(1), termId(2)))!;
        first.end(day('2026-12-31'));
        await repos.terms.save(first);
        const again = (await repos.terms.findById(orgId(1), termId(2)))!;
        expect(again.until?.value).toBe('2026-12-31');
        expect(again.version).toBe(1);

        stale.end(day('2026-08-31'));
        await expect(repos.terms.save(stale)).rejects.toBeInstanceOf(
          ConcurrencyConflictError,
        );
        await expect(repos.terms.save(aTerm(9))).rejects.toBeInstanceOf(
          TermNotFoundError,
        );
      });
    });

    describe('domingos', () => {
      const actor = ActorId.of(uuidFor(900));
      const lessonSnapshot = (l: Lesson) => ({
        id: l.id,
        date: l.date.value,
        status: l.status,
        closedBy: l.closedBy,
        reopenReason: l.reopenReason,
        records: [...l.records.entries()]
          .map(([classId, r]) => ({
            classId,
            visitors: r.visitors,
            offeringCents: r.offeringCents,
            present: [...r.presentStudentIds].sort(),
          }))
          .sort((a, b) => a.classId.localeCompare(b.classId)),
      });
      const enrolled = new Set([studentId(1), studentId(2)]);

      beforeEach(async () => {
        await repos.students.add(aGuest(1));
        await repos.students.add(aGuest(2));
      });

      it('add + findByDate devolvem o domingo com os lançamentos; a mesma data duas vezes é conflito', async () => {
        const lesson = aLesson(1, '2026-10-04');
        lesson.record(
          classId(1),
          {
            presentStudentIds: [studentId(1), studentId(2)],
            visitors: 3,
            offeringCents: 1500,
          },
          enrolled,
        );
        lesson.record(
          classId(2),
          { presentStudentIds: [], visitors: 1, offeringCents: 0 },
          enrolled,
        );
        await repos.lessons.add(lesson);

        const found = await repos.lessons.findByDate(
          orgId(1),
          congId(1),
          '2026-10-04',
        );
        expect(found && lessonSnapshot(found)).toEqual(lessonSnapshot(lesson));
        expect(found?.version).toBe(0);
        expect(
          await repos.lessons.findByDate(orgId(1), congId(2), '2026-10-04'),
        ).toBeNull();
        expect(
          await repos.lessons.findByDate(orgId(2), congId(1), '2026-10-04'),
        ).toBeNull();

        await expect(
          repos.lessons.add(aLesson(2, '2026-10-04')),
        ).rejects.toBeInstanceOf(ConcurrencyConflictError);
      });

      it('save grava fechamento, reabertura e lançamento novo; versão velha é conflito', async () => {
        await repos.lessons.add(aLesson(1, '2026-10-04'));
        const first = (await repos.lessons.findByDate(
          orgId(1),
          congId(1),
          '2026-10-04',
        ))!;
        const stale = (await repos.lessons.findByDate(
          orgId(1),
          congId(1),
          '2026-10-04',
        ))!;
        first.record(
          classId(1),
          {
            presentStudentIds: [studentId(2)],
            visitors: 0,
            offeringCents: 990,
          },
          enrolled,
        );
        first.close(actor, new Date('2026-10-04T12:00:00Z'));
        await repos.lessons.save(first);

        const closed = (await repos.lessons.findByDate(
          orgId(1),
          congId(1),
          '2026-10-04',
        ))!;
        expect(closed.version).toBe(1);
        expect(lessonSnapshot(closed)).toEqual(lessonSnapshot(first));
        expect(closed.closedAt?.toISOString()).toBe('2026-10-04T12:00:00.000Z');

        closed.reopen('Faltou a oferta');
        closed.record(
          classId(1),
          { presentStudentIds: [], visitors: 2, offeringCents: 0 },
          enrolled,
        );
        await repos.lessons.save(closed);
        const reopened = (await repos.lessons.findByDate(
          orgId(1),
          congId(1),
          '2026-10-04',
        ))!;
        expect(lessonSnapshot(reopened)).toEqual(lessonSnapshot(closed));

        stale.record(
          classId(2),
          { presentStudentIds: [], visitors: 1, offeringCents: 0 },
          enrolled,
        );
        await expect(repos.lessons.save(stale)).rejects.toBeInstanceOf(
          ConcurrencyConflictError,
        );
        await expect(
          repos.lessons.save(aLesson(9, '2026-12-25')),
        ).rejects.toBeInstanceOf(LessonNotFoundError);
      });

      it('o anterior é o último ANTES com lançamento; a lista vem do mais recente', async () => {
        const withRecord = (n: number, date: string) => {
          const l = aLesson(n, date);
          l.record(
            classId(1),
            { presentStudentIds: [], visitors: 1, offeringCents: 0 },
            enrolled,
          );
          return l;
        };
        await repos.lessons.add(withRecord(1, '2026-09-20'));
        await repos.lessons.add(withRecord(2, '2026-09-27'));
        await repos.lessons.add(aLesson(3, '2026-10-01')); // sem lançamento: não conta
        await repos.lessons.add(withRecord(4, '2026-10-11'));
        // Outra congregação, mais perto da data: não pode ser o "anterior" da congregação 1.
        await repos.lessons.add(aLesson(6, '2026-09-30', { congregation: 2 }));

        expect(
          (await repos.lessons.findPrevious(orgId(1), congId(1), '2026-10-04'))
            ?.id,
        ).toBe(lessonId(2));
        expect(
          await repos.lessons.findPrevious(orgId(1), congId(1), '2026-09-20'),
        ).toBeNull();
        expect(
          (await repos.lessons.listRecent(orgId(1), congId(1), 3)).map(
            (l) => l.date.value,
          ),
        ).toEqual(['2026-10-11', '2026-10-01', '2026-09-27']);
      });
    });
  });
}
