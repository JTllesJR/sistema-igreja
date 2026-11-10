# CLAUDE.md

Sistema de gestão de igreja: monólito modular TypeScript (NestJS + PostgreSQL), monorepo pnpm + Turborepo.
O requisito original é o PRD em PDF; as decisões e modelos estão em `docs/` (comece por `docs/README.md`).

## Como colaborar com este usuário

- É estudante de Sistemas de Informação e quer **entender** o que é construído, não "vibe coding".
  Explique o porquê de cada escolha, apresente alternativas relevantes e registre decisões estruturais como ADR em `docs/adr/`.
- Prefira passos pequenos e verificáveis. Não declare algo pronto sem ter rodado (lint, tipos, testes, build).
- Documentação e comentários em português; identificadores de código em inglês (ver `docs/glossario.md`).

### Plugin ponytail (se estiver instalado)

O plugin `ponytail` (instalado no escopo do usuário, só na CLI) injeta regras de "menor mudança possível" no início da
sessão. Elas valem aqui, **subordinadas** às regras deste arquivo; em conflito, este arquivo vence:

- **Vale:** reaproveitar o que já existe, usar a biblioteca padrão e as dependências já instaladas, não criar abstração,
  opção ou configuração que ninguém pediu, e fechar a resposta com uma ou duas linhas sobre o que foi pulado e os riscos.
- **Não vale cortar:** a arquitetura em camadas e as regras de "Regras que não se negociam" (ADR 0001, 0003, 0005, 0006,
  0013), o teste de contrato de todo repositório, a mutação manual, as ADRs e a explicação do porquê. "Simples" aqui
  significa menos código, não menos entendimento: a resposta continua explicando as escolhas e as alternativas.
- Atalho consciente deixa comentário `shortcut: <limite>, <quando melhorar>` (o prefixo `shortcut:` fica em inglês porque
  o `/ponytail-debt` o procura; o resto do texto, em português). Dependência nova continua exigindo o ADR 0008.
- Nível `full` é o padrão. Para sessões de estudo, `/ponytail lite` (só aponta a opção menor) ou `/ponytail off`
  (ou "normal mode") desligam a pressão por brevidade; `/ponytail-review` e `/ponytail-audit` servem para revisão.
- Segurança do plugin: manter vazios `webhookUrl` e `webhookToken` (nada sai da máquina). O plugin lê os transcripts das
  sessões para o placar de custo em `~/.config/ponytail/`, fora do repositório; não versionar nada dali.

## Comandos (a partir da raiz)

- `pnpm dev` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm test:integration` · `pnpm build` · `pnpm format`
- Ponta a ponta no navegador (ADR 0022, exige o banco no ar e o Chrome): `pnpm e2e` (escondido), `pnpm e2e:ver` (janela
  aberta, devagar) e `pnpm e2e:ui` (modo interativo). Sobe a própria API (3100) e web (5175) contra o banco de teste.
  `pnpm e2e:ver` abre o Chrome e espera 2,5 s antes de cada ação, em todas as fatias; `E2E_SLOWMO` (em ms) muda a espera.
- Demonstração (`pnpm demo` / `pnpm demo:ver`): os mesmos testes no banco do `pnpm dev` (só localhost; API 3200, web 5176),
  numa igreja nova "Igreja Demonstração", mais uma pessoa de cada papel e dados em cada igreja que já existe. Os logins e o
  que testar com cada um vão para `demo-logins.md` na raiz (fora do Git: tem senhas). Escreve no banco de dev, de propósito.
- Homologação (`pnpm homologacao`, ADR 0028): o sistema compilado nesta máquina, aberto para a rede de casa (API 3300, tela
  4173), num banco só dela (`igreja_homologacao`), para outra pessoa testar pelo navegador ou pelo celular. Login do
  administrador em `homologacao-logins.md` (fora do Git). Só dados de teste; não rodar junto com `pnpm demo`/`pnpm e2e`.
- Banco local: `pnpm db:up` / `pnpm db:deploy` / `pnpm db:down` (exige Docker). Migration nova: `pnpm db:migrate`.
- Comandos do operador (compilam e executam; sem HTTP): `pnpm cli list-organizations` (id e nome das igrejas),
  `pnpm cli create-organization --name "..."` (UC-17) e
  `pnpm cli create-administrator --organization <id> --email <e-mail>` (senha por prompt oculto ou `--password-stdin`;
  **nunca** por argumento).
- Antes de concluir qualquer mudança: `format:check`, `lint`, `typecheck`, `test`, `build` devem passar (é o que o CI roda).

## Commits e GitHub

- Só commitar quando o usuário pedir. Commits em **Conventional Commits, em português**, **sem** a linha
  `Co-Authored-By` nem qualquer atribuição ao Claude (o usuário pediu: o commit deve ficar só no nome dele).
- `git push` só quando o usuário pedir explicitamente. O remoto é privado e o CI roda em push e PR.

## Regras que não se negociam

- `domain` é TypeScript puro; `application` também não importa framework nem infraestrutura (casos de uso sem
  decorators do Nest). O linter barra isso (`apps/api/.oxlintrc.json`); a ligação é feita no `<modulo>.module.ts`.
- Migration que mexe em `congregation` deve **preservar os dois índices manuais** (sede única e nome único): o
  Prisma não os expressa no schema (ADR 0009). Conferir com `prisma migrate diff` que não há deriva.
- Todo repositório novo cumpre um teste de contrato, rodado contra o fake em memória e contra o PostgreSQL.
- Ao validar testes, **sabotar o código de propósito** e ver o teste falhar (mutação manual). Já achou buracos reais.
  Cuidado: no Git Bash, argumentos começando por `//` são convertidos em `/`.
- Um módulo não toca nas tabelas de outro módulo (ADR 0001). Toda tabela de negócio tem `organization_id` (ADR 0003).
- Dinheiro em centavos inteiros; lançamentos financeiros imutáveis, correção por estorno (ADR 0005).
- Dados de membros são sensíveis (LGPD, ADR 0006).
  Leitura deles é auditada ANTES de devolver (se a trilha falha, nada sai) e a trilha nunca guarda dado pessoal (ADR 0013).
- Dependências: nunca contornar o `minimumReleaseAge` do pnpm nem liberar `allowBuilds` sem justificar (ADR 0008).
- TypeScript fica em 6.0.x: o Nest CLI não funciona com o 7.0 (confirmado no CI). Reavaliar no 7.1.
- Dependabot: PRs de versão maior de `typescript`, `@types/node` e `postgres` são ignorados por decisão (ADR 0008).

## Ambiente

- Windows 11 com Docker Desktop (WSL 2). O banco local é o PostgreSQL 17 do `docker-compose.yml` (`pnpm db:up`).
- `pnpm test:integration` aplica as migrations no banco `igreja_test` sozinho (setup global do Vitest).
- `OPENAPI_ENABLED=true` no `.env` liga `/openapi.json` e `/docs` (Swagger UI); desligado por padrão (ADR 0016). Toda rota nova
  precisa de `@ApiDoc` (resumo e schema da resposta), senão os testes falham.
- A API e o `pnpm cli` exigem `JWT_SECRET` (mínimo de 32 caracteres) no `.env`, sem valor padrão de propósito. Nos testes
  de integração e no CI o segredo é um valor fixo de teste, definido em `vitest.config.integration.ts`.
- Mutação manual: o separador `|` e o prefixo `//` atrapalham em scripts de shell; para trocar trechos que contêm `||`,
  chame o `mutate.mjs` diretamente (um argumento por texto) e sempre confirme "mutação aplicada" antes de confiar no resultado.
- O repositório remoto é privado: `JTllesJR/sistema-igreja`. O CI roda em push e em PR.
