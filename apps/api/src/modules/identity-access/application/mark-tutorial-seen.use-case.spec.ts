import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../shared/testing/fixed-clock.js';
import { NOW } from '../domain/testing/fixtures.js';
import { MarkTutorialSeenUseCase } from './mark-tutorial-seen.use-case.js';
import { anAuthBed } from './testing/test-bed.js';

async function setup() {
  const bed = await anAuthBed();
  const useCase = new MarkTutorialSeenUseCase(
    bed.users,
    bed.roles,
    bed.audit,
    new FixedClock(NOW),
  );
  return { bed, useCase };
}

describe('MarkTutorialSeenUseCase (POST /auth/me/tutorial)', () => {
  it('grava a data, devolve tutorialPending falso e registra na trilha', async () => {
    const { bed, useCase } = await setup();
    expect(
      (await bed.currentUser.execute(bed.adminContext)).tutorialPending,
    ).toBe(true);

    const view = await useCase.execute(bed.adminContext);

    expect(view.tutorialPending).toBe(false);
    expect(view.roles.length).toBeGreaterThan(0);
    const stored = await bed.users.findById(bed.adminContext.actorId as never);
    expect(stored?.tutorialSeenAt).toEqual(NOW);
    expect(bed.audit.entries.at(-1)).toMatchObject({
      action: 'user.tutorial-seen',
      entity: 'user',
      entityId: bed.adminContext.actorId,
    });
  });

  it('chamar de novo não muda a data nem registra outra vez', async () => {
    const { bed, useCase } = await setup();
    await useCase.execute(bed.adminContext);
    const before = bed.audit.entries.length;

    const view = await useCase.execute(bed.adminContext);

    expect(view.tutorialPending).toBe(false);
    expect(bed.audit.entries).toHaveLength(before);
  });
});
