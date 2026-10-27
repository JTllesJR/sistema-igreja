# ADR 0023 — Identidade visual do brasão e nome do usuário

- **Status:** aceita
- **Data:** 2026-10-27

## Contexto

Com as sete fatias do front-end entregues, o dono do projeto testou a interface e pediu: um só item aceso no menu, a barra
lateral com "Minha conta" e "Sair" sempre à vista, a tela de entrada e a inicial mais bonitas e alinhadas, as pessoas
aparecendo pelo **nome** (e não pelo e-mail) e "um pouco de personalidade: está bem vazio".

O `DESIGN.md` dizia o contrário do último pedido: "nenhuma peça de enfeite; a cor só aparece quando carrega informação", e
"cores de marca não foram definidas: a interface segue neutra até a igreja decidir". A igreja já tinha mandado o brasão
(escudo marinho quase preto, moldura e ramos dourados, globo azul). E o sistema não guardava nome de usuário: o login é por
e-mail, e era o e-mail que aparecia em toda tela.

## Decisão

### 1. Marinho e dourado, tirados do brasão (escolha do dono do projeto)

Entre três direções (marinho e dourado; claro com toques de dourado; só uma faixa marinha no topo), ficou **marinho e
dourado**: o menu lateral, a faixa da tela de entrada, a saudação do início e os botões principais em **marinho**
(`#0e1a33`, o fundo do escudo); o **dourado** (`#d4af37`, a moldura) marca o item ativo, o nome da igreja e os detalhes sobre
o marinho. O conteúdo continua em fundo claro e neutro, e as cores de estado (concluído, aguardando, alerta) seguem só para
informar.

Cada par foi escolhido pelo contraste (WCAG AA): texto claro sobre o marinho ~14:1, dourado sobre o marinho ~8:1, e um
**dourado escuro** (`#8a6516`, ~5:1) para quando o dourado aparece como texto sobre fundo claro. O contorno de foco do teclado
vira dourado dentro do marinho (o escuro padrão sumiria). A auditoria de acessibilidade (axe-core) roda em todas as telas.

### 2. Fontes próprias, guardadas no projeto

- **Inter** para o texto (feita para tela, números alinhados em colunas de valores).
- **Cinzel** só para o nome da igreja e títulos de destaque: é uma letra de inscrição romana, como o "ASSEMBLEIA DE DEUS"
  gravado no próprio brasão.

Vêm do **Fontsource** (`@fontsource-variable/inter` e `@fontsource-variable/cinzel`), que empacota os arquivos dentro do projeto:
a tela **não busca nada no Google Fonts** (nada de quem usa sai da máquina), e funciona sem internet externa. Licença SIL Open
Font License; sem script de instalação; versão aceita pelo `minimumReleaseAge` (ADR 0008). Alternativas: Google Fonts por link
(manda o IP de quem usa a um terceiro; descartado), fontes do sistema (sem dependência, mas sem a letra do brasão).

### 3. Onde a personalidade entra, e onde não

- **Entra:** a faixa marinha da entrada com o brasão em destaque; o menu marinho com o brasão; a saudação do início ("Boa
  noite, Joel", a data por extenso, o brasão como marca d'água discreta); ícones em círculos dourados nos números do mês; os
  atalhos com destaque dourado ao passar o mouse.
- **Não entra:** símbolos religiosos como enfeite espalhado, versículos (a escolha do texto e da tradução é da igreja, e
  algumas traduções têm direitos autorais) e efeitos que atrapalhem a leitura. O brasão continua só como marca.

### 4. Nome do usuário (dado pessoal)

- Coluna `user_account.name`, **anulável**: quem foi criado antes não tem nome e aparece pelo e-mail até preencher em "Minha
  conta" (a tela inicial avisa). Migração só acrescenta a coluna.
- Objeto de valor `PersonName` no `identity-access` (2 a 120 caracteres, espaços juntados), sem importar o domínio de `members`
  (ADR 0001).
- **Obrigatório para quem a tela cria** (`POST /users`); opcional no comando do operador (`--name`).
- `PATCH /auth/me` muda o próprio nome e devolve o usuário atual já com ele. A trilha registra `user.renamed`, **nunca o nome**
  (ADR 0013).
- O nome entra no usuário atual, na lista de usuários e no diretório mínimo (ADR 0020), para "pedido por Maria" no lugar do
  e-mail. Quem já via o e-mail de alguém passa a ver o nome; ninguém novo passa a ver alguém.

### 5. Menu e casca

- Um só item aceso: o de caminho mais longo que contém a página (`activeItem`), em vez de cada link decidir sozinho.
- A barra lateral tem a altura da tela: o menu rola por dentro; a pessoa (iniciais, nome, papéis), "Minha conta" e "Sair"
  ficam fixos no rodapé.

## Consequências

- (+) A interface tem a cara da igreja, com o que ela mesma escolheu (o brasão), sem perder a leitura nem o contraste.
- (+) As telas falam das pessoas pelo nome.
- (−) Duas dependências novas (só arquivos de fonte), ~100 KB a mais no primeiro carregamento.
- (−) O `DESIGN.md` muda de regra ("cor só para informação" vira "cor de marca na casca e nos destaques; cor de estado só
  para informar"); quem mexer na interface precisa seguir a regra nova.
- (−) Usuários antigos aparecem pelo e-mail até preencherem o nome.
