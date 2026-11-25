/**
 * API pública do módulo `files` (ADR 0001, ADR 0029): onde os arquivos ficam guardados.
 *
 * - `FilesModule`: importe no módulo que guarda arquivos; ele exporta `FILE_STORAGE`.
 * - `FILE_STORAGE`: token para injetar a porta `FileStorage` (definida em `shared/application/file-storage.ts`).
 */
export { FilesModule } from './files.module.js';
export { FILE_STORAGE } from './files.tokens.js';
