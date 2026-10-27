# Roteiro de teste no navegador: financeiro (fatias 1 e 2)

> **Automatizado:** este roteiro roda sozinho com `pnpm e2e:ver` (janela aberta) ou `pnpm e2e:ui` (modo interativo), em
> `apps/web/e2e/financeiro.e2e.ts` ([ADR 0022](adr/0022-testes-de-ponta-a-ponta-com-playwright.md)). O texto abaixo continua valendo
> para conferir à mão ou com o Claude operando o navegador.

Roteiro para uma conversa com o Claude **operando o navegador** (Claude in Chrome) contra o ambiente local. Cobre as telas
das fatias 1 (Tesoureiro: contas, categorias, lançamentos, estorno e cancelamento) e 2 (sede: aprovações, repasse, resumo e
extrato), cada uma **no contexto de cada papel**, porque o que muda de um papel para outro é justamente o que mais quebra.

Não substitui os testes automatizados (`pnpm test`): eles conferem as regras; este roteiro confere que **a tela** mostra,
esconde e reage como a regra manda, com a API e o banco de verdade.

## 1. Preparação (você faz, antes de abrir a conversa)

1. `pnpm db:up` e `pnpm dev` (web em `http://localhost:5173`).
2. Entre como **Administrador** e crie, se ainda não existir, a congregação **"Congregação Norte"** (Congregações → Nova).
3. Em **Usuários → Novo**, crie as contas abaixo. Cada uma recebe senha temporária; entre uma vez com cada e troque para a
   **mesma senha de teste** (uma senha só de teste, que você não usa em lugar nenhum). "Igreja toda" é a opção **"A igreja
   toda"** do campo "Onde o papel vale":

   | Sigla | E-mail | Papel | Onde o papel vale |
   |---|---|---|---|
   | ADM | o seu administrador | Administrador | igreja toda |
   | TS | `tesoureiro.sede@exemplo.test` | Tesoureiro | Sede |
   | TN | `tesoureiro.norte@exemplo.test` | Tesoureiro | Congregação Norte |
   | DIR | `diretoria@exemplo.test` | Diretoria | igreja toda |
   | DN | `dirigente.norte@exemplo.test` | Dirigente | Congregação Norte |
   | SEC | `secretario@exemplo.test` | Secretário | igreja toda |

4. Em **Membros → Novo**, cadastre **"Ana Teste"** na Sede e **"Bruno Teste"** na Congregação Norte.
5. Se o banco já tem lançamentos seus, tudo bem: o roteiro compara **diferenças** a partir de uma foto inicial (passo A0).
   Faça o teste num dia só (as datas ficam no padrão, hoje) para tudo cair no mesmo período.

## 2. Texto para colar na outra conversa

> Vamos executar o roteiro `docs/roteiro-teste-navegador-financeiro.md` do repositório `C:\Users\JJ\Documents\prd_igreja`.
> Use o Claude in Chrome, numa aba nova, só em `http://localhost:5173`. Leia o roteiro inteiro antes de começar.
> A senha de teste de todos os usuários do roteiro é `<sua senha de teste>`; é um valor só de teste deste app local.
> Para cada caso, registre PASSOU, FALHOU (com o que apareceu, print e mensagens do console) ou BLOQUEADO. Não corrija
> código nem mude dados fora do roteiro; no fim, me entregue a tabela de resultados e a lista de falhas.

## 3. Regras para quem executa (o Claude)

- Trocar de papel = **Sair** (menu, "Sair") e **Entrar** com o e-mail da sigla. O token fica só na memória da aba: um
  usuário por vez.
- "Esperado" é o mínimo que precisa acontecer. Texto entre aspas deve aparecer **igual** na tela.
- Valores no formato brasileiro (`1.000,00`). Datas: deixe a de hoje, salvo quando o caso pedir outra.
- Ao abrir uma rota "à mão", digite o endereço na barra (ex.: `localhost:5173/financeiro/aprovacoes`).
- Em toda tela, olhe o console: erro vermelho de JavaScript é FALHOU, mesmo que a tela pareça certa. Respostas 403 de
  propósito (casos de acesso negado) são esperadas.
- "Acesso negado" quer dizer: a casca e o menu continuam de pé e a área do conteúdo mostra um aviso vermelho com a
  mensagem da API. Tela em branco, carregando para sempre ou dado aparecendo é FALHOU.
- Os casos dependem uns dos outros, na ordem. Se um falhar e deixar o dado errado, anote e siga quando der.

## 4. Casos

### A. Administrador (ADM): foto inicial e categorias

| ID | Passos | Esperado |
|---|---|---|
| A0 | Resumo financeiro, período padrão. Anote Receita, Despesa, Resultado, "Saldo de todas as contas" e a frase "Saldos iniciais confirmados". | Tela carrega; os campos "De" e "Até" vêm preenchidos (início do mês e hoje). Os valores anotados são a **base** do caso D8. |
| A1 | Veja o menu lateral. | Tem Início, Resumo financeiro, **Aprovações**, Lançamentos, Contas e categorias, Contribuições, Membros, Congregações e Usuários. |
| A2 | Contas e categorias. Se não houver categorias, clique "Criar as categorias padrão". | Aparecem as listas "Entradas" (Dízimo, Oferta, Doação...) e "Saídas" (Aluguel, Material de consumo...). Clicar de novo não duplica nada. |
| A3 | Em "Nova categoria", envie com o nome vazio. | "Informe o nome da categoria." no campo; nada é criado. |
| A4 | Crie a categoria "Campanha Teste", de Entrada. Depois arquive-a. | Ela aparece em "Entradas"; ao arquivar, há diálogo de confirmação e ela some da lista. Marcando "Mostrar arquivadas", volta com o selo "Arquivada". |

### B. Tesoureiro da Sede (TS): contas, entrada, saída e cancelamento

| ID | Passos | Esperado |
|---|---|---|
| B1 | Entre como TS e veja o menu. | Início, Resumo financeiro, Lançamentos, Contas e categorias, Contribuições, Congregações. **Sem** Aprovações, Membros e Usuários. O rodapé do menu diz "Tesoureiro · Sede". |
| B2 | Contas e categorias. | As categorias aparecem, mas **sem** "Nova categoria" e sem arquivar (categoria é da igreja toda; o TS só lança na Sede). |
| B3 | Crie a conta "Caixa Sede Teste" (Caixa). Repare no campo Congregação. | O campo só oferece a **Sede**. A conta aparece com saldo `R$ 0,00`. |
| B4 | Crie "Banco Sede Teste" (Banco), renomeie para "Banco Sede Teste 2" e arquive. | Renomear abre diálogo e muda o nome. Arquivar avisa que "o histórico continua; nada é apagado" e a conta some (volta com "Mostrar arquivadas"). |
| B5 | Em "Caixa Sede Teste", peça **saldo inicial** de `1.000,00`. | Diálogo explica que só vale depois da sede aprovar; botão "Pedir à sede". Depois disso, o saldo da conta **continua** `R$ 0,00`. |
| B6 | Lançamentos → "Nova entrada". Clique em "Registrar a entrada" sem preencher nada. | Erros nos campos ("Escolha a conta.", "Escolha a categoria.", "Informe o valor.") e um resumo no topo; o foco vai para o resumo ou o primeiro erro. |
| B7 | No mesmo formulário: valor `12,345`; depois data de amanhã. | "Valor inválido. Use o formato 1.234,56." e "A data não pode ser no futuro.". |
| B8 | A conta arquivada no B4 aparece na lista de contas? | **Não** aparece. |
| B9 | Preencha: Caixa Sede Teste, Dízimo, `150,00`, membro "Ana Teste" (busque por "Ana"), data hoje. Registre. | Volta para Lançamentos com "Entrada registrada.". A linha mostra Dízimo, `R$ 150,00`, a conta, "Ana Teste" e a situação **Confirmado**. |
| B10 | "Pedir saída": Caixa Sede Teste, Aluguel, `2.000,00`. Envie. | O formulário avisa que toda saída aguarda a sede. Na lista: "Pedido de saída enviado...", valor **negativo** `-R$ 2.000,00`, situação "Aguardando a sede". |
| B11 | "Pedir saída": Material de consumo, `50,00`. | Mesmo comportamento do B10. |
| B12 | "Pedir saída": Material de consumo, `10,00`. Na linha dele, clique "Cancelar" e confirme. | O diálogo diz que o pedido continua no histórico como cancelado. A linha passa a "Cancelado", sem botões. |
| B13 | Filtros: Situação = "Aguardando a sede". Depois Conta = "Caixa Sede Teste" e Situação = Todas. Depois um período sem nada (ex.: um mês do ano passado). | Só os pendentes; depois só os da conta; por fim "Nenhum lançamento com esses filtros.". |
| B14 | No lançamento confirmado (Dízimo 150), procure "Estornar". No pendente, procure "Estornar". | Há "Estornar" no confirmado; **não** há no pendente (pendente só se cancela). |
| B15 | Contribuições → busque "Ana Teste". | Aviso de que o acesso é registrado na trilha de auditoria. O extrato mostra `R$ 150,00` em Dízimo. |
| B16 | Abra `localhost:5173/financeiro/aprovacoes` à mão. | Mensagem de acesso negado, sem a fila e sem tela quebrada. |

### C. Tesoureiro da Norte (TN): escopo da congregação e repasse

| ID | Passos | Esperado |
|---|---|---|
| C1 | Entre como TN. Lançamentos e Contas e categorias. | **Nenhum** lançamento ou conta da Sede aparece (nem "Caixa Sede Teste"). |
| C2 | Crie a conta "Caixa Norte Teste" e peça saldo inicial de `300,00`. | Campo Congregação só oferece a Norte. Saldo fica `R$ 0,00` até a sede aprovar. |
| C3 | "Nova entrada": Caixa Norte Teste, Oferta, `80,00`, membro "Bruno Teste". | "Entrada registrada.", situação Confirmado. |
| C4 | "Pedir repasse". Abra "Entra em" antes de escolher a origem. | Diz "Escolha antes a conta de origem.". |
| C5 | Origem "Caixa Norte Teste". Veja as opções de "Entra em". | Só contas da **Sede** (ex.: Caixa Sede Teste), nunca da Norte: repasse é sempre entre a sede e uma congregação. |
| C6 | Repasse de `50,00` para Caixa Sede Teste. Envie. | "Pedido de repasse enviado. Ele aguarda a aprovação da sede.". A lista do TN mostra a perna de saída, pendente. |
| C7 | Resumo financeiro. | Mostra só a Norte; **não** há o filtro "Congregação". |

### D. Diretoria (DIR): a fila da sede

| ID | Passos | Esperado |
|---|---|---|
| D1 | Entre como DIR e veja o menu. | Tem Aprovações, Resumo, Lançamentos, Contas, Contribuições, Membros, Congregações. Em Lançamentos, **sem** "Nova entrada", "Pedir saída" e "Pedir repasse"; em Contas, sem formulários de criação. |
| D2 | Aprovações. | Cartões: saldo inicial 1.000 (Sede), saída 2.000, saída 50, saldo inicial 300 (Norte) e **um único cartão de repasse** com "Sai de" Caixa Norte Teste e "Entra em" Caixa Sede Teste. O pedido de 10,00 cancelado **não** aparece. Cada cartão diz quem pediu. |
| D3 | Aprove o saldo inicial de 1.000. | Diálogo avisa "Depois de aprovado, só um estorno corrige."; depois "Pedido aprovado. Já conta no saldo." e o cartão sai da fila. |
| D4 | Tente aprovar a saída de **2.000**. | A API recusa por saldo insuficiente (1.150 no caixa): a mensagem aparece **dentro do diálogo**, que continua aberto. Nada muda na fila. |
| D5 | Ainda na saída de 2.000, "Recusar" com o motivo vazio; depois com o motivo "Teste: sem saldo". | Vazio: "Informe o motivo: quem pediu precisa saber o porquê.". Com motivo: "Pedido recusado. Quem pediu verá o motivo.". |
| D6 | Aprove a saída de 50, o saldo inicial de 300 e o repasse. | Todos saem da fila. O repasse é aprovado com **um** clique (as duas pernas juntas). A fila termina com "Nenhum pedido aguardando. Tudo em dia.". |
| D7 | Contas e categorias. | Caixa Sede Teste `R$ 1.150,00` (1.000 + 150 − 50 + 50) e Caixa Norte Teste `R$ 330,00` (300 + 80 − 50). |
| D8 | Resumo financeiro, período padrão. Compare com a base do A0. | Receita **+230,00**; Despesa **+50,00**; Resultado **+180,00**; Saldo de todas as contas **+1.480,00**; Saldos iniciais confirmados **+1.300,00**; frase de repasses com entraram `R$ 50,00` e saíram `R$ 50,00`. "Por congregação" mostra Sede e Norte. |
| D9 | No filtro "Congregação", escolha a Norte. | Os números passam a ser só da Norte (ex.: receita do período inclui os 80,00, e não os 150,00). |
| D10 | Contribuições: Ana Teste, depois "Outro membro" e Bruno Teste. | Ana: `R$ 150,00`; Bruno: `R$ 80,00`. Botões "Todo o período" e "Outro membro" funcionam. |
| D11 | Abra `localhost:5173/financeiro/lancamentos/entrada` à mão. | Não deixa lançar (aviso de que não há conta em que possa lançar), sem tela quebrada. |

### E. Tesoureiro da Sede (TS) de novo: o que a decisão devolveu

| ID | Passos | Esperado |
|---|---|---|
| E1 | Lançamentos. Procure a saída de 2.000. | Situação **Recusado** e, nos detalhes, "motivo da recusa: Teste: sem saldo". |
| E2 | Procure a entrada do repasse (50, Repasse) e o saldo inicial de 1.000. | Repasse confirmado **sem** "Estornar" (repasse não se estorna por perna). Saldo inicial confirmado **com** "Estornar". |
| E3 | No Dízimo de 150, "Estornar": motivo vazio; depois data anterior à do lançamento; depois motivo "Teste de estorno" e data de hoje. | "Informe o motivo do estorno."; a data anterior é barrada pelo próprio navegador (o campo tem data mínima) e o diálogo continua aberto; por fim o pedido de estorno é criado, pendente, com valor negativo. |
| E4 | Olhe de novo a linha do Dízimo de 150. | **Não** oferece mais "Estornar" (já há um estorno ativo). |

### F. Administrador (ADM): quem pede nunca aprova

| ID | Passos | Esperado |
|---|---|---|
| F1 | Entre como ADM. "Pedir saída": Caixa Sede Teste, Material de consumo, `20,00`. | Pedido enviado, pendente. |
| F2 | Aprovações. | O cartão do F1 diz "Você fez este pedido. Outra pessoa da sede decide." e **não** tem botões. O estorno do E3 tem botões. |
| F3 | Entre como DIR e aprove o pedido do F1 e o estorno do E3. | Os dois saem da fila. Caixa Sede Teste fica `R$ 980,00` (1.150 − 150 − 20). |
| F4 | DIR → Contribuições → Ana Teste. | O extrato mostra o Dízimo de 150 **e** o estorno de −150. |

### G. Dirigente da Norte (DN) e Secretário (SEC): o que não devem ver

| ID | Passos | Esperado |
|---|---|---|
| G1 | Entre como DN e veja o menu. | Tem Resumo, Lançamentos, Contas, Contribuições, Membros, Congregações. **Sem** Aprovações (o Dirigente aprova na Norte, não na sede) e sem botões de lançar. |
| G2 | Lançamentos e Resumo. | Só dados da Norte. |
| G3 | Abra `localhost:5173/financeiro/aprovacoes` à mão. | Acesso negado, sem tela quebrada. |
| G4 | Contribuições: Bruno Teste; depois tente Ana Teste (Sede). | Bruno abre. Ana: **anote** o que acontece (esperado: não aparece na busca ou a API nega; o que não pode é mostrar o extrato dela). |
| G5 | Entre como SEC e veja o menu. Abra `localhost:5173/financeiro` à mão. | Nenhum item financeiro no menu. A rota mostra acesso negado. |

### H. Celular, teclado e identidade

| ID | Passos | Esperado |
|---|---|---|
| H1 | Como DIR, largura de celular (375 × 812). Aprovações, Lançamentos, Resumo e o formulário de repasse (este como TN). | Nada corta nem pede rolagem lateral. O menu abre pelo botão do topo e fecha ao navegar. Os diálogos cabem na tela. |
| H2 | Largura normal. Em Aprovações, abra "Recusar" só com o teclado (Tab e Enter), feche com Esc. | O foco entra no diálogo, Esc fecha, e o foco **volta** ao botão "Recusar" que o abriu. |
| H3 | Saia. Veja a tela de entrada, o título da aba e o ícone da aba. | Brasão e "Assembleia de Deus em Santa Alexandrina" na entrada e no cabeçalho; o título da aba é o nome da igreja; o ícone é o brasão. |

## 5. Resultado esperado da conversa

Uma tabela `ID | Resultado | Observação`, a lista de falhas com o passo que as reproduz, e os prints das falhas. Traga as
falhas para a conversa de desenvolvimento: cada uma vira um teste automatizado antes da correção, quando der.
