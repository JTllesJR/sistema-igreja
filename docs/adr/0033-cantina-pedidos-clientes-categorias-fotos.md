# ADR 0033 — Cantina: pedidos, clientes da Cantina, categorias e fotos

- **Status:** aceita (fatias 1, 2 e 3 implementadas)
- **Data:** 2026-11-25
- **Ajusta:** ADR 0027 (Cantina). Desenho completo, com as alternativas e as decisões de cada ponto:
  [`docs/superpowers/specs/2026-11-25-cantina-pedidos-design.md`](../superpowers/specs/2026-11-25-cantina-pedidos-design.md).

## Contexto

Em homologação, o dono do projeto pediu que a Cantina siga o fluxo que a equipe já conhece do Nex (o PDV usado hoje):
**escolher os itens → dizer quem é o cliente → virar um pedido → receber depois**, com fotos e filtro por categoria nos
produtos. Na ADR 0027 a venda nasce já paga, numa tela que mistura a grade, o resumo do caixa e as vendas do dia; o produto
só tem nome, preço e ativo; e só membros aparecem como cliente.

## Decisão

1. **O caixa continua** (abertura, troco, sangria, reforço, despesa e fechamento, ADR 0027).
2. **Pedido é uma coisa própria, separada da venda.** Nasce aberto, sem dinheiro; vários ao mesmo tempo; itens e cliente
   mudam até receber; passa de um dia para o outro mostrando quando foi feito. **Receber** cria a venda pelo caminho que já
   existe (imutável, no caixa aberto **no dia do recebimento**), com o preço guardado quando o item entrou no pedido. Cancelar
   uma venda que veio de pedido **reabre o pedido**. A venda rápida "sem nome, receber agora" continua.
   - *Descartado:* venda com situação "aberta/paga" (a venda deixaria de ser imutável e toda conta precisaria filtrar
     abertas) e pedido guardado só no celular (sumiria ao trocar de aparelho).
3. **Clientes da Cantina:** lista própria do módulo (nome obrigatório, telefone opcional), na mesma busca dos membros; ou só
   um nome digitado no pedido, sem salvar. **Fiado continua só para membro.**
   - *Descartado:* criar ficha de membro mínima pela Cantina (visitante viraria membro; a Cantina criaria dado pessoal no
     módulo de membros).
4. **Categorias** cadastradas pela Cantina (só o nome, uma ordem); o produto tem uma ou nenhuma; viram as abas do Vender.
   Apagar só categoria vazia (409 com quantos produtos a usam).
5. **Foto do produto** pela porta `FileStorage` (ADR 0029), mesma validação pelos bytes da foto de perfil — que saiu de
   `identity-access` para `shared/domain/image.ts`, para os dois módulos usarem sem um importar o outro — e o mesmo editor de
   enquadramento, com recorte quadrado. Trocar a foto apaga a anterior. Sem foto, as iniciais na cor do nome (ADR 0032).
6. **Avisos dos pedidos abertos** fora do Vender: bolinha no atalho Pedidos da barra de baixo, faixa "de dias anteriores" no
   topo da lista de Pedidos e aviso (sem bloquear) no fechamento do caixa.

## Fatias

1. **Categorias e fotos — feita.** Tabela `canteen_category` (chave composta com a congregação: o banco recusa produto
   apontando para categoria de outra congregação); `canteen_product.category_id` e `photo_file_id`; rotas
   `/canteen/categories` e `/canteen/products/:id/photo`; Cardápio com as abas Produtos | Categorias, foto e categoria no
   produto; Vender com abas e fotos.
2. **Clientes da Cantina — feita.** Tabela `canteen_customer` (nome, telefone só com os dígitos, sem nome único); rotas
   `/canteen/customers` (listar, cadastrar, editar, apagar) e `/canteen/buyers` (a busca única: membros pela consulta mínima do
   `members` e clientes, numa lista só); tela **Clientes** no "Mais" da Cantina. Leituras auditadas antes de devolver; a trilha
   só guarda ids e contagens. Apagar é de vez nesta fatia (LGPD); com pedidos (fatia 3), vira anonimizar.
3. **Pedidos — feita.** Tabelas `canteen_order` (número curto por congregação, comprador em exatamente uma de três formas:
   membro, cliente ou nome livre, com CHECK no banco) e `canteen_order_item` (preço guardado quando o item entrou);
   `canteen_sale.order_id`. Rotas `/canteen/orders` (listar abertos ou recebidos num dia, contar abertos, criar, mudar,
   cancelar e receber). Vender termina em "Escolher cliente"; tela **Pedidos** (abas Em aberto e Recebidos hoje, faixa dos
   dias anteriores); bolinha no atalho; aviso no fechamento. Apagar cliente que tem pedido vira anonimizar.
   - *Ajuste no desenho:* o pedido **não guarda** a situação "recebido" nem o `sale_id`. Recebido é derivado: existe venda
     **não cancelada** com aquele `order_id`. Um índice único parcial (`order_id` onde `cancelled_at` é nulo) garante no
     banco que só uma venda vale por pedido, mesmo com dois "Receber" ao mesmo tempo (o segundo recebe 409). Cancelar a
     venda (caso de uso que já existia) reabre o pedido sem nenhuma linha nova de código, porque não há estado para
     sincronizar. *Descartado:* a situação `RECEIVED` com `sale_id`, que exigiria mudar o cancelamento da venda para
     atualizar o pedido na mesma transação, e duas fontes da mesma verdade podendo divergir.

## Consequências

- O produto deixa de ser só "nome e preço": a tela do Vender lê categorias e fotos (uma chamada de categorias; cada foto é
  baixada uma vez e guardada pela chave `photoId`).
- Os contratos ganharam nomes com prefixo `canteen` (`canteenCategorySchema`...), porque o financeiro já tem "categoria".
- A regra da ADR 0027 "preço do cardápio no momento da venda" passa a ser, na fatia 3, "preço do cardápio no momento em
  que o item entrou no pedido".
