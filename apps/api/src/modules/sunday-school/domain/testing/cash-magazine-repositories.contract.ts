import { beforeEach, describe, expect, it } from 'vitest';
import { NotReversibleError } from '../errors.js';
import type {
  CashRepository,
  ClassRepository,
  LessonRepository,
  MagazineRepository,
} from '../sunday-school.repositories.js';
import {
  aCashEntry,
  aClass,
  aLesson,
  aMovement,
  actorId,
  cashEntryId,
  classId,
  congId,
  day,
  movementId,
  orgId,
} from './fixtures.js';

export interface CashMagazineRepositories {
  classes: ClassRepository;
  lessons: LessonRepository;
  cash: CashRepository;
  magazines: MagazineRepository;
}

/**
 * Contrato do caixa e das revistas da EBD (ADR 0025, itens 5 e 6), para o fake e o PostgreSQL. Mesmo ambiente do contrato
 * dos repositórios da EBD (igrejas 1 e 2; congregações 1 a 3 e 10). `make` devolve repositórios VAZIOS.
 */
export function describeCashMagazineRepositoriesContract(
  label: string,
  make: () => CashMagazineRepositories | Promise<CashMagazineRepositories>,
): void {
  describe(`Caixa e revistas da EBD (${label})`, () => {
    let repos: CashMagazineRepositories;

    beforeEach(async () => {
      repos = await make();
      await repos.classes.add(aClass(1, 'Adultos'));
    });

    it('lançamento avulso volta igual; lista só da congregação e da igreja', async () => {
      const entry = aCashEntry(1, {
        direction: 'OUT',
        amountCents: 2550,
        description: 'Giz e papel',
      });
      await repos.cash.add(entry);
      await repos.cash.add(aCashEntry(2, {}, { congregation: 2 }));

      expect(await repos.cash.findById(orgId(1), cashEntryId(1))).toEqual(
        entry,
      );
      expect(await repos.cash.findById(orgId(2), cashEntryId(1))).toBeNull();
      const list = await repos.cash.list(orgId(1), congId(1));
      expect(list.map((e) => e.id)).toEqual([cashEntryId(1)]);
    });

    it('um estorno por lançamento: o segundo é recusado', async () => {
      const original = aCashEntry(1);
      await repos.cash.add(original);
      const reverse = (n: number) =>
        original.reverse({
          id: cashEntryId(n),
          date: day('2026-10-05'),
          reason: 'erro',
          by: actorId,
          alreadyReversed: false,
        });
      await repos.cash.add(reverse(2));
      expect(
        (await repos.cash.findById(orgId(1), cashEntryId(2)))?.reversesId,
      ).toBe(cashEntryId(1));
      await expect(repos.cash.add(reverse(3))).rejects.toBeInstanceOf(
        NotReversibleError,
      );
    });

    it('listClosed traz só os domingos fechados da congregação', async () => {
      const closed = aLesson(1, '2026-10-04');
      closed.record(
        classId(1),
        { presentStudentIds: [], visitors: 1, offeringCents: 700 },
        new Set(),
      );
      closed.close(actorId, new Date('2026-10-04T12:00:00Z'));
      await repos.lessons.add(closed);
      await repos.lessons.add(aLesson(2, '2026-10-11'));

      const found = await repos.lessons.listClosed(orgId(1), congId(1));
      expect(found.map((l) => l.date.value)).toEqual(['2026-10-04']);
      expect(await repos.lessons.listClosed(orgId(1), congId(2))).toEqual([]);
    });

    it('movimentos de revistas: por trimestre e congregação; remover tira só o pedido', async () => {
      const received = aMovement(1);
      const given = aMovement(2, {
        kind: 'DISTRIBUTED',
        classId: classId(1),
        quantity: 5,
      });
      await repos.magazines.add(received);
      await repos.magazines.add(given);
      await repos.magazines.add(aMovement(3, { quarter: '2027-T1' }));
      await repos.magazines.add(aMovement(4, {}, { congregation: 2 }));

      const list = await repos.magazines.list(orgId(1), congId(1), '2026-T4');
      expect(list.map((m) => m.id).sort()).toEqual(
        [movementId(1), movementId(2)].sort(),
      );
      expect(await repos.magazines.findById(orgId(1), movementId(2))).toEqual(
        given,
      );

      await repos.magazines.remove(orgId(2), movementId(1));
      expect(
        await repos.magazines.findById(orgId(1), movementId(1)),
      ).not.toBeNull();
      await repos.magazines.remove(orgId(1), movementId(1));
      expect(
        await repos.magazines.findById(orgId(1), movementId(1)),
      ).toBeNull();
    });
  });
}
