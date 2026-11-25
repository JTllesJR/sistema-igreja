import type { AuditLog } from '../../../shared/application/audit-log.js';
import type { FileStorage } from '../../../shared/application/file-storage.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { RequestContext } from '../../../shared/application/request-context.js';
import { PhotoNotFoundError } from '../domain/errors.js';
import { ProfilePhoto } from '../domain/profile-photo.js';
import type { RoleRepository } from '../domain/role.repository.js';
import type { UserRepository } from '../domain/user.repository.js';
import { loadActiveUser, loadUserOfOrganization } from './load-user.js';
import { updateUser } from './update-user.js';
import { type CurrentUserView, toCurrentUserView } from './views.js';

/**
 * A pessoa envia ou troca a própria foto ("Minha conta", ADR 0029). Ordem: guarda o arquivo novo, aponta o usuário e só
 * então apaga o antigo. Se algo falhar no meio, sobra no máximo um arquivo órfão, nunca um usuário apontando para o nada.
 */
// shortcut: arquivo órfão (falha entre gravar e apagar) fica no banco sem faxina; criar a limpeza com o UC-08 ou se o volume crescer.
export class ChangeOwnPhotoUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly roles: RoleRepository,
    private readonly files: FileStorage,
    private readonly ids: IdGenerator,
    private readonly audit: AuditLog,
  ) {}

  async execute(
    context: RequestContext,
    command: { bytes: Uint8Array },
  ): Promise<CurrentUserView> {
    // Validação primeiro: arquivo que não é foto não custa leitura nem gravação.
    const photo = ProfilePhoto.create(command.bytes);
    const user = await loadActiveUser(this.users, context);
    const fileId = this.ids.next();

    await this.files.put({
      organizationId: context.organizationId,
      id: fileId,
      contentType: photo.contentType,
      bytes: photo.bytes,
    });
    let previous: string | null = null;
    const saved = await updateUser(this.users, user.id, (loaded) => {
      previous = loaded.photoId;
      loaded.changePhoto(fileId);
    });

    // A trilha registra que houve troca, nunca a imagem (ADR 0013).
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'user.photo_changed',
      entity: 'user',
      entityId: user.id,
    });
    if (previous !== null) {
      await this.files.delete(context.organizationId, previous);
    }

    const roles = await this.roles.findByIds(
      saved.assignments.map((a) => a.roleId),
    );
    return toCurrentUserView(saved, roles);
  }
}

/** A pessoa tira a própria foto. Sem foto, não faz nada (nem registra): repetir o pedido é seguro. */
export class RemoveOwnPhotoUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly files: FileStorage,
    private readonly audit: AuditLog,
  ) {}

  async execute(context: RequestContext): Promise<void> {
    const user = await loadActiveUser(this.users, context);
    if (user.photoId === null) return;

    let previous: string | null = null;
    await updateUser(this.users, user.id, (loaded) => {
      previous = loaded.photoId;
      loaded.removePhoto();
    });
    await this.audit.record({
      organizationId: context.organizationId,
      actorId: context.actorId,
      action: 'user.photo_removed',
      entity: 'user',
      entityId: user.id,
    });
    if (previous !== null) {
      await this.files.delete(context.organizationId, previous);
    }
  }
}

/**
 * A foto de um usuário DA MESMA igreja, para o menu e a lista de usuários. Qualquer pessoa logada vê: é o rosto de quem
 * usa o sistema, não a ficha de membro (ADR 0029). Usuário de outra igreja é tratado como inexistente (ADR 0003).
 */
export class GetUserPhotoUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly files: FileStorage,
  ) {}

  async execute(
    context: RequestContext,
    userId: string,
  ): Promise<{ contentType: string; bytes: Uint8Array }> {
    const user = await loadUserOfOrganization(this.users, context, userId);
    if (user.photoId === null) throw new PhotoNotFoundError();

    const file = await this.files.get(context.organizationId, user.photoId);
    if (!file) throw new PhotoNotFoundError();
    return { contentType: file.contentType, bytes: file.bytes };
  }
}
