# Cantina, fatia 2: clientes da Cantina — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a Cantina cadastra os próprios clientes (quem não é membro: só o nome, telefone opcional), lista, edita e apaga, e
ganha a **busca única** que traz membros e clientes juntos (usada pelo pedido, na fatia 3).

**Architecture:** módulo `canteen`, camadas de sempre. `Customer` é entidade nova com repositório próprio (contrato no fake e
no PostgreSQL). A busca única é um caso de uso que junta a porta `MemberDirectory` (que já existe; a Cantina não toca nas
tabelas de `members`, ADR 0001) e o repositório de clientes. Dado pessoal: leitura auditada **antes** de devolver, sem dado
pessoal na trilha (ADR 0006 e 0013).

**Tech Stack:** NestJS + Prisma/PostgreSQL, Zod (`@igreja/contracts`), React + TanStack Query, Vitest, Playwright.

**Spec:** [`docs/superpowers/specs/2026-11-25-cantina-pedidos-design.md`](../specs/2026-11-25-cantina-pedidos-design.md)
(fatia 2) e [ADR 0033](../../adr/0033-cantina-pedidos-clientes-categorias-fotos.md).

## Global Constraints

- As do plano da fatia 1 continuam (camadas, `organization_id`, contrato, `migrate diff` sem deriva e índices manuais de
  `congregation`, `@ApiDoc`, sem dependência nova, mutação manual, não commitar sem o dono pedir).
- **Verificação durante o trabalho:** `typecheck`, `lint`, `test` (rápidos). **`pnpm test:integration` e `pnpm e2e` uma vez no
  fim da fatia**, antes do commit, conferindo a pasta de notas das sessões antes de usar `igreja_test` (pedido do dono).
- Permissões: criar, editar, apagar e buscar exigem `canteen:sell` na congregação; listar, `canteen:read`.
- Trilha: `canteen.customer_created` / `_updated` / `_deleted` / `canteen.customers_listed` / `canteen.buyers_searched`, só
  com ids e contagens (nunca nome nem telefone).

## Review Focus

- **Telefone digitado de qualquer jeito** ("(27) 99999-1234", "27999991234", com espaços): guarda só os dígitos; aceita 10 ou
  11 dígitos; outra coisa é 422 "Telefone inválido (com DDD)." Teste no domínio (Task 1).
- **Dois clientes com o mesmo nome:** permitido (pessoas diferentes); a lista e a busca mostram o telefone para diferenciar.
  Teste no contrato (Task 2).
- **Cliente de outra congregação / outra igreja:** não aparece na busca nem na lista; editar é "não existe". Teste no contrato e
  no caso de uso (Tasks 2–3).
- **Falha na trilha:** a lista e a busca não devolvem nada se a auditoria falhar (lê, audita, só então devolve). Teste no caso de
  uso com uma trilha que lança (Task 3).
- **Busca com acento e caixa** ("joao" acha "João"): pela chave sem acento, como o nome do produto. Teste no contrato (Task 2).

---

### Task 1: Domínio — `Customer`

**Files:** `apps/api/src/modules/canteen/domain/customers.ts` (+ `.spec.ts`), `ids.ts` (`CustomerId`), `errors.ts`
(`CustomerNotFoundError`, 404, registrado em `domain-error-status.ts` e no spec da tabela inteira).

**Interfaces:**
- `class Customer` com `create({ id, organizationId, congregationId, name, phone })`, `restore(...)`, `update({ name, phone })`;
  getters `name`, `phone: string | null`, `version`.
- Nome: o mesmo `itemName` do catálogo (2 a 60 caracteres, espaços colapsados) — exportar de `catalog.ts`.
- `phone`: `null` se vazio; senão só dígitos, 10 ou 11 → senão `ValidationError('phone', 'Telefone inválido (com DDD).')`.

- [ ] Testes: nome curto recusado; "(27) 99999-1234" vira "27999991234"; "123" recusado; vazio vira `null`; `update` troca os
  dois. FAIL → implementar → PASS. Mutação: aceitar 9 dígitos → o teste falha.

### Task 2: Banco e repositório

**Files:** migration `..._canteen_customer`, `schema.prisma` (`CanteenCustomer`: `id`, `organization_id`, `congregation_id`,
`name`, `name_key`, `phone`, `version`, `created_by`, datas; `@@index([organizationId, congregationId, nameKey])`),
`canteen.repositories.ts`, fake, Prisma, contrato (novo `customers` no `CanteenRepositories`), `clean-database.ts`.

**Interfaces:** `CustomerRepository { add(c); save(c); remove(org, id); findById(org, id); search(org, congregationId, term:
string | null, limit: number): Promise<Customer[]> /* por nome; term null = todos */ }`. `save` com versão velha =
`ConcurrencyConflictError`; inexistente = `CustomerNotFoundError`. Sem nome único (homônimos existem).

- [ ] Contrato: add/findById; dois "Ana Souza" convivem; `search('joao')` acha "João Pedro" e não acha o de outra congregação
  nem o de outra igreja; `limit` respeitado; save com versão velha; remove. FAIL (fake) → implementar → `pnpm test` PASS.
  Mutação: no fake, ignorar a congregação na busca → falha.

### Task 3: Casos de uso

**Files:** `apps/api/src/modules/canteen/application/customers.use-cases.ts` (+ `.spec.ts`), `ports.ts` se precisar.

**Interfaces:**
- `CustomerView { id; congregationId; name; phone: string | null }`.
- `ListCustomersUseCase(congregationId, search?)` → até 100, auditado (`canteen.customers_listed`, `{ returned }`) **antes** de
  devolver.
- `CreateCustomerUseCase({ congregationId, name, phone })`, `UpdateCustomerUseCase(id, { name, phone })`,
  `DeleteCustomerUseCase(id)` — exigem `canteen:sell`; congregação ativa (`manageable` da fatia 1 usa `canManage`; aqui um
  `sellable` igual com `canSell`).
- `SearchBuyersUseCase({ congregationId, search })` → `BuyerView[]` com `{ kind: 'member' | 'customer'; id; name; phone:
  string | null }`: membros pelo `MemberDirectory.search` (mesma regra da `SearchCanteenMembersUseCase`: 2 a 100 caracteres) e
  clientes pelo repositório; membros primeiro, depois clientes, cada grupo por nome; até 20 de cada. Uma entrada só na trilha
  (`canteen.buyers_searched`, `{ members, customers }`).

- [ ] Testes (in-memory, trilha que pode falhar): cria e lista; quem só lê não cria; edição de cliente de outra congregação é
  `CustomerNotFoundError`; busca única devolve "Ana Souza" (membro) e "Ana Lima" (cliente) com o `kind` certo; trilha que lança
  → a lista **rejeita** e nada é devolvido. Mutação: auditar depois de devolver (mudar a ordem) → o teste da trilha falha.

### Task 4: Rotas e contratos

**Files:** `packages/contracts/src/canteen.ts` (`canteenCustomerSchema`, `...ListSchema`, `create/updateCanteenCustomerRequest`,
`canteenBuyerSchema`, `canteenBuyerListSchema`, `canteenCustomerQuerySchema` com `congregationId` e `search` opcional),
`canteen-sales.controller.ts` (ou um `canteen-customers.controller.ts` novo, se ficar grande), `canteen.module.ts`.

**Rotas:** `GET /canteen/customers?congregationId=&search=`, `POST /canteen/customers`, `PUT /canteen/customers/:id`,
`DELETE /canteen/customers/:id` (204), `GET /canteen/buyers?congregationId=&search=`. Todas com `@ApiDoc`.

- [ ] Teste HTTP (no `test/canteen-sales.http.integration-spec.ts`): a pessoa da Cantina cria "Ana Lima" com telefone, busca
  "ana" em `/buyers` e recebe o membro e a cliente; outra igreja não vê; telefone inválido é 422. Roda no fim, com o resto da
  integração.

### Task 5: Tela "Clientes"

**Files:** `apps/web/src/canteen/api.ts`, `queries.ts`, `pages/CantinaClientesPage.tsx` (nova), `App.tsx` (rota
`/cantina/clientes`), `shell/navigation.ts` (+ "Clientes", ícone `users`, no menu da Cantina e na lista de quem é só da
Cantina), `navigation.spec.ts`.

Tela (celular primeiro): título "Clientes", busca em pílula, botão "Novo cliente" que abre `BottomSheet` com Nome e Telefone
(opcional, `inputMode="tel"`); lista com avatar colorido pelo nome (`tintFor`), nome em 16 px 800 e o telefone formatado
"(27) 99999-1234" embaixo; tocar abre a mesma folha para editar, com "Apagar cliente" (confirmação). Texto de apoio: "Para quem
compra e não é membro. Membros já aparecem na busca do pedido."

- [ ] `typecheck`, `lint`, `test`. Conferir no celular (375 e 320 px).

### Task 6: e2e, ADR e fim da fatia

- [ ] e2e em `cantina.e2e.ts` (passo novo na C2, sem nova pessoa nem novo login): a Clara cadastra "Lia Visitante" com telefone,
  acha pela busca, edita o telefone, e vê o telefone formatado.
- [ ] ADR 0033: fatia 2 marcada como feita.
- [ ] Verificação completa uma vez: `format:check`, `lint`, `typecheck`, `test`, `test:integration`, `build`, `pnpm e2e`;
  prints no celular; pedir o commit.

## Decisões minhas (o dono pode mudar)

- **Apagar cliente** existe nesta fatia (LGPD: a pessoa pode pedir para sair). Na fatia 3, cliente com pedido não se apaga: vira
  "anonimizar" (nome trocado por "Cliente removido"), como nos membros.
- **Homônimos** são permitidos; o telefone diferencia.
- **Ligar cliente a membro** (quando a pessoa vira membro) fica para depois, como no desenho.
