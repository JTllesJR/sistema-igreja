# Documentação — Sistema de Gestão de Igreja

Fonte dos requisitos: `PRD_Sistema_Igreja.pdf`. Esta pasta traduz o PRD em decisões e modelos que guiam o código.

Para uma explicação com desenhos, comece pelo [guia visual de engenharia](diagramas/README.md): arquitetura,
casos de uso, modelo ER, sequências, atividades e estados, distinguindo implementação e planejamento.

## Ordem de leitura
1. [Glossário](glossario.md) — a linguagem comum do domínio.
2. [Casos de uso do MVP](casos-de-uso-mvp.md) — o que será construído primeiro e as perguntas em aberto para a igreja.
3. [Modelo de domínio](modelo-dominio.md) — entidades, relacionamentos e módulos.
4. [Arquitetura do código](arquitetura-do-codigo.md) — pastas, camadas e regras de dependência de cada módulo.
5. ADRs (registros de decisão de arquitetura):

| # | Decisão | Status |
|---|---|---|
| [0001](adr/0001-monolito-modular.md) | Monólito modular | aceita |
| [0002](adr/0002-stack-typescript.md) | Stack TypeScript de ponta a ponta | aceita |
| [0003](adr/0003-multi-tenancy-desde-o-inicio.md) | Multi-tenancy no modelo desde o início | aceita |
| [0004](adr/0004-rbac-com-escopo.md) | RBAC com escopo de congregação | aceita |
| [0005](adr/0005-dinheiro-e-lancamentos-imutaveis.md) | Dinheiro em centavos e lançamentos imutáveis | aceita |
| [0006](adr/0006-lgpd-dados-sensiveis.md) | LGPD e dados sensíveis | aceita |
| [0007](adr/0007-hospedagem-adiada.md) | Hospedagem | adiada |
| [0008](adr/0008-ferramentas-de-desenvolvimento.md) | Ferramentas de desenvolvimento e política de dependências | aceita |
| [0009](adr/0009-modulo-organization.md) | Módulo `organization`: agregado, ordem de construção e integridade | aceita |
| [0010](adr/0010-identity-access-minimo.md) | `identity-access` mínimo: usuários, senha, sessões e papéis | aceita |
| [0011](adr/0011-camada-http.md) | Camada HTTP: validação, autenticação, erros e endurecimento | aceita |
| [0012](adr/0012-web-react-vite-tailwind.md) | Web: React, Vite e Tailwind | aceita |
| [0013](adr/0013-modulo-members-e-auditoria.md) | Módulo `members` e a trilha de auditoria | aceita |
| [0014](adr/0014-usuarios-papeis-padrao-e-senha-temporaria.md) | Usuários, papéis padrão e senha temporária (UC-02/03 enxuto) | aceita |
| [0015](adr/0015-modulo-finance.md) | Módulo `finance`: contas, lançamentos imutáveis, aprovação da sede e repasse | aceita |
| [0016](adr/0016-openapi-a-partir-dos-controllers.md) | OpenAPI gerado dos controllers reais, com Swagger UI desligada por padrão | aceita |
| [0017](adr/0017-consulta-a-trilha-de-auditoria.md) | Consulta à trilha de auditoria (UC-04): `audit:read`, cursor e a consulta também auditada | aceita |
| [0018](adr/0018-painel-consolidado-composto-no-cliente.md) | Painel consolidado (UC-16): contagem de membros no `members`, composição no cliente | aceita |
| [0019](adr/0019-editor-de-papeis-e-catalogo-de-permissoes.md) | Editor de papéis (UC-02) e catálogo de permissões montado na raiz | aceita |
| [0020](adr/0020-diretorio-minimo-de-usuarios.md) | Diretório mínimo de usuários: ids viram e-mails nas telas do financeiro e da trilha | aceita |
| [0021](adr/0021-fase-de-front-end.md) | Fase de front-end: ordem, fundação e padrões (WCAG 2.2 AA, componentes à mão) | aceita |
| [0022](adr/0022-testes-de-ponta-a-ponta-com-playwright.md) | Testes de ponta a ponta no navegador com Playwright (instância própria, igreja nova a cada execução) | aceita |
| [0023](adr/0023-identidade-visual-e-nome-do-usuario.md) | Identidade visual do brasão (marinho e dourado, Inter e Cinzel) e nome do usuário | aceita |
| [0024](adr/0024-modulo-calendar-agenda.md) | Módulo `calendar` (Agenda): hora de parede, repetição por regra com exceções, conflito que avisa | aceita |
| [0025](adr/0025-modulo-sunday-school-ebd.md) | Módulo `sunday-school` (EBD): caixa próprio, chamada por nome, mandatos com histórico, papel "Secretário da EBD" | aceita |
| [0026](adr/0026-usuario-ligado-ao-membro.md) | Usuário ligado ao membro: opcional, garantido pelo banco, sem dependência entre os módulos | aceita |
| [0027](adr/0027-modulo-canteen-cantina.md) | Módulo Cantina: caixa próprio, baixa manual de estoque, fiado com prazo de um mês e papel só da Cantina, celular primeiro | aceita |
| [0028](adr/0028-homologacao-na-rede-de-casa.md) | Homologação na rede de casa: `pnpm homologacao`, banco próprio, sem hospedar | aceita |
| [0030](adr/0030-tutorial-de-primeiro-acesso.md) | Tutorial de primeiro acesso: cartões por papel padrão, "já viu" guardado no servidor, rever em Minha conta | aceita |
| [0029](adr/0029-armazenamento-de-arquivos-no-banco.md) | Arquivos no PostgreSQL (`bytea`) atrás da porta `FileStorage`; foto de perfil primeiro, recortada no navegador | aceita |
| [0031](adr/0031-importacao-por-planilha.md) | Importação por planilha Excel: lida no navegador, prévia linha a linha, tudo ou nada; membros primeiro | aceita |
| [0032](adr/0032-visual-vivo-e-barra-inferior.md) | Visual vivo, celular primeiro: cores de apoio, barra inferior com ação central, animação curta em CSS | aceita |
| [0033](adr/0033-cantina-pedidos-clientes-categorias-fotos.md) | Cantina: pedido separado da venda, clientes da Cantina, categorias e fotos dos produtos (fatias 1 e 2 feitas) | aceita |
| [0034](adr/0034-padroes-de-tela-no-celular.md) | Padrões de tela no celular: entrada compacta, cabeçalho fixo com o voltar, filtros e ações em folha | aceita |
| [0035](adr/0035-o-dia-de-hoje-e-o-de-brasilia.md) | O "dia de hoje" é o de Brasília, não o do UTC | aceita |

## Como usar os ADRs
Toda decisão estrutural nova vira um ADR curto (contexto, decisão, alternativas, consequências). Se uma decisão mudar,
não se apaga o ADR antigo: cria-se um novo marcando o anterior como *substituído*.

## Roadmap (do PRD, ajustado)
| Fase | Conteúdo |
|---|---|
| **MVP** | Login, RBAC com escopo, organização/congregações (mínimo), membros, finanças básicas, dashboards |
| **1.1** | Relatórios à sede, painel por congregação, comunicação interna, relatórios avançados e exportação |
| **1.2** | App mobile, notificações push e e-mail |
| **2.0** | PIX, portal do membro, fluxo de caixa avançado |

## Andamento
- ✅ **Fase 0 — Fundação conceitual:** glossário, casos de uso, modelo de domínio, ADRs 0001–0007.
- ✅ **Fase 1 — Esqueleto técnico:** monorepo, Prisma + migration inicial, NestJS com `/health`, lint, testes
  unitários e de integração, CI. Validada localmente com Docker (PostgreSQL 17) e no CI do GitHub.
- 🔄 **Fase 2 — Módulos de negócio:** `organization` desenhado ([ADR 0009](adr/0009-modulo-organization.md)).
  **Camadas `domain`, `application` e `infrastructure` implementadas e testadas** (agregado, 8 casos de uso,
  migration com os índices, repositório Prisma validado pelo mesmo teste de contrato do repositório em memória,
  gerador UUID v7 e módulo Nest) e o **comando de linha do UC-17** (`pnpm cli create-organization`). Falta apenas
  a `presentation` HTTP, que espera o login.

- 🔄 **`identity-access` mínimo** ([ADR 0010](adr/0010-identity-access-minimo.md)): **camadas `domain`, `application`
  e `infrastructure` implementadas e testadas**: login, renovação com rotação e detecção de reuso, logout, usuário
  atual, política de acesso, trocar senha e criar administrador, com argon2id embutido, JWT (`jose`), 5 tabelas no
  PostgreSQL e os mesmos testes de contrato dos fakes passando no banco real. O **comando do operador**
  (`pnpm cli create-administrator`, senha por prompt oculto ou `--password-stdin`) também está pronto. Falta a camada HTTP
  dos endpoints.

- 🔄 **Camada HTTP** ([ADR 0011](adr/0011-camada-http.md)), em quatro passos. **(a) Base pronta:** erros em
  `application/problem+json` com tabela código→status auditada por teste, `ZodValidationPipe`, `helmet`, CORS com lista
  de origens, limite do corpo, limite de taxa por IP e `X-Request-Id`. **(b) Autenticação pronta:** `/auth/login`,
  `/auth/refresh`, `/auth/logout`, `/auth/me` e `/auth/change-password`, refresh em cookie `httpOnly`, guard global que
  nega por padrão, `@Public`, `@RequirePermission` e limites de taxa por rota. **(c) Congregações pronto:**
  `/organization` e `/congregations` (listar, criar, editar, desativar, reativar, designar sede), com permissões
  `organization:read` e `organization:manage` (esta exige a igreja toda). **(d) OpenAPI pronto** ([ADR 0016](adr/0016-openapi-a-partir-dos-controllers.md)): `/openapi.json` e a interface `/docs`,
  geradas dos controllers reais (51 rotas, com permissão, entrada e resposta), **desligadas por padrão** (`OPENAPI_ENABLED=true`
  em desenvolvimento); rota sem `@ApiDoc` derruba os testes.

- ✅ **Web inicial** ([ADR 0012](adr/0012-web-react-vite-tailwind.md)): `apps/web` (React + Vite + Tailwind) com a
  página **Andamento do sistema**: saúde da API e do banco ao vivo (contrato compartilhado) e o estado dos 18 casos de
  uso. Sobe com `pnpm dev` em `http://localhost:5173`. **Login na web:** telas `/entrar` e `/conta` (protegida), sessão
  com token de acesso só em memória e renovação automática; verificado no navegador contra uma API simulada, ainda
  não contra a API real com banco.

- ✅ **Módulo `members` e auditoria** ([ADR 0013](adr/0013-modulo-members-e-auditoria.md)), fatia vertical inteira: cadastro, edição,
  lista e busca, ficha, história (batismo, recepção), mudança de situação, transferência entre congregações e
  **anonimização (LGPD)**, com API, banco e telas. Permissões `members:read`, `members:write` (por congregação) e
  `members:anonymize` (igreja toda); o escopo chega até a consulta ao banco e membro fora do escopo responde 404. A
  **trilha de auditoria** é somente-anexação (gatilho no banco), registra leituras ANTES de devolver (falha fechada) e
  nunca guarda dado pessoal. Testado com repositórios em memória (inclusive duas igrejas e a falha da trilha) e com
  mutação manual; **a migration, o repositório Prisma e o gatilho só serão exercitados no CI** (sem Docker nesta máquina).

- ✅ **Usuários e papéis, versão enxuta** ([ADR 0014](adr/0014-usuarios-papeis-padrao-e-senha-temporaria.md)): etapas 1, 2 e 3 prontas
  (papéis padrão e `GET /roles`; usuários, atribuições e a regra do último Administrador travada no banco; criar usuário
  com senha temporária, troca obrigatória aplicada no guard e reset de senha) e (4) as **telas na web**: lista de usuários,
  novo usuário com senha temporária mostrada uma vez, atribuir e remover papel, desativar, redefinir senha e a troca
  obrigatória no primeiro acesso. Verificado contra uma API simulada; falta só o banco real (CI).

- ✅ **Módulo `finance`, backend** ([ADR 0015](adr/0015-modulo-finance.md)): contas e categorias, entrada (vale na hora),
  saída, saldo inicial, repasse com a sede e estorno (todos **pendentes** até outra pessoa da sede aprovar), painel
  financeiro (UC-15/16) e extrato de contribuição por membro. Dinheiro em centavos inteiros; lançamento imutável depois
  de decidido (gatilho no banco); **quem pede nunca aprova** (domínio e `CHECK`); o saldo nunca fica negativo, nem com
  aprovações simultâneas (linhas de conta travadas); quem contribuiu só aparece com `finance:read-individual` e toda
  leitura que o revela é auditada antes de devolver (falha fechada). Papéis padrão novos **Tesoureiro** e **Diretoria**
  (e o Dirigente ganha o financeiro da congregação); os papéis de sistema já existentes são sincronizados com o código.
  **Backend apenas, sem telas** (veja "Front-end" abaixo). Testado com repositórios em memória (duas igrejas, escopo,
  trilha, falha da trilha) e com mutação manual; **a migration, o gatilho, o `FOR UPDATE` e os repositórios Prisma só
  serão exercitados no CI** (sem Docker nesta máquina).
- ✅ **Cargo do membro** (backend): `MEMBER`, `AUXILIARY`, `DEACON`, `DEACONESS`, `PRESBYTER`, `EVANGELIST` e `PASTOR`
  (lista da igreja), no cadastro e na ficha; fica fora da lista de busca (dado sensível).
- ✅ **Consulta à trilha de auditoria, backend (UC-04)** ([ADR 0017](adr/0017-consulta-a-trilha-de-auditoria.md)): `GET /audit`, do
  mais recente ao mais antigo, com filtros por quem fez, dado afetado, ação, módulo e período e **página por cursor** (a
  trilha só cresce). Exige `audit:read` para a **igreja toda** (Administrador e Diretoria); a **própria consulta é registrada
  antes de devolver** (só os nomes dos filtros) e falha fechada. Contrato de repositório em memória e PostgreSQL; a migration do
  índice por autor só roda no CI.
- ✅ **Painel consolidado, backend (UC-16 completo)** ([ADR 0018](adr/0018-painel-consolidado-composto-no-cliente.md)):
  `GET /members/stats` conta os membros por situação e congregação (só números, `GROUP BY` no banco), no escopo de
  `members:read`, sem anonimizados e auditado antes de devolver. A parte financeira continua em `GET /finance/dashboard`; o
  painel da Diretoria compõe as duas. Contrato do repositório validado no PostgreSQL local, com mutação manual.
- ✅ **Editor de papéis, backend (UC-02)** ([ADR 0019](adr/0019-editor-de-papeis-e-catalogo-de-permissoes.md)): catálogo de
  permissões montado na raiz a partir de cada módulo (`GET /roles/permissions`), e criar, editar e excluir papéis
  personalizados (`POST`, `PATCH` e `DELETE /roles`). Papel personalizado nunca tem `*` nem `access:manage-users`; papel
  padrão não muda; papel atribuído não se exclui (o banco garante, sem migration nova). Tudo auditado. Validado no PostgreSQL
  local, com 19 mutantes mortos.
- ✅ **Diretório mínimo de usuários, backend** ([ADR 0020](adr/0020-diretorio-minimo-de-usuarios.md)): `GET /users/directory?ids=…` troca
  os ids de `requestedBy`, `decidedBy` e `actorId` por e-mail e situação, **só dos ids pedidos** (até 50) e **só da igreja do
  token**, para a tela da sede, os lançamentos e a trilha mostrarem **quem**. Basta ter alguma permissão que já mostra ids de
  usuário (`finance:read`, `finance:approve`, `audit:read` ou `access:manage-users`); não é uma lista de usuários.

## Front-end: as telas atuais são só uma AMOSTRA
Decisão do dono do projeto (2026-10-22): **o backend de todos os módulos vem primeiro**, e o front-end será uma fase
própria, para todos os módulos de uma vez. As telas que existem hoje (login, congregações, membros, usuários e papéis)
foram feitas para provar a arquitetura de ponta a ponta e podem ser refeitas; não há telas de finanças. Isso também deixa
o desenho visual mais consistente, porque será pensado sobre a API completa.

- ✅ **Fatia 0, fundação** ([plano](plano-front-end.md), seção 4): tokens do `DESIGN.md` no Tailwind (`index.css`), regras de
  acessibilidade `jsx-a11y` no lint da web, casca com menu lateral no computador e menu recolhível no celular montados pelas
  permissões (`shell/navigation.ts`, testado), entrar, trocar senha e minha conta refeitas, tela **Início** em `/` com atalhos
  por papel, andamento movido para `/andamento`, `parseMoney`/`formatMoney` estritos em centavos (testados e com mutação manual).
  Conferida no navegador contra uma API simulada (Tesoureiro e Administrador, celular e computador, só teclado) e, pelo dono
  do projeto, contra a API real com o banco (2026-10-25).
- ✅ **Fatia 1, Finanças do Tesoureiro** ([plano](plano-front-end.md), "Como a fatia 1 ficou"): lançamentos com filtros, nova
  entrada (com membro opcional), pedir saída, contas (saldo inicial, renomear, arquivar) e categorias, cancelar e estornar na
  própria linha. No backend, `reversedBy` em todo lançamento, para a tela só oferecer "Estornar" quando cabe. Conferida no
  navegador contra a API real, no banco de teste.
- ✅ **Fatia 2, Finanças da sede** ([plano](plano-front-end.md), "Como a fatia 2 ficou"): fila de aprovação (repasse como um item
  de duas pernas, recusa com motivo), pedir repasse, resumo financeiro do período e extrato de contribuição do membro (leitura
  auditada). Só web; conferida contra a API real com Administrador, Diretoria e Tesoureiro de uma congregação.
- ✅ **Testes de ponta a ponta** ([ADR 0022](adr/0022-testes-de-ponta-a-ponta-com-playwright.md)): o roteiro das fatias 1 e 2 roda
  sozinho no Chrome (`pnpm e2e:ver` para assistir), numa igreja nova a cada execução, no banco de teste.
- ✅ **Fatia 3, Início por papel** ([plano](plano-front-end.md), "Como a fatia 3 ficou"): a tela inicial soma os blocos que as
  permissões alcançam (fila da sede, financeiro do mês, seus pedidos, membros por situação com busca, administração), com teste de
  ponta a ponta para cada papel.
- ✅ **Fatia 4, Membros** ([plano](plano-front-end.md), "Como a fatia 4 ficou"): cargo no cadastro, na edição e na ficha; telas no
  padrão do `DESIGN.md`; transferência confirmada em diálogo; teste de ponta a ponta do Secretário, do Dirigente e da anonimização.
- ✅ **Fatia 5, Administração** ([plano](plano-front-end.md), "Como a fatia 5 ficou"): editor de papéis, trilha de auditoria,
  congregações e usuários no padrão visual, e a correção que permite criar pela tela um papel para a igreja toda (a Diretoria).
- ✅ **Fatia 6, Acabamento** ([plano](plano-front-end.md), "Como a fatia 6 ficou"): auditoria automática de acessibilidade em todas
  as telas (WCAG 2.2 AA pelo axe-core, reflow a 320 px), página de andamento atualizada e revisão dos textos de erro.
- ✅ **Identidade e acertos depois do teste do dono do projeto** ([ADR 0023](adr/0023-identidade-visual-e-nome-do-usuario.md)):
  marinho e dourado do brasão, fontes Inter e Cinzel guardadas no projeto, entrada e início refeitos, menu com um só item aceso e
  barra lateral fixa, e o **nome** do usuário (coluna nova, `PATCH /auth/me`, obrigatório para quem a tela cria).
- ✅ **Agenda** ([ADR 0024](adr/0024-modulo-calendar-agenda.md)), primeiro módulo complementar: eventos únicos e repetidos
  (semanal, mensal, anual) com exceção por data, aviso de conflito de local e horário, visões de semana, mês e ano com filtros e
  a versão para imprimir como relatório do período. Teste de contrato, de integração e de ponta a ponta (`--project agenda`).
  Ficam para depois: notificações (AGE-06), agenda pública (AGE-07) e exportação em Excel.
- ✅ **EBD, fatia 3 de 3: caixa e revistas** ([ADR 0025](adr/0025-modulo-sunday-school-ebd.md), revisto): o caixa da EBD soma
  os lançamentos avulsos (imutáveis no banco, com estorno) e as ofertas dos domingos **fechados**, calculadas e não gravadas;
  o Tesoureiro o consulta pela permissão `sunday-school:cash-read`, sem ver alunos. Revistas com estoque por trimestre.
  **O módulo EBD está completo** (fatias 1 a 3).
- ✅ **EBD, fatia 2 de 3: o domingo** ([ADR 0025](adr/0025-modulo-sunday-school-ebd.md)): chamada por nome em cada classe (só
  quem estava matriculado na data), visitantes e oferta; fechamento pelo secretário (`sunday-school:close`) e reabertura com
  motivo; Relatório Dominical com o título exato, os cargos vigentes na data e a comparação com o domingo anterior.
- ✅ **EBD, fatia 1 de 3: cadastros** ([ADR 0025](adr/0025-modulo-sunday-school-ebd.md)): classes (arquivar em vez de apagar),
  alunos membros (só o id; o nome vem do cadastro de membros, com a leitura auditada) e não membros (nome e telefone, anonimizáveis),
  matrícula com histórico, professores por classe e mandatos dos cargos sem sobreposição. Papel padrão novo **Secretário da EBD**,
  sem nada do financeiro.
- ✅ **Usuário ligado ao membro** ([ADR 0026](adr/0026-usuario-ligado-ao-membro.md)): a conta pode apontar para a ficha da
  pessoa (opcional; um membro, no máximo uma conta). "Dar acesso ao sistema" na ficha, "Ligar a um membro" na lista de usuários,
  e `memberId` no `/auth/me` para as próximas telas de "meus dados".
- ✅ **Cantina, fatia 1 de 3: cardápio e estoque** ([ADR 0027](adr/0027-modulo-canteen-cantina.md)): produtos com preço,
  insumos com unidade, custo e estoque mínimo (alerta), e movimentos de compra, consumo e perda (com motivo), sem deixar o saldo
  negativo. Papel padrão novo **Cantina**, que só enxerga a Cantina (o menu tem só ela e o Início leva direto a ela). Telas
  pensadas para o celular, com o e2e rodando a 375×812.
- ✅ **Cantina, fatia 2 de 3: caixa rápido e fiado** ([ADR 0027](adr/0027-modulo-canteen-cantina.md), item 9): abertura do
  caixa com troco (o dia vem do celular), venda à vista (dinheiro com troco, PIX, cartão) e fiado só para membro, com a
  regra do mês e o limite em valor da congregação; cancelamento com motivo (venda e recebimento imutáveis, gatilho no
  banco); recebimento de fiado e lista de quem deve, com leitura auditada. Permissão nova `canteen:sell`.
- ✅ **Cantina, fatia 3 de 3: fechamento e relatórios** ([ADR 0027](adr/0027-modulo-canteen-cantina.md), item 10): reforço e
  sangria (quem vende) e despesa (quem cuida), com estorno; fechamento do caixa com a gaveta contada (esperado, contado e
  diferença gravados, uma vez só); histórico dos caixas para o Tesoureiro (`canteen:cash-read`, sem quem deve); relatório
  de vendas por forma, por dia e por produto com o horário de mais venda, pendências e estoque, para imprimir.

## Próximos passos
Backend primeiro, em fatias verticais grossas e sem abrir mão da segurança (cada fatia traz domínio, banco, API e testes):
1. **Conferir o CI**: é o que valida as migrations (inclusive `finance` e o cargo), os repositórios Prisma, o gatilho da
   trilha e do livro-razão e a trava de saldo com o PostgreSQL real.
2. Backend que falta: convite por link (o resto do UC-03, adiado no ADR 0014) e documentos e foto dos membros (UC-08,
   com armazenamento privado, exige decidir onde guardar os arquivos).
3. **Fase de front-end** para todos os módulos, **planejada**: [ADR 0021](adr/0021-fase-de-front-end.md) e [`plano-front-end.md`](plano-front-end.md)
   (mapa de telas por papel e sete fatias: fundação, Finanças do Tesoureiro, Finanças da sede, início por papel, Membros,
   Administração e acabamento). **As sete fatias (0 a 6) estão entregues.** Fica para conferência humana: leitor de tela (NVDA) nos
   fluxos principais e a clareza dos textos com quem vai usar.

4. **Módulos complementares Cantina, EBD e Agenda** (documento da igreja de 2026-10-26): resumo, encaixe na arquitetura,
   perguntas para a igreja e ordem proposta (Agenda, EBD, Cantina) em [modulos-cantina-ebd-agenda.md](modulos-cantina-ebd-agenda.md).
   **A Agenda e a EBD estão entregues**; a Cantina está em andamento ([ADR 0027](adr/0027-modulo-canteen-cantina.md)): a fatia 1
   (cardápio e estoque), a 2 (caixa rápido e fiado) e a 3 (fechamento, movimentos e relatórios) estão entregues. **Os três
   módulos complementares estão concluídos.**

Em paralelo:
- Validar com a igreja as perguntas ao final de [casos-de-uso-mvp.md](casos-de-uso-mvp.md).
