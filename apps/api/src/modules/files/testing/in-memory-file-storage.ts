import type {
  FileStorage,
  StoredFile,
  StoredFileInput,
} from '../../../shared/application/file-storage.js';
import type { OrganizationId } from '../../../shared/domain/identifiers.js';

/** Armazenamento em memória para testes. Chave = igreja + id, então outra igreja nunca acha o arquivo. */
export class InMemoryFileStorage implements FileStorage {
  readonly #files = new Map<string, StoredFile>();

  put(file: StoredFileInput): Promise<void> {
    this.#files.set(key(file.organizationId, file.id), {
      ...file,
      bytes: file.bytes.slice(),
      size: file.bytes.length,
    });
    return Promise.resolve();
  }

  get(organizationId: OrganizationId, id: string): Promise<StoredFile | null> {
    const file = this.#files.get(key(organizationId, id));
    return Promise.resolve(
      file ? { ...file, bytes: file.bytes.slice() } : null,
    );
  }

  delete(organizationId: OrganizationId, id: string): Promise<void> {
    this.#files.delete(key(organizationId, id));
    return Promise.resolve();
  }

  /** Para os testes conferirem que nada ficou para trás. */
  get count(): number {
    return this.#files.size;
  }
}

const key = (organizationId: OrganizationId, id: string) =>
  `${organizationId}/${id}`;
