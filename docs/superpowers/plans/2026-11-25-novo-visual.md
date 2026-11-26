# Novo visual (fatias 1 a 5) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** aplicar a personalidade da ADR 0032 à fundação (tokens e movimento), à casca do celular (barra inferior e
"Mais") e às telas Vender, Fiado e Início.

**Architecture:** tudo no `apps/web`. A regra de quais atalhos e qual ação central cada papel vê é **função pura** em
`shell/navigation.ts` (testada no Vitest). Animação é CSS no `index.css` (classes utilitárias `animate-*` do Tailwind 4 via
`@theme`) e a troca de tela usa o `viewTransition` do React Router (`<Link viewTransition>`), que chama a View Transitions API
do navegador. Nenhum componente novo de terceiros.

**Tech Stack:** React 19, React Router (prop `viewTransition`), Tailwind 4 (`@theme`), Vitest, Playwright + axe-core.

**Spec:** [`docs/adr/0032-visual-vivo-e-barra-inferior.md`](../../adr/0032-visual-vivo-e-barra-inferior.md),
[`DESIGN.md`](../../../DESIGN.md) e o protótipo aprovado
[`docs/prototipos/2026-11-25-novo-visual.html`](../../prototipos/2026-11-25-novo-visual.html) (referência visual: abrir no
navegador antes de cada tela).

**Fora deste plano (planos próprios depois):** fatia 6 (as demais telas) e fatia 7 (categoria e foto do produto no backend).
Enquanto a 7 não vem, a grade de vender **não tem abas** e a cor do quadrado sai do nome do produto.

## Global Constraints

- **Só começar depois que o tutorial (ADR 0030) e a importação (ADR 0031) estiverem commitados** (ambos mexem em
  `AppShell.tsx`, `App.tsx`, e2e). Conferir com `git status` e na pasta de notas das sessões.
- Nenhuma dependência nova. `minimumReleaseAge` e `allowBuilds` intocados (ADR 0008).
- `@media (prefers-reduced-motion: reduce)` zera toda animação e transição, inclusive `::view-transition-*`.
- Contraste WCAG AA; alvos de toque ≥ 44 px; nada rola de lado a 320 px; cor de estado sempre com texto.
- A ação acontece antes da animação: nenhum `await`, `setTimeout` ou `onAnimationEnd` no caminho de vender, receber ou navegar.
- Abaixo de `lg` (1024 px) barra inferior; a partir de `lg`, o menu lateral de hoje.
- Textos e comentários em português; identificadores em inglês.
- **Não commitar**: o usuário pede quando quiser. Cada tarefa termina com as verificações passando.
- Verificação de cada tarefa (raiz): `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. Tarefas que
  mexem em tela também `pnpm e2e` (só com as outras sessões paradas; ver a pasta de notas).
- Mutação manual em toda lógica nova (sabotar e ver o teste falhar; confirmar "mutação aplicada").

## Review Focus

- **Pessoa com "reduzir movimento" ligado:** vende, troca de tela e abre o "Mais" sem nenhuma animação, e tudo funciona.
  Teste: projeto e2e `cantina` com `reducedMotion: 'reduce'` faz uma venda (Task 4).
- **Celular de 320 px:** barra inferior com 5 lugares, grade e barra do carrinho sem rolagem lateral. Teste e2e mede
  `scrollWidth <= 320` em Vender e Fiado (Task 4 e 5).
- **Senha temporária ainda não trocada:** a barra mostra só "Mais", com Minha conta e Sair (sem atalhos). Teste unitário em
  `bottomBarFor` (Task 2).
- **Toques rápidos seguidos no mesmo produto:** cada toque soma 1, mesmo com a animação do anterior rodando. Teste e2e: 3
  cliques seguidos → "3 itens" (Task 4).
- **Papel sem ação principal (Secretário da EBD):** sem botão central, 4 atalhos, nada quebrado. Teste unitário (Task 2).

---

### Task 1: Tokens, movimento e estilos compartilhados

**Files:**
- Modify: `apps/web/src/index.css`
- Modify: `apps/web/src/ui/styles.ts`
- Modify: `apps/web/src/ui/Icon.tsx` (ícones `tag`, `receipt`, `dollar`, `minus`, `wallet`)
- Create: `apps/web/src/ui/tint.ts`, `apps/web/src/ui/tint.spec.ts`

**Interfaces:**
- Produces: tokens `--color-{peach,mint,sky,rose,lemon,lilac}-{tint,ink}` (valores do `DESIGN.md`), `--color-canvas: #f3f5fa`,
  `--color-track: #eceff5`, `--color-on-brand-muted: #a3b1c6`; classes `animate-pop`, `animate-bump`, `animate-rise`,
  `animate-up`, `animate-drop`, `animate-fade`, `animate-fly`, `animate-badge` (keyframes e curvas do `DESIGN.md`, seção Motion);
  `animate-rise` lê o atraso de `--i` (`calc(min(var(--i,0),8) * 35ms)`).
- Produces: `type Tint = 'peach' | 'mint' | 'sky' | 'rose' | 'lemon' | 'lilac'`; `TINTS: readonly Tint[]`;
  `tintFor(seed: string): Tint`; `tintClass(t: Tint): string` → `"bg-${t}-tint text-${t}-ink"` (escrito por extenso num
  mapa, para o Tailwind achar as classes).
- Produces em `styles.ts`: botões com `h-12 lg:h-11 rounded-[14px] font-bold`; `primaryButtonClass` igual (marinho);
  novo `saleButtonClass` (dourado, texto marinho); `cardClass = 'rounded-[18px] bg-surface p-5'` (sem borda);
  `fieldClass` com `h-12 lg:h-11 rounded-[14px]` e foco `focus-visible:outline-gold`.

- [ ] **Step 1: Teste de `tintFor`** em `tint.spec.ts`: mesmo nome → mesmo par (`tintFor('Ana Souza') === tintFor('Ana Souza')`);
  ignora caixa e espaços das pontas (`tintFor(' ana souza ') === tintFor('Ana Souza')`); 60 nomes de exemplo cobrem os 6 pares;
  todo retorno está em `TINTS`.
- [ ] **Step 2:** `pnpm --filter web test tint` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar `tint.ts` (hash `h = h*31 + charCode` sem sinal, módulo 6, sobre o nome normalizado).
- [ ] **Step 4:** teste passa; mutação: trocar `% TINTS.length` por `% 1` → o teste de cobertura falha.
- [ ] **Step 5:** tokens, keyframes, bloco de movimento reduzido e regras de View Transitions no `index.css`:
  `::view-transition-old(root)` sai em 160 ms, `::view-transition-new(root)` entra deslizando 28 px da direita em 240 ms;
  `@media (prefers-reduced-motion: reduce) { *, *::before, *::after, ::view-transition-group(*), ::view-transition-old(*),
  ::view-transition-new(*) { animation: none !important; transition: none !important; } }`. Foco global vira `outline-gold`
  com 3 px (ver contraste no fundo claro: o dourado sobre `#f3f5fa` dá ~2,1:1 — **abaixo dos 3:1 de WCAG 1.4.11**; usar
  `outline-gold-ink` fora do marinho e `outline-gold` só dentro dele, como hoje).
- [ ] **Step 6:** `styles.ts` e ícones. Verificação completa (inclui `pnpm e2e`: o axe pega contraste nas telas antigas com os
  tokens novos).

### Task 2: Regra da barra inferior (`bottomBarFor`)

**Files:**
- Modify: `apps/web/src/shell/navigation.ts`, `apps/web/src/shell/navigation.spec.ts`

**Interfaces:**
- Consumes: `navigationFor(user, headquartersId)`, `isCanteenOnly(user)`, `hasPermissionAnywhere`.
- Produces:

```ts
export type CenterAction =
  | { kind: 'link'; label: string; icon: IconName; to: string }
  | { kind: 'sheet'; label: string; icon: IconName; options: NavItem[] };
export interface BottomBar { shortcuts: NavItem[]; center: CenterAction | null }
export function bottomBarFor(user: CurrentUser, headquartersId: string | null): BottomBar;
```

Regras (ADR 0032, item 3):
- `user.mustChangePassword` → `{ shortcuts: [], center: null }`.
- Só da Cantina → atalhos `/cantina` (Cantina, `cup`), `/cantina/fiado` (Fiado, `user`), `/cantina/cardapio` (Cardápio,
  `tag`); centro `{kind:'link', label:'Vender', icon:'dollar', to:'/cantina/caixa'}` se tiver `canteen:sell`.
- Senão, centro `{kind:'sheet', label:'Lançar', icon:'plus', options:[Entrada → /financeiro/lancamentos/entrada, Saída →
  /financeiro/lancamentos/saida]}` se tiver `finance:write` em alguma congregação; senão `null`.
- Atalhos: os itens de `navigationFor` na ordem de prioridade `['/', '/membros', '/agenda', '/financeiro',
  '/financeiro/lancamentos', '/ebd', '/ebd/caixa', '/cantina', '/cantina/caixas', '/congregacoes']`, os 3 primeiros com
  centro, os 4 primeiros sem.

- [ ] **Step 1: Testes** (reaproveitar as fábricas de usuário do `navigation.spec.ts`):
  `só Cantina com canteen:sell → Vender e [Cantina, Fiado, Cardápio]`;
  `Administrador → Lançar (Entrada, Saída) e [Início, Membros, Agenda]`;
  `Tesoureiro → Lançar e [Início, Resumo financeiro, Lançamentos]`;
  `Secretário da EBD → sem centro e até 4 atalhos, começando por Início`;
  `sem papel → sem centro, [Início]`;
  `senha temporária → nada`.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** passa; mutação: trocar `3` por `4` no corte com centro →
  falha o do Administrador.

### Task 3: Casca do celular — barra inferior, "Mais", folha de baixo

**Files:**
- Create: `apps/web/src/ui/BottomSheet.tsx`, `apps/web/src/shell/BottomBar.tsx`
- Modify: `apps/web/src/shell/AppShell.tsx` (sai o cabeçalho marinho do celular e o menu que abria por cima)
- Modify: `apps/web/src/tutorial/steps.ts` (o passo que fala de "Abrir o menu" passa a falar do botão "Mais", embaixo)
- Modify: `apps/web/e2e/support.ts`, `cantina.e2e.ts`, `conta-foto.e2e.ts`, `financeiro.e2e.ts`, `tutorial.e2e.ts`
  (`'Abrir o menu'` → `'Mais'`)

**Interfaces:**
- Consumes: `bottomBarFor` (Task 2), `Navigation` e `Who` (já no `AppShell`), animações da Task 1.
- Produces: `BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode })` —
  `<dialog>` aberto com `showModal()` (foco preso e Esc nativos), preso embaixo (`mt-auto mb-0 w-full max-w-none`), topo de
  26 px, alça, título e botão "Fechar" de 44 px; fecha no fundo (`::backdrop` clicado) e devolve o foco; animação `animate-up`.
  Usado também pelas Tasks 4 e 5.
- Produces: `BottomBar({ user, headquartersId })` — `<nav aria-label="Atalhos">` fixa embaixo, `lg:hidden`, 76 px +
  `env(safe-area-inset-bottom)`; atalhos são `<Link viewTransition>` com `aria-current="page"` pelo `activeItem`; o centro é
  `<Link>` ou botão que abre `BottomSheet` com as opções; "Mais" é sempre um botão de nome acessível **"Mais"**, que abre
  `BottomSheet` "Tudo" com `ChurchMark`, `<Navigation>` (o mesmo `nav "Principal"` de hoje, agora em grade de 3 com ícones em
  `tintClass`) e `<Who>`.
- O `<main>` ganha `pb-32 lg:pb-8`. O menu lateral (`lg`) não muda, só os links ganham `viewTransition`.

- [ ] **Step 1:** atualizar os e2e para "Mais" e rodar `pnpm e2e` → FAIL (não existe botão "Mais").
- [ ] **Step 2:** `BottomSheet`, `BottomBar`, `AppShell`, `steps.ts`.
- [ ] **Step 3:** `pnpm e2e` passa (o `menu(page)` continua achando `nav "Principal"`, agora dentro do "Mais").
- [ ] **Step 4:** e2e novo em `cantina.e2e.ts`: no celular, a barra tem "Vender" e "Mais"; tocar "Vender" leva a
  `/cantina/caixa`; o link ativo tem `aria-current="page"`. Mutação: tirar o `aria-current` → falha.
- [ ] **Step 5:** verificação completa e print a 375 e a 320 px (Cantina e Administrador).

### Task 4: Vender (grade, carrinho, cobrar, aviso)

**Files:**
- Modify: `apps/web/src/pages/CantinaCaixaPage.tsx` (`ProductGrid`, barra do carrinho, `PayDialog` vira `BottomSheet`, `done`
  vira `Toast`)
- Modify: `apps/web/src/canteen/logic.ts`, `logic.spec.ts`
- Create: `apps/web/src/ui/Toast.tsx`

**Interfaces:**
- Consumes: `tintFor`/`tintClass`, `BottomSheet`, `saleButtonClass`, animações.
- Produces: `filterProducts(products: ProductView[], query: string): ProductView[]` (nome contém a busca, sem caixa e sem
  acento: `normalize('NFD')`), `productInitials(name: string): string` (duas iniciais das palavras com mais de 2 letras; uma
  palavra só → 2 primeiras letras; "Cachorro-quente" → "CQ").
- Produces: `Toast({ title, detail, onDone }: { title: string; detail?: string; onDone: () => void })` — marinho, desce do
  topo (`animate-drop`), check que se desenha, `role="status"`, chama `onDone` depois de 2,6 s.

Tela (seguir o protótipo): cabeçalho grudado com título "Vender", busca em pílula ("Buscar produto"), grade
`grid-cols-[repeat(auto-fill,minmax(88px,1fr))]`; cartão com quadrado `tintClass(tintFor(nome))` e iniciais, preço 16 px 800,
nome 13 px; toque soma 1 e re-dispara `animate-pop` (trocar a `key` do quadrado pela quantidade); contador marinho/dourado e
botão "−" de 44 px ("Tirar um <nome>"). Barra do carrinho acima da barra inferior (`bottom-[calc(76px+env(safe-area-inset-bottom)+8px)]`
no celular, `bottom-0` com `lg:left-[264px]` no computador), total com `key={total}` e `animate-bump`. `PayDialog` mantém toda a
regra de hoje; só muda a casca (`BottomSheet`) e os botões de forma de pagamento (segmento de 4, 52 px).

- [ ] **Step 1: Testes** de `filterProducts` ("coxi" acha "Coxinha"; "pao" acha "Pão de queijo"; "" devolve todos) e de
  `productInitials` ("Pastel de carne" → "PC", "Coxinha" → "CO", "Cachorro-quente" → "CQ").
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** passa; mutação: tirar o `normalize` → "pao" falha.
- [ ] **Step 5:** tela, `Toast`, sheet. Ajustar os textos procurados em `cantina.e2e.ts` se mudarem ("Toque para pôr no
  carrinho" sai; o `aria-label` "Produtos à venda" fica).
- [ ] **Step 6: e2e novos** em `cantina.e2e.ts`: 3 cliques rápidos no mesmo produto → "3 itens"; buscar "xyz" mostra "Nenhum
  produto com "xyz""; a 320 px `document.documentElement.scrollWidth <= 320`; um caso com `test.use({ reducedMotion: 'reduce' })`
  faz uma venda em dinheiro e vê o aviso "Venda registrada".
- [ ] **Step 7:** verificação completa; prints a 375 px (vazio, com itens, cobrando, aviso).

### Task 5: Fiado e Início

**Files:**
- Modify: `apps/web/src/pages/CantinaFiadoPage.tsx`, `apps/web/src/pages/InicioPage.tsx`
- Modify: `apps/web/src/canteen/logic.ts`, `logic.spec.ts`
- Modify: `apps/web/src/ui/Notice.tsx` (`Badge` ganha o formato de selo: 8 px, 12 px 800, maiúsculas, tons em par)

**Interfaces:**
- Consumes: `tintFor`/`tintClass`, `BottomSheet` (o `ReceiveDialog` vira folha), `Toast`, `animate-rise`.
- Produces: `debtBadge(owedCents: number, paidCents: number, overdue: boolean): { tone: 'alert' | 'wait' | 'peach'; text:
  string }` — vencido → `alert`, "Mais de 30 dias · fiado bloqueado"; pagou parte → `wait`, "Pagou R$ X · falta R$ Y"; senão
  `peach`, "Deve R$ Y" (dinheiro com `formatMoney`).

Fiado: resumo do topo ("Em aberto (N)" + "Total: R$ …"), linhas com avatar `tintFor(nome)` 48 px, nome 16 px 800, valor à
direita, selo abaixo, entrada em cascata (`style={{'--i': index}}`). Início: faixa marinha com `ChurchMark` e saudação (já
existe; só o estilo), cartões de número sobre a faixa (`-mt-10`, sombra leve, ícone em `tintClass`), números que contam
(`useCountUp(target: number): number` em `apps/web/src/ui/useCountUp.ts`, 600 ms, devolve o alvo direto com movimento
reduzido).

- [ ] **Step 1: Testes** de `debtBadge` (os três casos, com os textos exatos acima).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** passa; mutação: inverter a ordem vencido/pagou parte → falha.
- [ ] **Step 5:** telas. Ajustar `cantina.e2e.ts` e `inicio.e2e.ts` se os textos procurados mudarem.
- [ ] **Step 6:** e2e: Fiado a 320 px sem rolagem lateral.
- [ ] **Step 7:** verificação completa, `pnpm e2e` inteiro, e o roteiro de demonstração (`pnpm demo:ver`) nas telas novas, com
  prints no celular para o usuário (memória: testar com dados e relatar passo a passo).
