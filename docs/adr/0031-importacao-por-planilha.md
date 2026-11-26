# ADR 0031 — Importação em massa por planilha Excel (membros primeiro)

- **Status:** aceita
- **Data:** 2026-11-25
- **Desenho:** `docs/superpowers/specs/2026-11-16-importacao-por-planilha-design.md`

## Contexto

Na homologação (ADR 0028), cadastrar membros e a agenda um a um mostrou-se trabalho demais; na implantação numa igreja de
verdade o rol já existe em planilha. Pediu-se uma **planilha modelo** que o sistema oferece para baixar: a pessoa preenche,
envia, confere uma prévia e só então grava. Primeiro alvo: membros; depois a agenda e outros cadastros grandes.

Restrições que valem: dados de membros são sensíveis (ADR 0006, 0013); cada igreja e congregação só importa para si
(ADR 0003, 0004); as regras de validação são as do domínio, **sem duplicar**; dependência nova passa pelo ADR 0008.

## Decisão

1. **O `.xlsx` é lido e gerado no navegador** (`read-excel-file`, `write-excel-file`). A API recebe as linhas já em JSON.
   O servidor nunca descompacta arquivo enviado pelo usuário (sem "zip bomb", sem parser de XML na API) e não precisa de
   rota de upload. A web só **traduz** a planilha (cabeçalho → campo, rótulo → código, data do Excel ou `dd/mm/aaaa` →
   `aaaa-mm-dd`, CEP numérico recupera os zeros); não valida regra de negócio.
2. **Prévia e importação** (`POST /members/import/preview` e `POST /members/import`): cada linha passa pela **mesma
   fábrica do cadastro manual** (`buildMember`, extraída do `RegisterMemberUseCase`). As linhas aceitam situação, cargo,
   data e UF como texto, para que um valor errado vire erro **daquela linha** (mensagem do domínio), não um 400 do lote.
   Cada linha mostra o primeiro erro de validação (o domínio falha no primeiro campo).
3. **Tudo ou nada.** O botão "Importar" só aparece com zero erros; a API revalida ao gravar (a prévia pode estar velha) e,
   com qualquer erro, responde **422** `members.import_has_errors` sem gravar nada (a web refaz a prévia para mostrar as
   linhas). A gravação é uma transação (`MemberRepository.addMany`). Assim, reenviar a planilha corrigida nunca duplica
   quem já entrou.
4. **Duplicado** (o membro não tem CPF): mesmo nome normalizado **e** (mesmo e-mail **ou** mesma data de nascimento),
   comparando só campos preenchidos dos dois lados; sem nenhum campo comparável, basta o nome. Vale contra os membros não
   anonimizados da congregação de destino e entre linhas da planilha. A regra é uma função pura do domínio
   (`isProbableDuplicate`); o repositório entrega só nome, e-mail e nascimento dos candidatos (`findDuplicateCandidates`).
   Homônimo legítimo continua cadastrável à mão.
5. **Permissão:** nenhuma nova. Exige `members:write` **e** `members:read` na congregação de destino (a prévia revela
   quem já está cadastrado; escrever não implica ler, ADR 0019). Uma congregação por envio, escolhida na tela.
6. **Limites no servidor:** até **500** linhas por envio; corpo JSON de até **1 MB** só em `/members/import*` (o resto
   continua em 100 kb). Para isso a API passa a declarar `express@5.2.1`, a mesma versão que o Nest já instalava: nenhum
   pacote novo é baixado.
7. **Auditoria** (ADR 0013): `member.registered` por membro (`metadata: { congregationId, source: 'import' }`) e um
   `member.imported` (`entity: 'congregation'`, `metadata: { count }`). Nenhum nome, e-mail ou data na trilha. Como no
   cadastro manual, a trilha é gravada depois da transação. **A prévia é uma leitura e é auditada** antes de devolver
   (`member.import_previewed`, `metadata: { rows, duplicates }`, falha fechada), com o mesmo limite por IP da ficha (60 por
   minuto): um "já existe" para um nascimento ou e-mail escolhido por quem pergunta confirma esse dado da pessoa.
8. **Modelo:** aba "Membros" só com os cabeçalhos (o exemplo nunca vira membro) e aba "Instruções" com o exemplo e os
   valores aceitos.

## Alternativas consideradas

- **`.xlsx` enviado e lido na API (exceljs):** o servidor controlaria o arquivo, mas com dependência pesada (9 pacotes,
  sem versão desde 2024) e a superfície de ataque de abrir zip/XML na API.
- **CSV, sem dependência:** o Excel em português salva com `;` e pode estragar acentos se a pessoa não escolher
  "CSV UTF-8"; erro difícil de entender para quem não é técnico.
- **SheetJS (`xlsx`):** a versão do npm é antiga e tem falhas conhecidas; as novas só fora do registro (não passam pelo
  `minimumReleaseAge`).
- **Leitor próprio sobre `fflate`:** uma dependência a menos, mas ~150 linhas nossas de formato do Excel.
- **Importar só as linhas válidas:** mais rápido na hora, mas o reenvio da planilha corrigida duplicaria quem já entrou.
- **Duplicado por nome + e-mail só:** famílias dividem e-mail e muitos membros não têm; geraria recusas e duplicados.

## Consequências

- Dependências novas na web (ADR 0008): `read-excel-file` (fixado em 9.3.20: muda de versão maior com frequência; revisar
  com cuidado a cada atualização) e `write-excel-file` (^4.1.1). Trazem `fflate`, `saxen`, `unzipper-esm`, `worker-f` e
  `node-int64`. Nenhuma precisa de `allowBuilds`; o `minimumReleaseAge` não foi contornado.
- O `MemberRepository` ganhou `findDuplicateCandidates` e `addMany`, com teste de contrato (memória e PostgreSQL).
- A biblioteca de escrita não formata coluna inteira como texto; por isso a leitura converte número em texto e as
  instruções pedem o CEP com hífen.
- Próximas fatias (agenda, outros cadastros) seguem o mesmo padrão: tradução na web, fábrica do domínio no servidor,
  prévia e tudo ou nada.
