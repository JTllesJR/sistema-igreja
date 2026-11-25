import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { ActorId, OrganizationId } from '../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';
import { InMemoryFileStorage } from '../../files/testing/in-memory-file-storage.js';
import { PhotoNotFoundError, UserNotFoundError } from '../domain/errors.js';
import {
  ChangeOwnPhotoUseCase,
  GetUserPhotoUseCase,
  RemoveOwnPhotoUseCase,
} from './profile-photo.use-cases.js';
import { anAuthBed, ORGANIZATION } from './testing/test-bed.js';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9]);

async function setup() {
  const bed = await anAuthBed();
  const files = new InMemoryFileStorage();
  return {
    bed,
    files,
    change: new ChangeOwnPhotoUseCase(
      bed.users,
      bed.roles,
      files,
      bed.ids,
      bed.audit,
    ),
    remove: new RemoveOwnPhotoUseCase(bed.users, files, bed.audit),
    get: new GetUserPhotoUseCase(bed.users, files),
  };
}

describe('ChangeOwnPhotoUseCase (PUT /auth/me/photo)', () => {
  it('guarda a foto, aponta o usuário, devolve o photoId e registra na trilha sem a imagem', async () => {
    const { bed, files, change, get } = await setup();

    const view = await change.execute(bed.adminContext, { bytes: PNG });

    expect(view.photoId).not.toBeNull();
    expect(files.count).toBe(1);
    const photo = await get.execute(bed.adminContext, bed.admin.userId);
    expect(photo.contentType).toBe('image/png');
    expect([...photo.bytes]).toEqual([...PNG]);
    const entry = bed.audit.entries.at(-1);
    expect(entry).toMatchObject({
      action: 'user.photo_changed',
      entity: 'user',
      entityId: bed.admin.userId,
    });
    expect(entry?.metadata).toBeUndefined();
  });

  it('trocar apaga a foto anterior (nada fica órfão)', async () => {
    const { bed, files, change, get } = await setup();
    const first = await change.execute(bed.adminContext, { bytes: PNG });

    const second = await change.execute(bed.adminContext, { bytes: JPEG });

    expect(second.photoId).not.toBe(first.photoId);
    expect(files.count).toBe(1);
    expect(
      (await get.execute(bed.adminContext, bed.admin.userId)).contentType,
    ).toBe('image/jpeg');
  });

  it('arquivo que não é foto não guarda, não aponta nem registra', async () => {
    const { bed, files, change } = await setup();
    const before = bed.audit.entries.length;

    await expect(
      change.execute(bed.adminContext, {
        bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(files.count).toBe(0);
    expect((await bed.users.findById(bed.admin.userId))?.photoId).toBeNull();
    expect(bed.audit.entries).toHaveLength(before);
  });
});

describe('RemoveOwnPhotoUseCase (DELETE /auth/me/photo)', () => {
  it('tira a foto, apaga o arquivo e registra', async () => {
    const { bed, files, change, remove, get } = await setup();
    await change.execute(bed.adminContext, { bytes: PNG });

    await remove.execute(bed.adminContext);

    expect(files.count).toBe(0);
    expect((await bed.users.findById(bed.admin.userId))?.photoId).toBeNull();
    expect(bed.audit.entries.at(-1)?.action).toBe('user.photo_removed');
    await expect(
      get.execute(bed.adminContext, bed.admin.userId),
    ).rejects.toBeInstanceOf(PhotoNotFoundError);
  });

  it('sem foto é idempotente: não falha nem registra', async () => {
    const { bed, remove } = await setup();
    const before = bed.audit.entries.length;

    await remove.execute(bed.adminContext);

    expect(bed.audit.entries).toHaveLength(before);
  });
});

describe('GetUserPhotoUseCase (GET /users/:id/photo)', () => {
  it('quem é de outra igreja não vê a foto (como se o usuário não existisse)', async () => {
    const { bed, change, get } = await setup();
    await change.execute(bed.adminContext, { bytes: PNG });
    const outsider = {
      organizationId: OrganizationId.of(uuidFor(2)),
      actorId: ActorId.of(uuidFor(999)),
    };
    expect(outsider.organizationId).not.toBe(ORGANIZATION);

    await expect(
      get.execute(outsider, bed.admin.userId),
    ).rejects.toBeInstanceOf(UserNotFoundError);
  });

  it('usuário sem foto: PhotoNotFoundError', async () => {
    const { bed, get } = await setup();

    await expect(
      get.execute(bed.adminContext, bed.admin.userId),
    ).rejects.toBeInstanceOf(PhotoNotFoundError);
  });
});
