# ADR 0026 — Usuário ligado ao membro (opcional)

- **Status:** aceita
- **Data:** 2026-10-27

## Contexto

Usuário (quem entra no sistema, módulo `identity-access`) e membro (a ficha da pessoa na igreja, módulo `members`) nasceram
separados (ADR 0014): cadastrar um membro com e-mail não cria conta, e criar um usuário não aponta para nenhuma ficha. O dono do
projeto observou que **quem usa o sistema também é membro** da igreja: hoje o sistema não sabe que a usuária "Ana" e a membro
"Ana" são a mesma pessoa. Isso já pesa na EBD (o secretário que lança o domingo é um membro) e vai pesar em "meus dados" (cada um
ver a própria ficha ou o próprio extrato).

## Decisão

### 1. Uma ligação OPCIONAL do usuário para o membro

`user_account.member_id`, nulo por padrão. Opcional, e não obrigatória, porque:

- o **primeiro Administrador** é criado pela linha de comando numa igreja ainda vazia, antes de existir qualquer membro;
- nem todo usuário precisa ser membro (um contador de fora, o suporte técnico).

Um membro tem **no máximo um** usuário (índice único `organization_id, member_id`), e o membro tem de ser **da mesma igreja**
(chave estrangeira composta para `member`, como no `finance` e na EBD).

### 2. Dar acesso continua sendo decisão do Administrador

Nada cria conta sozinho a partir do e-mail da ficha. O Administrador liga de três jeitos:

- em **Novo usuário**, escolhendo o membro (o nome e o e-mail vêm da ficha, e ele pode ajustar);
- na **ficha do membro**, pelo botão "Dar acesso ao sistema", que abre o Novo usuário já com o membro escolhido;
- num usuário que já existe, por "Ligar a um membro" (e "Desligar").

Ligar e desligar vão para a trilha de auditoria (`user.member_linked`, `user.member_unlinked`), só com ids.

### 3. Sem dependência entre os módulos

`members` já depende de `identity-access` (as permissões). Se o `identity-access` perguntasse ao `members` se o membro existe,
os dois módulos dependeriam um do outro (ciclo). Por isso:

- **quem garante que o membro existe e é da igreja é o banco** (a chave estrangeira composta): a violação vira o erro de
  domínio "membro não encontrado" (422), e o índice único vira "este membro já tem acesso" (409);
- **o nome** do usuário continua sendo o do próprio usuário (ADR 0023). Na ligação, a tela propõe o nome da ficha.

**Alternativa descartada:** o nome do usuário vir SEMPRE da ficha do membro. Uma pessoa, um nome de verdade, mas o
`identity-access` passaria a ler o `members` a cada `/auth/me` e a cada lista de usuários (o ciclo de dependência, e leituras de
dado pessoal a mais para auditar).

### 4. O que a ligação muda nas telas e nos contratos

- `GET /auth/me` e a lista de usuários passam a trazer `memberId` (nulo se não ligado).
- A ficha do membro mostra se a pessoa tem acesso ao sistema (para o Administrador).

## Consequências

- shortcut: renomear o membro **não** renomeia o usuário ligado (não há eventos entre módulos ainda); a pessoa ou o
  Administrador ajusta o nome do usuário. Quando os módulos trocarem eventos, o usuário pode acompanhar a ficha.
- **Anonimizar um membro ligado** não mexe na conta: a conta é outro tratamento (controle de acesso), com o próprio nome e
  e-mail. Se a pessoa saiu da igreja, o Administrador desativa o usuário. A ligação continua apontando para a ficha anonimizada.
- O fake em memória do repositório de usuários confere a unicidade, mas não a existência do membro (ele não conhece membros):
  isso é provado só contra o PostgreSQL, como as outras chaves estrangeiras.
