import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { MemberRef } from '../domain/ids.js';
import type { RoleRepository } from '../domain/role.repository.js';
import type { UserRepository } from '../domain/user.repository.js';
import { loadUserOfOrganization } from './load-user.js';
import { updateUser } from './update-user.js';
import { type UserSummaryView, toUserSummaryView } from './views.js';

export interface LinkMemberCommand {
  userId: string;
  /** `null` = desliga. */
  memberId: string | null;
}

/**
 * Liga a conta a uma ficha de membro, ou desliga (ADR 0026). Que o membro exista e seja da igreja, e que não esteja ligado
 * a outra conta, o banco garante (o repositório traduz para `LinkedMemberNotFoundError` e `MemberAlreadyLinkedError`).
 */
export class LinkMemberUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly roles: RoleRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    command: LinkMemberCommand,
  ): Promise<UserSummaryView> {
    const memberId =
      command.memberId === null ? null : MemberRef.of(command.memberId);
    const target = await loadUserOfOrganization(
      this.users,
      context,
      command.userId,
    );

    const updated = await updateUser(this.users, target.id, (user) =>
      user.linkMember(memberId),
    );

    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: memberId === null ? 'user.member_unlinked' : 'user.member_linked',
      entity: 'user',
      entityId: updated.id,
      metadata: { memberId },
    });

    return toUserSummaryView(
      updated,
      await this.roles.listByOrganization(context.organizationId),
    );
  }
}
