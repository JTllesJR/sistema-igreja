import { beforeEach, describe, expect, it } from 'vitest';
import { ConcurrencyConflictError } from '../../../../shared/domain/concurrency-conflict.error.js';
import type { CalendarEvent } from '../calendar-event.js';
import type {
  CalendarEventRepository,
  EventRangeCriteria,
} from '../calendar-event.repository.js';
import { EventNotFoundError } from '../errors.js';
import {
  anEvent,
  at,
  congId,
  day,
  details,
  eventId,
  orgId,
} from './fixtures.js';

const snapshot = (event: CalendarEvent) => ({
  id: event.id,
  organizationId: event.organizationId,
  congregationId: event.congregationId,
  title: event.details.title,
  description: event.details.description,
  location: event.details.location,
  responsible: event.details.responsible,
  department: event.details.department,
  category: event.details.category,
  isPublic: event.details.isPublic,
  status: event.details.status,
  start: event.details.start.value,
  end: event.details.end.value,
  recurrence: event.details.recurrence
    ? {
        frequency: event.details.recurrence.frequency,
        until: event.details.recurrence.until?.value ?? null,
      }
    : null,
  overrides: [...event.overrides.entries()]
    .map(([date, o]) => ({
      date,
      start: o.start.value,
      end: o.end.value,
      location: o.location,
      status: o.status,
    }))
    .sort((a, b) => a.date.localeCompare(b.date)),
});

const range = (
  overrides: Partial<EventRangeCriteria> = {},
): EventRangeCriteria => ({
  congregationIds: null,
  from: '2026-10-01',
  to: '2026-10-31',
  category: null,
  department: null,
  ...overrides,
});

/**
 * Contrato que TODA implementação de `CalendarEventRepository` cumpre (em memória e PostgreSQL).
 *
 * Requisitos do ambiente: igrejas `orgId(1)` e `orgId(2)`; congregações `congId(1)` a `congId(3)` da igreja 1 e
 * `congId(10)` da igreja 2. `make` devolve um repositório SEM eventos.
 */
export function describeCalendarEventRepositoryContract(
  label: string,
  make: () => CalendarEventRepository | Promise<CalendarEventRepository>,
): void {
  describe(`CalendarEventRepository (${label})`, () => {
    let repository: CalendarEventRepository;

    beforeEach(async () => {
      repository = await make();
    });

    it('add + findById devolve o evento inteiro, com a regra de repetição, na versão 0', async () => {
      const event = anEvent(1, {
        description: 'Ceia',
        recurrence: { frequency: 'WEEKLY', until: day('2026-12-27') },
      });
      await repository.add(event);

      const found = await repository.findById(orgId(1), eventId(1));

      expect(found && snapshot(found)).toEqual(snapshot(event));
      expect(found?.version).toBe(0);
    });

    it('id de outra igreja ou desconhecido é "não existe"', async () => {
      await repository.add(anEvent(1));
      expect(await repository.findById(orgId(2), eventId(1))).toBeNull();
      expect(await repository.findById(orgId(1), eventId(404))).toBeNull();
    });

    it('save grava os dados, as exceções e incrementa a versão; desfazer a exceção também grava', async () => {
      await repository.add(
        anEvent(1, { recurrence: { frequency: 'WEEKLY', until: null } }),
      );
      const loaded = (await repository.findById(orgId(1), eventId(1)))!;
      loaded.changeOccurrence('2026-10-11', {
        start: at('2026-10-11T18:00'),
        end: at('2026-10-11T20:00'),
        location: 'Salão',
        status: 'CANCELLED',
      });
      loaded.edit(
        details({
          title: 'Culto da família',
          recurrence: loaded.details.recurrence,
        }),
        congId(2),
      );
      await repository.save(loaded);

      const again = (await repository.findById(orgId(1), eventId(1)))!;
      expect(again.version).toBe(1);
      expect(snapshot(again)).toEqual(snapshot(loaded));
      expect(again.congregationId).toBe(congId(2));

      again.restoreOccurrence('2026-10-11');
      await repository.save(again);
      expect(
        (await repository.findById(orgId(1), eventId(1)))?.overrides.size,
      ).toBe(0);
    });

    it('save com versão desatualizada é conflito e não sobrescreve; evento inexistente é NotFound', async () => {
      await repository.add(anEvent(1));
      const first = (await repository.findById(orgId(1), eventId(1)))!;
      const second = (await repository.findById(orgId(1), eventId(1)))!;
      first.edit(details({ title: 'Primeira' }), congId(1));
      await repository.save(first);

      second.edit(details({ title: 'Segunda' }), congId(1));
      await expect(repository.save(second)).rejects.toBeInstanceOf(
        ConcurrencyConflictError,
      );
      expect(
        (await repository.findById(orgId(1), eventId(1)))?.details.title,
      ).toBe('Primeira');

      await expect(repository.save(anEvent(2))).rejects.toBeInstanceOf(
        EventNotFoundError,
      );
    });

    it('remove apaga o evento e as exceções; de outra igreja não apaga', async () => {
      const event = anEvent(1, {
        recurrence: { frequency: 'WEEKLY', until: null },
      });
      event.changeOccurrence('2026-10-11', {
        start: at('2026-10-11T18:00'),
        end: at('2026-10-11T20:00'),
        location: null,
        status: 'CANCELLED',
      });
      await repository.add(event);

      await repository.remove(orgId(2), eventId(1));
      expect(await repository.findById(orgId(1), eventId(1))).not.toBeNull();

      await repository.remove(orgId(1), eventId(1));
      expect(await repository.findById(orgId(1), eventId(1))).toBeNull();
    });

    describe('findInRange', () => {
      beforeEach(async () => {
        await repository.add(anEvent(1)); // 04/10, único
        await repository.add(
          anEvent(2, {
            start: at('2026-09-20T19:00'),
            end: at('2026-09-20T21:00'),
          }),
        ); // antes
        await repository.add(
          anEvent(3, {
            start: at('2026-11-01T19:00'),
            end: at('2026-11-01T21:00'),
          }),
        ); // depois
        // Atravessa o começo do período (30/09 a 02/10).
        await repository.add(
          anEvent(4, {
            start: at('2026-09-30T08:00'),
            end: at('2026-10-02T18:00'),
            category: 'CONFERENCE',
            department: 'Missões',
          }),
        );
        // Repetidos: sem fim (começou antes), terminado antes do período, começa depois.
        await repository.add(
          anEvent(5, {
            start: at('2026-01-04T09:00'),
            end: at('2026-01-04T10:00'),
            recurrence: { frequency: 'WEEKLY', until: null },
          }),
        );
        await repository.add(
          anEvent(6, {
            start: at('2026-01-04T09:00'),
            end: at('2026-01-04T10:00'),
            recurrence: { frequency: 'WEEKLY', until: day('2026-09-27') },
          }),
        );
        await repository.add(
          anEvent(7, {
            start: at('2026-11-05T09:00'),
            end: at('2026-11-05T10:00'),
            recurrence: { frequency: 'WEEKLY', until: null },
          }),
        );
        // Outra congregação e outra igreja.
        await repository.add(anEvent(8, {}, { congregation: 2 }));
        await repository.add(
          anEvent(9, {}, { organization: 2, congregation: 10 }),
        );
      });

      const ids = (events: CalendarEvent[]) => events.map((e) => e.id).sort();

      it('traz os que podem ocorrer no período, da igreja, em ordem de início', async () => {
        const found = await repository.findInRange(orgId(1), range());
        expect(ids(found)).toEqual(
          [eventId(1), eventId(4), eventId(5), eventId(8)].sort(),
        );
        const starts = found.map((e) => e.details.start.value);
        expect(starts).toEqual(starts.toSorted());
      });

      it('respeita o escopo de congregações (lista vazia = nada)', async () => {
        expect(
          ids(
            await repository.findInRange(
              orgId(1),
              range({ congregationIds: [congId(2)] }),
            ),
          ),
        ).toEqual([eventId(8)]);
        expect(
          await repository.findInRange(
            orgId(1),
            range({ congregationIds: [] }),
          ),
        ).toEqual([]);
      });

      it('filtra por categoria e por departamento (sem caixa nem acento)', async () => {
        expect(
          ids(
            await repository.findInRange(
              orgId(1),
              range({ category: 'CONFERENCE' }),
            ),
          ),
        ).toEqual([eventId(4)]);
        expect(
          ids(
            await repository.findInRange(
              orgId(1),
              range({ department: 'MISSOES' }),
            ),
          ),
        ).toEqual([eventId(4)]);
      });
    });
  });
}
