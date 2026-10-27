---
name: Sistema de Igreja
description: Interface administrativa calma e direta, em papel claro, para quem cuida da secretaria e das finanças da igreja.
colors:
  primary: '#10b981'
  status-done-tint: '#d1fae5'
  status-done-ink: '#065f46'
  status-backend-tint: '#e0f2fe'
  status-backend-ink: '#075985'
  alert-red: '#ef4444'
  caution-amber: '#f59e0b'
  idle-gray: '#94a3b8'
  ink: '#0f172a'
  muted-ink: '#64748b'
  soft-ink: '#475569'
  canvas: '#f8fafc'
  surface: '#ffffff'
  track: '#f1f5f9'
  hairline: '#e2e8f0'
typography:
  headline:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.25rem'
    fontWeight: 600
    lineHeight: 1.4
  title:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 600
    lineHeight: 1.556
  body:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.429
  label:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 500
    lineHeight: 1.333
  figure:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 600
    lineHeight: 1.333
  code:
    fontFamily: 'ui-monospace, SFMono-Regular, monospace'
    fontSize: '0.75rem'
    fontWeight: 400
    lineHeight: 1.333
rounded:
  md: '8px'
  xl: '12px'
  full: '9999px'
spacing:
  xs: '8px'
  sm: '12px'
  md: '16px'
  lg: '20px'
  xl: '24px'
components:
  card:
    backgroundColor: '{colors.surface}'
    rounded: '{rounded.xl}'
    padding: '20px'
  status-badge-done:
    backgroundColor: '{colors.status-done-tint}'
    textColor: '{colors.status-done-ink}'
    typography: '{typography.label}'
    rounded: '{rounded.full}'
    padding: '2px 8px'
  status-badge-backend:
    backgroundColor: '{colors.status-backend-tint}'
    textColor: '{colors.status-backend-ink}'
    typography: '{typography.label}'
    rounded: '{rounded.full}'
    padding: '2px 8px'
  status-badge-planned:
    backgroundColor: '{colors.track}'
    textColor: '{colors.soft-ink}'
    typography: '{typography.label}'
    rounded: '{rounded.full}'
    padding: '2px 8px'
  api-status-pill:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.full}'
    padding: '6px 12px'
  progress-track:
    backgroundColor: '{colors.track}'
    rounded: '{rounded.full}'
    height: '12px'
  progress-fill:
    backgroundColor: '{colors.primary}'
    rounded: '{rounded.full}'
    height: '12px'
---

# Design System: Sistema de Igreja

## Overview

**Creative North Star: "A Secretaria Organizada, com o brasão na porta"**

Uma mesa de secretaria bem arrumada: papel claro, cada coisa no seu lugar. O sistema existe para tarefas administrativas feitas por pessoas que nem sempre são técnicas, então o conteúdo trabalha a favor da leitura e da conferência. A **casca** (menu lateral, faixa da entrada, saudação do início) leva a identidade da igreja, tirada do brasão ([ADR 0023](docs/adr/0023-identidade-visual-e-nome-do-usuario.md)): o **marinho** do escudo como fundo e o **dourado** da moldura nos destaques. O conteúdo continua neutro, e a cor de estado (concluído, aguardando, alerta) aparece só quando carrega informação.

A densidade é média e confortável: texto pequeno nos detalhes (14px), mas com respiro generoso entre blocos e linhas separadas por filetes finos, não por caixas. Os componentes são calmos e diretos: planos, de borda fina, com rótulos óbvios e nada que peça atenção sem necessidade. O sistema nasceu em modo **Operate** (tarefa e consulta), e a interface existente é pequena e ainda sem formulários nem tabelas; as decisões abaixo são as observadas no código atual.

O visual **evita** a cara de painel de startup (gradientes, brilhos, cartões de métrica chamativos) e **não usa símbolos religiosos como decoração**. A exceção é o **brasão da igreja** (PRODUCT.md), que é a marca e aparece só como assinatura (menu, cabeçalho e entrada), sempre ao lado do nome; nunca como fundo, ícone de seção ou enfeite.

**Key Characteristics:**

- Conteúdo em papel claro e quase monocromático; casca marinha com destaques dourados (a marca).
- Cartões planos, sem sombra, delimitados por uma borda fina.
- Cor sempre acompanhada de texto: o estado nunca depende só da cor.
- Inter no texto (400, 500, 600); Cinzel, a letra de inscrição do brasão, só no nome da igreja e em títulos de destaque.
- Layout de coluna única centralizada que vira duas colunas em telas médias.

## Colors

Uma paleta fria e contida: cinza-azulado como base e um verde-esmeralda como única voz de "feito/saudável", com azul-céu para "intermediário" e vermelho e âmbar reservados a alerta.

### Primary

- **Verde Concluído** (#10b981): o preenchimento da barra de progresso e o ponto de "API e banco no ar". Sinaliza algo completo ou saudável; não é cor de marca.

### Secondary

- **Azul Intermediário** (tinta #e0f2fe, texto #075985): o selo "Backend pronto", para o que está parcialmente entregue.

### Tertiary

- **Vermelho de Alerta** (#ef4444): ponto de "API offline".
- **Âmbar de Atenção** (#f59e0b): ponto de resposta inesperada ou banco fora.

### Neutral

- **Tinta Profunda** (#0f172a): texto principal e títulos.
- **Tinta Apagada** (#64748b): textos de apoio, legendas e ids.
- **Tinta Suave** (#475569): texto do selo "Planejado".
- **Papel de Fundo** (#f8fafc): fundo da página.
- **Papel Branco** (#ffffff): cartões e cabeçalho.
- **Trilho** (#f1f5f9): fundo de trilhos e do selo "Planejado".
- **Filete** (#e2e8f0): bordas de cartões e divisórias de lista.
- **Cinza Ocioso** (#94a3b8): ponto de "verificando", antes da primeira resposta.
- **Verde Concluído, tinta e texto** (#d1fae5 e #065f46): o selo "Concluído".

### Marca (ADR 0023)

- **Marinho do Escudo** (#0e1a33, `brand`): menu lateral, faixa da entrada, saudação do início, botões principais. Variações `brand-soft` (#1b2b4f, item ativo e passar o mouse) e `brand-line` (#2a3b60, divisórias sobre o marinho).
- **Texto sobre o marinho** (#e2e8f0, `on-brand`, ~14:1) e apoio (#94a3b8, `on-brand-muted`, ~6:1).
- **Dourado da Moldura** (#d4af37, `gold`): só SOBRE o marinho (~8:1): item ativo, nome da igreja, contorno de foco.
- **Dourado Escuro** (#8a6516, `gold-ink`, ~5:1): quando o dourado é texto sobre fundo claro (links de canto, ícones dos números). Tinta clara `gold-tint` (#faf3dc) atrás dos ícones e no passar o mouse dos atalhos.

### Named Rules

**The Color-Is-Information Rule (no conteúdo).** Dentro das telas, a cor de estado só aparece para dizer algo (estado, progresso, alerta). A cor de marca fica na casca e em poucos destaques (ícones, links de canto, item ativo), nunca em superfícies grandes do conteúdo.

**The Never-Color-Alone Rule.** Todo estado colorido vem com texto ("Concluído", "API offline"). Quem não distingue cores, ou está no sol com o celular, entende do mesmo jeito.

## Typography

**Display Font:** Cinzel (`font-display`), guardada no projeto (Fontsource): só o nome da igreja e títulos de destaque
**Body Font:** Inter (`font-sans`), guardada no projeto (Fontsource)
**Label/Mono Font:** `ui-monospace` só para identificadores como "UC-05"

**Character:** neutra e familiar, a que o aparelho de cada pessoa já usa, sem fonte externa para baixar. A hierarquia vem do peso (semibold) e do tamanho, não de fontes diferentes.

### Hierarchy

- **Headline** (600, 1.25rem/20px, 1.4): o nome do sistema no cabeçalho.
- **Title** (600, 1.125rem/18px, 1.556): título do cartão-resumo.
- **Body** (400, 0.875rem/14px, 1.429): itens de lista, textos de apoio e o estado da API.
- **Label** (500, 0.75rem/12px, 1.333): selos de status.
- **Figure** (600, 1.5rem/24px, 1.333): números do resumo.
- **Code** (400, 0.75rem/12px): ids de caso de uso.

### Named Rules

**The System-Font Rule.** Sem fonte web: a tela carrega na hora e respeita o aparelho. Introduzir uma fonte exige um motivo de produto, não de gosto.

## Layout

Coluna centralizada de largura máxima de 1024px (`max-w-5xl`), com margens laterais de 16px. O conteúdo é uma pilha vertical com 24px entre blocos; abaixo disso vira grade de duas colunas a partir de 768px, com 16px de vão. Os totais do resumo ficam em 2 colunas no celular e 4 a partir de 640px. O ritmo usa múltiplos de 4: 8, 12, 16, 20 e 24px. Cartões têm 20px de respiro interno e linhas de lista, 8px de respiro vertical. A leitura de texto corrido é curta; não há medida de linha a controlar ainda.

## Elevation & Depth

O sistema é **plano por padrão**: nenhuma sombra. A separação vem de tonalidade (fundo cinza-azulado atrás de cartões brancos) e de filetes de 1px. Não há estados elevados, pois ainda não existem menus, diálogos nem interações.

### Named Rules

**The Flat-By-Default Rule.** Superfícies não têm sombra em repouso. Uma sombra só entra quando algo realmente flutua sobre o conteúdo (menu, diálogo), nunca como enfeite de cartão.

## Shapes

Cantos suaves e consistentes: **12px** (`rounded-xl`) nos cartões, **pílula completa** em selos, no indicador da API e na barra de progresso, e **círculo** no ponto de status (10px). Bordas sempre de 1px em cinza-azulado claro. Nada de formas assimétricas, recortes ou ornamentos.

## Components

### Cartão

Contêiner branco, canto de 12px, borda de 1px (Filete), 20px de respiro interno, sem sombra. Contém um título e conteúdo; cada módulo do sistema é um cartão.

### Selo de status

Pílula de 12px em peso médio, com 2px/8px de respiro e cor de tinta suave com texto escuro da mesma família: verde para "Concluído", azul para "Backend pronto", cinza para "Planejado". Não encolhe e não quebra linha.

### Indicador de estado da API

Pílula branca com borda fina no cabeçalho: um ponto de 10px colorido (verde, âmbar, vermelho ou cinza) e um texto explicando o estado e a ação ("API offline (rode pnpm dev)"). Anunciado a leitores de tela como `status`.

### Barra de progresso

Trilho de 12px em pílula (Trilho), preenchimento em Verde Concluído, com papel de `progressbar` e valor numérico acessível.

### Lista com filetes

Itens separados por uma linha de 1px; id em mono pequeno e cinza, título à esquerda e selo à direita, alinhados ao topo. Sem zebra.

### Navegação, campos e botões

**Navegação:** no computador, menu lateral de 248px em fundo Trilho, com itens de 44px (ícone e texto, peso médio); o ativo ganha fundo branco, borda de filete e tinta profunda, os demais ficam em Tinta Suave. No celular, barra branca de 56px no topo com o botão de menu, que abre o mesmo menu por cima do conteúdo. **Sobre o Trilho, texto de apoio usa Tinta Suave (#475569), nunca a Tinta Apagada (#64748b), que ali dá só 4,3:1** (abaixo do WCAG AA). Os tokens estão em `apps/web/src/index.css`.

**Campos:** rótulo SEMPRE visível acima (14px, peso médio), nunca só placeholder. Altura de 44px, canto de 8px, borda de 1px em cinza médio (#94a3b8, mais forte que o filete dos cartões, para o campo ser percebido) e texto de 16px. Foco com contorno de 2px na tinta profunda.

**Botão principal:** 44px de altura, largura total em formulários, fundo na tinta profunda (#0f172a), texto branco, canto de 8px. Desativado fica com 60% de opacidade e cursor de bloqueio.

**Botão secundário:** mesmo tamanho, fundo branco, borda cinza média e texto na tinta profunda.

**Mensagem de erro:** faixa com fundo vermelho muito claro, borda vermelha clara e texto vermelho-escuro, no topo do formulário, com `role="alert"`; diz o que aconteceu e o que fazer, nunca só a cor.

## Do's and Don'ts

### Do:

- **Do** manter a base em Papel de Fundo (#f8fafc) com cartões brancos de canto de 12px e borda de 1px.
- **Do** acompanhar toda cor de estado com texto explícito.
- **Do** usar só os pesos 400, 500 e 600 da fonte do sistema.
- **Do** separar conteúdo com filetes e espaço, em múltiplos de 4px.
- **Do** escrever mensagens e rótulos em português simples, dizendo o que fazer.

### Don't:

- **Don't** usar gradientes, brilhos ou cartões de métrica chamativos: nada de cara de painel de startup.
- **Don't** usar símbolos religiosos (cruzes, pombas, vitrais) como decoração. O brasão da igreja é marca, não decoração: só no `ChurchMark`.
- **Don't** colocar sombra em cartões em repouso.
- **Don't** usar cor como o único indicador de estado.
- **Don't** introduzir uma cor de marca ou fonte web sem que a igreja defina a paleta (o brasão existe; as cores de marca, ainda não).
