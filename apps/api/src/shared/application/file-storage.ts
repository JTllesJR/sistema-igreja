import type { OrganizationId } from '../domain/identifiers.js';

/** Um arquivo a guardar. `id` vem de quem chama (o `IdGenerator`), para o ponteiro poder ser gravado junto. */
export interface StoredFileInput {
  organizationId: OrganizationId;
  id: string;
  /** Já validado por quem chama (ex.: `image/webp`); a porta só guarda. */
  contentType: string;
  bytes: Uint8Array;
}

export interface StoredFile extends StoredFileInput {
  size: number;
}

/**
 * Porta do armazenamento de arquivos (ADR 0029; ADR 0007 pede que seja trocável por S3). O módulo `files` a implementa
 * sobre o PostgreSQL; cada módulo de negócio guarda só o id do arquivo na própria tabela.
 *
 * Contrato (verificado por `describeFileStorageContract`):
 *  - `get` de arquivo de OUTRA igreja devolve `null`, igual a inexistente (ADR 0003).
 *  - `delete` é idempotente e nunca apaga arquivo de outra igreja.
 */
export interface FileStorage {
  put(file: StoredFileInput): Promise<void>;
  get(organizationId: OrganizationId, id: string): Promise<StoredFile | null>;
  delete(organizationId: OrganizationId, id: string): Promise<void>;
}
