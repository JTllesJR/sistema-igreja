import { describe, expect, it } from 'vitest';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import { REMOVED_STUDENT_NAME } from './student.js';
import { aGuest, aMember, classId, day } from './testing/fixtures.js';

describe('Student', () => {
  it('nasce matriculado e responde em que classe estava em cada dia', () => {
    const student = aMember(1, { from: '2026-02-01' });
    student.enroll(classId(2), day('2026-06-07'));

    expect(student.classOn(day('2026-01-31'))).toBeNull();
    expect(student.classOn(day('2026-02-01'))).toBe(classId(1));
    expect(student.classOn(day('2026-06-06'))).toBe(classId(1));
    expect(student.classOn(day('2026-06-07'))).toBe(classId(2));
    expect(student.enrollments.map((e) => e.until?.value ?? null)).toEqual([
      '2026-06-06',
      null,
    ]);
  });

  it('não muda para a mesma classe nem começa antes da matrícula atual', () => {
    const student = aMember(1, { from: '2026-02-01' });
    expect(
      thrownBy(() => student.enroll(classId(1), day('2026-03-01'))),
    ).toMatchObject({ field: 'classId' });
    expect(
      thrownBy(() => student.enroll(classId(2), day('2026-01-31'))),
    ).toMatchObject({ field: 'from' });
  });

  it('mudar no mesmo dia em que a matrícula começou corrige a classe, sem criar histórico', () => {
    const student = aMember(1, { from: '2026-02-01' });
    student.enroll(classId(2), day('2026-02-01'));
    expect(student.enrollments).toEqual([
      { classId: classId(2), from: day('2026-02-01'), until: null },
    ]);
  });

  it('sai da EBD e pode voltar depois do último dia', () => {
    const student = aMember(1, { from: '2026-02-01' });
    student.leave(day('2026-05-31'));
    expect(student.current).toBeNull();
    expect(student.classOn(day('2026-06-07'))).toBeNull();

    expect(
      thrownBy(() => student.enroll(classId(1), day('2026-05-31'))),
    ).toMatchObject({ field: 'from' });
    student.enroll(classId(1), day('2026-08-02'));
    expect(student.classOn(day('2026-08-02'))).toBe(classId(1));
    expect(thrownBy(() => student.leave(day('2026-08-01')))).toMatchObject({
      field: 'until',
    });
  });

  it('não membro: nome obrigatório e telefone com DDD, guardado só com dígitos', () => {
    expect(aGuest(1, { phone: '(81) 99999-8888' }).identity).toEqual({
      kind: 'GUEST',
      name: 'Visitante Teste',
      phone: '81999998888',
    });
    expect(thrownBy(() => aGuest(1, { name: ' ' }))).toMatchObject({
      field: 'name',
    });
    expect(thrownBy(() => aGuest(1, { phone: '123' }))).toMatchObject({
      field: 'phone',
    });
  });

  it('anonimizar apaga nome e telefone do não membro e mantém as matrículas; membro não se anonimiza aqui', () => {
    const guest = aGuest(1, { phone: '81999998888' });
    guest.anonymize();
    expect(guest.identity).toEqual({
      kind: 'GUEST',
      name: REMOVED_STUDENT_NAME,
      phone: null,
    });
    expect(guest.enrollments).toHaveLength(1);
    expect(thrownBy(() => aMember(2).anonymize())).toMatchObject({
      field: 'name',
    });
    expect(thrownBy(() => aMember(2).updateGuest('Outro', null))).toMatchObject(
      { field: 'name' },
    );
  });
});
