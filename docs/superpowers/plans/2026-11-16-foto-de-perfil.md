# Foto de perfil — plano de implementação

> **Para quem executa:** use superpowers:executing-plans (ou subagent-driven-development). Passos em checkbox (`- [ ]`).

**Objetivo:** cada usuário envia, troca e remove a própria foto em "Minha conta"; ela aparece no menu e na lista de Usuários.

**Arquitetura:** arquivos em `bytea` no PostgreSQL atrás da porta `FileStorage` (ADR 0029, mesma porta do futuro UC-08).
Módulo novo `files` é dono da tabela `stored_file`; `identity-access` guarda só o ponteiro `photo_file_id` no usuário.
O navegador recorta e reduz a imagem (canvas, 512×512); o servidor valida assinatura e tamanho.

**Stack:** NestJS 12 + `FileInterceptor` (multer, já vem com `@nestjs/platform-express`), Prisma, React + TanStack Query, Playwright.

**Spec:** o desenho aprovado na conversa, registrado como `docs/adr/0029-armazenamento-de-arquivos-no-banco.md` (Task 1).

## Restrições globais

- `domain` e `application` sem Nest nem Prisma (oxlint barra). Ligação em `<modulo>.module.ts`.
- Toda tabela de negócio com `organization_id` (ADR 0003); `files` não lê tabela de outro módulo e vice-versa (ADR 0001).
- Sem dependência nova (ADR 0008). Toda rota nova com `@ApiDoc`.
- Formatos aceitos: JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), WebP (`RIFF....WEBP`). Tamanho máximo: **2 MB** (2 097 152 bytes).
- Trilha: `user.photo_changed` e `user.photo_removed`, `entity: 'user'`, sem metadado pessoal (ADR 0013).
- Migration nova com timestamp **depois** de `20261116010000_user_tutorial_seen` (outra sessão edita os mesmos arquivos;
  só acréscimos, com Edit cirúrgico; ver nota em side-session-notes).
- Textos em português; identificadores em inglês.

## Foco de revisão

1. Foto de outra igreja: `GET /users/:id/photo` com id de usuário de outra igreja → 404, nunca os bytes.
2. Arquivo que mente o tipo (PDF renomeado `.jpg`, `Content-Type: image/jpeg`) → 400 `identity.invalid_photo`.
3. Arquivo acima de 2 MB → recusado antes de ir ao banco (limite do multer **e** do domínio).
4. Trocar a foto apaga a anterior (sem arquivo órfão no caminho feliz); remover sem foto é idempotente (204).
5. Usuário sem foto: `GET` → 404 e a tela mostra as iniciais, sem erro no console.

---

### Task 1: ADR 0029 e índice

**Arquivos:** criar `docs/adr/0029-armazenamento-de-arquivos-no-banco.md`; modificar `docs/README.md` (lista de ADRs).

- [ ] Escrever a ADR: contexto (foto + UC-08, ADR 0007 pede S3 portável), decisão (porta `FileStorage`, adaptador bytea,
      validação por assinatura, recorte no cliente, leitura só na mesma igreja, `fetch` + blob na tela), alternativas
      (disco local, MinIO/S3 agora, `sharp` no servidor) e consequências (banco cresce; quando trocar para S3).
- [ ] Linha no índice de `docs/README.md`.

### Task 2: porta `FileStorage`, módulo `files`, contrato

**Arquivos:**
- Criar: `apps/api/src/shared/application/file-storage.ts`
- Criar: `apps/api/src/modules/files/{files.module.ts,files.tokens.ts,index.ts}`
- Criar: `apps/api/src/modules/files/infrastructure/prisma-file-storage.ts`
- Criar: `apps/api/src/modules/files/testing/{in-memory-file-storage.ts,file-storage.contract.ts,in-memory-file-storage.spec.ts}`
- Criar: `apps/api/test/files.repository.integration-spec.ts`
- Modificar: `apps/api/prisma/schema.prisma` (model `StoredFile`), migration `20261116020000_stored_file_and_user_photo`

**Interfaces (produz):**
```ts
export interface StoredFileInput { organizationId: OrganizationId; id: string; contentType: string; bytes: Uint8Array }
export interface StoredFile extends StoredFileInput { size: number }
export interface FileStorage {
  put(file: StoredFileInput): Promise<void>;
  get(organizationId: OrganizationId, id: string): Promise<StoredFile | null>; // outra igreja = null
  delete(organizationId: OrganizationId, id: string): Promise<void>;           // idempotente
}
export const FILE_STORAGE = Symbol('FileStorage'); // files.tokens.ts; FilesModule exporta
```
Tabela `stored_file(id uuid pk, organization_id uuid fk, content_type text, size int, bytes bytea, created_at)`,
`@@unique([organizationId, id])`.

- [ ] Contrato `describeFileStorageContract(label, make)`: put+get devolve os mesmos bytes/tipo/tamanho; get de outra igreja → null;
      get inexistente → null; delete remove; delete repetido não lança; delete com outra igreja não apaga.
- [ ] Rodar contra o fake (falha: não existe) → implementar fake → passa.
- [ ] Schema + migration (`pnpm db:migrate`), conferir `prisma migrate diff` sem deriva e os dois índices de `congregation` intactos.
- [ ] `PrismaFileStorage` + integração contra o PostgreSQL → passa.
- [ ] Mutação manual: tirar o `organizationId` do `where` do `get` → o caso "outra igreja" falha.

### Task 3: domínio e casos de uso da foto

**Arquivos:**
- Criar: `apps/api/src/modules/identity-access/domain/profile-photo.ts` (+ `.spec.ts`)
- Modificar: `domain/user.ts`, `domain/errors.ts`, `domain/testing/{in-memory-user.repository.ts,user-repository.contract.ts}`,
  `infrastructure/prisma-user.repository.ts`, `schema.prisma` (`photoFileId` + FK composta para `stored_file`, mesma migration)
- Criar: `application/change-own-photo.use-case.ts`, `application/remove-own-photo.use-case.ts`, `application/get-user-photo.use-case.ts` (+ specs)
- Modificar: `application/views.ts` (`photoId: string | null` em `CurrentUserView` e `UserSummaryView`)

**Interfaces (produz):**
```ts
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export class ProfilePhoto { static create(bytes: Uint8Array): ProfilePhoto; readonly contentType: 'image/jpeg'|'image/png'|'image/webp'; readonly bytes: Uint8Array }
export class InvalidPhotoError extends ValidationError // code 'identity.invalid_photo'
// User: get photoId(): string | null; changePhoto(fileId: string): void; removePhoto(): void
ChangeOwnPhotoUseCase(users, roles, files: FileStorage, ids: IdGenerator, audit).execute(ctx, { bytes }): Promise<CurrentUserView>
RemoveOwnPhotoUseCase(users, files, audit).execute(ctx): Promise<void>
GetUserPhotoUseCase(users, files).execute(ctx, userId): Promise<{ contentType: string; bytes: Uint8Array }> // UserNotFoundError / PhotoNotFoundError (404)
```
Ordem do `ChangeOwnPhoto`: validar → `files.put` novo → `updateUser(changePhoto)` → auditar → `files.delete` antigo.

- [ ] Specs de `ProfilePhoto`: aceita os 3 formatos; recusa vazio, PDF (`%PDF`), GIF, e 2 MB + 1 byte.
- [ ] Specs dos casos de uso (fakes): troca grava, aponta, audita `user.photo_changed` e apaga o antigo; remover audita
      `user.photo_removed` e apaga; remover sem foto não audita nem falha; `GetUserPhoto` de usuário de outra igreja → `UserNotFoundError`.
- [ ] Contrato do repositório de usuários: `snapshot` ganha `photoId`; caso novo "save grava e lê photoId".
- [ ] Implementar; `pnpm test` e `pnpm test:integration` passam.
- [ ] Mutação manual: (a) trocar `>` por `>=` no limite; (b) não apagar o arquivo antigo; (c) remover a checagem de igreja no Get.

### Task 4: rotas HTTP

**Arquivos:** `presentation/http/auth.controller.ts` (`PUT /auth/me/photo`, `DELETE /auth/me/photo`),
`presentation/http/users.controller.ts` (`GET /users/:id/photo`), `identity-access.module.ts` (importa `FilesModule`),
`platform/http` (status de `identity.invalid_photo` = 400, `identity.photo_not_found` = 404 na tabela), `packages/contracts`
(`photoId` em `currentUserSchema` e `userSummarySchema`), testes em `users.http.spec.ts` / `auth.http.spec.ts`.

- [ ] `PUT` usa `FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES } })`; arquivo grande → 400 com código estável.
- [ ] `GET` responde os bytes com `Content-Type` guardado, `Cache-Control: private, no-cache` e `X-Content-Type-Options: nosniff`.
      Liberado a qualquer logado (sem permissão específica); igreja vem do token.
- [ ] Testes HTTP: envio feliz, tipo falso → 400, outra igreja → 404, sem foto → 404, sem token → 401.
- [ ] `@ApiDoc` nas 3 rotas (o teste de OpenAPI falha sem).

### Task 5: tela

**Arquivos:** `apps/web/src/auth/http.ts` (corpo `FormData` sem JSON; resposta `blob`), `apps/web/src/users/photo.ts`
(recorte canvas + `useUserPhoto(userId, photoId)` que devolve object URL, cache por `photoId`), `apps/web/src/users/Avatar.tsx`,
`ContaPage.tsx` (cartão "Sua foto" após "Seu nome"; avatar do topo), `shell/AppShell.tsx` (só o avatar), `UsuariosPage.tsx` (avatar na linha).

- [ ] `cropToSquare(file: File, size = 512): Promise<Blob>` — centro quadrado, `toBlob('image/webp', 0.85)`, cai para JPEG se o tipo voltar diferente.
- [ ] `<input type="file" accept="image/*">` sem `capture` (galeria ou câmera no celular); botões Escolher/Trocar e Remover, erros com `Notice`.
- [ ] `Avatar` mostra a foto ou as iniciais; `alt` vazio (o nome já está ao lado).
- [ ] Specs de unidade do `http.ts` (FormData e blob).

### Task 6: e2e e verificação

**Arquivos:** `apps/web/e2e/administracao.e2e.ts` (ou `conta-foto.e2e.ts` novo), imagem gerada no próprio teste (PNG pequeno em buffer).

- [ ] Caso e2e: envia foto em Minha conta → avatar do menu vira `<img>`; remove → voltam as iniciais.
- [ ] `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:integration && pnpm build && pnpm e2e`.
- [ ] `pnpm demo`: prints da foto em Minha conta e no menu (desktop e celular).
