# ADR 0032 — Visual vivo, celular primeiro e barra inferior

- **Status:** aceita
- **Data:** 2026-11-25
- **Substitui em parte:** a personalidade "mesa de secretaria" do `DESIGN.md` (ADR 0021, seção de padrões visuais) e o item 3
  da ADR 0023 ("efeitos que atrapalhem a leitura"). A marca da ADR 0023 (marinho, dourado, Inter, Cinzel) **continua**.

## Contexto

Em homologação, o dono do projeto achou o visual "muito pobre". Quem mais usa o sistema no celular é gente **jovem**, e a
equipe da Cantina **vende pelo celular**. A igreja usa hoje o Nex, um PDV de cantina, e o dono pediu uma interface **parecida,
sem copiar**: aproveitar os padrões que funcionam nele (barra inferior com um botão "Vender" grande no centro, grade de
produtos com foto, abas de categoria, busca em pílula, lista com avatar colorido e selos como "PAGOU R$ 10,00 FALTOU R$ 2,00",
resumo forte no topo) e ir além dele, que é estático.

O `DESIGN.md` dizia o contrário: "plano por padrão, nenhuma sombra", "quase monocromático", "sem movimento". Mudar isso é
mudar a personalidade do produto, por isso vira ADR.

A direção foi escolhida com o dono do projeto e validada num **protótipo navegável** (guardado em
[`docs/prototipos/2026-11-25-novo-visual.html`](../prototipos/2026-11-25-novo-visual.html); abra no navegador), aprovado em
2026-11-25.

## Decisão

### 1. Cor: a marca continua, a alegria entra pelas cores de apoio (escolha do dono)

- **Marca (inalterada):** marinho do escudo nos botões principais, no cabeçalho do início e no item ativo; dourado no botão
  central, no traço da aba ativa, no contorno de foco e nos destaques sobre o marinho.
- **Fundo continua claro** (lê-se no sol, na porta da cantina), agora um pouco puxado para o azul (`#f3f5fa`).
- **Seis pares de apoio** (tinta clara + texto escuro da mesma família): pêssego, menta, céu, rosa, limão e lilás. Servem para
  **avatares** (a cor sai do nome, sempre a mesma para a mesma pessoa), **categorias** do cardápio, **ícones** dos atalhos e
  **selos**. Cada par passa de 4,5:1 (WCAG AA) porque o texto nunca é branco sobre a cor: é o tom escuro da própria família.
- **Cor de estado continua acompanhada de texto** (regra que não muda): o selo diz "DEVE R$ 18,00", "MAIS DE 30 DIAS · FIADO
  BLOQUEADO"; a cor só reforça.

**Alternativas descartadas:** um acento vibrante (azul ou coral, como o do Nex) no lugar do marinho, mais "app de mercado",
mas a cara da igreja some; e **escuro primeiro** (fundo marinho em tudo), moderno, mas pior de ler no sol e mais difícil de
manter o contraste dos selos.

### 2. Densidade e letra: grande no celular

- No celular: texto de lista em **16 px negrito**, linhas de **64 px ou mais**, alvos de toque de **44 px no mínimo** (48 nos
  principais). No computador, a densidade atual, um pouco mais compacta.
- **Inter** continua, agora com **700 e 800** em números e títulos ("R$ 1.051,00" grande). **Cinzel** continua só no nome
  da igreja. Nenhuma fonte nova.

### 3. Navegação: barra inferior para todos no celular (escolha do dono)

Abaixo de 1024 px (`lg`, o mesmo ponto em que o menu lateral já aparece), o menu do topo (botão que abre o menu por cima) dá lugar a uma **barra inferior fixa**:

- **Botão central redondo** (dourado, 64 px) com a **ação principal do papel**: "Vender" para quem tem `canteen:sell`,
  "Lançar" para quem tem `finance:write`. Se a pessoa tiver as duas, vale a da Cantina só se ela for só da Cantina; senão,
  "Lançar". Quem não tem ação principal fica **sem botão central**.
- **Atalhos:** 3 com botão central (2 à esquerda, 1 à direita), 4 sem ele, tirados de uma lista de prioridade filtrada pelo
  que o papel enxerga (`navigationFor`). Quem é só da Cantina tem atalhos próprios: Cantina (o painel), Fiado e Cardápio; o caixa do dia já está na tela de vender
  (`/cantina/caixa`). O "Lançar" abre uma folha com Entrada e Saída.
- **"Mais"** fica sempre no último lugar e abre uma **folha de baixo** com todas as telas do papel em grade, mais Minha conta e
  Sair.
- No **computador** nada muda de lugar: o menu lateral continua.

**Alternativa descartada:** barra inferior só para a Cantina, mais barata, mas o sistema ficaria com duas navegações
diferentes no celular.

### 4. Movimento: curto, nunca no caminho

Animações são **microinterações**, feitas em **CSS** (`@keyframes` e `transition`) e na **View Transitions API** do navegador:

| Onde | O que | Duração |
|------|-------|---------|
| Toque num produto | o quadrado afunda e volta; sobe um "+1"; o total salta | ≤ 320 ms |
| Abas | o traço dourado desliza até a aba | 250 ms |
| Troca de tela | desliza um pouco para o lado (View Transitions) | 160 a 240 ms |
| Folha de baixo | sobe de baixo; o fundo escurece | 280 ms |
| Venda concluída / pagamento | aviso desce com um check que se desenha | 350 ms |
| Listas | linhas entram em cascata (no máximo 8 atrasos) | 350 ms |
| Números do início | contam até o valor | 600 ms |
| Carregando | esqueleto com brilho, só enquanto espera a API | enquanto durar |

Regras:

- **A ação acontece primeiro; a animação só acompanha.** A venda grava, o carrinho limpa e o caixa fica livre na hora; nada
  espera uma animação terminar, e nada fica bloqueado durante uma.
- **`prefers-reduced-motion: reduce` desliga tudo** (um bloco só no `index.css`), e a troca de tela vira instantânea. O
  resultado é igual, só sem movimento.
- Navegador sem View Transitions troca a tela sem efeito (melhoria progressiva).

**Alternativa descartada:** uma biblioteca de animação (Motion/Framer Motion): ajuda em gestos complexos (arrastar para
fechar), mas pesa ~40 kB e exigiria justificativa na ADR 0008 para efeitos que o CSS já faz. Também descartado um kit de
componentes (shadcn/Radix): traria a cara do kit e mexeria em tudo de uma vez. **Nenhuma dependência nova.**

### 5. Profundidade

Sai a regra "nenhuma sombra". Entram **sombras leves** em três lugares: o que flutua (folha de baixo, aviso, barra do
carrinho, botão central), os cartões de número do início e o cartão de produto (uma sombra de 1 a 2 px). Cartões de lista
viram **blocos brancos de canto 18 px sobre o fundo**, sem borda. Cantos: 18 px em blocos, 14 px em botões, pílula em busca e
selos de forma.

### 6. Foto e categoria do produto: uma fatia de backend à parte

A grade da Cantina mostra **foto** e **abas de categoria**, mas o produto do cardápio hoje só tem nome, preço e ativo (ADR
0027). Entram numa fatia própria, com migration, e a foto reaproveita a porta `FileStorage` da ADR 0029. Até lá, e para
produto sem foto, o quadrado mostra **as iniciais na cor da categoria** (no lugar do ícone de câmera do Nex) e a grade não tem
abas.

## Consequências

- O `DESIGN.md` foi **reescrito** com a nova personalidade, os tokens e as regras acima.
- A aplicação é **tela por tela**, em fatias pequenas, cada uma com `format:check`, `lint`, `typecheck`, `test`, `build` e
  `pnpm e2e` (inclui o axe-core em todas as telas):
  1. tokens novos e o bloco de movimento no `index.css`;
  2. a casca: barra inferior, "Mais" e troca de tela (`apps/web/src/shell/`);
  3. Cantina: Vender (grade, carrinho, cobrar);
  4. Cantina: Fiado e Caixa;
  5. Início;
  6. as demais telas, no ritmo das fatias;
  7. backend: categoria e foto do produto.
- Os e2e que abrem o menu do celular pelo botão do topo vão precisar do botão "Mais"; os que procuram textos da tela da
  Cantina podem precisar de ajuste.
- A regra "nada pede rolagem lateral a 320 px" continua; a grade cai de 3 para 2 colunas abaixo de ~300 px úteis.
