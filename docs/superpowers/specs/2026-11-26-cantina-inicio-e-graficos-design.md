# Cantina: tela inicial e gráficos dos Relatórios — desenho curto

- **Data:** 2026-11-26
- **Ajusta:** ADR 0027 (Cantina), ADR 0032 (visual), ADR 0033 (pedidos). Só a web; a API não muda.

## Por quê

Em homologação, o dono do projeto pediu:

1. que a pessoa da Cantina, ao entrar, veja **quanto vendeu no dia** e **os pedidos abertos** (hoje a tela inicial é só uma
   lista de cartões que levam às outras telas);
2. que a pessoa da Cantina e a tesouraria tenham uma **ideia visual do que está vendendo e de quais dias foram mais fortes**
   (hoje os Relatórios só têm tabelas).

## Objetivos e o que fica de fora

- **Objetivo:** abrir a Cantina e, sem tocar em nada, saber o total do dia e quantos pedidos esperam pagamento.
- **Objetivo:** nos Relatórios, bater o olho e ver o produto campeão e o dia mais forte do período.
- **Fora:** gráfico interativo (tocar para ver detalhe), linha do tempo, comparação entre períodos, número novo na API.
- **Seria um fracasso:** gráfico só com cor (sem o valor escrito), tela inicial mais lenta para chegar ao Vender, ou rolar
  de lado a 320 px.

## Caminhos considerados (gráficos)

- **A) Barras com CSS, sem biblioteca — escolhido pelo dono.** `div`s com largura proporcional; valor sempre escrito ao
  lado; leve no celular, acessível e imprime bem.
- **B) Biblioteca (Recharts ou parecida) — descartado.** Dependência nova (ADR 0008), app mais pesado, acessibilidade mais
  difícil; demais para barras simples.
- **C) SVG desenhado à mão — descartado.** Mais código para manter; o ganho (rosca, linha) é só visual.

## A tela inicial (`/cantina`, `CantinaPage`)

De cima para baixo, no celular:

1. **Vendido hoje**: total das vendas do caixa de hoje (sem as canceladas) e quantas foram; embaixo, por forma
   (Dinheiro, PIX, Cartão) e o **fiado à parte** ("vendido fiado"), porque não é dinheiro que entrou. Tocar leva ao Caixa.
   - Caixa **não aberto**: o cartão vira "Caixa fechado · Abrir o caixa" (leva ao Caixa).
   - Caixa **já fechado hoje**: mostra o total do dia com o selo "Caixa fechado".
2. **Pedidos abertos**: quantos e quanto somam; se houver de dias anteriores, a linha "N de dias anteriores, o mais antigo
   de dd/mm" (mesma conta da tela de Pedidos, `openSince`). Tocar leva a Pedidos. Sem pedidos: "Nenhum pedido aberto".
3. **Atalhos** numa grade menor (2 colunas): Caixa, Cardápio, Fiado, Clientes, Estoque, Fechamentos, Relatórios — os que o
   papel da pessoa permite, como hoje. O aviso de insumo abaixo do mínimo continua.

Dados: `useRegister(congregação, hoje)` (sessão, `sales`, `totals.salesCents`) e `useOrders(congregação, 'open')`, que já
existem. Os cartões só aparecem para quem tem a permissão de ver o caixa / vender; quem não tem vê só os atalhos.

## Os gráficos (`/cantina/relatorios`, `CantinaRelatoriosPage`)

Cada seção de vendas ganha o gráfico **acima** da tabela, que continua (número exato e impressão):

- **Vendas por produto:** barras deitadas, do maior valor para o menor (os 10 primeiros; o resto fica na tabela), cada uma
  com nome, quantidade e valor escritos.
- **Vendas por dia:** colunas em pé, uma por dia do período, com o **dia mais forte destacado** e a linha "Dia mais forte:
  sáb 22/11, R$ …". Período longo demais para caber: as colunas afinam e só alguns dias levam rótulo (o valor de todos
  fica na tabela).
- **Vendas por forma:** uma barra só, dividida em Dinheiro, PIX, Cartão e Fiado, com a legenda escrita (nome, valor, %).

Acessibilidade: o gráfico é `aria-hidden` e o leitor de tela usa a tabela que já existe; a cor vem sempre com texto
(tons do ADR 0032 em par fundo/tinta). Movimento: as barras crescem ao aparecer só com `motion-safe`.

## Decisões do construtor (marcadas como minhas)

- A proporção das barras e o "dia mais forte" saem de uma função pura em `canteen/logic.ts`, com teste e mutação manual.
- Empate no dia mais forte: o primeiro do período.
- Vendas rápidas ("sem nome, receber agora") continuam fora de Pedidos; entram no "Vendido hoje" e nos gráficos.
