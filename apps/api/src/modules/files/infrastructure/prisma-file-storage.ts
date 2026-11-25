import type { PrismaService } from '../../../platform/database/prisma.service.js';
import type {
  FileStorage,
  StoredFile,
  StoredFileInput,
} from '../../../shared/application/file-storage.js';
import type { OrganizationId } from '../../../shared/domain/identifiers.js';

/** Arquivos em `bytea` no PostgreSQL (ADR 0029). A igreja está em toda consulta: id de outra igreja não acha nada. */
export class PrismaFileStorage implements FileStorage {
  constructor(private readonly prisma: PrismaService) {}

  async put(file: StoredFileInput): Promise<void> {
    await this.prisma.storedFile.create({
      data: {
        id: file.id,
        organizationId: file.organizationId,
        contentType: file.contentType,
        size: file.bytes.length,
        bytes: Buffer.from(file.bytes),
      },
    });
  }

  async get(
    organizationId: OrganizationId,
    id: string,
  ): Promise<StoredFile | null> {
    const row = await this.prisma.storedFile.findUnique({
      where: { organizationId_id: { organizationId, id } },
    });
    return row
      ? {
          id: row.id,
          organizationId,
          contentType: row.contentType,
          size: row.size,
          bytes: new Uint8Array(row.bytes),
        }
      : null;
  }

  async delete(organizationId: OrganizationId, id: string): Promise<void> {
    // deleteMany: apagar o que não existe (ou é de outra igreja) não é erro.
    await this.prisma.storedFile.deleteMany({ where: { organizationId, id } });
  }
}
