import { describe, expect, it } from 'vitest';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import {
  ActorId,
  type CongregationId,
} from '../../../shared/domain/identifiers.js';
import { InMemoryAuditLog } from '../../../shared/testing/in-memory-audit-log.js';
import { SequentialIdGenerator } from '../../../shared/testing/sequential-id-generator.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import {
  CalendarAccessDeniedError,
  CongregationUnavailableError,
  EventNotFoundError,
} from '../domain/errors.js';
import { congId, orgId } from '../domain/testing/fixtures.js';
import { InMemoryCalendarEventRepository } from '../domain/testing/in-memory-calendar-event.repository.js';
import type { CalendarAccess } from './calendar-access.js';
import {
  ChangeOccurrenceUseCase,
  CheckConflictsUseCase,
  CreateEventUseCase,
  DeleteEventUseCase,
  type EventCommand,
  GetEventUseCase,
  ListOccurrencesUseCase,
  RestoreOccurrenceUseCase,
  UpdateEventUseCase,
} from './calendar.use-cases.js';

const context: RequestContext = {
  organizationId: orgId(1),
  actorId: ActorId.of(uuidFor(900)),
};

/** Acesso de teste: `read` e `write` são as congregações (ou `null` = a igreja toda). */
const access = (
  read: CongregationId[] | null,
  write: CongregationId[] | null = read,
): CalendarAccess => ({
  readableCongregations: () => read,
  canRead: (c) => read === null || read.includes(c),
  canWrite: (c) => write === null || write.includes(c),
});
const everything = access(null);
const norteOnly = access([congId(2)]);
const readOnly = access(null, []);

function bed() {
  const repository = new InMemoryCalendarEventRepository();
  const audit = new InMemoryAuditLog();
  // Congregações 1 e 2 ativas; a 3 inativa; o resto não existe nesta igreja.
  const directory = {
    statusOf: (_: unknown, id: CongregationId) =>
      Promise.resolve(
        id === congId(1) || id === congId(2)
          ? ('ACTIVE' as const)
          : id === congId(3)
            ? ('INACTIVE' as const)
            : null,
      ),
  };
  return {
    repository,
    audit,
    create: new CreateEventUseCase(
      repository,
      directory,
      new SequentialIdGenerator(100),
      audit,
    ),
    update: new UpdateEventUseCase(repository, directory, audit),
    remove: new DeleteEventUseCase(repository, audit),
    get: new GetEventUseCase(repository),
    list: new ListOccurrencesUseCase(repository),
    change: new ChangeOccurrenceUseCase(repository, audit),
    restore: new RestoreOccurrenceUseCase(repository, audit),
    conflicts: new CheckConflictsUseCase(repository),
  };
}

const command = (overrides: Partial<EventCommand> = {}): EventCommand => ({
  congregationId: congId(1),
  title: 'Culto de domingo',
  description: null,
  location: 'Templo',
  responsible: 'Pr. João Silva',
  department: 'Louvor',
  category: 'WORSHIP',
  isPublic: true,
  status: 'CONFIRMED',
  start: '2026-10-04T19:00',
  end: '2026-10-04T21:00',
  recurrence: null,
  ...overrides,
});
const weekly = { frequency: 'WEEKLY' as const, until: null };

describe('CreateEventUseCase', () => {
  it('cadastra, devolve o evento com canEdit e registra na trilha SEM o nome do responsável', async () => {
    const b = bed();
    const view = await b.create.execute(context, everything, command());

    expect(view).toMatchObject({ title: 'Culto de domingo', canEdit: true });
    expect(
      await b.repository.findById(orgId(1), view.id as never),
    ).not.toBeNull();
    expect(b.audit.entries.at(-1)).toMatchObject({
      action: 'calendar.event_created',
      entityId: view.id,
    });
    expect(JSON.stringify(b.audit.entries)).not.toContain('João');
  });

  it('só na congregação em que escreve, e ativa', async () => {
    const b = bed();
    await expect(
      b.create.execute(
        context,
        norteOnly,
        command({ congregationId: congId(1) }),
      ),
    ).rejects.toBeInstanceOf(CalendarAccessDeniedError);
    await expect(
      b.create.execute(
        context,
        everything,
        command({ congregationId: congId(3) }),
      ),
    ).rejects.toBeInstanceOf(CongregationUnavailableError);
    await expect(
      b.create.execute(
        context,
        everything,
        command({ congregationId: congId(9) }),
      ),
    ).rejects.toBeInstanceOf(CongregationUnavailableError);
  });

  it('regra do domínio vira erro de validação (fim antes do início)', async () => {
    await expect(
      bed().create.execute(
        context,
        everything,
        command({ end: '2026-10-04T18:00' }),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('ListOccurrencesUseCase', () => {
  it('expande a repetição, aplica a exceção e respeita o escopo', async () => {
    const b = bed();
    const sede = await b.create.execute(
      context,
      everything,
      command({ recurrence: weekly }),
    );
    await b.create.execute(
      context,
      everything,
      command({
        congregationId: congId(2),
        title: 'Reunião da Norte',
        category: 'MEETING',
      }),
    );
    await b.change.execute(context, everything, sede.id, '2026-10-11', {
      start: '2026-10-11T19:00',
      end: '2026-10-11T21:00',
      location: 'Templo',
      status: 'CANCELLED',
    });

    const all = await b.list.execute(context, everything, {
      from: '2026-10-01',
      to: '2026-10-31',
    });
    expect(all.map((o) => [o.date, o.title, o.status])).toEqual([
      ['2026-10-04', 'Culto de domingo', 'CONFIRMED'],
      ['2026-10-04', 'Reunião da Norte', 'CONFIRMED'],
      ['2026-10-11', 'Culto de domingo', 'CANCELLED'],
      ['2026-10-18', 'Culto de domingo', 'CONFIRMED'],
      ['2026-10-25', 'Culto de domingo', 'CONFIRMED'],
    ]);

    const norte = await b.list.execute(context, norteOnly, {
      from: '2026-10-01',
      to: '2026-10-31',
    });
    expect(norte.map((o) => o.title)).toEqual(['Reunião da Norte']);
    // Pedir a congregação que não vê não é erro (não revela nada): vem vazio.
    expect(
      await b.list.execute(context, norteOnly, {
        from: '2026-10-01',
        to: '2026-10-31',
        congregationId: congId(1),
      }),
    ).toEqual([]);
    expect(
      (
        await b.list.execute(context, everything, {
          from: '2026-10-01',
          to: '2026-10-31',
          category: 'MEETING',
        })
      ).map((o) => o.title),
    ).toEqual(['Reunião da Norte']);
  });

  it('período invertido ou maior que um ano é recusado', async () => {
    const b = bed();
    await expect(
      b.list.execute(context, everything, {
        from: '2026-10-31',
        to: '2026-10-01',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      b.list.execute(context, everything, {
        from: '2026-01-01',
        to: '2027-03-01',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(
      await b.list.execute(context, everything, {
        from: '2026-01-01',
        to: '2026-12-31',
      }),
    ).toEqual([]);
  });
});

describe('Get, Update e Delete', () => {
  it('quem não vê recebe "não existe"; quem só lê não tem canEdit nem altera', async () => {
    const b = bed();
    const view = await b.create.execute(context, everything, command());

    await expect(
      b.get.execute(context, norteOnly, view.id),
    ).rejects.toBeInstanceOf(EventNotFoundError);
    expect((await b.get.execute(context, readOnly, view.id)).canEdit).toBe(
      false,
    );
    await expect(
      b.update.execute(context, readOnly, view.id, command({ title: 'Outro' })),
    ).rejects.toBeInstanceOf(CalendarAccessDeniedError);
    await expect(
      b.remove.execute(context, readOnly, view.id),
    ).rejects.toBeInstanceOf(CalendarAccessDeniedError);
  });

  it('mudar de congregação exige escrever nas duas', async () => {
    const b = bed();
    const view = await b.create.execute(context, everything, command());
    const onlySede = access(null, [congId(1)]);

    await expect(
      b.update.execute(
        context,
        onlySede,
        view.id,
        command({ congregationId: congId(2) }),
      ),
    ).rejects.toBeInstanceOf(CalendarAccessDeniedError);

    const moved = await b.update.execute(
      context,
      everything,
      view.id,
      command({ congregationId: congId(2), title: 'Culto na Norte' }),
    );
    expect(moved).toMatchObject({
      congregationId: congId(2),
      title: 'Culto na Norte',
    });
    expect(b.audit.entries.at(-1)?.action).toBe('calendar.event_updated');
  });

  it('excluir apaga e registra', async () => {
    const b = bed();
    const view = await b.create.execute(context, everything, command());
    await b.remove.execute(context, everything, view.id);
    await expect(
      b.get.execute(context, everything, view.id),
    ).rejects.toBeInstanceOf(EventNotFoundError);
    expect(b.audit.entries.at(-1)?.action).toBe('calendar.event_deleted');
  });
});

describe('Change e Restore de ocorrência', () => {
  it('muda e desfaz uma ocorrência, registrando a data e a situação', async () => {
    const b = bed();
    const view = await b.create.execute(
      context,
      everything,
      command({ recurrence: weekly }),
    );
    const changed = await b.change.execute(
      context,
      everything,
      view.id,
      '2026-10-18',
      {
        start: '2026-10-18T18:00',
        end: '2026-10-18T20:00',
        location: 'Salão',
        status: 'CONFIRMED',
      },
    );
    expect(changed.overrides).toEqual([
      {
        date: '2026-10-18',
        start: '2026-10-18T18:00',
        end: '2026-10-18T20:00',
        location: 'Salão',
        status: 'CONFIRMED',
      },
    ]);
    expect(b.audit.entries.at(-1)).toMatchObject({
      action: 'calendar.occurrence_changed',
      metadata: { occurrenceDate: '2026-10-18', status: 'CONFIRMED' },
    });

    const restored = await b.restore.execute(
      context,
      everything,
      view.id,
      '2026-10-18',
    );
    expect(restored.overrides).toEqual([]);
    expect(b.audit.entries.at(-1)?.action).toBe('calendar.occurrence_restored');
  });
});

describe('CheckConflictsUseCase', () => {
  it('acha outro evento no mesmo local e horário da mesma congregação; ignora o próprio, o cancelado e outra congregação', async () => {
    const b = bed();
    const weeklyWorship = await b.create.execute(
      context,
      everything,
      command({ recurrence: weekly }),
    );
    await b.create.execute(
      context,
      everything,
      command({ congregationId: congId(2), title: 'Na Norte' }),
    );
    await b.create.execute(
      context,
      everything,
      command({ title: 'Cancelado', status: 'CANCELLED' }),
    );

    const check = {
      congregationId: congId(1),
      location: 'templo',
      start: '2026-10-18T20:00',
      end: '2026-10-18T22:00',
      recurrence: null,
      excludeEventId: null,
    };
    const found = await b.conflicts.execute(context, everything, check);
    expect(found.map((o) => [o.title, o.date])).toEqual([
      ['Culto de domingo', '2026-10-18'],
    ]);

    expect(
      await b.conflicts.execute(context, everything, {
        ...check,
        excludeEventId: weeklyWorship.id,
      }),
    ).toEqual([]);
    expect(
      await b.conflicts.execute(context, everything, {
        ...check,
        location: null,
      }),
    ).toEqual([]);
    expect(
      await b.conflicts.execute(context, everything, {
        ...check,
        location: 'Salão',
      }),
    ).toEqual([]);
  });

  it('um evento repetido novo encontra o conflito numa semana futura', async () => {
    const b = bed();
    await b.create.execute(
      context,
      everything,
      command({
        title: 'Congresso',
        start: '2026-11-15T19:00',
        end: '2026-11-15T22:00',
      }),
    );

    const found = await b.conflicts.execute(context, everything, {
      congregationId: congId(1),
      location: 'Templo',
      start: '2026-10-04T19:00',
      end: '2026-10-04T21:00',
      recurrence: weekly,
      excludeEventId: null,
    });
    expect(found.map((o) => o.title)).toEqual(['Congresso']);
  });
});
