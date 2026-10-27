import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { PersonName } from '../domain/person-name.js';
import type { RoleRepository } from '../domain/role.repository.js';
import type { UserRepository } from '../domain/user.repository.js';
import { loadActiveUser } from './load-user.js';
import { updateUser } from './update-user.js';
import { type CurrentUserView, toCurrentUserView } from './views.js';

export interface ChangeOwnNameCommand {
  name: string;
}

/**
 * A pessoa corrige o próprio nome ("Minha conta"). Quem foi criado antes de o sistema guardar nomes preenche por aqui.
 * A trilha registra que houve a mudança, nunca o nome (ADR 0013). Devolve o usuário atual para a tela trocar o nome na hora.
 */
export class ChangeOwnNameUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly roles: RoleRepository,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    command: ChangeOwnNameCommand,
  ): Promise<CurrentUserView> {
    // Validação primeiro: nome inválido não custa leitura nem gravação.
    const name = PersonName.create(command.name);
    const user = await loadActiveUser(this.users, context);
    const saved = await updateUser(this.users, user.id, (loaded) =>
      loaded.rename(name),
    );

    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'user.renamed',
      entity: 'user',
      entityId: user.id,
    });

    const roles = await this.roles.findByIds(
      saved.assignments.map((a) => a.roleId),
    );
    return toCurrentUserView(saved, roles);
  }
}
