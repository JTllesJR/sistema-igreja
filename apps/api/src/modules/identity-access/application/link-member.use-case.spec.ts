import { describe, expect, it } from 'vitest';
import { OrganizationId } from '../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import {
  MemberAlreadyLinkedError,
  UserNotFoundError,
} from '../domain/errors.js';
import { memberRef } from '../domain/testing/fixtures.js';
import { LinkMemberUseCase } from './link-member.use-case.js';
import { ORGANIZATION, anAuthBed } from './testing/test-bed.js';

async function setup() {
  const bed = await anAuthBed();
  const useCase = new LinkMemberUseCase(bed.users, bed.roles, bed.audit);
  return {
    bed,
    link: (userId: string, memberId: string | null) =>
      useCase.execute(bed.adminContext, { userId, memberId }),
  };
}

describe('LinkMemberUseCase (PUT /users/:id/member, ADR 0026)', () => {
  it('liga e desliga a ficha; a trilha leva só os ids', async () => {
    const { bed, link } = await setup();
    const user = await bed.addUser('maria@igreja.com');

    const linked = await link(user.id, memberRef(1));
    expect(linked.memberId).toBe(memberRef(1));
    expect((await bed.users.findById(user.id))?.memberId).toBe(memberRef(1));

    const unlinked = await link(user.id, null);
    expect(unlinked.memberId).toBeNull();

    expect(
      bed.audit.entries.map((e) => [e.action, e.entityId, e.metadata]),
    ).toEqual([
      ['user.member_linked', user.id, { memberId: memberRef(1) }],
      ['user.member_unlinked', user.id, { memberId: null }],
    ]);
  });

  it('um membro não se liga a duas contas', async () => {
    const { bed, link } = await setup();
    const maria = await bed.addUser('maria@igreja.com');
    const joao = await bed.addUser('joao@igreja.com');
    await link(maria.id, memberRef(1));

    await expect(link(joao.id, memberRef(1))).rejects.toBeInstanceOf(
      MemberAlreadyLinkedError,
    );
  });

  it('usuário de outra igreja é "não existe"', async () => {
    const { bed, link } = await setup();
    const outsider = await bed.addUser('fora@outra.com', {
      organizationId: OrganizationId.of(uuidFor(77)),
    });
    await expect(link(outsider.id, memberRef(1))).rejects.toBeInstanceOf(
      UserNotFoundError,
    );
    expect(ORGANIZATION).not.toBe(outsider.organizationId);
  });
});
