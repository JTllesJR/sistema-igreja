# ADR 0025 — Módulo `sunday-school` (EBD)

- **Status:** aceita
- **Data:** 2026-10-27

## Contexto

A igreja pediu a gestão da Escola Bíblica Dominical (documento complementar: EBD-C-01 a 06, EBD-01 a 07 e o Relatório
Dominical; resumo em `docs/modulos-cantina-ebd-agenda.md`). É o segundo módulo novo, depois da Agenda (ADR 0024). As perguntas
que travavam o desenho foram respondidas pelo dono do projeto em 2026-10-27:

- **Dinheiro:** a EBD tem **caixa próprio**, separado da Tesouraria. O **Tesoureiro consulta** o caixa da EBD (saldo e
  lançamentos); quem cuida da EBD **não vê** nada do financeiro.
- **Presença:** chamada **por nome** de cada aluno.
- **Revistas:** são **distribuídas** (não vendidas): só estoque, sem dinheiro.
- **Alunos que não são membros:** só **nome e telefone**.
- **Escopo:** **por congregação**, como os outros módulos.

## Decisão

### 1. Um módulo novo, `sunday-school`, com as regras de sempre

Camadas `domain`/`application` puras, `organization_id` em toda tabela (ADR 0003), chave estrangeira composta para a
congregação, permissões próprias no catálogo (ADR 0019), trilha de auditoria (ADR 0013) e teste de contrato em todo
repositório (fake e PostgreSQL). O módulo **não toca nas tabelas** de `members` nem de `finance` (ADR 0001).

### 2. Pessoas: aluno membro aponta para o membro; não membro guarda só nome e telefone

- **Aluno membro:** a EBD guarda só o **id do membro**. O nome vem do `members` pela **consulta mínima** que ele já oferece
  ao `finance` (`MemberQueries`: id, nome, congregação; ADR 0015), e a leitura é **auditada** antes de devolver (ADR 0013).
  Assim a EBD não copia dado pessoal e uma anonimização no `members` vale aqui também.
- **Aluno que não é membro:** nome e telefone, na própria EBD. É dado pessoal (LGPD, ADR 0006): leitura da lista auditada
  como a de membros, e anonimizável (o nome vira "Aluno removido", o telefone some; a frequência fica para as contas).
- **Professores e cargos** (1º, 2º e 3º superintendente, secretário) são **membros**: o mesmo id, sem cópia.
- **Alternativa descartada:** copiar nome e telefone de todos os alunos para a EBD. Mais simples de consultar, mas espalha
  dado sensível em dois lugares e a anonimização teria de alcançar os dois.

### 3. Cargos e professores com **mandato**

Cada cargo é uma atribuição com **início e fim** (fim em branco = vigente). O Relatório Dominical mostra **quem ocupava o cargo
naquela data**, não o cadastro de hoje: a consulta é "mandato com início ≤ data e (fim em branco ou fim ≥ data)". Trocar o
superintendente é encerrar um mandato e abrir outro: o histórico nunca se reescreve. Dois mandatos do mesmo cargo na mesma
congregação não podem se sobrepor (o domínio recusa com 422).

### 4. O domingo: chamada por classe, visitantes e oferta; fechamento pelo secretário

- **Matriculados** de uma classe num domingo = alunos com matrícula ativa na classe naquela data (a matrícula também tem início
  e fim, para o aluno que muda de classe).
- **Chamada nominal:** para cada matriculado, presente ou ausente. **Presentes e ausentes são contados** a partir dela, não
  digitados: a regra do documento "presentes nunca maior que matriculados" passa a valer por construção.
- **Visitantes** (um número) e **oferta** (centavos). **Total = presentes + visitantes.**
- **Fechamento do domingo:** o secretário fecha o domingo da congregação; fechado, nada muda. **Reabrir** exige a permissão
  própria e um motivo, e fica na trilha (o documento pede "mudar depois só com permissão e registro").
- **Alternativa descartada:** só a contagem (presentes digitados). Mais rápida de lançar, mas a igreja pediu chamada por nome
  e a frequência individual (quem faltou três domingos) só sai dela.

### 5. Caixa próprio da EBD, imutável como o do financeiro

- Um **livro** por congregação: **entradas** (as ofertas do domingo; ofertas avulsas) e **saídas** (despesas com descrição).
  Dinheiro em **centavos inteiros**; lançamento avulso **nunca se apaga**: correção por **estorno** com motivo (ADR 0005).
- **As ofertas do domingo não são gravadas no livro: são calculadas dos domingos FECHADOS** (revisto em 2026-10-28, na fatia 3).
  Saldo = lançamentos avulsos + ofertas dos domingos fechados. O domingo pode ser reaberto para correção (item 4); se a oferta
  virasse um lançamento ao fechar, cada reabertura pediria um estorno automático e um lançamento novo, e gravar o domingo e o
  caixa em duas operações deixaria o risco de um gravar e o outro não. Calculando, reabrir tira a oferta do caixa e fechar a
  devolve, sem nunca duplicar; o rastro continua (o domingo fechado não muda, e a reabertura exige motivo e vai para a trilha).
- **Despesa maior que o saldo é recusada** (422), como no `finance`.
- **Sem aprovação da sede** e **sem ligação com o `finance`** nesta versão: se a Tesouraria quiser o valor, lança à mão. Ligar
  os dois (o fechamento gerar um pedido de entrada) fica para quando a igreja pedir; vira outro ADR.
- **Quem vê o caixa:** quem cuida da EBD e o **Tesoureiro**, pela permissão de leitura do caixa (seção 7). O contrário não vale:
  as permissões da EBD não dão nada do `finance`.

### 6. Revistas: estoque por trimestre, sem dinheiro

Por congregação e trimestre (`2026-T4`): **chegaram** N revistas de cada título (aluno, professor, por faixa) e **foram
entregues** M a cada classe. Saldo = chegaram − entregues; entregar mais do que há é recusado (422). Nada passa pelo caixa.
Um movimento lançado errado pode ser **desfeito** (apagado, com registro na trilha) enquanto o saldo não ficar negativo: revista
não é dinheiro, e o histórico que importa é o estoque do trimestre.

### 7. Permissões e papéis

| Permissão | O que deixa fazer |
|---|---|
| `sunday-school:read` | ver classes, alunos, domingos, relatórios e o caixa da EBD |
| `sunday-school:write` | cadastrar classes, alunos, professores e mandatos; lançar o domingo, o caixa e as revistas |
| `sunday-school:close` | fechar e **reabrir** o domingo (com motivo) |
| `sunday-school:cash-read` | **só** o caixa da EBD (saldo e lançamentos), sem alunos nem frequência |

Todas por congregação. Papéis padrão:

- **Novo papel padrão "Secretário da EBD"**: `read`, `write`, `close` e `organization:read`. Não recebe nada do `finance`.
- **Dirigente:** `read`, `write`, `close` (cuida da congregação toda).
- **Tesoureiro:** `cash-read` (o pedido: consulta o caixa da EBD, não a frequência dos alunos).
- **Diretoria:** `read` (acompanha; igreja toda).
- **Secretário** (da igreja) não ganha nada: a EBD tem o próprio secretário.

`cash-read` é separado de `read` de propósito: com `read`, o Tesoureiro veria nomes e faltas dos alunos, que ele não precisa
(o mesmo raciocínio da busca mínima do ADR 0015).

### 8. Relatório Dominical

Uma tela pronta para **ler em voz alta e imprimir** (a mesma técnica da Agenda: CSS de impressão, sem dependência nova), com o
título exato do documento ("Relatório da Escola Dominical da Assembleia de Deus em Santa Alexandrina. Dia dd/mm/aaaa." — o nome
da igreja vem do cadastro da organização), os **mandatos vigentes naquela data**, o quadro das classes (matriculados,
presentes, ausentes, visitantes, total, oferta) com o total geral, e a comparação com o **domingo anterior que tenha
lançamentos**.

## Ordem de entrega (fatias verticais, cada uma com domínio, banco, API, telas e testes)

1. **Cadastros:** classes, alunos (membro ou não), matrícula, professores e mandatos dos cargos; o papel "Secretário da EBD".
2. **O domingo:** chamada por classe, visitantes e oferta, fechamento e reabertura; o Relatório Dominical.
3. **Caixa e revistas:** livro com entradas, saídas e estorno (a oferta do domingo fechado entra sozinha), a consulta do
   Tesoureiro e o estoque de revistas por trimestre.

## Consequências

- O `members` passa a ter **dois** clientes da consulta mínima (`finance` e `sunday-school`); a interface não muda.
- Um papel padrão novo aparece nas igrejas existentes na próxima vez que a lista de papéis for aberta (`ensureDefaultRoles`).
- Fora desta versão: integração automática com a Tesouraria, relatórios por aluno além da frequência (aniversariantes etc.),
  exportação para Excel.
