# ADR 0034 — Padrões de tela no celular: cabeçalho compacto, filtros e ações em folha

- **Status:** aceita
- **Data:** 2026-11-25
- **Complementa:** a ADR 0032 (barra inferior, folha de baixo, movimento curto). Não muda a marca nem o computador.

## Contexto

O público é jovem e usa o sistema principalmente pelo celular. Uma auditoria automática em 375, 390 e 430 px de largura
(43 telas, com o Playwright, entrando como Administrador e como Cantina) mostrou:

- **Entrada:** a faixa do brasão ocupava mais da metade da altura; o formulário começava a 663 px e o botão "Entrar" ficava
  abaixo da dobra.
- **405 alvos de toque menores que 44 px**, quase todos do `smallButtonClass` (40 px) e de links soltos no texto (17 a 24 px).
- **Filtros em cima de tudo:** em Lançamentos, Agenda, Membros, Resumo financeiro e Trilha, cinco ou seis campos vinham antes do
  primeiro item da lista.
- **Botões demais por cartão:** a tela de Usuários tinha 256 botões e passava de 16.000 px de altura.
- **Sem cabeçalho de app:** cada tela tinha o seu "voltar" (link no topo, botão "Voltar" no fim, ou nada).
- **Faltava a base:** sem `viewport-fit=cover` o `env(safe-area-inset-*)` que já existia valia zero no iPhone; `100vh` em vez
  de `100dvh`; o piscar cinza do toque no Android; a barra de baixo fixa subindo junto com o teclado.

Nenhuma tela tinha rolagem horizontal, e o `prefers-reduced-motion` já era respeitado (ADR 0032).

## Decisão

Seguir os padrões dos apps nativos de celular, **só abaixo de `lg`** (64rem); o computador fica como estava.

1. **Entrada compacta.** No celular, uma faixa baixa com o brasão pequeno e o nome; a folha branca do formulário sobe por
   cima dela com cantos arredondados. O formulário inteiro aparece sem rolar até em 375×667. A faixa grande com o brasão e a
   frase continua no computador.
2. **Base de app.** `viewport-fit=cover` e `theme-color` (marinho) no `index.html`; `100dvh` (`min-h-dvh`) em vez de `100vh`;
   sem o realce de toque do navegador (o retorno é o `active:` de cada botão); botão pequeno de **44 px no celular** (40 px
   no computador); a **barra de baixo some enquanto o teclado está aberto** (`keyboardOpen`: campo de digitar em foco **e**
   a área visível do `visualViewport` encolheu mais que 150 px, para não sumir no computador nem com teclado físico).
3. **Cabeçalho compacto fixo** (`shell/TopBar.tsx`): 52 px abaixo da área do relógio/câmera. O **título da página aparece
   nele quando o título grande (`h1`) passa por baixo**, como no "título grande" dos apps nativos. O "voltar" de cada página
   (o `backLinkClass`) **se encaixa sozinho no canto esquerdo** do cabeçalho por CSS (`position: fixed`), virando um botão
   redondo só com a seta; o texto continua lá com letra zero e é o nome que o leitor de tela anuncia.
4. **Filtros em folha** (`ui/MobileSheets.tsx`, `FilterSheet`): no celular, a busca fica à vista e um botão
   "Filtros · n" (quantos estão ligados) abre os demais campos numa folha de baixo, com "Ver resultados". Quando os filtros são
   um formulário com o próprio "Filtrar" (Trilha), a folha fecha ao enviar.
5. **Ações em folha** (`ActionSheet`): quando um cartão tem botões demais (Usuários, Contas), no celular eles viram um botão
   "⋯ Ações" que abre as ações empilhadas, da largura toda, com 48 px. Tocar numa ação fecha a folha; a confirmação ou o
   formulário que ela abre aparece como no computador. Onde há até três ações numa linha (Lançamentos, Congregações), ficam à
   vista: a folha só acrescentaria um toque.
6. **Menu em lista no topo da tela** (`ActionMenu`, pedido do dono do projeto depois de testar): quando o topo de uma tela tem
   **dois ou mais botões** (Lançamentos: Nova entrada, Pedir saída, Pedir repasse; Membros; Agenda; EBD), no celular eles
   viram **um botão só** ao lado do título ("Novo lançamento", "Adicionar", "Opções", "Gerenciar"), que abre as opções
   **em lista**, uma por linha, com a seta "›". A tela fica mais limpa e com cara de sistema sério. Na Agenda, as visões
   (Semana, Mês, Ano) viram um seletor segmentado, Anterior e Próximo ficam só com as setas no celular e "Filtros" divide a
   linha com eles.
7. **Com uma janela aberta, o fundo não rola.** Com o menu "Mais" aberto, arrastar o dedo rolava a página de trás. Uma regra
   de CSS (`html:has(dialog:modal) { overflow: hidden }`, mais `overscroll-behavior: contain` no `dialog`) trava o fundo
   enquanto qualquer janela modal está aberta: folha, confirmação ou tutorial. Não precisou de JavaScript.

Os dois componentes da folha montam os **mesmos filhos** que o computador mostra (só um dos dois é montado, escolhido por
`matchMedia` com `useSyncExternalStore`): o estado continua na página e os `id` não se repetem.

## Alternativas consideradas

- **Esconder os filtros só com CSS** (`hidden lg:block` e uma cópia na folha): duplicaria campos e `id`, e o estado teria de
  ser sincronizado. Rejeitada.
- **`navigate(-1)` como "voltar" do cabeçalho:** depois de salvar um formulário, voltaria para o formulário. As páginas já
  sabem para onde voltar; o cabeçalho só passa a mostrar o "voltar" delas. Rejeitada.
- **Um componente `BackLink` com portal para o cabeçalho:** mais explícito, mas exigiria mexer nas 25 telas que usam o
  `backLinkClass` (incluindo as da Cantina, em mudança paralela). O CSS resolve sem tocar nelas.
- **Deslizar o cartão para os lados** (swipe) para mostrar as ações: padrão nativo, mas escondido (ninguém descobre) e exige
  tratar gestos à mão. Rejeitada por enquanto.
- **Manifest para "Adicionar à tela de início"** (abrir sem a barra do navegador): fica para depois; pede ícones próprios.

## Consequências

- Telas novas no celular: use o `backLinkClass` para o "voltar" (vai para o cabeçalho sozinho), `FilterSheet` para filtros
  acima de uma lista e `ActionSheet` quando um item tiver mais de três ações.
- Testes de ponta a ponta numa tela de celular precisam abrir "Filtros" ou "Ações de …" antes de usar o que está dentro; os
  de computador não mudam.
- shortcut: o título do cabeçalho é lido do primeiro `main h1` ao rolar; uma página sem `h1` fica com o cabeçalho vazio. Se
  isso aparecer, a página passa o título por contexto.
