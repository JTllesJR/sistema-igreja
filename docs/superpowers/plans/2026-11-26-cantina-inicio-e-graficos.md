# Cantina: tela inicial e gráficos — plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Passos com `- [ ]`.

**Goal:** a tela inicial da Cantina mostra o vendido hoje e os pedidos abertos; os Relatórios ganham gráficos de barras.

**Architecture:** web lê só fontes **sem nomes** (sem trilha a cada abertura, ADR 0013): `GET /canteen/registers` (situação e
totais do caixa de hoje), `GET /canteen/reports/sales` de hoje (quantas vendas) e `GET /canteen/orders/open-count`, que
passa a devolver também o total e o mais antigo. Gráficos com `div`s em CSS; contas em funções puras de `canteen/logic.ts`.

**Tech Stack:** React 19, Tailwind 4, TanStack Query, NestJS, Zod (`@igreja/contracts`), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-26-cantina-inicio-e-graficos-design.md`

## Global Constraints

- Sem dependência nova. Cor sempre com texto; alvos de 44 px; nada rola de lado a 320 px; animação só com `motion-safe`.
- Gráfico `aria-hidden`; a tabela que já existe é a versão para leitor de tela e impressão.
- Toda rota com `@ApiDoc`; textos em português, identificadores em inglês.

## Review Focus

- Período sem vendas: os gráficos não aparecem (fica o "Nenhuma venda no período"), sem divisão por zero.
- Caixa não aberto / já fechado hoje: o cartão "Vendido hoje" muda de texto (teste de lógica `todayStatus`).
- Papel sem `canteen:cash_read`: não vê o cartão de vendas (só pedidos e atalhos).
- Pedido aberto de ontem: o cartão diz "o mais antigo de dd/mm" (usa `openSince`, já testado).
- Fiado: aparece à parte e não soma no "Vendido hoje" em dinheiro.

---

### Task 1: `open-count` com total e o mais antigo

**Files:** `packages/contracts/src/canteen.ts`; `apps/api/src/modules/canteen/application/orders.use-cases.ts` (+ `.spec.ts`);
`presentation/http/canteen-orders.controller.ts`; `apps/api/test/canteen.http.integration-spec.ts`; `apps/web/src/canteen/api.ts`,
`queries.ts`, `shell/BottomBar.tsx`.

**Produces:** `canteenOpenOrdersCountSchema = { count: int, totalCents: int, oldestCreatedAt: iso | null }`;
`CountOpenOrdersUseCase.execute(...) → Promise<OpenOrdersSummary>` (calculado de `orders.listOpen`, sem nomes).

- [ ] Teste de unidade: dois pedidos abertos (1× e 2× de R$ 6,00, criados em dias diferentes) e um cancelado →
  `{ count: 2, totalCents: 1800, oldestCreatedAt: <o mais antigo> }`; sem pedidos → `{ count: 0, totalCents: 0, oldestCreatedAt: null }`.
- [ ] Implementar; controller devolve o objeto; HTTP integration confere `totalCents`.
- [ ] Web: tipo novo; `OpenOrdersBadge` continua usando `.count`. Mutação: trocar `+` por `-` no total → teste falha.

### Task 2: contas dos gráficos e do cartão

**Files:** `apps/web/src/canteen/logic.ts`, `logic.spec.ts`.

**Produces:**
- `barShares(values: readonly number[]): number[]` — % de cada um sobre o maior (0–100, arredondado); tudo zero → zeros.
- `strongestDay(days: readonly { date: string; totalCents: number }[]): { date: string; totalCents: number } | null` —
  maior total; empate: o primeiro; lista vazia → `null`.
- `todayStatus(session: { closing: unknown | null } | undefined): 'not-open' | 'open' | 'closed'`.

- [ ] Testes: `barShares([500, 250, 0]) → [100, 50, 0]`; `barShares([0, 0]) → [0, 0]`; `strongestDay` com empate devolve o
  primeiro; `todayStatus(undefined) → 'not-open'`.
- [ ] Implementar; mutação em cada uma (`>` por `>=` no empate; `max || 1` removido).

### Task 3: tela inicial

**Files:** `apps/web/src/pages/CantinaPage.tsx`; `apps/web/e2e/cantina.e2e.ts` (C1.1 e um passo no C2).

- Cartão **Vendido hoje** (só com `canteen:cash_read` na congregação): `useRegisters({congregationId, from: hoje, to: hoje})`
  → `todayStatus`; total = Dinheiro + PIX + Cartão de `totals.salesCents`; "vendido fiado" à parte; quantas vendas pela soma
  de `count` de `useSalesReport` de hoje. `not-open` → "Caixa fechado · Abrir o caixa". `closed` → total + selo "Caixa fechado".
  Link para o Caixa.
- Cartão **Pedidos abertos**: `useOpenOrdersCount` → "N abertos · R$ total"; se `openSince(oldestCreatedAt).days > 0`,
  "o mais antigo de dd/mm". Link para Pedidos.
- **Atalhos** em grade de 2 colunas, menores (Caixa, Cardápio, Fiado, Clientes, Estoque, Fechamentos, Relatórios).
- [ ] e2e: C1.1 confere os atalhos; no C2, depois de uma venda, a tela inicial mostra o total do dia; depois do pedido, "1 aberto".

### Task 4: gráficos nos Relatórios

**Files:** `apps/web/src/pages/CantinaRelatoriosPage.tsx` (componentes locais `BarList`, `DayColumns`, `MethodBar`).

- Por produto: 10 primeiros por valor, barra deitada com nome, qtd. e valor.
- Por dia: colunas (dias com venda), a mais forte em `bg-gold`, frase "Dia mais forte: dd/mm, R$ …".
- Por forma: barra dividida (Dinheiro, PIX, Cartão, Fiado) com legenda nome · valor · %.
- [ ] e2e (C3, relatório): `main` contém "Dia mais forte".

### Task 5: verificação e entrega

- [ ] `format:check`, `lint`, `typecheck`, `test`, `test:integration`, `build`; e2e `--project=cantina` e acessibilidade
  (checar notas e portas antes).
- [ ] Prints no celular (tela inicial; relatórios); pedir o commit.
