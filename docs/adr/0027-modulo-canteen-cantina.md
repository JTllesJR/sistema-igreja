# ADR 0027 — Módulo `canteen` (Cantina)

- **Status:** aceita
- **Data:** 2026-10-29

## Contexto

O terceiro e último módulo complementar (documento da igreja: CAN-01 a CAN-13 e os relatórios CAN-R-01 a 06; resumo em
`docs/modulos-cantina-ebd-agenda.md`). As perguntas que travavam o desenho foram respondidas pelo dono do projeto em
2026-10-29:

- **Dinheiro:** a Cantina tem **caixa próprio**, separado da Tesouraria; o Tesoureiro consulta, sem lançar (como a EBD).
- **Estoque:** **baixa manual** dos insumos (compra, consumo, perda); a venda não mexe no estoque.
- **Fiado:** só para membro; **se a pessoa tem dívida em aberto há mais de um mês, o fiado novo é recusado**.
- **Quem opera:** um **papel padrão novo, "Cantina"**.

## Decisão

### 1. Um módulo novo, `canteen`, com as regras de sempre

Camadas puras, `organization_id` em toda tabela (ADR 0003), por **congregação** (cada uma pode ter a sua cantina), permissões
no catálogo (ADR 0019), trilha nas mudanças (ADR 0013), teste de contrato em todo repositório. Não toca nas tabelas de
`members` nem de `finance` (ADR 0001).

### 2. Cardápio e insumos são cadastros separados

- **Produto do cardápio:** nome, preço (centavos), ativo ou não (inativo some do caixa, continua nas vendas antigas).
- **Insumo:** nome, unidade (un, kg, l...), custo, **estoque mínimo**. Movimentos de **entrada** (compra) e **saída** (consumo
  ou perda, com motivo); saldo = entradas − saídas; abaixo do mínimo, **alerta**. Movimento errado se **desfaz** (como as
  revistas da EBD, ADR 0025): estoque não é dinheiro.
- **Alternativa descartada (pela igreja):** ficha técnica. Cada venda baixaria os insumos sozinha, mas exige a receita de cada
  produto e torna a venda mais pesada; pode entrar depois sem mudar o resto.

### 3. A venda e o caixa: imutáveis, como o dinheiro do resto do sistema

- **Venda:** itens (produto, quantidade, preço do momento), total, cliente (**membro**, pelo id, ou "cliente geral") e forma
  de pagamento: **dinheiro, PIX, cartão** ou **a prazo** (fiado). Quem vendeu e quando.
- Venda **nunca se apaga nem se altera**: errou, **cancela com motivo** (a venda fica no histórico como cancelada e sai das
  contas). Dinheiro em centavos inteiros (ADR 0005).
- **Caixa da Cantina:** como o da EBD, é **calculado**: entram as vendas à vista não canceladas e os **pagamentos de fiado**;
  saem as despesas avulsas (lançamento imutável, com estorno). Saldo por forma de pagamento (o dinheiro da gaveta separado do
  PIX e do cartão), para o fechamento conferir.
- **Abertura do caixa** do dia com o **troco inicial** (o dinheiro que já está na gaveta). Sem caixa aberto, não se vende.
- **Sangria e reforço** durante o dia: tirar dinheiro da gaveta (levar para a Tesouraria, pagar um fornecedor na hora) ou pôr
  troco. Cada um com valor e **motivo**, imutável como o resto; mexem só no dinheiro esperado na gaveta.
- No pagamento em **dinheiro**, o caixa rápido calcula o **troco** a partir do valor recebido (só ajuda na tela; o que se grava é
  o valor da venda).
- **Fechamento do caixa** de um dia: o operador informa o dinheiro contado; o sistema registra o esperado (troco inicial +
  vendas e recebimentos em dinheiro + reforços − sangrias − despesas em dinheiro), o contado e a diferença, e mostra o PIX e o
  cartão separados. Fechado, as vendas daquele dia não se cancelam mais.

### 4. Fiado: só membro, com a regra de um mês

- A venda a prazo exige um **membro** (nunca "cliente geral") e gera uma **pendência** do valor.
- **Pagamento** total ou parcial reduz o saldo devedor; o pagamento quita as pendências **da mais antiga para a mais nova**.
- **Regra da igreja:** se o membro tem pendência em aberto com **mais de 30 dias**, a venda fiada nova é **recusada** (422,
  com a mensagem de quanto e desde quando deve). À vista continua liberado.
- **Limite em valor** (decidido em 2026-11-03): além da regra do mês, a venda fiada que deixaria a dívida do membro **acima do
  limite** também é recusada. O limite é um só para a congregação, ajustável por quem tem `canteen:manage`; zero desliga o
  fiado ali. Um limite por pessoa fica para quando a igreja pedir.
- Consulta de **devedores** com o total e os **dias em atraso** da pendência mais antiga. Nome do membro pela consulta mínima do
  `members`, com a leitura auditada (como a EBD, ADR 0025); quem deve quanto é dado sensível.

### 5. Permissões e papéis

| Permissão | O que deixa fazer |
|---|---|
| `canteen:read` | ver cardápio, estoque, vendas, devedores e relatórios |
| `canteen:sell` | vender, receber fiado, cancelar venda (com motivo) |
| `canteen:manage` | cardápio, insumos e movimentos de estoque, despesas, fechamento do caixa |
| `canteen:cash-read` | **só** o caixa da Cantina (saldo e extrato), sem quem deve |

- **Papel padrão novo "Cantina": acesso SÓ à Cantina** (pedido do dono do projeto, 2026-10-29): `read`, `sell`, `manage` e
  `cash-read`, e mais nada, nem `organization:read`. O menu mostra só a Cantina e a tela inicial leva direto a ela. O nome da
  congregação vem de uma rota da própria Cantina, que devolve só as congregações em que a pessoa opera (id e nome). O cliente
  fiado é escolhido pela busca mínima de membros da Cantina (ADR 0015), nunca pela ficha.
- **Tesoureiro:** `cash-read`. **Dirigente:** tudo da Cantina na congregação dele. **Diretoria:** `read` e `cash-read`.

### 6. Celular primeiro

A Cantina é usada quase toda no **celular**; só uma pessoa costuma usar o computador (pedido do dono do projeto). Por isso:

- o **caixa rápido** é desenhado para o celular: produtos como botões grandes de tocar (alvo de 44 px ou mais), a quantidade
  muda com + e −, e uma **barra fixa no rodapé** mostra o total e o botão de cobrar, sempre à mão do polegar;
- campos de valor e quantidade abrem o **teclado numérico** (`inputMode`), e nada pede rolagem lateral a 320 px (WCAG 1.4.10);
- os testes de ponta a ponta da Cantina rodam numa **tela de celular** (375 × 812), e a auditoria de acessibilidade confere as
  telas da Cantina também a 320 px;
- o estoque e os relatórios funcionam no celular, mas aproveitam a largura do computador quando há.

**Alternativa considerada:** um aplicativo instalável (PWA, com ícone na tela inicial e uso sem internet). Ajudaria na cantina
com sinal fraco, mas vender sem internet exige guardar vendas no aparelho e sincronizar depois, com conflitos de estoque e
caixa; fica para quando a igreja pedir, num ADR próprio.

### 7. Relatórios

Para imprimir (CSS de impressão, como a Agenda e a EBD): vendas por **dia** e por **período** (faturamento por forma de
pagamento e por produto), **pendências** (devedores) e **estoque** (saldo e alerta de mínimo). O relatório **por produto**
mostra quantidade, valor e o **horário** de mais venda, para a igreja saber o que preparar em cada evento. Exportar para Excel
fica fora.

### 8. O que veio do sistema que a igreja usa hoje (Nex)

A cantina hoje usa o **Nex**, um PDV genérico de varejo (Nextar). A igreja confirmou o que usa dele, e isso entrou como
**ideia de funcionalidade**, não como cópia: as telas, os textos e o fluxo são nossos, desenhados para o celular e para as
regras da igreja (fiado só de membro, regra do mês, dado de membro auditado). Entraram: abrir e fechar o caixa com
conferência, sangria e reforço, formas de pagamento com troco, relatório por produto e limite de fiado em valor. Ficaram de
fora, por não fazerem sentido numa cantina de igreja: nota fiscal (NF-e e NFC-e), leitor de código de barras e programa de
fidelidade.

### 9. Desenho da fatia 2 (caixa rápido e fiado), decidido em 2026-11-03

- **O dia do caixa vem do celular.** O servidor só sabe a data em UTC, e depois das 21h no Brasil o UTC já está no dia
  seguinte (justo no horário de culto). Por isso a **abertura** recebe a data local do aparelho, e o servidor só confere que
  ela é o dia de hoje ou o de ontem em UTC (o Brasil está atrás do UTC). Um caixa por congregação e por dia (único no banco).
  A venda e o recebimento apontam para o **caixa** (o id), não para "hoje": quem vende às 22h continua no caixa do dia.
- **Venda imutável, cancelamento no próprio registro.** A venda e os itens nunca mudam; o cancelamento preenche três colunas
  (quando, quem, motivo) uma única vez. Um gatilho no banco recusa apagar e recusa qualquer outra alteração, como o caixa da
  EBD. Alternativa considerada: uma tabela separada de cancelamentos (a venda ficaria 100% imutável), mas toda consulta
  teria de juntar as duas para saber se a venda vale; com o gatilho, a garantia é a mesma e a leitura é simples.
- **O preço vem do cardápio, não do celular.** A tela manda produto e quantidade; o servidor busca o preço atual (e recusa
  produto fora do cardápio ou de outra congregação) e grava o preço do momento em cada item.
- **Formas de pagamento:** dinheiro, PIX, cartão e fiado. Só o fiado exige o membro; à vista é "cliente geral".
- **A dívida é calculada, não guardada.** Dívida = fiados válidos − recebimentos válidos, por membro e congregação. A
  pendência mais antiga em aberto sai de quitar os fiados **do mais antigo para o mais novo** com o total recebido. A regra
  do mês compara a data dela com a data do caixa da venda nova (sem relógio: dá o mesmo resultado em qualquer horário).
- **Limite em valor:** um por congregação, em tabela própria; **sem limite até alguém definir** (o "zero desliga o fiado"
  continua valendo quando definido). Recusa a venda fiada que deixaria a dívida acima do limite.
- **Recebimento de fiado:** valor (até a dívida), forma (dinheiro, PIX ou cartão), num caixa aberto. Errou: cancela com
  motivo, como a venda. Cancelar uma venda fiada que já foi paga é recusado (cancele o recebimento antes), para a dívida
  nunca ficar negativa.
- **Membro:** escolhido pela busca mínima do `members` restrita à congregação, com a leitura auditada antes de devolver; a
  lista de devedores (nome e valor) também é auditada. A trilha guarda só ids e contagens.
- Permissão nova **`canteen:sell`** (vender, cancelar venda, receber e cancelar recebimento): papel Cantina e Dirigente.
  Abrir o caixa e definir o limite são `canteen:manage`.

### 10. Desenho da fatia 3 (fechamento, movimentos e relatórios), decidido em 2026-11-04

- **Movimentos do caixa** num caixa aberto, imutáveis, corrigidos por **estorno** (um movimento novo, de efeito contrário, que
  aponta para o original; um estorno por movimento, garantido por índice único), como o caixa da EBD:
  - **reforço** (pôr troco) e **sangria** (tirar dinheiro da gaveta): sempre em dinheiro, com motivo; quem vende faz
    (`canteen:sell`), porque acontecem no meio do evento;
  - **despesa** (comprar gelo, gás): em dinheiro, PIX ou cartão, com descrição; só quem cuida da Cantina (`canteen:manage`).
- **Fechamento** (`canteen:manage`): a pessoa conta o dinheiro da gaveta. O sistema grava o **esperado** naquele momento
  (troco inicial + vendas e recebimentos em dinheiro + reforços − sangrias − despesas em dinheiro), o **contado**, a diferença
  e uma observação. Fecha uma vez (gatilho no banco). Fechado, o caixa não aceita mais venda, cancelamento, recebimento nem
  movimento. **Sem reabrir nesta versão:** um erro de contagem fica explicado na observação; reabrir com motivo (como o
  domingo da EBD) entra se a igreja pedir.
- **Consulta do Tesoureiro** (`canteen:cash-read`): o histórico dos caixas de um período (até 3 meses), com totais por forma,
  movimentos e o fechamento. **Sem nomes de membros nem quem deve**: o fiado aparece só como valor total vendido a prazo.
- **Relatório de vendas** (`canteen:read`): por forma de pagamento, por dia e por produto, com o **horário de mais venda** em
  hora de Brasília (a igreja está num fuso só; fuso por igreja entra se houver congregação noutro fuso). Período de até
  3 meses. Pendências e estoque reaproveitam as consultas que já existem. Para imprimir, como a Agenda e a EBD.

## Ordem de entrega (fatias verticais)

1. **Cardápio, insumos e estoque**, e o papel "Cantina".
2. **Caixa rápido:** abertura do caixa com troco, a venda (à vista com troco, e fiado com a regra do mês e o limite),
   cancelamento, pagamentos de fiado e devedores.
3. **Caixa e relatórios:** sangria e reforço, despesas com estorno, fechamento do dia com conferência, consulta do Tesoureiro e
   os relatórios.

## Consequências

- O `members` ganha o terceiro cliente da consulta mínima (`finance`, `sunday-school` e `canteen`), sem mudar a interface.
- Um papel padrão novo aparece nas igrejas existentes na próxima vez que a lista de papéis for aberta.
- Sincronização dos papéis: o papel Cantina das igrejas que já existiam ganha `canteen:sell` na próxima vez que alguém
  abrir a lista de papéis ou cadastrar um usuário (ADR 0015, item 8), não sozinho na atualização do sistema.
- Fora desta versão: ficha técnica, limite de fiado por pessoa (o da congregação entrou), integração com a Tesouraria,
  exportação para Excel, nota fiscal, código de barras, fidelidade, foto de
  produto (depende do armazenamento de arquivos, a mesma decisão pendente do UC-08).
