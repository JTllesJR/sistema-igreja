import { describe, expect, it } from 'vitest';
import type { RequestContext } from '../../../shared/application/request-context.js';
import {
  ActorId,
  type CongregationId,
} from '../../../shared/domain/identifiers.js';
import { InMemoryAuditLog } from '../../../shared/testing/in-memory-audit-log.js';
import { rejectionOf } from '../../../shared/testing/rejection-of.js';
import { SequentialIdGenerator } from '../../../shared/testing/sequential-id-generator.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import {
  CashEntryNotFoundError,
  InsufficientCashError,
  InsufficientMagazinesError,
  NotReversibleError,
  SundaySchoolAccessDeniedError,
} from '../domain/errors.js';
import {
  aClass,
  aLesson,
  actorId,
  classId,
  congId,
  orgId,
} from '../domain/testing/fixtures.js';
import {
  InMemoryCashRepository,
  InMemoryClassRepository,
  InMemoryLessonRepository,
  InMemoryMagazineRepository,
} from '../domain/testing/in-memory-sunday-school.repositories.js';
import {
  GetCashUseCase,
  GetMagazinesUseCase,
  RecordCashEntryUseCase,
  RecordMagazineUseCase,
  RemoveMagazineUseCase,
  ReverseCashEntryUseCase,
} from './cash-magazines.use-cases.js';
import type { SundaySchoolAccess } from './ports.js';

const context: RequestContext = {
  organizationId: orgId(1),
  actorId: ActorId.of(uuidFor(900)),
};

/** `read` (EBD), `write` e `cash` (só o caixa, o do Tesoureiro). `null` = a igreja toda. */
const access = (
  read: CongregationId[] | null,
  write: CongregationId[] | null = read,
  cash: CongregationId[] | null = [],
): SundaySchoolAccess => ({
  readableCongregations: () => read,
  canRead: (c) => read === null || read.includes(c),
  canWrite: (c) => write === null || write.includes(c),
  canClose: (c) => write === null || write.includes(c),
  canReadCash: (c) =>
    read === null || read.includes(c) || cash === null || cash.includes(c),
});
const ebd = access(null);
/** O Tesoureiro: vê só o caixa. */
const treasurer = access([], [], null);

async function bed() {
  const cash = new InMemoryCashRepository();
  const lessons = new InMemoryLessonRepository();
  const magazines = new InMemoryMagazineRepository();
  const classes = new InMemoryClassRepository();
  const audit = new InMemoryAuditLog();
  const ids = new SequentialIdGenerator(100);
  const directory = {
    statusOf: () => Promise.resolve('ACTIVE' as const),
  };
  await classes.add(aClass(1, 'Adultos'));
  // Um domingo fechado com R$ 15,00 de oferta e um aberto com R$ 99,99 (que ainda não conta).
  const closed = aLesson(1, '2026-10-04');
  closed.record(
    classId(1),
    { presentStudentIds: [], visitors: 1, offeringCents: 1500 },
    new Set(),
  );
  closed.close(actorId, new Date());
  await lessons.add(closed);
  const open = aLesson(2, '2026-10-11');
  open.record(
    classId(1),
    { presentStudentIds: [], visitors: 1, offeringCents: 9999 },
    new Set(),
  );
  await lessons.add(open);
  return {
    audit,
    lessons,
    getCash: new GetCashUseCase(cash, lessons),
    record: new RecordCashEntryUseCase(cash, lessons, directory, ids, audit),
    reverse: new ReverseCashEntryUseCase(cash, lessons, ids, audit),
    getMagazines: new GetMagazinesUseCase(magazines),
    recordMagazine: new RecordMagazineUseCase(magazines, classes, ids, audit),
    removeMagazine: new RemoveMagazineUseCase(magazines, audit),
  };
}

const expense = (amountCents: number) => ({
  congregationId: congId(1),
  direction: 'OUT' as const,
  amountCents,
  date: '2026-10-06',
  description: 'Giz e papel',
});

describe('caixa da EBD', () => {
  it('o saldo começa com as ofertas dos domingos FECHADOS; despesa maior que o saldo é recusada', async () => {
    const b = await bed();
    expect(
      (await b.getCash.execute(context, ebd, { congregationId: congId(1) }))
        .balanceCents,
    ).toBe(1500);
    expect(
      await rejectionOf(() => b.record.execute(context, ebd, expense(1501))),
    ).toBeInstanceOf(InsufficientCashError);
    await b.record.execute(context, ebd, expense(1500));
    const view = await b.getCash.execute(context, ebd, {
      congregationId: congId(1),
    });
    expect(view.balanceCents).toBe(0);
    expect(view.lines.map((l) => l.kind)).toEqual(['OFFERING', 'EXPENSE']);
  });

  it('reabrir o domingo tira a oferta do caixa (não duplica nunca)', async () => {
    const b = await bed();
    const lesson = (await b.lessons.findByDate(
      orgId(1),
      congId(1),
      '2026-10-04',
    ))!;
    lesson.reopen('corrigir a oferta');
    await b.lessons.save(lesson);
    expect(
      (await b.getCash.execute(context, ebd, { congregationId: congId(1) }))
        .balanceCents,
    ).toBe(0);
  });

  it('estorno: uma vez só; estornar uma entrada não deixa o caixa negativo', async () => {
    const b = await bed();
    const income = await b.record.execute(context, ebd, {
      ...expense(500),
      direction: 'IN',
      description: 'Oferta avulsa',
    });
    await b.record.execute(context, ebd, expense(2000));
    // Saldo 0: estornar a entrada de R$ 5,00 o deixaria negativo.
    expect(
      await rejectionOf(() =>
        b.reverse.execute(context, ebd, income.id, {
          date: '2026-10-07',
          reason: 'erro',
        }),
      ),
    ).toBeInstanceOf(InsufficientCashError);

    const out = (
      await b.getCash.execute(context, ebd, { congregationId: congId(1) })
    ).lines.find((l) => l.kind === 'EXPENSE')!;
    await b.reverse.execute(context, ebd, out.entryId!, {
      date: '2026-10-07',
      reason: 'era da Tesouraria',
    });
    expect(
      await rejectionOf(() =>
        b.reverse.execute(context, ebd, out.entryId!, {
          date: '2026-10-07',
          reason: 'de novo',
        }),
      ),
    ).toBeInstanceOf(NotReversibleError);
    expect(
      (await b.getCash.execute(context, ebd, { congregationId: congId(1) }))
        .balanceCents,
    ).toBe(2000);
  });

  it('o Tesoureiro vê o caixa mas não lança; quem não vê o caixa recebe "sem permissão" ou "não existe"', async () => {
    const b = await bed();
    const view = await b.getCash.execute(context, treasurer, {
      congregationId: congId(1),
    });
    expect(view).toMatchObject({ balanceCents: 1500, canWrite: false });
    expect(
      await rejectionOf(() => b.record.execute(context, treasurer, expense(1))),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
    const nobody = access([], [], []);
    expect(
      await rejectionOf(() =>
        b.getCash.execute(context, nobody, { congregationId: congId(1) }),
      ),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
    const { id } = await b.record.execute(context, ebd, expense(100));
    expect(
      await rejectionOf(() =>
        b.reverse.execute(context, nobody, id, {
          date: '2026-10-07',
          reason: 'x',
        }),
      ),
    ).toBeInstanceOf(CashEntryNotFoundError);
  });
});

describe('revistas da EBD', () => {
  const received = (quantity: number) => ({
    congregationId: congId(1),
    quarter: '2026-T4',
    title: 'Lições Bíblicas Adultos',
    kind: 'RECEIVED' as const,
    classId: null,
    quantity,
    date: '2026-10-01',
  });
  const delivered = (quantity: number) => ({
    ...received(quantity),
    kind: 'DISTRIBUTED' as const,
    classId: classId(1),
  });

  it('chegam, são entregues à classe e o estoque fecha; entregar a mais é recusado', async () => {
    const b = await bed();
    await b.recordMagazine.execute(context, ebd, received(20));
    await b.recordMagazine.execute(context, ebd, delivered(18));
    expect(
      await rejectionOf(() =>
        b.recordMagazine.execute(context, ebd, delivered(3)),
      ),
    ).toBeInstanceOf(InsufficientMagazinesError);
    const view = await b.getMagazines.execute(context, ebd, {
      congregationId: congId(1),
      quarter: '2026-T4',
    });
    expect(view.stock).toEqual([
      {
        title: 'Lições Bíblicas Adultos',
        received: 20,
        distributed: 18,
        balance: 2,
      },
    ]);
  });

  it('desfazer uma chegada já entregue é recusado; desfazer a entrega libera', async () => {
    const b = await bed();
    const arrival = await b.recordMagazine.execute(context, ebd, received(10));
    const delivery = await b.recordMagazine.execute(
      context,
      ebd,
      delivered(10),
    );
    expect(
      await rejectionOf(() =>
        b.removeMagazine.execute(context, ebd, arrival.id),
      ),
    ).toBeInstanceOf(InsufficientMagazinesError);
    await b.removeMagazine.execute(context, ebd, delivery.id);
    await b.removeMagazine.execute(context, ebd, arrival.id);
    expect(
      (
        await b.getMagazines.execute(context, ebd, {
          congregationId: congId(1),
          quarter: '2026-T4',
        })
      ).stock,
    ).toEqual([]);
    expect(b.audit.entries.map((e) => e.action)).toContain(
      'sunday_school.magazines_removed',
    );
  });

  it('o Tesoureiro (só caixa) não vê as revistas', async () => {
    const b = await bed();
    expect(
      await rejectionOf(() =>
        b.getMagazines.execute(context, treasurer, {
          congregationId: congId(1),
          quarter: '2026-T4',
        }),
      ),
    ).toBeInstanceOf(SundaySchoolAccessDeniedError);
  });
});
