# Importação de membros por planilha — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a secretaria baixa um modelo `.xlsx`, preenche, envia, vê a prévia com erro por linha e importa (tudo ou nada) os membros de uma congregação.

**Architecture:** o navegador lê/gera o `.xlsx` (`read-excel-file`/`write-excel-file`) e manda as linhas em JSON. A API valida cada linha com a **mesma** fábrica do cadastro manual, aplica a regra de duplicado (função pura do domínio) e grava tudo numa transação (`addMany`).

**Tech Stack:** NestJS, Prisma/PostgreSQL, zod (`@igreja/contracts`), React + TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-16-importacao-por-planilha-design.md`

## Global Constraints

- Camadas: `domain` e `application` sem Nest nem Prisma (o oxlint barra). Ligação no `members.module.ts`.
- Até **500** linhas por envio; JSON de até **1 MB** só em `/members/import` e `/members/import/preview`; o resto continua em 100 kb.
- Permissão: `members:write` **e** `members:read` na congregação de destino; congregação ativa.
- Auditoria (ADR 0013): `member.registered` por membro (`metadata: { congregationId, source: 'import' }`) e um `member.imported` (`entity: 'congregation'`, `metadata: { count }`). Nenhum dado pessoal.
- Dependências novas só na web, pelo ADR 0008, sem mexer em `minimumReleaseAge`/`allowBuilds`. ADR nova: **0031**.
- Rotas novas com `@ApiDoc`. Textos em português, identificadores em inglês. Não commitar sem o usuário pedir (os passos "commit" deste plano ficam como **ponto de parada para verificação**, sem `git commit`).
- Pasta compartilhada com outras sessões: editar só o necessário; não rodar `igreja_test` enquanto outra sessão o usa (ver notas).

## Review Focus

1. Planilha com o CEP/telefone como número (zeros perdidos) → CEP volta com 8 dígitos; telefone vira texto (teste em `rowsFromSheet`).
2. Mesma pessoa duas vezes na planilha → a 2ª linha recusada como duplicada (teste no use case).
3. Prévia velha: alguém cadastra o membro entre a prévia e o "Importar" → `execute` revalida e responde 422, nada gravado (teste no use case).
4. Falha no meio da gravação → nenhum membro fica (teste de contrato do `addMany` com id repetido).
5. Membro anonimizado com o mesmo nome → não conta como duplicado (teste de contrato do `findDuplicateCandidates`).

---

### Task 1: Regra de duplicado no domínio

**Files:** Create `apps/api/src/modules/members/domain/duplicate-member.ts` + `.spec.ts`.

**Interfaces — Produces:**
```ts
export interface DuplicateKey { nameKey: string; email: string | null; birthDate: string | null } // birthDate 'aaaa-mm-dd'
export function isProbableDuplicate(a: DuplicateKey, b: DuplicateKey): boolean
```

- [ ] Teste: a tabela de 6 casos do spec (decisão 4), mais "nomes diferentes nunca são duplicados".
- [ ] Implementar: `nameKey` diferente → false; para e-mail e nascimento, se preenchido nos dois lados, conta como comparável; se houver algum comparável, duplicado = algum comparável igual; sem comparável → true.
- [ ] `pnpm --filter @igreja/api test duplicate-member` verde; mutação manual (trocar `||` por `&&`, inverter o "sem comparável") e ver falhar.

### Task 2: Repositório — `findDuplicateCandidates` e `addMany`

**Files:** Modify `domain/member.repository.ts`, `domain/testing/in-memory-member.repository.ts`, `domain/testing/member-repository.contract.ts`, `infrastructure/prisma-member.repository.ts`.

**Interfaces — Produces (em `MemberRepository`):**
```ts
findDuplicateCandidates(organizationId: OrganizationId, congregationId: CongregationId, nameKeys: readonly string[]): Promise<DuplicateKey[]>
addMany(members: readonly Member[]): Promise<void>
```

- [ ] Contrato: devolve só membros da congregação e igreja pedidas, com `nameKey` na lista, não anonimizados; lista vazia → `[]`. `addMany` grava todos com os eventos; se um id já existe, **nenhum** dos outros fica (rollback); `addMany([])` não falha.
- [ ] Fake: filtra o `#store`; `addMany` verifica todos os ids antes de gravar (rejeita com erro se repetido).
- [ ] Prisma: `findMany` com `select { nameKey, email, birthDate }`; `addMany` numa `$transaction` com `createMany` de membros e de eventos (reusar `toColumns`/`eventData`).
- [ ] `pnpm --filter @igreja/api test member-repository` e o integração do repositório de membros verdes; mutação (tirar o filtro `anonymizedAt: null`) falha.

### Task 3: Caso de uso `ImportMembersUseCase`

**Files:** Create `application/import-members.use-case.ts` + `.spec.ts`; Modify `register-member.use-case.ts` (extrair a fábrica), `application/testing/test-bed.ts` (expor `importMembers`).

**Interfaces:**
- Consumes: Task 1, Task 2.
- Produces:
```ts
// register-member.use-case.ts
export function buildMember(command: RegisterMemberCommand, organizationId: OrganizationId, ids: IdGenerator, now: Date): Member // lança ValidationError
export interface ImportMemberRow extends Omit<RegisterMemberCommand, 'congregationId'> { line: number }
export interface ImportRowReport { line: number; errors: { field: string; message: string }[] } // errors vazio = ok
export class ImportMembersUseCase {
  constructor(repository, congregations: CongregationDirectory, ids, clock, audit)
  preview(context, access: MemberAccess, command: { congregationId: string; rows: ImportMemberRow[] }): Promise<{ rows: ImportRowReport[] }>
  execute(context, access, command): Promise<{ imported: number }> // lança ImportHasErrorsError(report) se houver erro
}
```
`ImportHasErrorsError` em `domain/errors.ts` (DomainError, code `members.import_has_errors`, carrega `rows`), mapeado para **422** em `domain-error-status.ts`.

- [ ] Testes: sem write → `MemberAccessDeniedError`; write sem read → negado; congregação inativa → erro do lote; linha com telefone inválido → erro `phone` com a mensagem do domínio; duplicado no banco; duplicado entre linhas (a 2ª); `execute` com erro → lança e não grava nada; `execute` ok → grava N, audita N `member.registered` + 1 `member.imported` sem nome/e-mail na trilha (checar `JSON.stringify(audit.entries)` não contém o nome); `RegisterMemberUseCase` continua passando nos testes atuais.
- [ ] Implementar: checar acesso e congregação; `buildMember` por linha capturando `ValidationError` (outro erro sobe); buscar candidatos uma vez pelos `nameKey` das linhas válidas; mensagem do duplicado: "Já existe um membro com este nome (e mesmo e-mail ou nascimento) nesta congregação." / "Repete a linha N desta planilha.".
- [ ] `pnpm --filter @igreja/api test members` verde; mutação (pular a checagem entre linhas; auditar antes de gravar) falha.

### Task 4: Contrato, HTTP e limite do corpo

**Files:** Modify `packages/contracts/src/members.ts` (+ spec), `presentation/http/members.controller.ts`, `members.module.ts`, `platform/http/configure-http-app.ts`, `platform/http/domain-error-status.ts`; Test: spec HTTP de membros existente (ou novo `members-import.http.spec.ts` no padrão dos outros).

**Interfaces — Produces (contracts):**
```ts
importMembersRequestSchema  // { congregationId: uuid, rows: (registerMember sem congregationId + line: int>=1)[] min 1 max 500 }
importPreviewResponseSchema // { rows: { line, errors: { field, message }[] }[] }
importMembersResponseSchema // { imported: number }
```
Rotas: `POST /members/import/preview` (200) e `POST /members/import` (201; 422 com `rows` no corpo do problem).

- [ ] Testes HTTP: 403 sem permissão; 400 com 501 linhas; 413 com corpo > 1 MB; corpo de 200 kb aceito na importação e recusado (413) em `POST /members`; 422 traz os erros por linha; 201 importa. OpenAPI lista as duas rotas.
- [ ] Implementar; no `configure-http-app.ts`, `app.use(['/members/import', '/members/import/preview'], json({ limit: '1mb' }))` antes do parser global (respeitar prefixo de rota, se houver).
- [ ] `pnpm --filter @igreja/api test` e `pnpm typecheck` verdes.

### Task 5: Web — leitura, modelo e tela

**Files:** `pnpm --filter @igreja/web add read-excel-file write-excel-file`; Create `apps/web/src/members/import.ts` + `.spec.ts`, `apps/web/src/pages/MembrosImportarPage.tsx`; Modify `members/api.ts` (`importPreview`, `importMembers`), `App.tsx` (rota `membros/importar`), `MembrosPage.tsx` (link "Importar planilha" ao lado de "Novo membro").

**Interfaces — Produces:**
```ts
export const TEMPLATE_HEADERS: readonly string[] // as 13 colunas do spec, na ordem
export type SheetCell = string | number | boolean | Date | null
export type SheetResult = { ok: true; rows: ImportMemberRowRequest[] } | { ok: false; message: string }
export function rowsFromSheet(cells: SheetCell[][]): SheetResult
export async function downloadTemplate(): Promise<void> // write-excel-file, abas "Membros" e "Instruções"
```

- [ ] Testes de `rowsFromSheet`: cabeçalho fora de ordem; sem "Nome completo" → `ok: false`; data `Date` e texto `01/02/1980` → `1980-02-01`; rótulo "Diaconisa" → `DEACONESS`, rótulo desconhecido segue como veio; CEP `1310100` → `01310100`; telefone número → texto; linhas vazias ignoradas e `line` = número da linha no Excel; endereço todo vazio → `address: null`; 501 linhas → `ok: false` com "divida".
- [ ] Tela: congregação (só onde escreve), "Baixar planilha modelo", input de arquivo `.xlsx` → `readXlsxFile` (aba "Membros" ou a primeira) → `rowsFromSheet` → prévia; tabela com nome acessível "Prévia da importação"; resumo; botão "Importar N membros" só com zero erros; `role="status"` no sucesso com link para a lista.
- [ ] `pnpm --filter @igreja/web test` e `typecheck` verdes; mutação em `rowsFromSheet` (não repor zeros do CEP) falha.

### Task 6: ADR, documentação e e2e

**Files:** Create `docs/adr/0031-importacao-por-planilha.md`, `apps/web/e2e/importacao.e2e.ts`, planilhas de teste geradas no próprio teste; Modify `docs/README.md` (linha da 0031), `apps/web/playwright.config.ts` (projeto `importacao`, depende de `semente`).

- [ ] ADR: contexto, decisão (abordagem A, tudo ou nada, duplicado, permissão, limites), alternativas (B, C, exceljs, SheetJS, leitor próprio) e consequências.
- [ ] e2e (SEC): baixa o modelo (evento `download`, nome `.xlsx`); envia planilha com 1 linha boa e 1 com telefone inválido → vê o erro na linha 3 e o botão ausente; envia a corrigida → importa 2 → as duas aparecem na lista; reenviar a mesma → "Já existe".
- [ ] Verificação completa: `pnpm format:check`, `lint`, `typecheck`, `test`, `test:integration`, `build`, `pnpm e2e` (com as outras sessões paradas). Depois `pnpm demo` e prints da tela para o usuário.
