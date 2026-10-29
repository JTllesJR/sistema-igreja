# ADR 0022 — Testes de ponta a ponta no navegador com Playwright

- **Status:** aceita
- **Data:** 2026-10-26

## Contexto

Os testes de unidade (Vitest) conferem as regras de tela (`canReverse`, `groupApprovals`, `navigationFor`...) e os de
integração conferem a API contra o PostgreSQL. Faltava conferir **a tela de verdade**, num navegador, com a API e o banco
reais: que o menu esconde o que o papel não pode, que a fila da sede junta as pernas do repasse, que um 403 aparece como aviso
e não como tela em branco. Isso era feito à mão, por um roteiro ([`roteiro-teste-navegador-financeiro.md`](../roteiro-teste-navegador-financeiro.md)),
lento de repetir a cada fatia. O dono do projeto pediu um teste automático que ele possa **assistir** rodando.

## Decisão

### 1. Playwright (`@playwright/test`), só como dependência de desenvolvimento da web

- Fica em `apps/web/e2e/`, com `apps/web/playwright.config.ts`. Os arquivos terminam em `.e2e.ts` para o Vitest (que procura
  `src/**/*.spec.ts`) nunca os pegar, e vice-versa.
- **Usa o Chrome já instalado** (`channel: 'chrome'`): nada de baixar navegador, e o pacote não tem script de instalação, então
  o `allowBuilds` fica como está (ADR 0008). A versão foi a que o `minimumReleaseAge` do pnpm aceitou.
- `pnpm e2e` roda escondido (headless). `pnpm e2e:ver` abre a janela do Chrome e vai devagar (`slowMo`), para acompanhar.
  `pnpm e2e:ui` abre o modo interativo do Playwright: lista de casos, linha do tempo com print de cada passo e "voltar no
  tempo" para ver a tela num passo qualquer.

### 2. Ambiente isolado: instância própria apontada para o banco de TESTE

- O Playwright sobe uma **segunda** API (porta 3100) e uma segunda web (porta 5175) apontadas para `TEST_DATABASE_URL`, com a
  mesma trava dos testes de integração (o nome do banco precisa terminar em `_test`). O `pnpm dev` de quem desenvolve (3000 e
  5173, banco de desenvolvimento) não é tocado e pode continuar aberto.
- **Cada execução cria uma igreja nova** (organização com nome único) e as pessoas dela. Como toda tabela é separada por
  `organization_id` (ADR 0003), os dados de outras execuções e dos testes de integração ficam invisíveis: não é preciso apagar
  nada, e os valores esperados são absolutos (o saldo é exatamente R$ 1.480,00, não "mais 1.480").
- A semente (igreja, administrador, congregação, usuários, membros) é feita pela **CLI do operador e pela API**, não pela tela:
  essas telas não são o assunto deste teste e já têm o próprio roteiro. As senhas são geradas a cada execução e ficam só num
  arquivo ignorado pelo Git (`e2e/.cache/`), nunca no repositório.
- O limite de taxa da API (ADR 0011) sobe só nessa instância: o teste faz em minutos o que uma pessoa faz em uma hora.

### 3. Um teste por papel, com um passo por caso do roteiro

Os blocos do roteiro viram testes em série (cada um depende do anterior: o Tesoureiro pede, a Diretoria decide) e cada caso
vira um `test.step` com o mesmo código (A0, B5, D4...). No relatório e no modo interativo aparece "D4 saldo insuficiente aparece
no diálogo", ligando a falha ao caso do roteiro.

### 4. Fora do CI por enquanto

O CI roda unidade e integração. O ponta a ponta precisa do Chrome e de subir duas instâncias; entra no CI quando o conjunto
crescer e o tempo de execução for conhecido. Até lá roda localmente, antes de fechar cada fatia.

## Alternativas consideradas

- **Claude operando o navegador por um roteiro em texto:** útil para explorar, mas não é repetível nem dá para rodar sozinho.
  Continua valendo para o que ainda não tem teste.
- **Cypress:** também mostra a execução, mas roda dentro do navegador e tem mais dificuldade com várias abas/origens; o Playwright
  usa o Chrome instalado, roda os mesmos testes headless e tem o modo interativo com linha do tempo.
- **Script próprio sobre o protocolo do Chrome (CDP), sem dependência:** muito código para reinventar espera automática,
  seletores por papel acessível e relatório.
- **Testing Library + Vitest no jsdom:** rápido, mas não é um navegador real nem fala com a API e o banco de verdade.

## Consequências

- (+) O roteiro das fatias 1 e 2 roda sozinho em poucos minutos, com prints e vídeo das falhas.
- (+) Os seletores são os mesmos que um leitor de tela usa (papel e nome acessível): se o teste não acha o botão pelo nome, a
  acessibilidade também está ruim.
- (−) Mais uma dependência de desenvolvimento para manter (Dependabot cobre).
- (−) Depende do Chrome instalado na máquina e do Docker com o banco no ar.
- (−) Teste de navegador é mais lento e mais frágil que o de unidade: aqui ficam só os fluxos e as fronteiras de permissão; a
  regra fina continua nos testes de unidade.

## Adendo (2026-10-27, fatia 6): auditoria automática de acessibilidade

- **Dependência nova:** `@axe-core/playwright` (e o `axe-core`), só de desenvolvimento da web, na versão que o
  `minimumReleaseAge` aceitou; sem script de instalação. O axe-core é o motor de regras WCAG mais usado (é o das ferramentas de
  acessibilidade do Chrome), mantido pela Deque; escrever essas regras à mão seria reinventar centenas de verificações.
- **Como entra:** um projeto `acessibilidade`, o último da corrente, que passa por todas as telas (com dados de verdade, deixados
  pelas fatias anteriores), roda as regras WCAG 2.2 A e AA e confere o reflow a 320 px (WCAG 1.4.10, o mesmo que zoom de 400%).
  Junta todos os problemas antes de falhar, para uma execução listar tudo.
- **Limite conhecido:** o axe acha só o que dá para medir (de 30% a 50% dos problemas, segundo a própria Deque). Teclado, ordem
  de leitura e clareza dos textos continuam com os testes de foco das fatias e com a conferência humana.
- **Alternativas:** Lighthouse (audita uma página por vez e mistura desempenho e SEO; pior para rodar em todas as telas logadas);
  pa11y (outro executor do mesmo axe, com navegador próprio); só conferência manual (não se repete a cada mudança).

## Adendo (2026-10-29): modo demonstração

O dono do projeto pediu os mesmos fluxos no banco de **desenvolvimento**, para entrar depois e testar à mão como cada papel.
`pnpm demo` liga `E2E_DEMO=1` no `playwright.config.ts`:

- **Banco do `pnpm dev`**, aceito só em `localhost` (nunca um banco remoto). Portas próprias (API 3200, web 5176), para não
  disputar com o `pnpm dev` nem com o `pnpm e2e`.
- Roda **todas** as fatias numa igreja nova ("Igreja Demonstração") e, só neste modo, mais dois projetos:
  `existentes` (em cada igreja que já existe, um administrador de demonstração pela CLI, uma pessoa de cada papel e dados
  de todos os módulos pela API, e cada pessoa entra na tela) e `anotacoes` (acrescenta os logins e o que testar com cada
  papel em `demo-logins.md`, fora do Git).
- Para achar as igrejas existentes nasceu o comando do operador `pnpm cli list-organizations`: o `create-administrator`
  pedia o id da igreja, e não havia como descobri-lo sem abrir o banco.
- **Escreve no banco de dev de propósito** e nada apaga: rodar de novo cria outra igreja de demonstração e outras pessoas.
