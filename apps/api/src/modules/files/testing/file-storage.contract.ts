import { beforeEach, describe, expect, it } from 'vitest';
import type { FileStorage } from '../../../shared/application/file-storage.js';
import { OrganizationId } from '../../../shared/domain/identifiers.js';
import { uuidFor } from '../../../shared/testing/uuid-for.js';

export const orgId = (n = 1): OrganizationId => OrganizationId.of(uuidFor(n));
export const fileId = (n: number): string => uuidFor(3000 + n);

const BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 255, 1, 2]);

/**
 * Contrato que TODA implementação de `FileStorage` cumpre (em memória e PostgreSQL).
 * Requisito do ambiente: existem as organizações `orgId(1)` e `orgId(2)`. `make` devolve um armazenamento vazio.
 */
export function describeFileStorageContract(
  label: string,
  make: () => FileStorage | Promise<FileStorage>,
): void {
  describe(`FileStorage (${label})`, () => {
    let storage: FileStorage;

    beforeEach(async () => {
      storage = await make();
    });

    it('put + get devolve os mesmos bytes, tipo e tamanho', async () => {
      await storage.put({
        organizationId: orgId(1),
        id: fileId(1),
        contentType: 'image/png',
        bytes: BYTES,
      });

      const found = await storage.get(orgId(1), fileId(1));

      expect(found).not.toBeNull();
      expect(found?.contentType).toBe('image/png');
      expect(found?.size).toBe(BYTES.length);
      expect([...(found?.bytes ?? [])]).toEqual([...BYTES]);
    });

    it('get de arquivo de outra igreja devolve null (como se não existisse)', async () => {
      await storage.put({
        organizationId: orgId(1),
        id: fileId(1),
        contentType: 'image/png',
        bytes: BYTES,
      });

      expect(await storage.get(orgId(2), fileId(1))).toBeNull();
    });

    it('get de arquivo inexistente devolve null', async () => {
      expect(await storage.get(orgId(1), fileId(9))).toBeNull();
    });

    it('delete remove, e repetir não lança', async () => {
      await storage.put({
        organizationId: orgId(1),
        id: fileId(1),
        contentType: 'image/png',
        bytes: BYTES,
      });

      await storage.delete(orgId(1), fileId(1));
      await storage.delete(orgId(1), fileId(1));

      expect(await storage.get(orgId(1), fileId(1))).toBeNull();
    });

    it('delete com outra igreja não apaga', async () => {
      await storage.put({
        organizationId: orgId(1),
        id: fileId(1),
        contentType: 'image/png',
        bytes: BYTES,
      });

      await storage.delete(orgId(2), fileId(1));

      expect(await storage.get(orgId(1), fileId(1))).not.toBeNull();
    });
  });
}
