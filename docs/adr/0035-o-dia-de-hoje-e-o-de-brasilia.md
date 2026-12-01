# ADR 0035 — O "dia de hoje" é o de Brasília, não o do UTC

- **Status:** aceita
- **Data:** 2026-11-30
- **Estende:** a ADR 0027, item 10 (a igreja está num fuso só), da Cantina para o sistema inteiro.

## Contexto

A API calculava "hoje" com `CalendarDate.fromInstant(agora)`, que pega a data em **UTC**. Brasília fica 3 horas atrás:
das 21h à meia-noite, a data em UTC já é a de amanhã. Num último dia de mês isso aparecia na tela:

- **Resumo financeiro:** o padrão é "do dia 1º do mês atual até hoje". Às 22h de 30/11 o servidor achava que era
  1º/12, mostrava dezembro, e a receita lançada no dia aparecia como R$ 0,00. O teste ponta a ponta do financeiro
  falhava sempre que rodava depois das 21h.
- **Datas gravadas sozinhas:** o estorno sem data e os eventos da ficha do membro (mudança de situação, transferência)
  ganhavam a data de amanhã depois das 21h.
- **"Não pode ser no futuro":** a trava aceitava a data de amanhã depois das 21h.

## Decisão

`CalendarDate.todayAt(instante)` devolve a data em `America/Sao_Paulo` (com `Intl.DateTimeFormat`, embutido no Node: sem
dependência nova). Todo "hoje" da API usa ele. O `fromInstant` continua existindo só para converter datas que o banco
guarda à meia-noite UTC (o tipo `DATE`), em que UTC é o correto.

A Cantina fica como está: o caixa abre com a data **do celular** e o servidor só confere se ela está a no máximo um dia
do UTC (ADR 0027, item 9), o que já cobre esse intervalo das 21h.

## Alternativas consideradas

- **O navegador mandar a data em toda consulta:** a tela já sabe o dia local, mas cada caso de uso dependeria de quem
  chama lembrar de mandar, e os comandos do operador (sem tela) ficariam de fora.
- **Fuso por organização:** correto para uma igreja em Manaus ou no Acre, mas hoje não há nenhuma. Fica como atalho
  marcado no código (`shortcut:` em `calendar-date.ts`) para virar um dado da organização quando precisar.
- **Rodar o servidor com `TZ=America/Sao_Paulo`:** esconde a regra numa variável de ambiente, e cada máquina (CI,
  homologação, produção) teria de lembrar dela.

## Consequências

- O resumo, os padrões de data e as travas de "futuro" batem com o relógio da igreja em qualquer horário.
- A trava de "futuro" ficou um pouco mais rígida depois das 21h: antes aceitava amanhã, agora não. É o comportamento
  certo.
- Um teste unitário prende o caso: às 22h de 31/10 em Brasília (01h de 1º/11 em UTC), o "mês atual" ainda é outubro.
