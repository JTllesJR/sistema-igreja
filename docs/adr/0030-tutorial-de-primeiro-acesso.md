# ADR 0030 — Tutorial de primeiro acesso, por papel padrão

- **Status:** aceita
- **Data:** 2026-11-16

## Contexto

Na homologação (ADR 0028), quem vai usar o sistema são pessoas da igreja que nunca o viram. A equipe da Cantina, por exemplo,
usa quase tudo pelo celular. A pessoa precisa aprender sozinha o que o papel dela permite fazer: na Cantina, abrir o caixa,
vender, vender fiado e fechar o caixa. O primeiro acesso já tem uma etapa obrigatória, a troca da senha temporária
(ADR 0014). O tutorial vem depois dela.

## Decisão

1. **Formato: cartões numa janela.** Um `<dialog>` nativo, como o `ConfirmDialog` (ADR 0021, seção 3), com "Passo X de N",
   uma lista curta do que fazer e os botões **Pular tutorial**, **Voltar**, **Próximo** e **Concluir**. Cada passo cita o nome
   real do menu e do botão ("No menu, toque em **Cantina** → **Caixa**"). A cada passo, o foco vai para o título, para o leitor
   de tela ler o cartão novo. `Esc` conta como pular. Não precisa de dependência nova.
2. **"Já viu" fica no servidor, por usuário.** A coluna `user_account.tutorial_seen_at` guarda quando a pessoa concluiu
   ou pulou o tutorial. O `CurrentUser` traz `tutorialPending` (data vazia), e a web abre o tutorial sozinha enquanto ele for
   verdadeiro. `POST /auth/me/tutorial` grava a data e registra `user.tutorial-seen` na trilha, sem dado pessoal (ADR 0013).
   Concluir e pular dão no mesmo, porque nos dois casos a pessoa já sabe que o tutorial existe e onde revê-lo. A data guarda só a
   primeira vez: chamar de novo não muda nada e não suja a trilha.
3. **Reativar = rever.** Em "Minha conta", o cartão **Tutorial** tem o botão **Ver o tutorial**, que abre a mesma janela na
   hora. Não há rota para "desmarcar", porque rever não precisa mudar nada no servidor.
4. **Conteúdo fixo no código, por papel padrão** (`apps/web/src/tutorial/steps.ts`), ligado ao nome dos sete papéis de sistema
   (ADR 0014). Os nomes não mudam, porque papéis de sistema não são editáveis. Quem tem mais de um papel recebe **um tutorial
   só**: o passo comum ("o menu e Minha conta") uma vez, depois os passos de cada papel, sem repetir papel (o mesmo papel em
   duas congregações conta uma vez). Papel personalizado não tem passos próprios e vê só o passo comum.

## Alternativas consideradas

- **Tour que destaca o botão na tela** (balão apontando o elemento). É mais visual, mas no celular o menu fica escondido e o
  botão pode nem existir (lista vazia, caixa fechado, sem permissão). Exigiria muito código para posicionar e acompanhar a
  rolagem, ou uma biblioteca (ADR 0008). Os cartões funcionam igual em 375 px e no leitor de tela.
- **Guardar só no navegador** (`localStorage`). Quase não tem código, mas o tutorial reapareceria em cada aparelho e sempre que
  o navegador fosse limpo. A equipe da Cantina troca de celular e às vezes empresta o aparelho.
- **Gerar os passos pelas permissões.** Cobriria papéis personalizados, mas os textos ficariam genéricos e a ordem não contaria
  a história de uso (abrir o caixa → vender → fechar).
- **Perguntar qual papel aprender**, para quem tem vários. Seria mais um passo para quem só quer começar a usar.

## Consequências

- Mudou uma tela? O texto do passo precisa mudar junto. O teste `steps.spec.ts` confere a composição por papel; o texto em si
  é revisado à mão.
- Papel padrão novo precisa de passos em `steps.ts`. Sem eles, quem tiver o papel novo vê só o passo comum.
- Usuários que já existiam entram com `tutorial_seen_at` vazio e veem o tutorial uma vez, no próximo acesso. Isso é desejado
  na homologação.
