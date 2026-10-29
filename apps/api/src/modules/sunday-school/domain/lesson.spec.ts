import { describe, expect, it } from 'vitest';
import { ActorId } from '../../../shared/domain/identifiers.js';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import { LessonClosedError } from './errors.js';
import { classNumbers, sumNumbers } from './lesson.js';
import { aLesson, classId, studentId } from './testing/fixtures.js';

const actor = ActorId.of(uuidFor(900));
const enrolled = new Set([studentId(1), studentId(2), studentId(3)]);
const record = (present: number[], visitors = 0, offeringCents = 0) => ({
  presentStudentIds: present.map(studentId),
  visitors,
  offeringCents,
});

describe('Lesson (o domingo)', () => {
  it('lança a classe; relançar substitui; presente repetido conta uma vez', () => {
    const lesson = aLesson(1);
    lesson.record(classId(1), record([1, 2], 3, 1500), enrolled);
    lesson.record(classId(1), record([1, 1], 0, 0), enrolled);
    expect(lesson.records.get(classId(1))).toEqual(record([1]));
  });

  it('só matriculado pode estar presente; visitantes e oferta não negativos', () => {
    const lesson = aLesson(1);
    expect(
      thrownBy(() => lesson.record(classId(1), record([9]), enrolled)),
    ).toMatchObject({ field: 'presentStudentIds' });
    expect(
      thrownBy(() => lesson.record(classId(1), record([1], -1), enrolled)),
    ).toMatchObject({ field: 'visitors' });
    expect(
      thrownBy(() => lesson.record(classId(1), record([1], 0, 1.5), enrolled)),
    ).toMatchObject({ field: 'offeringCents' });
  });

  it('fecha com pelo menos uma classe; fechado não muda; reabrir pede motivo', () => {
    const lesson = aLesson(1);
    expect(thrownBy(() => lesson.close(actor, new Date()))).toMatchObject({
      field: 'classes',
    });

    lesson.record(classId(1), record([1]), enrolled);
    lesson.close(actor, new Date('2026-10-04T12:00:00Z'));
    expect(lesson).toMatchObject({ status: 'CLOSED', closedBy: actor });
    expect(
      thrownBy(() => lesson.record(classId(2), record([]), enrolled)),
    ).toBeInstanceOf(LessonClosedError);
    expect(thrownBy(() => lesson.close(actor, new Date()))).toBeInstanceOf(
      LessonClosedError,
    );

    expect(thrownBy(() => lesson.reopen('  '))).toMatchObject({
      field: 'reason',
    });
    lesson.reopen('Faltou   a oferta dos Jovens');
    expect(lesson).toMatchObject({
      status: 'OPEN',
      closedBy: null,
      reopenReason: 'Faltou a oferta dos Jovens',
    });
    expect(thrownBy(() => lesson.reopen('de novo'))).toMatchObject({
      field: 'reason',
    });
  });
});

describe('números do Relatório Dominical', () => {
  it('ausentes = matriculados − presentes; total = presentes + visitantes', () => {
    expect(classNumbers(record([1, 2], 3, 1500), 5)).toEqual({
      enrolled: 5,
      present: 2,
      absent: 3,
      visitors: 3,
      total: 5,
      offeringCents: 1500,
    });
    // Classe sem lançamento: todos ausentes, nada de oferta.
    expect(classNumbers(undefined, 4)).toMatchObject({
      present: 0,
      absent: 4,
      total: 0,
    });
  });

  it('a linha de total soma as classes', () => {
    expect(
      sumNumbers([
        classNumbers(record([1], 1, 100), 2),
        classNumbers(record([1, 2], 0, 250), 3),
      ]),
    ).toEqual({
      enrolled: 5,
      present: 3,
      absent: 2,
      visitors: 1,
      total: 4,
      offeringCents: 350,
    });
  });
});
