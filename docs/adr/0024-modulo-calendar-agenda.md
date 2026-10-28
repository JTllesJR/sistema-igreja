# ADR 0024 — Módulo `calendar` (Agenda)

- **Status:** aceita
- **Data:** 2026-10-27

## Contexto

A igreja pediu uma agenda central (documento complementar, seção 5: AGE-01 a AGE-07 e os relatórios AGE-R-01 a 03): eventos com
início e fim, local, responsável, departamento, congregação, categoria e público; repetição semanal, mensal e anual com
exceção numa ocorrência; visões de dia, semana, mês e lista; aviso de conflito de local e horário; situação do evento; e
relatórios semanal, mensal e anual para imprimir. É o primeiro dos módulos novos (ver `docs/modulos-cantina-ebd-agenda.md`):
não mexe com dinheiro nem com dado sensível e depende só das congregações.

## Decisão

### 1. Um módulo novo, `calendar`, com as regras de sempre

Camadas `domain`/`application` puras, `organization_id` em toda tabela (ADR 0003), chave estrangeira composta para a
congregação (como `member`), permissões próprias no catálogo (ADR 0019), trilha de auditoria nas mudanças (ADR 0013) e teste de
contrato no repositório (fake e PostgreSQL).

### 2. Hora "de parede", sem fuso

Um culto às 19h30 é às 19h30 no relógio da igreja, não um instante UTC. Início e fim são guardados como **data e hora locais**
(`AAAA-MM-DDThh:mm`), em `timestamp` **sem** fuso. Assim a repetição não escorrega com fuso nem com horário de verão. O evento
pode durar vários dias (um congresso); o fim tem de ser depois do início.

### 3. Repetição guardada como regra e expandida na leitura

- O evento repetido guarda **a regra** (semanal, mensal ou anual; com "até" opcional) e as **exceções** por ocorrência (outro
  horário, outro local, outra situação; "cancelar só esta" é a situação Cancelado nessa ocorrência). As ocorrências são
  calculadas por uma função pura do domínio para o período pedido.
- Mensal repete no mesmo dia do mês; mês sem esse dia (31 em abril) é pulado. Anual em 29 de fevereiro só acontece em ano
  bissexto. (O mesmo que o padrão de calendários iCalendar faz.)
- Mudar o horário de início ou a regra de um evento repetido **descarta as exceções**: elas eram de datas que podem não existir
  mais. A tela avisa antes.
- **Alternativa descartada:** gravar cada ocorrência como uma linha. Simplifica a consulta, mas uma série sem fim exigiria um
  limite artificial, e "mudar a série" viraria atualizar centenas de linhas.

### 4. Conflito avisa, não impede

AGE-04 pede **avisar**. Duas ocorrências conflitam quando são da mesma congregação, no mesmo local (comparado sem caixa,
acentos e espaços sobrando) e os horários se sobrepõem; cancelados e adiados não contam. A API tem uma consulta de conflitos
que a tela chama antes de salvar; quem marca decide se mantém. Para um evento repetido, olha os próximos 12 meses.

### 5. Local, responsável e departamento são texto

Não há cadastro de espaços nem de departamentos na igreja ainda; criar esses cadastros só para a agenda seria antecipar.
O **responsável** é um nome escrito, sem ligação com a ficha do membro: a agenda não é dado sensível e não deve virar caminho
para ler membros (ADR 0006). A **categoria** é uma lista fixa (culto, reunião, ensaio, congresso, comemoração, EBD, outro),
para os filtros e relatórios agruparem.

### 6. Permissões

- `calendar:read` (ver a agenda) e `calendar:write` (cadastrar, alterar, cancelar ocorrência e excluir), **por congregação**.
- Papéis padrão: Dirigente e Secretário leem e escrevem na sua congregação; Tesoureiro e Diretoria leem. Os papéis padrão de
  quem já existe recebem as permissões novas sozinhos, na próxima vez que a lista de papéis é lida (ADR 0015, item 8).
- Ler a agenda **não** vai para a trilha (não é dado sensível); criar, alterar, excluir e mudar uma ocorrência vão.

### 7. Fora desta entrega

- **AGE-06 (lembretes por push/e-mail):** depende de hospedagem e de serviço de envio, que ainda não existem.
- **AGE-07 (agenda pública):** o evento já guarda se é aberto ao público; a página sem login é outra decisão de segurança.
- **Excel:** os relatórios saem em versão para impressão, que também gera PDF pelo navegador.

## Consequências

- (+) Séries sem fim, exceções por ocorrência e conflito sem tabela de ocorrências.
- (+) A agenda nasce com as mesmas garantias do resto: escopo por congregação, trilha e teste de contrato.
- (−) A consulta de um período calcula as ocorrências na hora; para os volumes de uma igreja, é barato.
- (−) Locais escritos de jeitos diferentes ("Templo", "templo principal") não são vistos como o mesmo; um cadastro de espaços
  resolveria e fica para quando a igreja pedir.
