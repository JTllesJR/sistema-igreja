# Cantina, fatia 3: pedidos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o fluxo do Nex na Cantina: **Vender (itens) → Escolher cliente → pedido aberto → Receber → venda**, com a lista de
Pedidos (bolinha na barra de baixo), os pedidos de dias anteriores em destaque e o aviso no fechamento do caixa.

**Architecture:** módulo `canteen`. `Order` é entidade nova, **mutável enquanto aberta** (não é dinheiro). Receber cria a
**venda que já existe** (imutável, ADR 0005/0027) com `order_id`. **Ajuste do desenho:** em vez de o pedido guardar o
`sale_id`, a venda guarda o `order_id`, e "recebido" é derivado: **pedido recebido = existe venda não cancelada com aquele
`order_id`**. Cancelar a venda (caso de uso de hoje, sem mudança) reabre o pedido sozinho, sem escrita dupla nem transação entre
as duas tabelas. Um **índice único parcial** (`order_id` onde `cancelled_at is null`) impede duas vendas valendo para o mesmo
pedido, mesmo com dois toques simultâneos em "Receber".

**Tech Stack:** NestJS + Prisma/PostgreSQL, Zod, React + TanStack Query, Vitest, Playwright.

**Spec:** [`docs/superpowers/specs/2026-11-25-cantina-pedidos-design.md`](../specs/2026-11-25-cantina-pedidos-design.md)
(fatia 3) e [ADR 0033](../../adr/0033-cantina-pedidos-clientes-categorias-fotos.md).

## Global Constraints

- As das fatias 1 e 2 (camadas, `organization_id`, contrato fake + PostgreSQL, `migrate diff` sem deriva, índices manuais
  preservados, `@ApiDoc`, sem dependência nova, mutação manual, não commitar sem o dono pedir).
- Verificação rápida durante o trabalho; `test:integration` e `pnpm e2e` **uma vez no fim**, conferindo as notas das sessões.
- **Regras decididas pelo dono** (desenho): fazer pedido exige caixa aberto; vários abertos; itens e cliente mudam até receber;
  pedido passa de um dia para o outro mostrando a data; o dinheiro entra no caixa **do dia em que é recebido**; fiado **só para
  membro**; aviso dos abertos **fora do Vender**; fechamento avisa sem bloquear; venda rápida "Sem nome, receber agora" continua;
  venda de pedido cancelada reabre o pedido.
- **Decisões minhas** (do desenho): cancelar pedido sem motivo (vai para a trilha); o pedido cobra o preço de quando o item
  entrou; número por congregação sem zerar por dia; mexer no pedido não exige caixa aberto, **receber** exige; a lista de
  Pedidos é auditada (tem nomes) e a bolinha usa uma contagem sem nomes.
- Permissões: criar, mudar, cancelar e receber exigem `canteen:sell`; listar e contar, `canteen:read`.

## Review Focus

- **Dois toques em "Receber" ao mesmo tempo** (duas pessoas, ou o dedo nervoso): só uma venda vale; a outra recebe 409 "Este
  pedido já foi recebido." Teste de integração que dispara as duas em paralelo (Task 2) e de caso de uso (Task 3).
- **Produto desativado com o pedido aberto:** receber continua (o preço está guardado); a tela avisa "fora do cardápio".
  Teste no caso de uso (Task 3).
- **Fiado num pedido de cliente da Cantina ou de nome digitado:** 422 "Fiado só para membro." Teste no caso de uso (Task 3).
- **Pedido de ontem recebido hoje:** a venda entra no caixa de **hoje** (data da sessão aberta), não no de ontem. Teste no caso de
  uso (Task 3).
- **Editar ou cancelar pedido já recebido:** 409 "Este pedido já foi recebido." Teste no caso de uso (Task 3).

---

### Task 1: Domínio — `Order`

**Files:** `apps/api/src/modules/canteen/domain/orders.ts` (+ spec), `ids.ts` (`OrderId`), `errors.ts`
(`OrderNotFoundError` 404, `OrderAlreadyReceivedError` 409, `OrderCancelledError` 409; registrar no status HTTP e no spec da
tabela).

**Interfaces:**
- `type Buyer = { kind: 'member'; memberId: string } | { kind: 'customer'; customerId: CustomerId } | { kind: 'name'; name:
  string }` (nome digitado: o mesmo `itemName`, 2 a 60).
- `OrderItem { productId; quantity /* 1..99 */; unitPriceCents }`.
- `class Order`: `create({ id, organizationId, congregationId, number, buyer, items, createdBy, createdAt })`, `restore(...)`,
  `changeItems(items)`, `changeBuyer(buyer)`, `cancel(by, at)`; getters `status: 'OPEN' | 'CANCELLED'`, `totalCents`,
  `createdAt`, `number`, `version`. Itens: 1 a 50, produto não repete (as mesmas regras de `Sale.create`, reaproveitar a
  validação extraindo uma função `validItems` de `sales.ts`).
- `canBeReceived(order, hasActiveSale)` (função pura): aberto e sem venda ativa; senão o erro certo.

- [ ] Testes: sem itens recusa; produto repetido recusa; nome digitado curto recusa; `changeItems` em pedido cancelado lança
  `OrderCancelledError`; `totalCents` soma `quantity × unitPriceCents`. FAIL → implementar → PASS. Mutação: total sem a
  quantidade → falha.

### Task 2: Banco e repositório

**Files:** migration `..._canteen_order` (gerada + **SQL manual** do índice parcial e do CHECK do comprador), `schema.prisma`
(`CanteenOrder`, `CanteenOrderItem`, `CanteenSale.orderId`), `canteen.repositories.ts`, fake, Prisma, contrato (novo
`orders` no `CanteenRepositories` de vendas: `sales-repositories.contract.ts`), `clean-database.ts`.

**Modelo:** `canteen_order` (`id`, `organization_id`, `congregation_id`, `number`, `member_id?`, `customer_id?`,
`customer_name?`, `status`, `created_by`, `created_at`, `cancelled_by?`, `cancelled_at?`, `version`;
`@@unique([organizationId, congregationId, number])`; CHECK: exatamente um de `member_id`, `customer_id`, `customer_name`;
FK de `member_id` como a venda faz, de `customer_id` para `canteen_customer` com `ON DELETE RESTRICT`).
`canteen_order_item` (`order_id`, `position`, `product_id`, `quantity`, `unit_price_cents`; trocados por inteiro ao editar —
o pedido não é dinheiro). `canteen_sale.order_id` (opcional, FK) + **`CREATE UNIQUE INDEX ... ON canteen_sale(order_id) WHERE
order_id IS NOT NULL AND cancelled_at IS NULL`** (manual; conferir `migrate diff` como na ADR 0009).

**Interfaces:**
- `OrderRepository { add(order): Promise<void> /* o número vem do repositório: maior + 1 na congregação, com nova tentativa se
  o índice único acusar */; save(order) /* itens e comprador, versão */; findById(org, id): Promise<OrderWithSale | null>;
  listOpen(org, congregationId): Promise<OrderWithSale[]> /* mais antigos primeiro */; listReceivedOn(org, congregationId,
  date): Promise<OrderWithSale[]>; countOpen(org, congregationId): Promise<number> }`.
- `OrderWithSale = { order: Order; activeSaleId: string | null }` — a venda ativa vem da junção com `canteen_sale`.
- `SaleRepository.add` passa a gravar `orderId` (campo novo em `Sale`, opcional); violação do índice parcial vira
  `OrderAlreadyReceivedError`.
- O cliente da Cantina com pedido não se apaga: `CustomerRepository.remove` recusa (FK) → o caso de uso da fatia 2 passa a
  **anonimizar** (nome "Cliente removido", sem telefone) quando o cliente tem pedido. Ajustar `DeleteCustomerUseCase` e o teste.

- [ ] Contrato: números 1, 2, 3 por congregação (outra congregação começa do 1); `listOpen` em ordem de criação; pedido com
  venda ativa sai de `listOpen` e aparece em `listReceivedOn` do dia da venda; venda cancelada → volta para `listOpen`.
  Integração (só PostgreSQL): duas vendas ativas para o mesmo pedido em paralelo → uma passa, a outra `OrderAlreadyReceivedError`;
  CHECK recusa pedido com dois compradores. Mutação: tirar o filtro `cancelled_at is null` da junção → falha.

### Task 3: Casos de uso

**Files:** `apps/api/src/modules/canteen/application/orders.use-cases.ts` (+ spec), `sales.use-cases.ts` (extrair
`recordSale`), `cash.use-cases.ts` / `GetRegisterUseCase` (contagem de abertos no fechamento), `customers.use-cases.ts`
(anonimizar).

**Interfaces:**
- `recordSale(deps, context, { session, items /* com preço */, method, memberId, orderId })` — o miolo de hoje do
  `SellUseCase` (regra do fiado, gravação, trilha), usado pelo `SellUseCase` (preços do cardápio, como hoje) e pelo
  `ReceiveOrderUseCase` (preços do pedido). Nenhuma regra muda para a venda rápida.
- `CreateOrderUseCase({ congregationId, buyer, items })` — exige caixa **aberto hoje** na congregação; preços do cardápio no
  momento (produto ativo); comprador membro conferido pelo `MemberDirectory.findMany`, cliente pelo repositório; devolve
  `OrderView`.
- `UpdateOrderUseCase(id, { buyer?, items? })` — produtos novos com o preço atual; itens que já estavam mantêm o preço guardado.
- `CancelOrderUseCase(id)`; `ListOrdersUseCase({ congregationId, view: 'open' | 'received-today' })` (auditada antes de
  devolver, `{ returned }`); `CountOpenOrdersUseCase({ congregationId })` (sem nomes, sem trilha).
- `ReceiveOrderUseCase(id, { sessionId, method })` — a sessão aberta de **hoje**; fiado só se o comprador for membro (senão
  `ValidationError('method', 'Fiado só para membro.')`); `canBeReceived`; `recordSale` com `orderId`.
- `OrderView { id; number; buyer: { kind; id: string | null; name; phone }; items: { productId; name; quantity;
  unitPriceCents; available /* produto ainda à venda */ }[]; totalCents; createdAt; status: 'OPEN' | 'RECEIVED' | 'CANCELLED';
  saleId; daysOpen }`.
- `RegisterView` ganha `openOrders: number` (para o aviso do fechamento).

- [ ] Testes (in-memory): os cinco do Review Focus; criar sem caixa aberto recusa; editar mantém o preço antigo dos itens que
  ficaram; cancelar a venda do pedido → ele volta em `open`; lista auditada antes de devolver (trilha que falha → nada sai).
  Mutação: receber pedido já recebido sem checar a venda ativa → falha.

### Task 4: Rotas e contratos

**Rotas** (controller novo `canteen-orders.controller.ts`): `POST /canteen/orders`, `PUT /canteen/orders/:id`,
`POST /canteen/orders/:id/cancel`, `POST /canteen/orders/:id/receive`, `GET /canteen/orders?congregationId=&view=`,
`GET /canteen/orders/open-count?congregationId=`. Contratos em `packages/contracts/src/canteen.ts`
(`canteenOrderSchema`...). `registerSchema` ganha `openOrders`.

- [ ] Teste HTTP: cria pedido para um cliente digitado, edita, recebe em dinheiro, aparece em "recebidos hoje", cancela a venda
  e o pedido volta a abrir; fiado para nome digitado é 422. (Roda no fim, com a integração.)

### Task 5: Web — Vender termina em "Escolher cliente"

**Files:** `pages/CantinaVenderPage.tsx`, `canteen/BuyerPicker.tsx` (novo), `canteen/api.ts`, `queries.ts`.

- A barra do carrinho troca "Cobrar" por **"Escolher cliente"**. A folha `BuyerPicker`: busca em `/canteen/buyers` (selo
  "Membro"/"Cliente", telefone); sem resultado, **"Usar o nome “…”"** com a opção **"Salvar como cliente da Cantina"** (ligada)
  e telefone opcional; no fim da folha, **"Sem nome, receber agora"** abre a folha de cobrar de hoje (venda rápida, sem pedido).
- Confirmar o cliente cria o pedido, limpa o carrinho e mostra o aviso "Pedido Nº 31 de Ana — R$ 13,00".
- Modo **"Adicionar ao Nº 31"** (`/cantina/vender?pedido=<id>`): a barra mostra "Adicionar ao Nº 31" e grava no pedido.

### Task 6: Web — Pedidos e Receber

**Files:** `pages/CantinaPedidosPage.tsx` (novo), `canteen/OrderSheet.tsx` (novo), `canteen/PayDialog` (extrair da página do
Vender para reaproveitar no Receber), `App.tsx` (`/cantina/pedidos`).

- Abas **Em aberto | Recebidos hoje**; topo "Em aberto (N) · Total R$ …"; faixa amarela "N de dias anteriores, o mais antigo de
  dd/mm" (com texto, não só cor); os antigos primeiro, com o selo "ABERTO DESDE dd/mm"; cada pedido: avatar do comprador, Nº,
  itens resumidos ("2× Coxinha, 1× Suco"), total.
- Tocar abre a folha do pedido: itens com +/−, "Adicionar itens" (vai ao Vender no modo do Nº), "Trocar cliente" (o
  `BuyerPicker`), **Receber** (a folha de cobrar, com "Fiado" desativado e o motivo quando o comprador não é membro; sem caixa
  aberto, explica e leva ao Caixa) e **Cancelar pedido** (confirmação).

### Task 7: Web — barra da Cantina e fechamento

**Files:** `shell/navigation.ts` (`bottomBarFor`), `shell/BottomBar.tsx`, `bottom-bar.spec.ts`, `canteen/CashPanel.tsx`.

- Barra de quem é só da Cantina: `[Cantina] [Pedidos (bolinha)] ( Vender ) [Fiado] [Mais]` (o Cardápio fica no "Mais"). A
  bolinha usa `open-count` (atualiza ao voltar para a tela e a cada 60 s) e tem nome acessível "Pedidos, 5 abertos".
- No fechamento do caixa: "3 pedidos continuam abertos e passam para amanhã." (não bloqueia).

- [ ] Teste de `bottomBarFor` atualizado (Pedidos no lugar do Cardápio). Mutação: trocar a ordem → falha.

### Task 8: e2e, ADR e fim da fatia

- [ ] e2e em `cantina.e2e.ts`: a Clara monta um pedido para "Lia Visitante" (cliente da fatia 2), vê a bolinha "1", abre
  Pedidos, adiciona um item, recebe em dinheiro, o pedido vai para "Recebidos hoje" e a venda aparece no Caixa; um pedido para
  um nome digitado não deixa escolher Fiado; a venda rápida "Sem nome, receber agora" continua funcionando (os passos atuais
  da C2 passam por ela).
- [ ] Desenho e ADR 0033 atualizados (o ajuste "recebido derivado da venda", fatia 3 feita); `DESIGN.md` se surgir peça nova.
- [ ] Verificação completa **uma vez**; prints no celular (Vender → cliente → pedido; Pedidos com a faixa; Receber); pedir o
  commit.
