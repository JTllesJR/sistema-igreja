import { describe, expect, it } from 'vitest';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import { aTerm, classId, day, memberRef } from './testing/fixtures.js';

describe('Term', () => {
  it('professor exige classe; os outros cargos não têm classe', () => {
    expect(
      thrownBy(() => aTerm(1, { role: 'TEACHER', classId: null })),
    ).toMatchObject({ field: 'classId' });
    expect(
      thrownBy(() => aTerm(1, { role: 'SECRETARY', classId: classId(1) })),
    ).toMatchObject({ field: 'classId' });
  });

  it('vale do início ao fim, inclusive; encerrar uma vez só e não antes do início', () => {
    const term = aTerm(1, { from: '2026-01-01' });
    term.end(day('2026-06-30'));
    expect(term.activeOn(day('2025-12-31'))).toBe(false);
    expect(term.activeOn(day('2026-01-01'))).toBe(true);
    expect(term.activeOn(day('2026-06-30'))).toBe(true);
    expect(term.activeOn(day('2026-07-01'))).toBe(false);
    expect(thrownBy(() => term.end(day('2026-07-31')))).toMatchObject({
      field: 'until',
    });
    expect(
      thrownBy(() => aTerm(2, { from: '2026-01-01' }).end(day('2025-12-31'))),
    ).toMatchObject({ field: 'until' });
  });

  it('mesmo cargo na mesma congregação conflita se os períodos se encostam no mesmo dia', () => {
    const first = aTerm(1, { from: '2026-01-01', until: '2026-06-30' });
    expect(first.conflictsWith(aTerm(2, { from: '2026-06-30' }))).toBe(true);
    expect(aTerm(2, { from: '2026-06-30' }).conflictsWith(first)).toBe(true);
    expect(first.conflictsWith(aTerm(2, { from: '2026-07-01' }))).toBe(false);
    expect(aTerm(2, { from: '2026-07-01' }).conflictsWith(first)).toBe(false);
    // Vigente (sem fim) conflita com qualquer um que comece depois.
    expect(
      aTerm(3, { from: '2026-01-01' }).conflictsWith(
        aTerm(4, { from: '2030-01-01' }),
      ),
    ).toBe(true);
  });

  it('cargos diferentes, outra congregação ou o próprio mandato não conflitam', () => {
    const term = aTerm(1, { from: '2026-01-01' });
    expect(term.conflictsWith(term)).toBe(false);
    expect(
      term.conflictsWith(
        aTerm(2, { role: 'SUPERINTENDENT_1', from: '2026-01-01' }),
      ),
    ).toBe(false);
    expect(
      term.conflictsWith(aTerm(2, { from: '2026-01-01' }, { congregation: 2 })),
    ).toBe(false);
  });

  it('professores: vários por classe; o mesmo professor duas vezes na mesma classe, não', () => {
    const teacher = (n: number, member: number, cls: number) =>
      aTerm(n, {
        role: 'TEACHER',
        classId: classId(cls),
        memberId: memberRef(member),
        from: '2026-01-01',
      });
    expect(teacher(1, 1, 1).conflictsWith(teacher(2, 2, 1))).toBe(false);
    expect(teacher(1, 1, 1).conflictsWith(teacher(2, 1, 2))).toBe(false);
    expect(teacher(1, 1, 1).conflictsWith(teacher(2, 1, 1))).toBe(true);
  });
});
