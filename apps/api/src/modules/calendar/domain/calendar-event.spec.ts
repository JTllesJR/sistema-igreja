import { describe, expect, it } from 'vitest';
import { CalendarDate } from '../../../shared/domain/calendar-date.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import {
  CongregationId,
  OrganizationId,
} from '../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import { CalendarEvent, type EventDetails } from './calendar-event.js';
import { NotAnOccurrenceError } from './errors.js';
import { EventId } from './ids.js';
import { LocalDateTime } from './local-date-time.js';

const at = (value: string) => LocalDateTime.parse(value, 'start');
const congregation = CongregationId.of(uuidFor(10));

const details = (overrides: Partial<EventDetails> = {}): EventDetails => ({
  title: '  Culto   de domingo ',
  description: ' ',
  location: ' Templo ',
  responsible: null,
  department: null,
  category: 'WORSHIP',
  isPublic: true,
  status: 'PLANNED',
  start: at('2026-10-04T19:00'),
  end: at('2026-10-04T21:00'),
  recurrence: { frequency: 'WEEKLY', until: null },
  ...overrides,
});
const create = (overrides: Partial<EventDetails> = {}) =>
  CalendarEvent.create({
    id: EventId.of(uuidFor(1)),
    organizationId: OrganizationId.of(uuidFor(2)),
    congregationId: congregation,
    details: details(overrides),
  });
const override = {
  start: at('2026-10-11T18:00'),
  end: at('2026-10-11T20:00'),
  location: 'Salão',
  status: 'CANCELLED' as const,
};

describe('CalendarEvent', () => {
  it('limpa os textos (título apertado, vazio vira nulo)', () => {
    const event = create();
    expect(event.details.title).toBe('Culto de domingo');
    expect(event.details.description).toBeNull();
    expect(event.details.location).toBe('Templo');
  });

  it.each([
    ['título curto', { title: 'C' }],
    ['fim antes do início', { end: at('2026-10-04T18:00') }],
    ['fim igual ao início', { end: at('2026-10-04T19:00') }],
    ['mais de 31 dias', { end: at('2026-11-05T19:00') }],
    [
      '"até" antes do primeiro dia',
      {
        recurrence: {
          frequency: 'WEEKLY' as const,
          until: CalendarDate.parse('2026-10-03', 'until'),
        },
      },
    ],
    ['local enorme', { location: 'x'.repeat(121) }],
  ])('recusa %s', (_, overrides) => {
    expect(() => create(overrides)).toThrow(ValidationError);
  });

  it('muda e desfaz uma ocorrência; data fora da regra é recusada', () => {
    const event = create();
    event.changeOccurrence('2026-10-11', override);
    expect(event.overrides.get('2026-10-11')?.status).toBe('CANCELLED');
    expect(() => event.changeOccurrence('2026-10-12', override)).toThrow(
      NotAnOccurrenceError,
    );
    event.restoreOccurrence('2026-10-11');
    expect(event.overrides.size).toBe(0);
    expect(() => event.restoreOccurrence('2026-10-11')).toThrow(
      NotAnOccurrenceError,
    );
  });

  it('evento único não tem ocorrência para mudar', () => {
    expect(() =>
      create({ recurrence: null }).changeOccurrence('2026-10-04', override),
    ).toThrow(NotAnOccurrenceError);
  });

  it('mudar o horário ou a regra descarta as exceções; mudar o título não', () => {
    const event = create();
    event.changeOccurrence('2026-10-11', override);

    event.edit(details({ title: 'Culto da família' }), congregation);
    expect(event.overrides.size).toBe(1);

    event.edit(details({ start: at('2026-10-04T18:00') }), congregation);
    expect(event.overrides.size).toBe(0);

    event.changeOccurrence('2026-10-11', override);
    event.edit(
      details({ recurrence: { frequency: 'MONTHLY', until: null } }),
      congregation,
    );
    expect(event.overrides.size).toBe(0);
  });
});
