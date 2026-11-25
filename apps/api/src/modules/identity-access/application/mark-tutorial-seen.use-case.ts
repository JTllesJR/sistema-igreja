import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { Clock } from '../../../shared/application/clock.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import type { RoleRepository } from '../domain/role.repository.js';
import type { UserRepository } from '../domain/user.repository.js';
import { loadActiveUser } from './load-user.js';
import { updateUser } from './update-user.js';
import { type CurrentUserView, toCurrentUserView } from './views.js';

/**
 * A pessoa concluiu ou pulou o tutorial de primeiro acesso (ADR 0030): a tela não o abre mais sozinha, em nenhum
 * aparelho. Chamar de novo não muda nada (a data é a da primeira vez) e não suja a trilha. Devolve o usuário atual.
 */
export class MarkTutorialSeenUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly roles: RoleRepository,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
  ) {}

  async execute(context: RequestContext): Promise<CurrentUserView> {
    let user = await loadActiveUser(this.users, context);
    if (user.tutorialSeenAt === null) {
      const now = this.clock.now();
      user = await updateUser(this.users, user.id, (loaded) =>
        loaded.markTutorialSeen(now),
      );
      await this.audit.record({
        organizationId: context.organizationId,
        actorId: context.actorId,
        action: 'user.tutorial-seen',
        entity: 'user',
        entityId: user.id,
      });
    }
    const roles = await this.roles.findByIds(
      user.assignments.map((a) => a.roleId),
    );
    return toCurrentUserView(user, roles);
  }
}
