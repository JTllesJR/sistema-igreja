# Cantina: pedidos, clientes, categorias e fotos — desenho

- **Data:** 2026-11-25
- **Decidido com:** o dono do projeto, em conversa (sessão "Novo visual").
- **Base:** ADR 0027 (Cantina), ADR 0029 (arquivos), ADR 0032 (visual vivo e barra inferior). Vira a ADR **0033** quando
  a primeira fatia for implementada.

## Por que

A igreja usa hoje o Nex na cantina, e o fluxo dele é o que a equipe conhece: **escolher os itens → dizer quem é o cliente →
virar um pedido → receber depois** (na maquininha, no PIX, em dinheiro ou no fiado). No sistema atual a venda nasce já paga,
numa tela que mistura grade, resumo do caixa, movimentos e vendas do dia, e o dono achou a experiência estranha no celular.
Ele quer o fluxo do Nex, organizado em telas separadas, com fotos e filtro por categoria nos produtos.

**Sucesso:** a pessoa da cantina, só com o celular, monta o pedido em poucos toques, acha o cliente pelo nome (ou digita um
nome novo), vê numa lista quem ainda não pagou, recebe e fecha o dia com a gaveta batendo.

## Objetivos

1. **Vender** vira só a escolha dos itens: busca, abas de categoria, grade com foto, quantidade e total; termina em
   "Escolher cliente".
2. **Cliente:** busca única que mostra **membros** e **clientes da Cantina**; quem não está em nenhum dos dois é digitado na
   hora e pode ser **salvo** como cliente da Cantina **ou não** (o nome fica só no pedido).
3. **Pedido:** nasce aberto, sem dinheiro; vários abertos ao mesmo tempo; os itens podem ser mudados até receber; passa para
   os dias seguintes mostrando quando foi feito.
4. **Receber:** escolhe a forma (dinheiro, PIX, cartão ou fiado) e só então vira **venda**, que entra no caixa **do dia em
   que foi recebida**.
5. **Aviso dos pedidos abertos** fora do Vender: bolinha com o número no atalho **Pedidos** da barra de baixo; resumo e faixa
   de "dias anteriores" no topo da lista de Pedidos; aviso (sem bloquear) no fechamento do caixa.
6. **Categorias** cadastradas pela Cantina e **fotos** dos produtos, editadas no Cardápio.

## Fora do escopo (não fazer)

- Tirar o caixa: abertura, troco, sangria, reforço, despesa e fechamento **continuam** como na ADR 0027.
- Fiado para quem não é membro: **proibido** (regra da igreja). Continuam a regra dos 30 dias e o limite de valor.
- Cadastro de membro pela Cantina: a Cantina nunca cria nem altera ficha de membro.
- Ficha técnica, baixa automática de estoque, impressão de pedido, pedido feito pelo próprio cliente.

## Anti-objetivos (falha mesmo funcionando)

- Dinheiro contado num caixa diferente do dia em que entrou na gaveta.
- A venda deixar de ser imutável (ADR 0005, 0027), ou uma conta do caixa/fiado/relatório ter que "lembrar" de ignorar
  pedidos.
- O aviso de pedidos aparecer na tela de Vender (o dono pediu explicitamente: Vender é só escolher itens).
- Cliente da Cantina virar "membro" nos números da secretaria ou do Início.

## Regras decididas

| Regra | Decisão |
|---|---|
| Fazer pedido | Exige **caixa aberto** na congregação (como vender hoje). |
| Pedidos abertos | Vários ao mesmo tempo; qualquer pessoa da Cantina vê e mexe em todos da congregação. |
| Editar pedido | Itens e cliente mudam enquanto o pedido está **aberto**; depois de recebido ou cancelado, não. |
| Cancelar pedido | Possível enquanto aberto, sem estorno (ainda não é dinheiro). *Motivo: ver "Decisões do construtor".* |
| Virada do dia | O pedido **continua aberto** nos dias seguintes, com "aberto desde dd/mm" e destaque. |
| Receber | Cria a **venda** pelo caminho que já existe, no caixa **aberto no dia do recebimento**, com o preço **do pedido**. |
| Fiado no receber | Só se o cliente do pedido for **membro**; valem os 30 dias e o limite (ADR 0027). |
| Cliente | Obrigatório no pedido: membro, cliente da Cantina salvo, ou só um nome digitado (não salvo). |
| Cliente da Cantina | Só o **nome** é obrigatório; **telefone** opcional. Tabela própria da Cantina. |
| Categoria | Cadastrada pela Cantina (só o nome); produto tem **uma ou nenhuma**. |
| Foto | Opcional por produto; mesma porta `FileStorage` e mesmo editor de enquadramento (quadrado) da foto de perfil. |
| Fechamento do caixa | Mostra "N pedidos continuam abertos e passam para amanhã"; **não bloqueia**. |
| Venda rápida | **Continua.** Na folha "Escolher cliente", o atalho **"Sem nome, receber agora"** abre o Receber e grava a venda direto pelo caminho de hoje (sem pedido, "cliente geral"). |
| Venda de pedido cancelada | O pedido **volta a ficar aberto** para receber de novo; a venda cancelada fica no histórico do pedido. |

## Caminhos considerados

- **A) Pedido como coisa própria, separada da venda — escolhido.** Tabela nova de pedidos (com itens), mutável enquanto
  aberto. "Receber" chama a venda existente e marca o pedido como recebido, apontando para ela. Venda, caixa, fiado e
  relatórios ficam como estão; o novo fica isolado. Mesma separação da ADR 0005: o que é dinheiro não muda.
- **B) Venda com situação (aberta/paga) — descartado.** Quebra a imutabilidade da venda; toda conta precisaria filtrar
  abertas, e um esquecimento vira dinheiro errado.
- **C) Pedido guardado só no celular — descartado.** Some ao trocar de aparelho, não aparece para a outra pessoa da cantina e
  não passa de um dia para o outro.

Clientes: **A) tabela própria da Cantina — escolhido**; B) criar ficha de membro mínima (descartado: visitante viraria membro e
a Cantina criaria dado pessoal no módulo de membros); C) só o nome no pedido (fica como opção "não salvar" dentro do A).

## O modelo (módulo `canteen`, regras de sempre)

Todas as tabelas com `organization_id` (ADR 0003), por **congregação**, repositório com **teste de contrato** (fake em memória
e PostgreSQL), trilha de auditoria nas mudanças (ADR 0013), permissões do catálogo (ADR 0019). A Cantina não toca nas tabelas
de `members` (ADR 0001): o membro é lido pela porta que já existe (`MemberDirectory`, busca por nome).

- **`canteen_category`**: id, nome (único na congregação sem caixa nem acento, como o produto), posição (ordem das abas).
- **`canteen_product`** ganha `category_id` (opcional) e `photo_id` (opcional, arquivo da ADR 0029).
- **`canteen_customer`**: id, nome, telefone (opcional), criado por/quando. Dado pessoal: leitura com a mesma regra dos
  membros na Cantina (só quem tem a Cantina na congregação; auditada antes de devolver, ADR 0013).
- **`canteen_order`**: id, número curto por congregação (o "Nº 2917" do Nex: sequência simples, para falar em voz alta),
  cliente (**exatamente um**: `member_id`, `customer_id` ou `customer_name` livre — CHECK no banco), situação
  (`OPEN`, `CANCELLED`), feito por/quando, cancelado por/quando. *Na implementação (ADR 0033, fatia 3):* "recebido" não é
  guardado; é derivado da venda não cancelada com aquele `order_id` (índice único parcial no banco).
- **`canteen_order_item`**: produto, quantidade, **preço do momento em que o item entrou** (como a venda). Ao receber, a venda
  copia estes preços. *Ver decisão do construtor sobre mudança de preço.*
- **`canteen_sale`** ganha `order_id` (opcional; vendas antigas e vendas rápidas ficam sem). É assim que o histórico de vendas
  mostra o nome do cliente de uma venda à vista: pelo pedido. O `member_id` da venda continua **só no fiado** (CHECK atual
  intocado). Um pedido pode ter **várias** vendas ao longo do tempo (todas canceladas menos, no máximo, uma): `order_id` não é
  único na venda, e o `sale_id` do pedido aponta para a venda **vigente**.
- **Cancelar uma venda que veio de um pedido** (caso de uso que já existe) também devolve o pedido para `OPEN` e limpa o
  `sale_id`, na mesma transação. A tela do pedido mostra as vendas canceladas dele, com o motivo.

## As telas (celular primeiro, ADR 0032)

- **Barra de baixo da Cantina:** `[Cantina] [Pedidos (bolinha)] ( Vender ) [Fiado] [Mais]`. O Cardápio vai para o "Mais".
  A bolinha mostra quantos pedidos estão abertos (com texto para leitor de tela: "Pedidos, 5 abertos").
- **Vender:** cabeçalho grudado no topo com busca em pílula e abas ("Todos" + categorias); grade com foto (ou iniciais
  coloridas); toque soma, "−" tira; barra embaixo com "N itens · R$ total · **Escolher cliente**". Sem caixa aberto, a tela
  diz isso e leva a abrir. Nada de resumo de caixa nem lista de vendas aqui.
- **Escolher cliente (folha de baixo):** busca única (membros e clientes da Cantina, com um selo "Membro" ou "Cliente");
  sem resultado, oferece "Usar o nome '...'" com a escolha **Salvar como cliente da Cantina** (ligado por padrão) ou não, e
  telefone opcional. Confirmar cria o pedido e mostra o aviso "Pedido Nº 31 de Ana — R$ 13,00".
- **Pedidos:** abas "Em aberto | Recebidos hoje"; topo forte "Em aberto (N) · Total R$ …"; faixa amarela "2 de dias
  anteriores, o mais antigo de 24/11"; os antigos primeiro, com selo "ABERTO DESDE 24/11"; cada pedido em bloco (avatar do
  cliente, Nº, itens resumidos, total). Tocar abre o pedido.
- **Pedido aberto:** itens com +/−, adicionar itens (volta à grade do Vender em modo "adicionar ao Nº 31"), trocar cliente,
  **Receber**, **Cancelar pedido**.
- **Receber (folha de baixo):** a mesma de hoje (forma em segmentos, valores rápidos e troco); a opção **Fiado** só aparece
  ativa para membro, com o motivo escrito quando não ("Fiado só para membro").
- **Caixa:** a tela atual sem a grade (resumo, movimentos, vendas do dia, fechamento), mais o aviso de pedidos abertos no
  fechamento.
- **Cardápio:** produto com foto ("Escolher foto": câmera ou galeria, enquadramento quadrado) e categoria; seção
  "Categorias" para criar, renomear, reordenar e apagar (apagar só se nenhum produto usa; senão, explica).
- **Clientes da Cantina:** entra no "Mais": lista com busca, editar nome/telefone. Ligar a um membro: fica para depois.

## Fatias (cada uma vai para a homologação sozinha)

1. **Categorias e fotos:** migration, use cases, rotas, Cardápio (foto e categorias), Vender com abas e fotos.
2. **Clientes da Cantina:** migration, cadastro, busca única membros + clientes (rota nova que junta as duas fontes).
3. **Pedidos:** migration, pedido e itens, Vender → Escolher cliente → pedido, lista de Pedidos com bolinha, pedido aberto,
   Receber (cria a venda), aviso no fechamento, Caixa sem a grade, barra da Cantina nova, e2e do fluxo inteiro.

Cada fatia: `format:check`, `lint`, `typecheck`, `test`, `test:integration`, `build`, `pnpm e2e`, mutação manual na lógica
nova, prints no celular, e só commita quando o dono pedir.

## Decisões deixadas ao construtor (marcadas como escolha minha; o dono pode mudar)

- **Motivo para cancelar pedido:** não exigir (não é dinheiro); registrar na trilha quem cancelou.
- **Preço que muda com o pedido aberto:** o pedido guarda o preço de quando o item entrou; o Receber cobra esse preço. Quem
  quiser o preço novo tira e põe o item de novo.
- **Número do pedido:** sequência por congregação, sem zerar por dia.
- **"Recebidos hoje":** só os do dia; o histórico completo continua nas vendas e relatórios.
- **Preço no Receber:** o Receber cria a venda com os preços **guardados no pedido** (caminho interno do servidor, nunca
  preço vindo da tela). Isso ajusta a regra da ADR 0027 ("preço do cardápio no momento") para "preço do cardápio no momento
  em que o item entrou no pedido"; vai escrito na ADR 0033. Produto desativado depois de entrar no pedido **não bloqueia** o
  recebimento (o preço já está guardado); a tela avisa "produto fora do cardápio".
- **Dado pessoal na lista de Pedidos:** a lista mostra nomes (membros, clientes e nomes digitados), então a leitura é
  **auditada antes de devolver**, como a lista de quem deve (ADR 0013). A bolinha da barra usa uma rota **só de contagem**,
  sem nomes, que não precisa de trilha.
- **Caixa fechado e pedido aberto:** editar, trocar cliente e cancelar o pedido **não** exigem caixa aberto (não é dinheiro);
  **receber** exige (o dinheiro entra no caixa do dia). Sem caixa aberto, o botão Receber explica e leva a abrir.
- **Permissões:** pedidos e clientes da Cantina usam `canteen:sell` para criar/mudar/receber e `canteen:read` para ver;
  categorias e fotos, `canteen:manage` (como o Cardápio).
