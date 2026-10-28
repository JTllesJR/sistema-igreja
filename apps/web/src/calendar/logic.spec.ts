import type {
  CalendarEventView,
  CurrentUser,
  Occurrence,
} from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  emptyEventForm,
  formatTimeRange,
  groupByDay,
  monthGrid,
  occurrenceOn,
  periodFor,
  shiftAnchor,
  toEventRequest,
  validateEvent,
  writableCongregations,
} from './logic';

describe('períodos da agenda', () => {
  it('a semana vai de domingo a sábado, inclusive virando o mês e o ano', () => {
    expect(periodFor('week', '2026-10-07')).toEqual({
      from: '2026-10-04',
      to: '2026-10-10',
      label: '4 a 10 de outubro de 2026',
    });
    expect(periodFor('week', '2026-12-31')).toMatchObject({
      from: '2026-12-27',
      to: '2027-01-02',
      label: '27 de dezembro a 2 de janeiro de 2027',
    });
  });

  it('mês tem o último dia certo (fevereiro bissexto) e ano é o ano civil', () => {
    expect(periodFor('month', '2028-02-10')).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
      label: 'fevereiro de 2028',
    });
    expect(periodFor('year', '2026-06-15')).toMatchObject({
      from: '2026-01-01',
      to: '2026-12-31',
    });
  });

  it('andar um mês a partir do dia 31 não pula o mês seguinte', () => {
    expect(shiftAnchor('month', '2026-01-31', 1)).toBe('2026-02-01');
    expect(shiftAnchor('month', '2026-01-31', -1)).toBe('2025-12-01');
    expect(shiftAnchor('week', '2026-10-07', 1)).toBe('2026-10-14');
    expect(shiftAnchor('year', '2026-10-07', -1)).toBe('2025-10-01');
  });

  it('a grade do mês cobre o mês inteiro em semanas completas', () => {
    const grid = monthGrid('2026-10-15'); // 01/10/2026 é quinta
    expect(grid[0]![0]).toBe('2026-09-27');
    expect(grid.at(-1)!.at(-1)).toBe('2026-10-31');
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });
});

const occurrence = (start: string, title = 'Culto'): Occurrence => ({
  eventId: '00000000-0000-4000-8000-000000000001',
  date: start.slice(0, 10),
  congregationId: '00000000-0000-4000-8000-000000000002',
  title,
  description: null,
  location: null,
  responsible: null,
  department: null,
  category: 'WORSHIP',
  isPublic: true,
  status: 'CONFIRMED',
  start,
  end: start.replace(/T\d\d/, 'T23'),
  recurring: false,
  overridden: false,
});

describe('lista da agenda', () => {
  it('agrupa por dia de início, mantendo a ordem', () => {
    const groups = groupByDay([
      occurrence('2026-10-04T09:00', 'EBD'),
      occurrence('2026-10-04T19:00', 'Culto'),
      occurrence('2026-10-07T20:00', 'Oração'),
    ]);
    expect(groups.map((g) => [g.day, g.items.map((i) => i.title)])).toEqual([
      ['2026-10-04', ['EBD', 'Culto']],
      ['2026-10-07', ['Oração']],
    ]);
  });

  it('horário: só a hora no mesmo dia; com o dia quando atravessa', () => {
    expect(formatTimeRange('2026-10-04T19:00', '2026-10-04T21:00')).toBe(
      '19:00 – 21:00',
    );
    expect(formatTimeRange('2026-10-04T08:00', '2026-10-06T18:00')).toBe(
      '04/10 08:00 – 06/10 18:00',
    );
  });
});

describe('formulário do evento', () => {
  const valid = () => ({
    ...emptyEventForm('2026-10-04', 'c1'),
    title: 'Culto de domingo',
  });

  it('sem erros, vira o pedido da API com textos vazios como null', () => {
    const form = { ...valid(), location: '  ', frequency: 'WEEKLY' as const };
    expect(validateEvent(form)).toEqual({});
    expect(toEventRequest(form)).toMatchObject({
      start: '2026-10-04T19:00',
      end: '2026-10-04T21:00',
      location: null,
      recurrence: { frequency: 'WEEKLY', until: null },
    });
    expect(toEventRequest(valid()).recurrence).toBeNull();
  });

  it('acusa título, fim antes (ou igual) ao início e "até" antes do início', () => {
    expect(validateEvent({ ...valid(), title: ' ' })).toHaveProperty('title');
    expect(validateEvent({ ...valid(), endTime: '19:00' })).toEqual({
      end: 'O fim deve ser depois do início.',
    });
    expect(
      validateEvent({ ...valid(), frequency: 'WEEKLY', until: '2026-10-03' }),
    ).toHaveProperty('recurrence.until');
    // "até" só conta quando repete.
    expect(validateEvent({ ...valid(), until: '2026-10-03' })).toEqual({});
  });
});

describe('onde a pessoa cadastra eventos', () => {
  it('só nas congregações em que tem calendar:write', () => {
    const user = {
      roles: [
        {
          permissions: ['calendar:read', 'calendar:write'],
          congregationId: 'c2',
        },
        { permissions: ['calendar:read'], congregationId: null },
      ],
    } as unknown as CurrentUser;
    expect(
      writableCongregations(user, [{ id: 'c1' }, { id: 'c2' }]).map(
        (c) => c.id,
      ),
    ).toEqual(['c2']);
  });
});

describe('uma data de um evento repetido', () => {
  const event = {
    start: '2026-10-03T22:00',
    end: '2026-10-04T02:00',
    location: 'Templo',
    status: 'CONFIRMED',
    overrides: [
      {
        date: '2026-10-17',
        start: '2026-10-17T20:00',
        end: '2026-10-17T23:00',
        location: 'Salão',
        status: 'CANCELLED',
      },
    ],
  } as unknown as CalendarEventView;

  it('segue a regra, levando a duração (até o dia seguinte)', () => {
    expect(occurrenceOn(event, '2026-10-10')).toEqual({
      start: '2026-10-10T22:00',
      end: '2026-10-11T02:00',
      location: 'Templo',
      status: 'CONFIRMED',
      overridden: false,
    });
  });

  it('com exceção, vale a exceção', () => {
    expect(occurrenceOn(event, '2026-10-17')).toMatchObject({
      location: 'Salão',
      status: 'CANCELLED',
      overridden: true,
    });
  });
});
