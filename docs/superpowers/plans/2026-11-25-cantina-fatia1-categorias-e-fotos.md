# Cantina, fatia 1: categorias e fotos dos produtos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a Cantina cadastra categorias e põe foto nos produtos (no Cardápio); o Vender mostra as fotos e filtra por aba de
categoria.

**Architecture:** tudo no módulo `canteen` (camadas de sempre). Categoria é entidade nova com repositório próprio; o produto
ganha `categoryId` e `photoId` opcionais. A foto usa a porta `FileStorage` da ADR 0029, como a foto de perfil; a validação
pelos bytes sai de `identity-access` para `shared/domain` para os dois módulos usarem sem um importar o outro. Na web, o
editor de enquadramento (`PhotoEditor`, `cropToSquare`) é reaproveitado.

**Tech Stack:** NestJS + Prisma/PostgreSQL, Zod (`@igreja/contracts`), React + TanStack Query, Vitest, Playwright.

**Spec:** [`docs/superpowers/specs/2026-11-25-cantina-pedidos-design.md`](../specs/2026-11-25-cantina-pedidos-design.md)
(fatia 1). Fatias 2 (clientes) e 3 (pedidos) terão planos próprios.

## Global Constraints

- Camadas: `domain` e `application` sem Nest nem Prisma (o linter barra); ligação no `canteen.module.ts`.
- Toda tabela nova com `organization_id` (ADR 0003) e por congregação; repositório novo cumpre **teste de contrato** (fake e
  PostgreSQL); `prisma migrate diff` sem deriva e **os dois índices manuais de `congregation` preservados** (ADR 0009).
- A FK da foto segue a da foto de perfil: `(organization_id, photo_file_id)` → `stored_file(organization_id, id)`.
- Foto: JPEG, PNG ou WebP **pelos bytes**, até 2 MB, recortada no navegador (quadrado 512 px) antes de subir (ADR 0029).
- Escrita (categorias, foto, categoria do produto) exige `canteen:manage`; ler e ver foto, `canteen:read` (como o Cardápio).
- Toda mudança vai para a trilha (ADR 0013) com ação `canteen.category_*` / `canteen.product_photo_*`; nunca dado pessoal.
- Toda rota nova com `@ApiDoc`. Textos em português; identificadores em inglês.
- Nenhuma dependência nova. Mutação manual em toda lógica nova. Não commitar sem o dono pedir.
- Verificação de cada tarefa (raiz): `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`; tarefas
  com banco também `pnpm test:integration`; tarefas com tela também `pnpm e2e` (checar a pasta de notas das sessões antes).

## Review Focus

- **Apagar categoria em uso:** recusa com 409 e a mensagem "N produtos usam esta categoria"; nada muda. Teste no caso de uso
  (Task 3) e no contrato (Task 2).
- **Foto de outra igreja / produto de outra congregação:** `GET` da foto devolve 404 (igual a inexistente). Teste HTTP (Task 4).
- **Trocar a foto apaga a anterior** do armazenamento (senão o banco cresce para sempre). Teste no caso de uso (Task 3).
- **Arquivo que não é imagem com extensão .jpg:** 422 "Envie uma foto JPEG, PNG ou WebP." Teste no domínio (Task 1).
- **Nome de categoria repetido com outra caixa/acento ("Lanches" e "lanches"):** 409. Teste no domínio/contrato (Tasks 1–2).

---

### Task 1: Domínio — imagem compartilhada, categoria e produto com categoria e foto

**Files:**
- Create: `apps/api/src/shared/domain/image.ts` (+ `image.spec.ts`)
- Modify: `apps/api/src/modules/identity-access/domain/profile-photo.ts` (passa a usar `detectImageType`)
- Modify: `apps/api/src/modules/canteen/domain/catalog.ts`, `ids.ts`, `errors.ts` (+ `catalog.spec.ts`)

**Interfaces:**
- Produces: `MAX_IMAGE_BYTES = 2 * 1024 * 1024`; `type ImageContentType = 'image/jpeg' | 'image/png' | 'image/webp'`;
  `detectImageType(bytes: Uint8Array): ImageContentType | null` (mesmas assinaturas de bytes que `ProfilePhoto` usa hoje).
- Produces: `CategoryId` (como `ProductId`); `class Category` com `create({id, organizationId, congregationId, name,
  position})`, `restore(...)`, `rename(name)`, `moveTo(position)`, getters `name`, `position`; nome pelo mesmo `itemName` do
  produto (2 a 60 caracteres). A chave sem caixa nem acento (`comparisonKey`) é calculada no repositório, como no produto.
- Produces: `class ProductPhoto` (`create(bytes)` → `{ contentType, bytes }`, lança `ValidationError('photo', 'Envie uma foto
  JPEG, PNG ou WebP.')` e `'A foto passa de 2 MB.'`).
- Produces: `Product` ganha `categoryId: CategoryId | null` e `photoId: string | null` (em `create` nascem `null`; em
  `restore` vêm do banco); `update({ name, priceCents, active, categoryId })`; `setPhoto(id: string | null): string | null`
  (devolve o id anterior, para apagar).
- Produces: erros `CategoryNotFoundError` (404), `CategoryInUseError(count: number)` (409, "N produtos usam esta categoria."),
  `DuplicateCategoryNameError` (409) — registrar em `platform/http/domain-error-status.ts` como os outros da Cantina.

- [ ] **Step 1: Testes** — `image.spec.ts`: JPEG/PNG/WebP reconhecidos pelos primeiros bytes; texto qualquer → `null`.
  `catalog.spec.ts`: `Category.create` com nome de 1 letra → `ValidationError`; `Product.setPhoto('f2')` devolve o anterior (`'f1'`); `update` com `categoryId: null` tira a categoria;
  `ProductPhoto.create` de 2 MB + 1 byte → erro de tamanho.
- [ ] **Step 2:** rodar `pnpm --filter @igreja/api test catalog image` → FAIL.
- [ ] **Step 3:** implementar; `ProfilePhoto` passa a chamar `detectImageType` (os testes dela continuam passando sem mudar).
- [ ] **Step 4:** passa. Mutação: em `detectImageType`, trocar o primeiro byte do JPEG (`0xff` → `0xfe`) → o teste falha;
  confirmar "mutação aplicada"; desfazer.

### Task 2: Banco e repositórios

**Files:**
- Create: `apps/api/prisma/migrations/2026112601xxxx_canteen_category_and_product_photo/migration.sql` (via `pnpm db:migrate`)
- Modify: `apps/api/prisma/schema.prisma` (`CanteenCategory`; `CanteenProduct.categoryId`, `photoFileId`)
- Modify: `apps/api/src/modules/canteen/domain/canteen.repositories.ts`, `domain/testing/in-memory-canteen.repositories.ts`,
  `domain/testing/canteen-repositories.contract.ts`, `infrastructure/prisma-canteen.repositories.ts`

**Interfaces:**
- Produces: tabela `canteen_category` (`id`, `organization_id`, `congregation_id`, `name`, `name_key`, `position`,
  `version`, datas; `@@unique([organizationId, congregationId, nameKey])`); em `canteen_product`: `category_id` (FK para
  `canteen_category(organization_id, id)`, `ON DELETE RESTRICT`) e `photo_file_id` (FK para `stored_file`, como
  `user_account`).
- Produces: `CategoryRepository { add(c); save(c); remove(org, id); findById(org, id); list(org, congregationIds): Promise<Category[]> /* por position, depois nome */ }`;
  `ProductRepository.countByCategory(org, id): Promise<number>`. `add`/`save` com nome repetido lançam
  `DuplicateCategoryNameError`; `save` com versão velha, `ConcurrencyConflictError` (como o produto).

- [ ] **Step 1: Contrato** em `canteen-repositories.contract.ts`: cria e lista em ordem de `position`; nome repetido por
  `nameKey` → `DuplicateCategoryNameError`; `findById` de outra igreja → `null`; `countByCategory` conta só os produtos da
  categoria; produto salvo com `categoryId` e `photoId` volta igual.
- [ ] **Step 2:** `pnpm --filter @igreja/api test canteen-repositories` (fake) → FAIL.
- [ ] **Step 3:** schema, migration (`pnpm db:migrate`), fake e Prisma. Conferir `prisma migrate diff` sem deriva e os índices
  manuais de `congregation` intactos.
- [ ] **Step 4:** `pnpm test` e `pnpm test:integration` passam (contrato contra os dois). Mutação: no fake, ignorar o
  `organizationId` em `findById` → o contrato falha.

### Task 3: Casos de uso

**Files:**
- Modify: `apps/api/src/modules/canteen/application/catalog.use-cases.ts` (+ `.spec.ts`), `application/ports.ts` se
  precisar

**Interfaces:**
- Consumes: `FileStorage` (`shared/application/file-storage.ts`), repositórios da Task 2, `manageable`/`writable`/`audited`
  que o arquivo já usa.
- Produces: `CategoryView { id; congregationId; name; position; productCount }`; `ListCategoriesUseCase`,
  `CreateCategoryUseCase({congregationId, name})` (posição = última + 1), `UpdateCategoryUseCase(id, {name, position})`,
  `DeleteCategoryUseCase(id)` (recusa com `CategoryInUseError` se `countByCategory > 0`);
  `UpdateProductUseCase` aceita `categoryId: string | null` e recusa categoria de **outra congregação** com
  `CategoryNotFoundError`; `SetProductPhotoUseCase(id, bytes)` (valida com `ProductPhoto`, `put`, `setPhoto`, salva,
  **depois** apaga a anterior) e `RemoveProductPhotoUseCase(id)`; `GetProductPhotoUseCase(id)` → `StoredFile` (404 se o
  produto não é legível ou não tem foto). `ProductView` ganha `categoryId` e `photoId`.

- [ ] **Step 1: Testes** (in-memory): apagar categoria usada por 2 produtos → `CategoryInUseError` com `count` 2 e nada
  apagado; trocar a foto chama `delete` da anterior; categoria de outra congregação no produto → `CategoryNotFoundError`;
  cada escrita grava a ação na trilha; quem só tem `canteen:read` recebe o erro de acesso dos outros casos de uso.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** passa. Mutação: tirar o `delete` da foto anterior → o teste falha.

### Task 4: Rotas HTTP e contratos

**Files:**
- Modify: `packages/contracts/src/canteen.ts` (`categorySchema`, `categoryListSchema`, `create/updateCategoryRequestSchema`;
  `productSchema` ganha `categoryId: z.uuid().nullable()`, `photoId: z.uuid().nullable()`; `updateProductRequestSchema` ganha
  `categoryId`)
- Modify: `apps/api/src/modules/canteen/presentation/http/canteen.controller.ts` (+ spec HTTP da Cantina), `canteen.module.ts`
  (importa `FilesModule`, liga os casos de uso)

**Interfaces:**
- Produces rotas: `GET /canteen/categories?congregationId=`, `POST /canteen/categories`, `PATCH /canteen/categories/:id`,
  `DELETE /canteen/categories/:id`; `PUT /canteen/products/:id/photo` (multipart, campo `photo`, 2 MB no multer, igual a
  `PUT /auth/me/photo`), `DELETE /canteen/products/:id/photo`, `GET /canteen/products/:id/photo` (bytes, `Content-Type` do
  arquivo, `Cache-Control: no-cache`, como `GET /users/:id/photo`).

- [ ] **Step 1: Testes HTTP:** criar/listar/renomear/apagar categoria (409 em uso); `PUT` foto com PNG de 1 px → 200 e
  `photoId` no produto; `.txt` renomeado → 422; `GET` foto de produto de outra igreja → 404; sem `canteen:manage` → 403.
- [ ] **Step 2:** FAIL. **Step 3:** implementar com `@ApiDoc` em toda rota. **Step 4:** passa (inclui o teste que exige
  `@ApiDoc`).

### Task 5: Web — Cardápio com categorias e foto

**Files:**
- Modify: `apps/web/src/canteen/api.ts`, `canteen/queries.ts` (categorias, foto, mutações), `pages/CantinaCardapioPage.tsx`
- Modify: `apps/web/src/users/photo.ts`: extrair o corpo de `useUserPhoto` para `usePhotoUrl(key: string, photoId: string |
  null, fetchPhoto: () => Promise<Blob>): string | null`; `useUserPhoto` passa a usá-lo.
- Create: `apps/web/src/canteen/ProductPhoto.tsx` (o quadrado do produto: foto por `usePhotoUrl(['product-photo', photoId])`
  ou, sem foto, as iniciais na cor do nome, como a grade de hoje).

Tela (celular primeiro, ADR 0032): no topo do Cardápio, abas **Produtos | Categorias**. Em Categorias: lista com nome e
"N produtos", criar, renomear, subir/descer (botões ↑ ↓ de 44 px, sem arrastar), apagar (com o 409 explicado). No formulário
do produto: seletor **Categoria** (inclui "Sem categoria") e bloco **Foto** com "Escolher foto" (`<input type="file"
accept="image/*">`, que no celular oferece câmera ou galeria), `PhotoEditor` e "Remover a foto". Lista de produtos com a foto
pequena (48 px) à esquerda.

- [ ] **Step 1:** teste de `usePhotoUrl` não é unitário (hook com rede); a cobertura vem do e2e (Task 6). Garantir que os
  testes de `users/photo.spec.ts` continuam passando.
- [ ] **Step 2:** implementar; `typecheck`, `lint`, `test`, `build`.

### Task 6: Web — Vender com abas e fotos, e e2e

**Files:**
- Modify: `apps/web/src/pages/CantinaCaixaPage.tsx` (`ProductGrid`), `apps/web/src/canteen/logic.ts` (+ spec)
- Modify: `apps/web/e2e/cantina.e2e.ts`

**Interfaces:**
- Produces: `filterProducts(products, query, categoryId: string | null)` (`null` = "Todos"); a grade usa `ProductPhoto`.
- Abas "Todos" + categorias que **têm produto à venda**, com o traço dourado que desliza (como o protótipo), roláveis sem
  rolar a página; busca e aba combinam.

- [ ] **Step 1: Testes** de `filterProducts` com categoria: "Todos" devolve tudo; aba filtra; aba + busca combinam.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** passa; mutação: ignorar `categoryId` → falha.
- [ ] **Step 5: e2e** (projeto `cantina`, 375 px): no Cardápio, cria a categoria "Bebidas", põe o Suco nela e uma foto
  (o PNG de 1 px do `conta-foto.e2e.ts`); no Vender, a aba "Bebidas" mostra só o Suco e o quadrado dele tem a foto
  (`getByTestId('produto-foto')`); apagar "Bebidas" com o Suco dentro mostra "1 produto usa esta categoria."; a 320 px sem
  rolagem lateral.
- [ ] **Step 6:** verificação completa, `pnpm e2e` inteiro, prints no celular (Cardápio com categorias e foto; Vender com
  abas e fotos) e a ADR **0033** (pedidos, clientes, categorias e fotos: as decisões do desenho, com esta fatia marcada como
  feita).
