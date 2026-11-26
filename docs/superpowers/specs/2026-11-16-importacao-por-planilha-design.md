# Importação em massa por planilha (fatia 1: membros) — desenho

Data: 2026-11-16. Decisões tomadas com o usuário na conversa; o que está marcado "(escolha do Claude)" foi proposto e
pode ser revisto.

## Intenção

Cadastrar membros (e depois a agenda) um a um é muito trabalho, principalmente na homologação e na implantação numa
igreja que já tem o rol em planilha. O sistema oferece uma **planilha modelo** `.xlsx` para baixar; a pessoa preenche,
envia, vê uma **prévia linha a linha** (o que entra e o erro de cada linha recusada) e só então confirma.

Sucesso: a secretaria importa o rol de uma congregação em poucos envios, sem aprender nada além do Excel, e nenhuma
regra de validação existe em dois lugares.

- **Metas:** modelo para download; leitura do `.xlsx`; prévia com erro por linha; gravação tudo ou nada; duplicados
  recusados; auditoria sem dado pessoal.
- **Fora desta fatia:** agenda (fatia 2, mesmo padrão), outros cadastros, atualizar membros já existentes pela planilha,
  importar histórico (batismo etc.), coluna de congregação.
- **Anti-metas:** uma validação própria da importação que divirja do cadastro manual; importação pela metade; o servidor
  abrir arquivos compactados enviados pelo usuário.

## Abordagens consideradas

| | Como | Troca |
|---|---|---|
| **A (escolhida)** | `.xlsx` lido e gerado **no navegador**; a API recebe as linhas em JSON | Dependência nova só na web; o servidor nunca descompacta arquivo (sem "zip bomb", sem parser de XML na API) |
| B | `.xlsx` enviado por upload e lido na API (exceljs) | Dependência pesada e parada desde 2024 na API; superfície de ataque no servidor |
| C | CSV, sem dependência | Excel em português salva com `;` e pode estragar acentos; erro difícil para quem não é técnico |

Bibliotecas (ADR 0008): `read-excel-file` (ler) e `write-excel-file` (gerar o modelo), MIT, mesmo autor, feitas para o
navegador; trazem `fflate`, `saxen`, `worker-f`, `unzipper-esm`. Descartadas: `exceljs` (9 dependências, parada),
`xlsx`/SheetJS (versão do npm antiga com falhas conhecidas; as novas só fora do registro), leitor próprio sobre `fflate`
(~150 linhas nossas). Sem exceção ao `minimumReleaseAge`; nenhuma precisa de `allowBuilds`.

## Decisões do usuário

1. **Começar por membros**, uma fatia vertical por vez.
2. **Formato:** `.xlsx` no navegador (abordagem A).
3. **Tudo ou nada:** o botão "Importar" só aparece com zero erros; a gravação é uma transação única.
4. **Duplicado** = mesmo nome (sem acentos/caixa, `nameKey`) **e** (mesmo e-mail **ou** mesma data de nascimento),
   comparando só campos preenchidos dos dois lados; se a linha não tem nem e-mail nem nascimento, basta o nome. Vale
   contra os membros (não anonimizados) da congregação de destino e entre linhas da própria planilha. Homônimo legítimo
   continua cadastrável à mão.
   Quando **nenhum** dos dois campos está preenchido dos dois lados ao mesmo tempo (ex.: a linha só tem e-mail e o
   membro só tem nascimento), não há o que diferenciar e basta o nome (escolha do Claude, generalizando a regra acima).
   Casos:

   | Já cadastrado | Linha da planilha | Resultado |
   |---|---|---|
   | João Silva, joao@x.com | João Silva, joao@x.com | duplicado |
   | João Silva, nasc. 01/02/1980 | Joao silva, nasc. 01/02/1980 | duplicado |
   | João Silva, joao@x.com | João Silva, nasc. 05/05/2010, outro e-mail | entra |
   | João Silva, nasc. 01/02/1980 | João Silva, nasc. 03/03/1990 | entra |
   | João Silva, sem nada | João Silva, sem nada | duplicado |
   | João Silva, só nascimento | João Silva, só e-mail | duplicado (nada comparável) |

5. **Permissão:** nenhuma permissão nova. A importação exige `members:write` **e** `members:read` na congregação de
   destino (escolha do Claude): a prévia revela que um membro com aquele nome existe, e no catálogo escrever não implica
   ler (ADR 0019); os papéis de secretaria já têm as duas.

## Desenho

### Planilha modelo (web)

Gerada pelo navegador com `write-excel-file` (nada no servidor). Aba "Membros" só com os cabeçalhos (linha 1), sem
linha de exemplo, para o exemplo nunca virar membro; aba "Instruções" com um exemplo preenchido e os valores aceitos
(escolha do Claude). As colunas de Telefone, CEP e Número saem formatadas como **texto** no modelo. Colunas:

`Nome completo*` · `Data de nascimento` · `Telefone` · `E-mail` · `Situação` · `Cargo` · `Rua` · `Número` ·
`Complemento` · `Bairro` · `Cidade` · `UF` · `CEP`

Situação e Cargo usam os rótulos que a tela já mostra (`STATUS_LABELS`, `POSITION_LABELS` em `apps/web/src/members/form.ts`);
vazios = Ativo / Membro.

### Leitura (web, lógica pura testável)

`read-excel-file` devolve as células; uma função pura `rowsFromSheet` (em `apps/web/src/members/import.ts`):
- localiza as colunas **pelo cabeçalho** (ordem livre; cabeçalho ausente obrigatório = erro do arquivo inteiro);
- converte rótulo → código (rótulo desconhecido segue como veio, e o servidor recusa com a mensagem do domínio);
- data como célula de data do Excel **ou** texto `dd/mm/aaaa` → `aaaa-mm-dd`; texto em outro formato segue como veio
  (o domínio recusa);
- célula numérica em coluna de texto (Telefone, CEP, Número) vira texto; CEP numérico com menos de 8 dígitos ganha os
  zeros à esquerda (o Excel os apaga);
- ignora linhas totalmente vazias; guarda o **número da linha** da planilha em cada item;
- lê a aba "Membros" (ou a primeira, se não houver); erros do arquivo inteiro aparecem numa mensagem acima da tabela,
  sem chamar a API: cabeçalho `Nome completo` ausente, nenhuma linha preenchida, mais de 500 linhas ("divida em
  arquivos de até 500"). A API repete o limite como defesa (400);
- endereço: se todas as colunas de endereço estão vazias, `address: null`; senão monta o `AddressInput`.

A web **não valida regra de negócio**: só traduz planilha → o mesmo formato do cadastro manual.

### API

Contrato (`packages/contracts/src/members.ts`): `importMembersRequestSchema = { congregationId, rows: [{ line,
...campos do registerMemberRequestSchema sem congregationId }] }`, com `rows` de 1 a **500** itens (escolha do Claude).

Rotas (`MembersController`, com `@ApiDoc`):
- `POST /members/import/preview` → `{ rows: [{ line, ok: true } | { line, ok: false, errors: [{ field, message }] }] }`.
  Não grava nada.
- `POST /members/import` → valida de novo (a prévia pode estar velha) e, se houver qualquer erro, responde **422** com o
  mesmo relatório; senão grava tudo e devolve `{ imported: n }`.

Limite de corpo: o JSON global continua em 100 kb; só as duas rotas de importação recebem até **1 MB**, por um parser
montado antes do global em `configure-http-app.ts` (escolha do Claude). O throttler existente vale.

Aplicação (`apps/api/src/modules/members/application/import-members.use-case.ts`, sem Nest):
- `access.canWrite(congregationId)` primeiro; congregação ativa (`assertActiveCongregation`).
- Para cada linha, monta o membro com **a mesma fábrica do cadastro manual**: extrair de `RegisterMemberUseCase` uma
  função `buildMember(command, ids, clock, context)` que ambos usam; os `ValidationError` viram `{ field, message }` da
  linha (sem duplicar regra).
- Duplicados: a regra (decisão 4) é uma função pura do domínio (`isProbableDuplicate`), aplicada contra
  `repository.findDuplicateCandidates(org, congregationId, nameKeys)` e entre as linhas.
- `preview()` devolve o relatório; `execute()` chama `preview` e, sem erros, `repository.addMany(members)`.

Repositório (`MemberRepository`), dois métodos novos, **com teste de contrato** (fake em memória e PostgreSQL):
- `findDuplicateCandidates(organizationId, congregationId, nameKeys)` → `{ nameKey, email, birthDate }[]` dos membros
  não anonimizados daquela congregação cujos `nameKey` estão na lista. Só os campos da comparação.
- `addMany(members)` → grava todos e os eventos `REGISTERED` numa **transação**; se um falhar, nenhum fica.

### Auditoria (ADR 0013)

Após gravar, um registro `member.imported` com `entity: 'congregation'`, `entityId: congregationId` e
`metadata: { count }`; e um `member.registered` por membro (`entityId` = id, `metadata: { congregationId, source:
'import' }`), igual ao cadastro manual. Nenhum nome, e-mail ou data na trilha. A auditoria vem **depois** da transação, como no cadastro manual
(`RegisterMemberUseCase`): mesmo risco já aceito ali (escolha do Claude, para não mudar o `AuditLog`). A prévia não é auditada como leitura:
não devolve dado pessoal do banco, só "linha N é duplicada" (escolha do Claude).

### Tela (web)

Rota nova `/membros/importar` (página `MembrosImportarPage.tsx`), com link "Importar planilha" na lista de membros para
quem tem `members:write`. Passos na mesma página:
1. escolher a congregação (só as que o usuário pode escrever) e "Baixar planilha modelo";
2. escolher o arquivo `.xlsx` → lê no navegador → chama a prévia;
3. tabela: linha, nome, situação "ok" ou os erros em vermelho; resumo "N prontas, M com erro";
4. "Importar N membros" só com zero erros → confirmação de sucesso com link para a lista.

```
Importar membros
Congregação: [Sede ▾]   [Baixar planilha modelo]
Arquivo: [membros.xlsx]            42 linhas · 40 ok · 2 com erro
Linha | Nome            | Resultado
  2   | Ana Souza       | ok
  7   | João Silva      | Já existe um membro com este nome e nascimento/e-mail.
  9   | Maria P.        | Telefone: informe DDD + número.
Corrija a planilha e envie de novo.   [Importar] (desabilitado)
```

### Testes

- Domínio: `isProbableDuplicate` (tabela de casos da conversa) com mutação manual.
- Aplicação: use case com fakes (permissão, congregação inativa, erros por linha, duplicado no banco e na planilha,
  tudo ou nada, auditoria sem dado pessoal).
- Contrato do repositório para os dois métodos novos (memória + PostgreSQL), inclusive rollback do `addMany`.
- Web: `rowsFromSheet` (cabeçalho fora de ordem, data do Excel e texto, linha vazia, rótulos).
- Integração HTTP: 403 sem permissão, 413 acima de 1 MB, 400 acima de 500 linhas, 422 com erro, 201 ok.
- e2e (Playwright): baixar o modelo, enviar uma planilha com um erro (ver o erro), enviar a corrigida e importar.

## Fica para o construtor

Nome exato dos arquivos/componentes, texto das mensagens, onde o link aparece na lista, como gerar o `.xlsx` de teste
do e2e (pode ser com o próprio `write-excel-file` num script de apoio).
