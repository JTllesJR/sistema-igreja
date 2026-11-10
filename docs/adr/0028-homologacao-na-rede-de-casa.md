# ADR 0028 — Homologação na rede de casa (`pnpm homologacao`)

- **Status:** aceita
- **Data:** 2026-11-09

## Contexto

Antes de ir para produção, o dono do projeto quer que **outra pessoa teste** o sistema, sem hospedá-lo em lugar nenhum. A
pessoa está na mesma casa, na mesma rede. Até aqui o sistema só roda em modo de desenvolvimento (`pnpm dev`), que escuta apenas
nesta máquina (`localhost`), e não existe pacote de produção (imagem Docker, instalador).

## Decisão

Um comando, `pnpm homologacao` (`scripts/homologacao.mjs`), sobe o sistema **nesta máquina, aberto para a rede de casa**. A outra
pessoa abre no navegador do computador ou do celular dela, sem instalar nada.

- **Banco próprio:** `igreja_homologacao`, no mesmo PostgreSQL do `pnpm db:up`. O que se testa não se mistura com o
  desenvolvimento nem com a demonstração. O `prisma migrate deploy` cria o banco na primeira vez e aplica as migrations novas
  nas seguintes. Na primeira vez, o script cria a igreja "Igreja de Homologação" e o administrador pela CLI do operador (como em
  produção); a senha é gerada e fica em `homologacao-logins.md`, fora do Git, como no `demo-logins.md`.
- **Como produção, onde dá:** a tela é compilada (`vite build`, numa pasta à parte, `dist-homologacao/`) e servida pelo
  `vite preview`; a API roda compilada (`node dist/main.js`). Portas próprias: API **3300** e tela **4173**.
- **Endereço da rede:** o script descobre o IPv4 desta máquina na rede de casa (ignora placas virtuais do WSL e do Docker e
  prefere a faixa 192.168), compila a tela com a API nesse endereço e libera só essa origem no CORS. `--ip` troca o endereço
  quando há mais de uma rede.
- **`NODE_ENV=development` de propósito:** fora de `development`, a API marca o cookie da sessão como `Secure`, e o navegador só
  guarda cookie `Secure` em HTTPS. Na rede de casa o acesso é HTTP; com `production`, a pessoa entraria e perderia a sessão no
  primeiro renovar do token.

## Alternativas consideradas

- **Instalar o sistema no outro computador** (Node, pnpm, Docker, clonar o repositório privado, `.env` com segredos novos). Dá
  autonomia à outra máquina, mas é trabalho repetido a cada versão e leva segredos e código para fora. Fica para quando a pessoa
  precisar testar longe daqui.
- **Pacote Docker completo** (imagens da API e da tela, um `docker compose up`). É o caminho natural para produção e entra junto
  com a decisão de hospedagem; para um teste em casa, seria construir antes da hora.
- **Túnel para a internet** (ngrok, Cloudflare Tunnel). Recusado: publicaria dados de teste de membros (ADR 0006) sem
  necessidade.

## Consequências

- Só funciona com **esta máquina ligada** e o `pnpm homologacao` rodando; Ctrl+C para tudo.
- **Qualquer aparelho na mesma rede** alcança a API e a tela. Por isso o banco é só de teste: **nada de dados reais de
  membros** na homologação. Em rede que não seja a de casa, não rodar.
- O Windows pode pedir para liberar o Node no firewall na primeira vez. É uma decisão de segurança da máquina, do dono dela.
- O `pnpm homologacao` compila a API (`dist/`): não rodar ao mesmo tempo que o `pnpm demo` ou o `pnpm e2e`, que usam a mesma
  pasta (recompilar derruba a API em execução).
- Não há HTTPS nem domínio: a produção decide isso (e o pacote) na sua própria ADR.
