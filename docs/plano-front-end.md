# Plano da fase de front-end

Decisões em [ADR 0021](adr/0021-fase-de-front-end.md). Quem usa e o visual estão em [`PRODUCT.md`](../PRODUCT.md) e
[`DESIGN.md`](../DESIGN.md). Este documento é o **roteiro**: mapa de telas por papel, fatias de entrega, a fundação e como
cada fatia é conferida. Os nomes dos endpoints são os do OpenAPI (`/docs`, com `OPENAPI_ENABLED=true`).

## 1. Quem usa, e onde

| Papel | Escopo | Dispositivo principal | O que mais faz |
|---|---|---|---|
| **Tesoureiro** | uma congregação (ou várias) | computador | lançar entrada, pedir saída, repasse, estorno, conferir saldos |
| **Secretário** | uma congregação | computador | cadastrar e atualizar membros, registrar batismo e recepção |
| **Dirigente** | uma congregação (na sede, aprova) | celular | consultar saldo, membros, pedidos; na sede, aprovar |
| **Diretoria** | igreja toda | celular | painel consolidado, fila de aprovação, trilha de auditoria |
| **Administrador** | igreja toda | computador | congregações, usuários, papéis |

A tela inicial (`/`) é **por papel**: cada pessoa cai no que mais usa. A navegação é montada das permissões de `GET /auth/me`.

## 2. Mapa de telas

Caminhos em português (como já são `/membros` e `/congregacoes`). **C** = computador, **M** = celular, **C+M** = os dois.

### Entrada e conta
| Tela | Caminho | API | Uso |
|---|---|---|---|
| Entrar | `/entrar` | `POST /auth/login` | C+M |
| Trocar senha (obrigatória no primeiro acesso) | `/trocar-senha` | `POST /auth/change-password` | C+M |
| Minha conta | `/conta` | `GET /auth/me`, `POST /auth/logout` | C+M |
| Andamento do sistema (pública) | `/andamento` | `GET /health` | C |

### Financeiro (`finance:*`)
| Tela | Caminho | API | Quem | Uso |
|---|---|---|---|---|
| Resumo financeiro (painel UC-15/16) | `/financeiro` | `GET /finance/dashboard`, `GET /finance/accounts` | `finance:read` | C+M |
| Lançamentos (lista, filtros, paginação) | `/financeiro/lancamentos` | `GET /finance/entries`, `GET /users/directory`, `GET /finance/categories` | `finance:read` | C+M |
| Nova entrada (dízimo, oferta…) | `/financeiro/lancamentos/entrada` | `POST /finance/entries/income`, `GET /finance/members/search` | `finance:write` | C |
| Pedir saída | `/financeiro/lancamentos/saida` | `POST /finance/entries/expenses` | `finance:write` | C |
| Pedir repasse (sede ↔ congregação) | `/financeiro/lancamentos/repasse` | `GET /finance/transfer-destinations`, `POST /finance/entries/transfers` | `finance:write` | C |
| Estornar / cancelar (ações na linha) | na lista | `POST /finance/entries/:id/reversal`, `…/cancel` | `finance:write` | C |
| Saldo inicial de uma conta | `/financeiro/contas` | `POST /finance/entries/opening-balances` | `finance:write` | C |
| Contas (criar, renomear, arquivar) | `/financeiro/contas` | `GET/POST/PATCH /finance/accounts` | `finance:write` | C |
| Categorias (criar, arquivar, padrão) | `/financeiro/categorias` | `GET/POST/PATCH /finance/categories`, `POST …/defaults` | `finance:write` (igreja toda) | C |
| **Fila da sede** (aprovar / recusar) | `/financeiro/aprovacoes` | `GET /finance/approvals`, `POST …/approve`, `…/reject` | `finance:approve` na sede | **M** e C |
| Extrato de contribuição de um membro | `/financeiro/membros/:id` | `GET /finance/members/:id/contributions` | `finance:read-individual` | C+M |

### Membros (`members:*`)
| Tela | Caminho | API | Uso |
|---|---|---|---|
| Lista e busca | `/membros` | `GET /members` | C+M |
| Cadastro e edição (inclui **cargo**) | `/membros/novo`, `/membros/:id/editar` | `POST /members`, `PATCH /members/:id` | C |
| Ficha (história, situação, transferência, anonimização) | `/membros/:id` | `GET /members/:id`, `POST …/status`, `…/transfer`, `…/history`, `…/anonymize` | C+M |
| Contagem por situação e congregação (no painel) | `/` (Diretoria) | `GET /members/stats` | M |

### Administração
| Tela | Caminho | API | Quem |
|---|---|---|---|
| Congregações | `/congregacoes`, `/congregacoes/nova`, `/congregacoes/:id/editar` | `/congregations…`, `GET /organization` | `organization:*` |
| Usuários | `/usuarios`, `/usuarios/novo` | `/users…` | `access:manage-users` |
| Papéis e permissões (editor) | `/papeis`, `/papeis/novo`, `/papeis/:id` | `/roles…`, `GET /roles/permissions` | `access:manage-users` |
| **Trilha de auditoria** | `/auditoria` | `GET /audit` (cursor) | `audit:read` |

## 3. Telas iniciais por papel (`/`)

- **Tesoureiro:** saldos das suas contas, pedidos pendentes seus e atalho "Nova entrada". (C)
- **Secretário:** busca de membro em destaque e atalho "Novo membro". (C)
- **Dirigente:** saldo da congregação, membros por situação, pedidos pendentes; na sede, a fila para aprovar. (M)
- **Diretoria:** painel consolidado (receita, despesa, saldo, repasses, por congregação), membros por situação e fila de
  aprovação. Duas chamadas (`/finance/dashboard` e `/members/stats`), lado a lado ([ADR 0018](adr/0018-painel-consolidado-composto-no-cliente.md)). (M)
- **Administrador:** atalhos para congregações, usuários e papéis. (C)

## 4. Fatias de entrega

Cada fatia é **vertical** (telas + lógica testada fora do React + conferência com a API real) e termina com o critério de pronto da
seção 6. A ordem é a do ADR 0021.

| # | Fatia | Conteúdo |
|---|---|---|
| **0** | **Fundação** | Tokens do `DESIGN.md` no Tailwind; casca (cabeçalho, menu lateral no computador e recolhível no celular); navegação por permissão; componentes base (seção 5); utilitários de dinheiro, data e erro; regras `jsx-a11y` ligadas; **entrar, trocar senha, conta** refeitas; `/` com um esqueleto por papel. |
| **1** | **Finanças do Tesoureiro** | Contas e categorias (com "criar padrão"), nova entrada (com busca de membro), pedir saída, saldo inicial, lista de lançamentos com filtros e paginação, cancelar e estornar. |
| **2** | **Finanças da sede** | Fila de aprovação (aprovar, recusar com motivo; **repasse como um item de duas pernas**), pedir repasse, painel financeiro, extrato do membro. |
| **3** | **Início por papel** | Os painéis da seção 3, mobile primeiro para Dirigente e Diretoria. |
| **4** | **Membros** | Lista e busca, cadastro com cargo, ficha completa, história, transferência, situação, anonimização (com o aviso de leitura auditada). |
| **5** | **Administração** | Congregações, usuários (senha temporária mostrada uma vez), editor de papéis, **trilha de auditoria**. |
| **6** | **Acabamento** | Auditoria de acessibilidade (teclado, leitor de tela, zoom), revisão dos textos de erro, estados vazios e de carregamento, atualização da página de andamento e da documentação. |

## 5. Fundação (fatia 0): o que entra

**Componentes** (`apps/web/src/ui/`, feitos à mão, sem biblioteca):

- `Button` (primário, secundário, perigo; estado "carregando"), `Field` com rótulo e erro ligados ao campo, `Input`, `Select`,
  `Textarea`, `MoneyInput` (centavos), `DateInput` (dia, sem fuso).
- `Card`/`Section`, `Badge` de situação (cor sempre com texto), `EmptyState`, `ErrorNotice` (problema da API → mensagem), `Notice`
  (informação e aviso, inclusive "este acesso é registrado").
- `DataTable` **responsiva** (tabela no computador, lista de cartões no celular), `Pagination` (por posição e por cursor).
- `ConfirmDialog` sobre `<dialog>` nativo (foco preso, `Esc`, retorno do foco), para ações destrutivas e a recusa com motivo.
- `CongregationPicker` (respeita o escopo) e `MemberSearch` (busca mínima, só para quem tem `finance:read-individual`).

**Utilitários** (puros, com teste): `formatMoney(cents)`, `parseMoney(texto) → cents` estrito (recusa o ambíguo, nunca `float`),
`formatDay('AAAA-MM-DD')` sem passar por `Date` local, `problemMessage(erro)`, `can(permissão, congregação?)`, `useUserNames(ids)` em
lote (até 50) sobre `GET /users/directory`.

**Casca:** menu lateral no computador; no celular, barra superior com menu recolhível e **alvos de toque de 44 px**. Marca: nenhuma
identidade definida ainda; nada é inventado ([`PRODUCT.md`](../PRODUCT.md), "Brand Commitments").

### Como a fatia 0 ficou (entregue)

- **Feito:** tokens no `index.css` (`@theme`), casca (`shell/AppShell.tsx`, `shell/PublicLayout.tsx`), menu por permissão
  (`shell/navigation.ts`), entrar, trocar senha, minha conta e **Início** em `/` (andamento passou para `/andamento`), `Notice`,
  `Badge`, `Icon`, classes de botão (inclusive perigo) e de campo com tokens, `formatMoney`/`parseMoney`. As telas antigas já
  herdam os tokens pelas classes compartilhadas.
- **Fica para a fatia em que tiver a primeira tela de verdade** (componente sem uso é palpite de API): `DataTable`, `Pagination`,
  `MoneyInput`, `DateInput`, `ConfirmDialog`, `CongregationPicker`, `MemberSearch` e `useUserNames` entram na fatia 1. O dia sem
  fuso já existe (`formatDate` em `members/form.ts`) e será reaproveitado; o erro da API já chega traduzido no `ApiError.message`.
- **Lint:** plugins `react` e `jsx-a11y` ligados no nível padrão (avisos), conferidos com um arquivo de prova. A regra
  `prefer-tag-over-role` foi desligada: ela troca `role="status"` por `<output>`, que é para resultado de cálculo em formulário,
  não para "Carregando…" ou um aviso.
- **Depois de entrar** a pessoa cai no Início (`safeRedirect` passou a voltar para `/`, não mais para `/conta`).

### Como a fatia 1 ficou (entregue)

- **Telas:** `/financeiro/lancamentos` (filtros por conta, categoria, situação e período; paginação; tabela no computador e
  cartões no celular; quem pediu pelo diretório de usuários), `/financeiro/lancamentos/entrada` e `/saida` (um só formulário em
  dois modos; a entrada liga um membro só para quem tem `finance:read-individual`, com busca a partir de 2 letras) e
  `/financeiro/contas` (contas com saldo confirmado, criar, renomear, arquivar e reativar, **saldo inicial** num diálogo;
  categorias por sentido, criar, arquivar e "criar as padrão", só para quem lança na igreja toda).
- **Ações na linha:** "Cancelar" (pendente, para quem pediu ou lança na congregação) e "Estornar" (confirmado, comum ou saldo
  inicial, sem estorno ativo), com o motivo num diálogo. As regras de tela estão em `finance/logic.ts`, testadas, com 8 mutantes
  mortos.
- **Componentes que nasceram aqui:** `ConfirmDialog` (`<dialog>` nativo; devolve o foco a quem abriu mesmo quando a tela o tira de
  cena ainda aberto, inclusive no modo estrito do React) e `MoneyField` (texto com `inputMode="decimal"`, nunca `type="number"`).
  `DataTable`, `Pagination` e `CongregationPicker` genéricos **não** foram criados: a única tabela é a de lançamentos, e o seletor
  de congregação é um `<select>` filtrado pelas permissões. Nascem quando houver o segundo uso.
- **Conferida no navegador contra a API real**, numa segunda instância (API na 3100, web na 5175) apontada para o banco de teste
  `igreja_test`: categorias padrão, conta, saldo inicial, valor ambíguo recusado, entrada, estorno (e o estorno cancelado
  liberando outro), cancelamento, pedido de saída, filtro, foco do diálogo e celular. **Não conferido no navegador:** um
  Tesoureiro de UMA congregação (as regras de escopo estão cobertas pelos testes de `logic.ts`).

### Como a fatia 2 ficou (entregue)

- **Telas:** `/financeiro/aprovacoes` (a fila da sede em cartões; o repasse é **um** item com as duas pernas, "sai de" e "entra
  em"; aprovar com confirmação, recusar com motivo obrigatório; quem pediu vê "outra pessoa da sede decide" em vez dos botões),
  `/financeiro/lancamentos/repasse` (origem entre as contas em que a pessoa lança; destinos vindos da API, que aplica a regra
  congregação ↔ sede), `/financeiro` (resumo do período: receita, despesa, resultado, saldo, repasses e saldos iniciais à parte,
  por categoria com barras em CSS, por congregação, por conta e pedidos pendentes) e `/financeiro/contribuicoes` (busca do
  membro e extrato, com o aviso de leitura auditada e o filtro "últimos 12 meses").
- **Menu:** "Aprovações" só para quem tem `finance:approve` **na sede** (a sede vem da lista de congregações; sem ela, o item não
  aparece). "Resumo financeiro" para `finance:read`; "Contribuições" para `finance:read-individual`.
- **Regras de tela** em `finance/logic.ts`, testadas: `groupApprovals`, `canDecide`, `requestLabel`, `validateTransfer` e
  `toTransferRequest`. Mutação manual: 7 mutantes; o único sobrevivente ("sede desconhecida") revelou um caso sem teste (quem
  aprova na igreja toda sem sede conhecida) e ganhou o teste.
- **Conferida contra a API real** no banco de teste, com três pessoas (Administrador, Diretoria e Tesoureiro da Norte) criadas por
  um script de semente: fila com 4 itens para 5 lançamentos; saldo insuficiente recusado dentro do diálogo; repasse aprovado nas
  duas pernas; recusa sem motivo barrada; saldos do resumo conferidos à mão (sede R$ 1.200, Norte R$ 300); extrato e as leituras
  registradas na trilha; o Tesoureiro sem "Aprovações" e com o 403 da API ao abrir a fila à mão.

### Como a fatia 3 ficou (entregue)

- **Decisão: a tela inicial é a soma de blocos por permissão**, não uma tela por papel (`shell/home.ts`, `homeBlocksFor`). Resolve a
  pergunta em aberto de quem tem vários papéis (vê tudo o que pode, sem regra de qual vence) e funciona com papéis personalizados
  (ADR 0019), que o código não conhece pelo nome. Alternativa descartada: "o papel de maior escopo vence", que esconderia, por
  exemplo, a busca de membros de quem é Tesoureiro e Secretário ao mesmo tempo.
- **Blocos, nesta ordem** (a fila primeiro, porque pede ação): **Aprovações da sede** (quantos pedidos e os três mais recentes;
  decidir continua na fila, com o diálogo), **Financeiro do mês** (receita, despesa e saldo; por congregação para quem vê a igreja
  toda, por conta para quem vê uma congregação; "Nova entrada" para quem lança), **Seus pedidos aguardando a sede** (só os que a
  própria pessoa pediu), **Membros** (contagem por situação, busca pelo nome e "Novo membro" para quem cadastra) e
  **Administração** (atalhos conforme `access:manage-users` e `organization:manage`). No fim, "Todas as áreas", os itens do menu.
- **Busca de membro sem dado pessoal na URL:** o nome digitado vai para `/membros` pelo estado da navegação (ADR 0006).
- **Atalho consciente:** "Seus pedidos" filtra no navegador os 100 pendentes mais recentes (`shortcut:` no código); se a fila
  crescer, a API ganha o filtro por quem pediu.
- **Conferida por teste de ponta a ponta** (`apps/web/e2e/inicio.e2e.ts`), que parte do que o teste do financeiro deixou: o
  Tesoureiro da Norte pede uma saída e a vê no início; a Diretoria vê a fila primeiro, o consolidado (R$ 1.310,00) e os membros; o
  Administrador vê tudo, mas não o pedido alheio em "seus pedidos"; o Dirigente, só a Norte; o Secretário, só membros. No celular,
  sem rolagem lateral. Mutação manual: "aprovar em qualquer lugar" (pego pelo teste de unidade) e "seus pedidos sem filtro" (pego
  pelo ponta a ponta).

### Como a fatia 4 ficou (entregue)

- **Ponto de partida:** as telas de membros já existiam (feitas antes da fase de front-end): lista com busca e filtros, cadastro e
  edição, ficha com história, mudança de situação, registro de batismo e recepção, transferência e anonimização. A fatia fechou o
  que faltava em vez de refazer.
- **Cargo** (membro, auxiliar, diácono, diaconisa, presbítero, evangelista, pastor): no cadastro (padrão "Membro"), na edição e
  na ficha. Estava no backend desde o ADR 0015 e a web ainda não mostrava nem enviava.
- **Padrões do sistema:** cores pelos tokens do `DESIGN.md` (em vez de `slate`/`emerald`/`amber` crus), título da página em `h1`,
  avisos com o `Notice`, situação com o `Badge`, a transferência confirmada pelo `ConfirmDialog` (antes era `window.confirm`) e uma
  mensagem de confirmação depois de cada ação (situação, história, transferência, anonimização).
- **Anonimizar é da igreja toda:** a API só oferece a quem tem `members:anonymize` sem congregação (irreversível, decisão da
  liderança). O Dirigente de uma congregação edita os membros dela, mas não anonimiza; o teste de ponta a ponta confere os dois.
- **Conferida por teste de ponta a ponta** (`apps/web/e2e/membros.e2e.ts`): o Secretário busca, cadastra um diácono (com os erros
  de campo), muda o cargo, a situação, registra o batismo e transfere (com "Voltar" no diálogo); o Dirigente da Norte só vê a Norte
  e tem a ficha da Sede negada; o Administrador anonimiza digitando a palavra e o membro some da lista; o Tesoureiro tem `/membros`
  negado; no celular, sem rolagem lateral. Mutação manual: cargo fora do pedido de edição (pego pelo teste de unidade) e
  "anonimizar para todos" (pego pelo ponta a ponta).
- **Ficou para a fatia 5:** Congregações e Usuários ainda usam as cores cruas; entram junto com o resto da administração.

### Como a fatia 5 ficou (entregue)

- **Editor de papéis** (`/papeis`, `/papeis/novo`, `/papeis/:id`, ADR 0019): lista com "Papel padrão" ou "Personalizado"; o
  padrão só se consulta (as permissões com a descrição do catálogo); o personalizado tem nome e caixas de seleção agrupadas por
  módulo, a partir de `GET /roles/permissions` (o curinga e gerir acessos nem aparecem). Excluir pede confirmação e mostra o 409
  da API quando o papel ainda está com alguém. Regras de tela em `roles/logic.ts`, testadas.
- **Trilha de auditoria** (`/auditoria`, ADR 0017): para quem tem `audit:read` na igreja toda. Filtros por módulo e período (o
  dia vira o intervalo de instantes UTC no fuso de quem usa), "Só desta pessoa" e "Carregar mais" por cursor. As ações aparecem
  em português; um código novo, sem texto, aparece como está. Regras em `audit/logic.ts`, testadas.
- **Falha corrigida: Diretoria pela tela.** A criação de usuário e a atribuição de papel obrigavam a escolher uma congregação para
  qualquer papel que não fosse o de Administrador, então não dava para criar pela tela alguém da Diretoria para a igreja toda (e,
  sem isso, a Diretoria não alcança a sede). O campo virou "Onde o papel vale", com "A igreja toda" como primeira opção, que a API
  sempre aceitou. Achada ao escrever o teste de ponta a ponta, que agora cria essa pessoa pela tela e confere que ela vê a fila.
- **Padrões do sistema em Congregações e Usuários:** tokens do `DESIGN.md`, títulos em `h1`, `Badge`, e as confirmações
  (desativar, mudar a sede, redefinir senha, desativar usuário, remover papel) no `ConfirmDialog`. Não sobrou `window.confirm`.
- **Conferida por teste de ponta a ponta** (`apps/web/e2e/administracao.e2e.ts`): Diretoria criada pela tela entra, troca a
  senha e vê "Aprovações"; papel padrão só leitura; papel novo com validação, criado, alterado, atribuído ao Secretário (que passa
  a ver o financeiro na hora), recusado na exclusão enquanto em uso, tirado e excluído; trilha filtrada por módulo, período e
  pessoa, com a própria consulta registrada; Tesoureiro sem acesso; celular sem rolagem lateral. Mutação manual: limite do nome
  do papel e período invertido (pegos pelos testes de unidade).

### Como a fatia 6 ficou (entregue)

- **Auditoria automática de acessibilidade** (`apps/web/e2e/acessibilidade.e2e.ts`, adendo ao ADR 0022): o axe-core passa por
  todas as telas, já com dados, e confere as regras WCAG 2.2 A e AA; cada tela também é aberta a 320 px de largura para conferir o
  reflow (WCAG 1.4.10, o mesmo que zoom de 400%). Um diálogo aberto também é auditado. A varredura navega pelo roteador (sem
  recarregar), para não esbarrar no limite de renovação de sessão da API. Resultado: **nenhuma violação** nas telas;
  a única falha achada foi a página de andamento sem título principal (`h1`). Para provar que a auditoria enxerga, o contraste
  de um selo foi sabotado de propósito e o axe acusou na hora.
- **Página de andamento** atualizada: título principal, cores pelos tokens, os estados reais (17 de 18 casos de uso concluídos,
  conferidos de ponta a ponta contra o PostgreSQL; UC-03 em parte, sem o convite por link; UC-08 planejado, sem o armazenamento
  de arquivos) e a legenda nova ("Concluído" agora significa conferido pelo `pnpm e2e`).
- **Textos de erro:** o vocabulário já era um só ("Não foi possível… Tente novamente."). Corrigida a tela inicial, que mostrava
  a mensagem crua de qualquer erro (um erro de rede ou de programação viria em inglês); agora, como nas outras telas, só a
  mensagem da API vai para a tela. Unificadas as duas versões de "concluir".
- **Cores cruas restantes** trocadas pelos tokens (andamento, carregando da sessão, erro de campo). Ficam de propósito, em
  `ui/styles.ts`, a borda vermelha do campo inválido (escura o bastante para o contraste de 3:1 de contornos, que o token claro
  `alert-line` não alcança) e o vermelho sólido do botão de perigo, que ainda não tem token no `DESIGN.md`.
- **O que a automação não cobre** e segue para conferência humana: leitor de tela de verdade (NVDA no Windows) lendo os fluxos
  principais, e a clareza dos textos com quem vai usar (a Diretoria e os tesoureiros da igreja).

## 6. Como cada fatia é conferida (critério de pronto)

1. `format:check`, `lint` (com `jsx-a11y`), `typecheck`, `test` e `build` passam. A lógica nova tem teste, e os pontos críticos
   passam por **mutação manual** (como no backend).
2. **Fluxo completo no navegador**, contra uma API simulada (eu, nesta máquina) e, **no seu computador com Docker, contra a API
   real** com PostgreSQL. Cada fatia traz um roteiro curto de "o que clicar e o que deve acontecer".
3. **Roteiro de acessibilidade:** só teclado do começo ao fim; foco sempre visível; leitor de tela lê rótulo, erro e estado;
   zoom a 200% sem perder função; contraste conferido; cor nunca sozinha.
4. **Dois tamanhos:** conferido em computador e em celular (viewport estreito), nas telas marcadas **M**.
5. **Escopo e papel:** conferido com pelo menos dois papéis (o que um vê e o outro não), e com um usuário sem permissão (o botão
   não aparece e, se a rota for aberta à mão, a API devolve 403 e a tela mostra a mensagem).
6. A documentação é atualizada (`docs/README.md`, `casos-de-uso-mvp.md`, `andamento/casos-de-uso.ts`).

## 7. Pequenos ajustes de backend previstos (descobertos ao desenhar as telas)

- ✅ **Lançamento já estornado (feito na fatia 1):** toda visão de lançamento traz `reversedBy`, o id do estorno PENDENTE ou
  CONFIRMADO (a mesma regra que barra um segundo estorno), ou `null`. Vem de `EntryRepository.findActiveReversals`, uma consulta
  só por página, com teste de contrato no fake e no PostgreSQL e mutação manual.
- Nada mais bloqueia o início: nomes de usuário já têm o diretório ([ADR 0020](adr/0020-diretorio-minimo-de-usuarios.md)), nomes de
  congregação vêm de `/congregations` (o Tesoureiro tem `organization:read`), e nomes de categoria de `/finance/categories`.

## 8. Em aberto

- **Identidade visual** (nome, logo, cores) da igreja: segue sem definição; o sistema continua neutro.
- **Testes de componente:** fora desta fase. **Ponta a ponta:** adotado ([ADR 0022](adr/0022-testes-de-ponta-a-ponta-com-playwright.md)).
- **Documentos e foto do membro (UC-08)** e **convite por link (UC-03)**: backend ainda não existe; entram como telas extras.
- **Exportação e relatórios** (versão 1.1) e **portal do membro** (2.0): fora do MVP.
- ✅ **Primeira tela por papel quando uma pessoa tem vários papéis:** resolvida na fatia 3 (soma dos blocos por permissão).
