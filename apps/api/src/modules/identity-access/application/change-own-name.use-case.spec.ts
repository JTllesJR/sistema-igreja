import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { ChangeOwnNameUseCase } from './change-own-name.use-case.js';
import { anAuthBed } from './testing/test-bed.js';

async function setup() {
  const bed = await anAuthBed();
  const useCase = new ChangeOwnNameUseCase(bed.users, bed.roles, bed.audit);
  return { bed, useCase };
}

describe('ChangeOwnNameUseCase (PATCH /auth/me)', () => {
  it('grava o nome, devolve o usuário atual com ele e registra na trilha SEM o nome', async () => {
    const { bed, useCase } = await setup();

    const view = await useCase.execute(bed.adminContext, {
      name: '  Joel   Telles ',
    });

    expect(view.name).toBe('Joel Telles');
    expect(view.roles.length).toBeGreaterThan(0);
    const stored = await bed.users.findById(bed.adminContext.actorId as never);
    expect(stored?.name?.value).toBe('Joel Telles');
    const entry = bed.audit.entries.at(-1);
    expect(entry).toMatchObject({
      action: 'user.renamed',
      entity: 'user',
      entityId: bed.adminContext.actorId,
    });
    // A trilha nunca guarda dado pessoal (ADR 0013).
    expect(JSON.stringify(entry)).not.toContain('Joel');
  });

  it('nome inválido não grava nem registra', async () => {
    const { bed, useCase } = await setup();
    const before = bed.audit.entries.length;

    await expect(
      useCase.execute(bed.adminContext, { name: 'J' }),
    ).rejects.toBeInstanceOf(ValidationError);

    const stored = await bed.users.findById(bed.adminContext.actorId as never);
    expect(stored?.name).toBeNull();
    expect(bed.audit.entries).toHaveLength(before);
  });
});
