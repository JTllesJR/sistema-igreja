import { describe, expect, it } from 'vitest';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import type { EventDetails, OccurrenceOverride } from './calendar-event.js';
import { LocalDateTime } from './local-date-time.js';
import {
  clashes,
  isOccurrenceDate,
  occurrencesBetween,
  type Occurrence,
} from './occurrences.js';

const at = (value: string) => LocalDateTime.parse(value, 'start');

const details = (overrides: Partial<EventDetails> = {}): EventDetails => ({
  title: 'Culto de domingo',
  description: null,
  location: 'Templo',
  responsible: null,
  department: null,
  category: 'WORSHIP',
  isPublic: true,
  status: 'CONFIRMED',
  start: at('2026-10-04T19:00'),
  end: at('2026-10-04T21:00'),
  recurrence: null,
  ...overrides,
});
const weekly = (until: string | null = null) => ({
  frequency: 'WEEKLY' as const,
  until: until ? CalendarDate.parse(until, 'until') : null,
});
const none = new Map<string, OccurrenceOverride>();
const dates = (list: Occurrence[]) => list.map((o) => o.start.value);

describe('occurrencesBetween: evento único', () => {
  it('aparece no período que o toca, e só nele', () => {
    expect(
      dates(occurrencesBetween(details(), none, '2026-10-01', '2026-10-31')),
    ).toEqual(['2026-10-04T19:00']);
    expect(
      occurrencesBetween(details(), none, '2026-10-05', '2026-10-31'),
    ).toEqual([]);
  });

  it('um evento que atravessa a meia-noite aparece nos dois dias', () => {
    const vigil = details({
      start: at('2026-10-09T22:00'),
      end: at('2026-10-10T06:00'),
    });
    expect(
      occurrencesBetween(vigil, none, '2026-10-10', '2026-10-10'),
    ).toHaveLength(1);
    expect(
      occurrencesBetween(vigil, none, '2026-10-09', '2026-10-09'),
    ).toHaveLength(1);
    // Termina às 06:00 do dia 10: o dia 11 não é tocado.
    expect(occurrencesBetween(vigil, none, '2026-10-11', '2026-10-11')).toEqual(
      [],
    );
  });
});

describe('occurrencesBetween: repetição', () => {
  it('semanal: toda semana, com a mesma duração, a partir do primeiro dia', () => {
    const list = occurrencesBetween(
      details({ recurrence: weekly() }),
      none,
      '2026-10-01',
      '2026-10-31',
    );
    expect(dates(list)).toEqual([
      '2026-10-04T19:00',
      '2026-10-11T19:00',
      '2026-10-18T19:00',
      '2026-10-25T19:00',
    ]);
    expect(list.every((o) => o.end.time === '21:00')).toBe(true);
  });

  it('o "até" é inclusivo e encerra a série', () => {
    expect(
      dates(
        occurrencesBetween(
          details({ recurrence: weekly('2026-10-18') }),
          none,
          '2026-10-01',
          '2026-12-31',
        ),
      ),
    ).toEqual(['2026-10-04T19:00', '2026-10-11T19:00', '2026-10-18T19:00']);
  });

  it('mensal no dia 31 pula os meses sem dia 31', () => {
    const list = occurrencesBetween(
      details({
        start: at('2026-01-31T19:00'),
        end: at('2026-01-31T20:00'),
        recurrence: { frequency: 'MONTHLY', until: null },
      }),
      none,
      '2026-01-01',
      '2026-07-31',
    );
    expect(list.map((o) => o.date)).toEqual([
      '2026-01-31',
      '2026-03-31',
      '2026-05-31',
      '2026-07-31',
    ]);
  });

  it('anual em 29 de fevereiro só acontece em ano bissexto', () => {
    const list = occurrencesBetween(
      details({
        start: at('2024-02-29T10:00'),
        end: at('2024-02-29T11:00'),
        recurrence: { frequency: 'YEARLY', until: null },
      }),
      none,
      '2024-01-01',
      '2032-12-31',
    );
    expect(list.map((o) => o.date)).toEqual([
      '2024-02-29',
      '2028-02-29',
      '2032-02-29',
    ]);
  });

  it('a exceção muda só aquela ocorrência; remarcada para dentro do período, aparece', () => {
    const overrides = new Map<string, OccurrenceOverride>([
      [
        '2026-10-11',
        {
          start: at('2026-10-11T18:00'),
          end: at('2026-10-11T20:00'),
          location: 'Salão',
          status: 'CANCELLED',
        },
      ],
      // Original em novembro, remarcada para 31/10.
      [
        '2026-11-01',
        {
          start: at('2026-10-31T19:00'),
          end: at('2026-10-31T21:00'),
          location: 'Templo',
          status: 'CONFIRMED',
        },
      ],
    ]);
    const list = occurrencesBetween(
      details({ recurrence: weekly() }),
      overrides,
      '2026-10-01',
      '2026-10-31',
    );
    const eleven = list.find((o) => o.date === '2026-10-11');
    expect(eleven).toMatchObject({
      status: 'CANCELLED',
      location: 'Salão',
      overridden: true,
    });
    expect(list.find((o) => o.date === '2026-11-01')?.start.value).toBe(
      '2026-10-31T19:00',
    );
    expect(list.find((o) => o.date === '2026-10-18')?.overridden).toBe(false);
  });
});

describe('isOccurrenceDate', () => {
  it('só datas da regra, dentro do começo e do "até"; evento único não tem', () => {
    const d = details({ recurrence: weekly('2026-10-25') });
    expect(isOccurrenceDate(d, '2026-10-18')).toBe(true);
    expect(isOccurrenceDate(d, '2026-10-19')).toBe(false);
    expect(isOccurrenceDate(d, '2026-09-27')).toBe(false);
    expect(isOccurrenceDate(d, '2026-11-01')).toBe(false);
    expect(isOccurrenceDate(details(), '2026-10-04')).toBe(false);
  });
});

describe('clashes', () => {
  const occ = (
    start: string,
    end: string,
    location: string | null = 'Templo',
    status: Occurrence['status'] = 'CONFIRMED',
  ): Occurrence => ({
    date: start.slice(0, 10),
    start: at(start),
    end: at(end),
    location,
    status,
    overridden: false,
  });

  it('mesmo local (sem caixa nem acento) com horários sobrepostos', () => {
    expect(
      clashes(
        occ('2026-10-04T19:00', '2026-10-04T21:00', 'Salão Principal'),
        occ('2026-10-04T20:30', '2026-10-04T22:00', ' salao  principal'),
      ),
    ).toBe(true);
  });

  it('encostar não é sobrepor; local diferente ou sem local não conflita', () => {
    expect(
      clashes(
        occ('2026-10-04T19:00', '2026-10-04T21:00'),
        occ('2026-10-04T21:00', '2026-10-04T22:00'),
      ),
    ).toBe(false);
    // A mesma coisa na ordem inversa: a regra tem de ser simétrica.
    expect(
      clashes(
        occ('2026-10-04T21:00', '2026-10-04T22:00'),
        occ('2026-10-04T19:00', '2026-10-04T21:00'),
      ),
    ).toBe(false);
    expect(
      clashes(
        occ('2026-10-04T19:00', '2026-10-04T21:00'),
        occ('2026-10-04T19:00', '2026-10-04T21:00', 'Salão'),
      ),
    ).toBe(false);
    expect(
      clashes(
        occ('2026-10-04T19:00', '2026-10-04T21:00', null),
        occ('2026-10-04T19:00', '2026-10-04T21:00', null),
      ),
    ).toBe(false);
  });

  it('cancelado e adiado não ocupam o local', () => {
    const base = occ('2026-10-04T19:00', '2026-10-04T21:00');
    expect(
      clashes(
        base,
        occ('2026-10-04T19:00', '2026-10-04T21:00', 'Templo', 'CANCELLED'),
      ),
    ).toBe(false);
    expect(
      clashes(
        base,
        occ('2026-10-04T19:00', '2026-10-04T21:00', 'Templo', 'POSTPONED'),
      ),
    ).toBe(false);
    expect(
      clashes(
        base,
        occ('2026-10-04T19:00', '2026-10-04T21:00', 'Templo', 'PLANNED'),
      ),
    ).toBe(true);
  });
});
