# Módulos complementares: Cantina, EBD e Agenda

Fonte: documento complementar ao PRD enviado pelo dono do projeto em 2026-10-26 ("Especificação de Requisitos — Módulos Cantina,
EBD e Agenda"). Os códigos (CAN, EBD, AGE) são os do documento, para facilitar a conversa com a igreja. Aqui está **o que vamos
construir e como cabe na arquitetura**; os detalhes de cada regra entram no ADR de cada módulo, quando ele começar.

## Onde cada um encaixa

Cada um vira um **módulo novo** do monólito (ADR 0001), com as mesmas regras de sempre: camadas `domain`/`application` puras,
`organization_id` em toda tabela (ADR 0003), permissões próprias no catálogo (ADR 0019), trilha de auditoria (ADR 0013) e teste de
contrato em todo repositório.

| Módulo | Pasta | Usa de outros módulos (pela API pública) | Dado sensível? |
|---|---|---|---|
| Cantina | `canteen` | `members` (cliente membro, busca mínima como a do financeiro) | Sim: quem deve e quanto (fiado) |
| EBD | `sunday-school` | `members` (alunos, professores, cargos) | Sim: frequência individual e dados de alunos não membros |
| Agenda | `calendar` | `organization` (congregações) | Não, exceto eventos internos |

## Cantina (CAN-01 a CAN-13 e relatórios CAN-R-01 a 06)

- **Estoque de insumos:** cadastro (unidade, estoque mínimo, custo), entradas (compras), saídas (consumo e perda, com motivo) e
  alerta de estoque mínimo.
- **Cardápio:** produtos com preço e situação (inativo some do caixa).
- **Caixa rápido** (celular/tablet): itens, total, cliente (membro ou "cliente geral") e forma de pagamento (dinheiro, PIX,
  cartão, a prazo).
- **Fiado:** só para membro; gera pendência; pagamento total ou parcial reduz o saldo devedor; consulta de devedores com dias em
  atraso.
- **Regras que já combinam com o projeto:** venda e pagamento **nunca se apagam**, só se cancelam ou estornam com justificativa
  (o mesmo princípio do ADR 0005); dinheiro em centavos; quem e quando em toda venda.
- **Fechamento de caixa** do dia/evento e relatórios por cliente, dia, período, faturamento, pendências e estoque.

## EBD (EBD-C-01 a 06, EBD-01 a 07 e o Relatório Dominical)

- **Cadastros:** classes, alunos (membros ou não), professores, e os cargos de 1º/2º/3º superintendente e secretário, todos com
  **mandato** (início e fim) e histórico.
- **Lançamento dominical por classe:** matriculados (automático), presentes, visitantes e oferta; ausentes e total calculados.
  Chamada nominal opcional.
- **Fechamento do domingo** pelo secretário; mudar depois só com permissão e registro na trilha.
- **Relatório Dominical** pronto para ler em voz alta e imprimir, com o título exato "Relatório da Escola Dominical da Assembleia
  de Deus em Santa Alexandrina. Dia dd/mm/aaaa.", os nomes **dos mandatos vigentes naquela data** (não do cadastro atual), o
  quadro das classes e a comparação com o domingo anterior que tenha lançamentos.
- **Revistas** (estoque por trimestre) e **despesas/ofertas** da EBD.
- **Regras:** presentes nunca maior que matriculados; total = presentes + visitantes.

**Em andamento** ([ADR 0025](adr/0025-modulo-sunday-school-ebd.md)), com as respostas da igreja de 2026-10-27: caixa próprio (o
Tesoureiro consulta, a EBD não vê o financeiro), chamada por nome, revistas distribuídas, não membro só com nome e telefone, por
congregação. **Entregue** (fatias 1 a 3: cadastros, o domingo com o Relatório Dominical, caixa e revistas). O sistema não
exige que a data seja um domingo: a EBD pode acontecer em outro dia, e o relatório usa a data lançada.

## Agenda (AGE-01 a 07 e relatórios AGE-R-01 a 03)

- Eventos com início e fim, local, responsável, departamento, congregação, categoria e público (interno ou aberto).
- **Recorrência** (semanal, mensal, anual), com exceção numa ocorrência.
- Visões dia, semana, mês e lista; **alerta de conflito** de local e horário; situação (previsto, confirmado, adiado, cancelado,
  realizado).
- Relatórios semanal (para imprimir e mandar por WhatsApp), mensal e anual.

**Entregue** em 2026-10-27 ([ADR 0024](adr/0024-modulo-calendar-agenda.md)). A pergunta 4 ficou com a resposta padrão: quem tem
`calendar:write` na congregação cria e altera, sem aprovação da sede (Dirigente e Secretário; Tesoureiro e Diretoria só leem).
A visão "dia" é a lista da semana; os relatórios são a própria agenda impressa (semana, mês ou ano).

## Pedidos do documento que o projeto ainda não tem

- **Exportação em PDF e Excel** de todos os relatórios: hoje está na versão 1.1 do roteiro. Proposta: começar com a **versão para
  impressão** (CSS de impressão, sem dependência nova), que já gera PDF pelo navegador; Excel/CSV numa segunda etapa, com ADR.
- **Notificações por push/e-mail** (AGE-06): estão na versão 1.2 do roteiro.
- **Agenda pública** (AGE-07): exige uma rota sem login, decisão de segurança própria (ADR).
- **Foto de produto e comprovante anexo:** dependem do armazenamento de arquivos, a mesma decisão pendente do UC-08.

## Perguntas para a igreja (antes de começar cada módulo)

Do próprio documento, seção 7, mais as que o desenho levantou:

1. **Cantina e EBD, dinheiro:** vendas, ofertas e despesas entram **automaticamente na Tesouraria** (módulo `finance`) ou ficam
   num **caixa próprio** do módulo? É a decisão de arquitetura mais importante: no primeiro caso, cada venda ou oferta vira um
   lançamento do financeiro (com as regras de aprovação da sede?); no segundo, o módulo tem o próprio livro e só o fechamento
   vai para a Tesouraria.
2. **Cantina:** ficha técnica (cada venda baixa insumos automaticamente) ou baixa manual? Há **limite de crédito** no fiado?
3. **EBD:** o Total é presentes + visitantes (adotado)? Chamada nominal ou só contagem? Revistas vendidas ou distribuídas?
4. **Agenda:** quem cria eventos? Evento de congregação precisa de aprovação da sede?
5. **Permissões:** o documento pede permissões por ação (visualizar, cadastrar, editar, excluir, relatório) "configuráveis pela
   Diretoria". O editor de papéis (ADR 0019) já existe, mas hoje é do Administrador (`access:manage-users`). A Diretoria deve
   ganhar esse poder, ou o Administrador configura a pedido dela?

## Ordem proposta

Sem quebrar a fase de front-end em andamento (fatias 3 a 6 do [plano](plano-front-end.md)):

1. **Agenda** primeiro: é a menor, não mexe com dinheiro nem com dado sensível, e depende só de `organization`. A pergunta 4 tem
   uma resposta padrão segura (quem tem a permissão nova cria na sua congregação; sem aprovação) que pode ser trocada depois.
2. **EBD** em seguida: é semanal e o Relatório Dominical tem valor imediato. Precisa das respostas 1 e 3.
3. **Cantina** por último: é a maior (estoque, caixa, fiado, fechamento, seis relatórios) e a que mais depende da resposta 1.
   Respondido pela igreja (ADR 0027): caixa próprio (o Tesoureiro consulta), baixa manual de estoque, fiado recusado para quem
   deve há mais de um mês, e um papel "Cantina" que só enxerga a Cantina, usado quase sempre no celular.

Cada módulo segue o caminho de sempre: ADR, domínio e testes, banco com teste de contrato, API com OpenAPI, telas (já com a
fundação do front-end) e conferência contra a API real.
