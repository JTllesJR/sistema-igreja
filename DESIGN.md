---
name: Sistema de Igreja
description: Interface viva e acolhedora, celular primeiro, com a marca do brasão, para a secretaria, a tesouraria e a equipe da Cantina.
colors:
  brand: '#0e1a33'
  brand-soft: '#1b2b4f'
  brand-line: '#2a3b60'
  on-brand: '#e2e8f0'
  on-brand-muted: '#a3b1c6'
  gold: '#d4af37'
  gold-ink: '#8a6516'
  gold-tint: '#faf3dc'
  ink: '#0f172a'
  soft-ink: '#475569'
  muted-ink: '#64748b'
  canvas: '#f3f5fa'
  surface: '#ffffff'
  track: '#eceff5'
  hairline: '#e2e8f0'
  control: '#94a3b8'
  peach-tint: '#ffe8d6'
  peach-ink: '#9a3412'
  mint-tint: '#d9f7e6'
  mint-ink: '#166534'
  sky-tint: '#dcefff'
  sky-ink: '#075985'
  rose-tint: '#ffe1e7'
  rose-ink: '#9f1239'
  lemon-tint: '#fdf3c4'
  lemon-ink: '#854d0e'
  lilac-tint: '#ece8ff'
  lilac-ink: '#5b21b6'
  done-tint: '#d1fae5'
  done-ink: '#065f46'
  wait-tint: '#fef3c7'
  wait-ink: '#92400e'
  alert-tint: '#fee2e2'
  alert-ink: '#991b1b'
  info-tint: '#e0f2fe'
  info-ink: '#075985'
typography:
  display:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.625rem'
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: '-0.02em'
  title:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.125rem'
    fontWeight: 800
    lineHeight: 1.4
  row:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1rem'
    fontWeight: 800
    lineHeight: 1.35
  body:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.9375rem'
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.75rem'
    fontWeight: 800
    lineHeight: 1.3
    letterSpacing: '0.02em'
  figure:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.5rem'
    fontWeight: 800
    lineHeight: 1.2
  church:
    fontFamily: "'Cinzel Variable', Georgia, serif"
    fontSize: '0.9375rem'
    fontWeight: 700
    lineHeight: 1.3
rounded:
  sm: '8px'
  md: '14px'
  lg: '18px'
  sheet: '26px'
  full: '9999px'
spacing:
  xs: '8px'
  sm: '12px'
  md: '16px'
  lg: '20px'
  xl: '24px'
motion:
  ease-out: 'cubic-bezier(.2,.8,.2,1)'
  spring: 'cubic-bezier(.34,1.56,.64,1)'
  fast: '160ms'
  base: '250ms'
  slow: '350ms'
components:
  block:
    backgroundColor: '{colors.surface}'
    rounded: '{rounded.lg}'
    padding: '12px'
  selo:
    typography: '{typography.label}'
    rounded: '{rounded.sm}'
    padding: '4px 10px'
  avatar:
    size: '48px'
    rounded: '{rounded.full}'
  bottom-nav:
    backgroundColor: '{colors.surface}'
    height: '76px'
  center-action:
    backgroundColor: '{colors.gold}'
    textColor: '{colors.brand}'
    size: '64px'
    rounded: '{rounded.full}'
  button-primary:
    backgroundColor: '{colors.brand}'
    textColor: '{colors.on-brand}'
    rounded: '{rounded.md}'
    height: '48px'
  search-pill:
    backgroundColor: '{colors.track}'
    rounded: '{rounded.full}'
    height: '48px'
---

# Design System: Sistema de Igreja

## Overview

**Creative North Star: "O pátio da igreja no domingo"**

Gente circulando, conversa, a cantina aberta: um lugar vivo e acolhedor, onde se sabe quem é quem. O sistema é usado
sobretudo no **celular**, por um público **jovem**, e a equipe da Cantina **vende por ele**. Por isso a interface é colorida,
de letra grande, com respostas visuais curtas a cada toque ([ADR 0032](docs/adr/0032-visual-vivo-e-barra-inferior.md)).

A **marca** continua a do brasão ([ADR 0023](docs/adr/0023-identidade-visual-e-nome-do-usuario.md)): o **marinho** do escudo
nos botões principais, na faixa do início e no item ativo, e o **dourado** da moldura no botão central, nos destaques e no foco.
A alegria entra pelas **cores de apoio** (pêssego, menta, céu, rosa, limão, lilás), em avatares, categorias, ícones e selos.
O fundo continua **claro**, porque a tela é lida no sol, na porta da cantina.

O **movimento** é parte da personalidade, mas é pequeno e nunca atrapalha: a ação acontece na hora e a animação só
acompanha. Quem pediu ao celular para reduzir o movimento vê tudo parado, e funcionando igual.

O visual **evita** a cara de painel de startup (gradientes, brilhos, neon) e **não usa símbolos religiosos como decoração**. O
brasão é a marca e aparece só como assinatura, ao lado do nome da igreja.

O protótipo aprovado está em [`docs/prototipos/2026-11-25-novo-visual.html`](docs/prototipos/2026-11-25-novo-visual.html):
quando houver dúvida de como algo deve parecer ou se mexer, ele é a referência.

**Key Characteristics:**

- Celular primeiro: barra inferior com botão central, letra grande, alvos de 44 px ou mais.
- Fundo claro com blocos brancos de canto arredondado; cor de marca marinha e dourada; seis cores de apoio vivas.
- Avatar colorido por inicial, selos coloridos que dizem o estado em palavras, resumo forte no topo das listas.
- Microanimações curtas em CSS e View Transitions; `prefers-reduced-motion` desliga todas.
- Cor nunca sozinha: todo estado tem texto.

## Colors

### Marca

- **Marinho do Escudo** (#0e1a33, `brand`): botão principal, faixa do início, item ativo, barra do carrinho. Variações
  `brand-soft` (#1b2b4f) e `brand-line` (#2a3b60, divisórias sobre o marinho).
- **Texto sobre o marinho** (#e2e8f0, `on-brand`, ~14:1) e apoio (#a3b1c6, `on-brand-muted`, ~8:1).
- **Dourado da Moldura** (#d4af37, `gold`): o botão central (com ícone e texto em marinho, ~8:1), o traço da aba ativa, o
  botão "Cobrar", o contorno de foco e o nome da igreja sobre o marinho. **Nunca texto branco sobre o dourado.**
- **Dourado Escuro** (#8a6516, `gold-ink`, ~5:1): dourado como texto sobre fundo claro. Tinta clara `gold-tint` (#faf3dc)
  atrás do ícone ativo da barra inferior e dos botões secundários de marca.

### Cores de apoio

Seis pares, sempre usados **juntos** (o fundo é a tinta clara e o texto ou ícone, o tom escuro da mesma família), o que garante
o contraste AA:

| Par     | Tinta   | Texto   | Uso típico                        |
| ------- | ------- | ------- | --------------------------------- |
| Pêssego | #ffe8d6 | #9a3412 | Lanches; selo "Deve"              |
| Menta   | #d9f7e6 | #166534 | Almoço; "Em dia", dinheiro, troco |
| Céu     | #dcefff | #075985 | Bebidas; PIX                      |
| Rosa    | #ffe1e7 | #9f1239 | Doces; aniversários               |
| Limão   | #fdf3c4 | #854d0e | Petiscos; "Pagou parte"           |
| Lilás   | #ece8ff | #5b21b6 | Cartão; agenda                    |

O **avatar** tira o par do nome da pessoa (um hash simples), para a mesma pessoa ter sempre a mesma cor. A **categoria** do
cardápio tem o seu par fixo.

### Estado

Inalterados: concluído (`done`), aguardando (`wait`), alerta (`alert`), informação (`info`), cada um em tinta, texto e filete.
Alerta forte (fiado bloqueado, erro) usa `alert-tint` com `alert-ink`.

### Neutros

- **Tinta Profunda** (#0f172a, `ink`): texto principal. **Tinta Suave** (#475569, `soft-ink`): texto de apoio, também sobre
  `track`. **Tinta Apagada** (#64748b, `muted`): só sobre branco ou `canvas` (sobre `track` não chega a 4,5:1).
- **Fundo** (#f3f5fa, `canvas`), **Branco** (#ffffff, `surface`), **Trilho** (#eceff5, `track`: busca, botões secundários,
  segmentos), **Filete** (#e2e8f0, `hairline`), **Borda de campo** (#94a3b8, `control`).

### Named Rules

**The Never-Color-Alone Rule.** Todo estado colorido vem com texto ("DEVE R$ 18,00", "FIADO BLOQUEADO", "Em dia"). Quem não
distingue cores, ou está no sol com o celular, entende do mesmo jeito.

**The Pair Rule.** Cor de apoio só aparece como par (tinta + texto da mesma família). Nada de texto branco sobre cor de apoio
nem de cor de apoio como texto sobre branco.

**The Brand-Stays-Navy Rule.** A ação principal é marinha ou dourada. Cores de apoio decoram e classificam; não viram botão.

## Typography

**Texto:** Inter (`font-sans`), guardada no projeto (Fontsource), pesos 400, 500, 600, 700 e 800.
**Nome da igreja:** Cinzel (`font-display`), só no nome da igreja.
**Mono:** `ui-monospace`, só para identificadores técnicos.

A hierarquia vem do **peso** e do tamanho: títulos e valores em 800, com espaçamento levemente fechado (-0,02em). Números
sempre com `tabular-nums`.

### Hierarchy

- **Display** (800, 26px): título da tela ("Vender", "Fiado"), resumo do topo ("Em aberto (7)").
- **Title** (800, 18px): título de seção ("Vendas de hoje").
- **Row** (800, 16px): nome na linha de lista, preço no cartão de produto.
- **Body** (400–600, 15px): texto corrido, apoio das linhas (13–14px em `soft-ink`).
- **Label** (800, 12px, maiúsculas): selos.
- **Figure** (800, 20–24px): totais e números do início; o total da barra do carrinho em 22px.

## Layout

**Celular primeiro.** Abaixo de 1024px (`lg`), a tela é uma coluna com 12–16px de margem lateral, um **cabeçalho grudado no topo**
(título, busca em pílula, abas) com fundo levemente translúcido, e a **barra inferior** fixa. O conteúdo reserva espaço no fim
para não ficar atrás dela (e da barra do carrinho, na tela de vender).

**Computador** (1024px ou mais): o menu lateral marinho continua e a barra inferior some; o conteúdo fica numa coluna de até
1024px, com as mesmas peças.

O ritmo usa múltiplos de 4. Blocos têm 12px de respiro interno e 8px entre si nas listas.

**Nada pede rolagem lateral a 320px.** A grade de produtos usa `repeat(auto-fill, minmax(88px, 1fr))`: 3 colunas num celular
comum, 2 nos menores. Abas roláveis rolam dentro de si, nunca a página.

## Elevation & Depth

Blocos brancos sobre o fundo azulado já separam o conteúdo; a sombra entra **só onde há motivo**:

- **O que flutua:** folha de baixo, aviso, barra do carrinho, botão central (sombra média, puxada para o marinho).
- **Cartões de número do início:** sombra suave, porque sobem sobre a faixa marinha.
- **Cartão de produto:** sombra de 1–2px, para parecer tocável.

Linhas de lista, campos e botões não têm sombra.

## Shapes

- **18px** (`rounded-lg` do sistema): blocos de lista, cartões, cartão de produto (o quadrado da foto, 13px dentro dele).
- **14px:** botões e opções de pagamento.
- **26px:** topo da folha de baixo.
- **Pílula:** busca, segmentos, botões de valor rápido, contador de quantidade.
- **Círculo:** avatar (48px), botão central (64px), botões de ícone (44px).
- **8px:** selos (retângulo arredondado, como etiqueta).

## Motion

Curta, nunca no caminho. Feita em CSS (`@keyframes`, `transition`) e na View Transitions API. **Nenhuma biblioteca.**

| Onde                          | O que                                                              | Duração e curva             |
| ----------------------------- | ------------------------------------------------------------------ | --------------------------- |
| Toque em produto              | afunda (0,92) e volta; "+1" sobe e some; contador aparece com mola | ≤ 320ms, `spring`           |
| Total do carrinho             | salta (1,14) quando muda                                           | 300ms, `spring`             |
| Abas                          | traço dourado desliza até a aba                                    | 250ms, `ease-out`           |
| Item da barra inferior        | pílula dourada clara se abre atrás do ícone ativo                  | 250ms, `ease-out`           |
| Troca de tela                 | sai esmaecendo, entra deslizando 28px da direita                   | 160ms / 240ms               |
| Folha de baixo                | sobe de baixo; fundo escurece                                      | 280ms, `ease-out`           |
| Aviso de sucesso              | desce do topo com mola; o check se desenha                         | 350ms                       |
| Listas                        | linhas entram subindo 10px, em cascata de 35ms (no máximo 8)       | 350ms                       |
| Linha que sai (fiado quitado) | desliza para a direita e some                                      | 300ms                       |
| Números do início             | contam de 0 até o valor                                            | 600ms                       |
| Carregando                    | esqueleto com brilho                                               | enquanto a API não responde |

### Named Rules

**The Action-First Rule.** A ação acontece antes da animação: a venda grava, o carrinho limpa e a tela fica livre na hora.
Nenhum botão espera uma animação terminar, e nenhuma animação bloqueia um toque.

**The Reduced-Motion Rule.** `@media (prefers-reduced-motion: reduce)` zera animações e transições num bloco só do
`index.css`; a troca de tela não chama a View Transitions. O "+1" não é criado. O estado final aparece direto.

**The Progressive Rule.** Navegador sem View Transitions troca a tela sem efeito. Nada depende da animação para funcionar.

## Components

### Barra inferior (celular)

Branca, 76px, com filete no topo. Até cinco lugares: atalhos (ícone 24px e rótulo 11px; o ativo em marinho 800 com uma
pílula `gold-tint` atrás do ícone), o **botão central** e o **"Mais"** sempre por último.

- **Botão central:** círculo dourado de 64px, saltado 26px acima da barra, com anel branco; ícone e rótulo em marinho. É a
  ação principal do papel: "Vender" (`canteen:sell`) ou "Lançar" (`finance:write`). Na tela dele, inverte (marinho com
  dourado). Quem não tem ação principal fica sem ele.
- **Atalhos:** 3 com botão central, 4 sem; vêm da navegação do papel (ADR 0032, item 3).
- **"Mais":** abre a folha de baixo com todas as telas em grade de 3 colunas (ícone em par de apoio, 48px), Minha conta e Sair.

### Folha de baixo

Branca, topo de 26px, alça cinza, título 20px 800 e botão de fechar (44px). Fecha no X, no fundo escurecido e no Esc; devolve o
foco a quem a abriu. Usada para cobrar, escolher cliente, receber pagamento e o "Mais".

### Busca em pílula

48px, fundo `track`, ícone de lupa, texto 16px (não dá zoom no iPhone). Foco com anel dourado de 3px.

### Abas

Texto 700 em `muted`; a ativa em `ink` com um traço dourado de 3px que desliza. Roláveis na horizontal quando não cabem.

### Cartão de produto

Bloco branco de 18px: quadrado da foto (ou, sem foto, **as iniciais em 800 na cor da categoria**), preço em 16px 800 e nome em
13px 600 (até duas linhas). Com o produto no carrinho: contador marinho com número dourado no canto direito e botão "−"
(alvo de 44px) no esquerdo.

### Barra do carrinho

Acima da barra inferior: "N itens", total em 22px 800 e botão dourado "Cobrar". Vazia, fica em `track` com "Toque num
produto"; com itens, vira marinha com sombra.

### Linha de lista com avatar

Bloco branco: avatar de 48px (par de apoio pelo nome, iniciais em 800), nome em 16px 800, apoio em 13px `soft-ink`, valor à
direita em 17px 800. Abaixo, os **selos**. Tocar abre ações na própria linha (ex.: "Receber", "Ver compras").

### Selo

Retângulo de 8px, texto 12px 800 em maiúsculas, par de apoio ou de estado. Diz o estado em palavras: "DEVE R$ 18,00",
"PAGOU R$ 10,00 · FALTA R$ 2,00", "MAIS DE 30 DIAS · FIADO BLOQUEADO".

### Resumo do topo

Título display com contagem ("Em aberto (7)") e uma linha 700 em `soft-ink` com o total. Um ponto vermelho pode acompanhar,
nunca sozinho.

### Aviso (toast)

Marinho, 18px, desce do topo; círculo dourado com check desenhado; título 800 e uma linha de apoio. `role="status"`, some
sozinho em ~2,5s.

### Campos e botões

**Campos:** rótulo SEMPRE visível acima, altura 48px no celular (44 no computador), canto de 14px, borda de 1px `control`,
texto 16px. Foco com anel dourado.

**Botão principal:** marinho com texto `on-brand`, 48px, canto de 14px, 800. **Botão de ação de venda:** dourado com texto
marinho. **Secundário:** `track` com texto `ink`. Desativado: 45% de opacidade e cursor de bloqueio.

**Mensagem de erro:** faixa `alert-tint` com texto `alert-ink`, `role="alert"`, dizendo o que aconteceu e o que fazer.

## Do's and Don'ts

### Do:

- **Do** pensar primeiro no celular, com o polegar: ação principal embaixo, alvos de 44px ou mais.
- **Do** usar as cores de apoio em par (tinta + texto escuro da mesma família).
- **Do** acompanhar toda cor de estado com texto.
- **Do** fazer a ação na hora e deixar a animação só acompanhar.
- **Do** testar com "reduzir movimento" ligado e a 320px de largura.
- **Do** escrever rótulos em português simples, dizendo o que fazer.

### Don't:

- **Don't** usar gradientes, brilhos ou neon: vivo não é chamativo.
- **Don't** usar texto branco sobre dourado ou sobre cor de apoio.
- **Don't** animar algo que atrase uma venda ou bloqueie um toque, nem passar de ~350ms (exceto a contagem do início).
- **Don't** trazer biblioteca de animação ou de componentes sem justificar na ADR 0008.
- **Don't** usar símbolos religiosos como decoração. O brasão é marca: só no `ChurchMark`.
- **Don't** usar cor como único indicador de estado.
