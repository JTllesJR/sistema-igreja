import type { CurrentUser } from '@igreja/contracts';

/** Um cartão do tutorial: o título e o que fazer, em frases curtas (viram uma lista numerada). */
export interface TutorialStep {
  title: string;
  items: readonly string[];
}

/*
 * Os textos do tutorial de primeiro acesso (ADR 0030), fixos por papel PADRÃO. Cada passo cita o nome real do menu e do botão:
 * mudou a tela, muda aqui também. Os nomes dos papéis são os de `role.ts` na API (papéis de sistema não se renomeiam).
 */

const COMMON: TutorialStep = {
  title: 'Boas-vindas! Comece pelo menu',
  items: [
    'O menu mostra só o que o seu papel permite usar. No celular, os atalhos ficam na barra de baixo e o menu inteiro no botão "Mais", no canto direito dela.',
    'No fim do menu (no celular, dentro do "Mais") ficam "Minha conta" (seu nome e sua senha) e "Sair".',
    'Este passo a passo pode ser revisto quando você quiser: em "Minha conta", toque em "Ver o tutorial".',
  ],
};

const CANTEEN: readonly TutorialStep[] = [
  {
    title: 'Abrir o caixa do dia',
    items: [
      'No botão "Mais", toque em "Caixa".',
      'Em "Abrir o caixa de hoje", informe o "Troco na gaveta (R$)", o dinheiro que já está na gaveta.',
      'Toque em "Abrir o caixa". Sem o caixa aberto, não há venda.',
    ],
  },
  {
    title: 'Vender',
    items: [
      'Toque no botão dourado "Vender", no centro da barra de baixo, e depois nos produtos para pôr no carrinho. O "−" tira um. Use a busca ou as abas para achar mais rápido.',
      'Toque em "Cobrar" e escolha a "Forma de pagamento": Dinheiro, PIX ou Cartão.',
      'Em dinheiro, digite o "Valor recebido (R$)" para ver o troco. Toque em "Confirmar venda".',
      'Errou? No Caixa, em "Vendas de hoje", toque em "Cancelar" na venda e informe o motivo.',
    ],
  },
  {
    title: 'Fiado: vender e receber',
    items: [
      'Na hora de cobrar, escolha "Fiado" e procure o membro em "Membro do fiado". A tela mostra quanto ele já deve.',
      'Para receber, toque em "Cantina" e depois em "Fiado". Em "Quem deve", toque no nome do membro e em "Receber".',
      'Informe o "Valor recebido (R$)" e "Como pagou", e toque em "Registrar recebimento". O caixa de hoje precisa estar aberto.',
    ],
  },
  {
    title: 'Reforço, sangria e despesa',
    items: [
      'Na tela do Caixa, em "Movimentos do caixa": "Reforço" põe dinheiro na gaveta e "Sangria" tira.',
      '"Despesa" registra uma compra paga com o dinheiro do caixa.',
      'Errou um movimento? Toque em "Estornar".',
    ],
  },
  {
    title: 'Cardápio e estoque',
    items: [
      'Em "Cantina" e depois "Cardápio", toque em "Novo produto" para cadastrar o nome e o preço do que se vende.',
      'Em "Estoque", cadastre os insumos com "Novo insumo". Quando chega mercadoria, toque em "Entrou". Quando se usa ou se perde algo, toque em "Saiu".',
    ],
  },
  {
    title: 'Fechar o caixa',
    items: [
      'No fim do dia, conte o dinheiro da gaveta. Na tela do Caixa, toque em "Fechar o caixa".',
      'Informe o "Dinheiro contado (R$)" e confirme em "Fechar o caixa". A tela mostra o esperado e o contado.',
      'Os caixas fechados ficam em "Fechamentos", e as vendas por dia, produto e forma de pagamento, em "Relatórios".',
    ],
  },
];

const TREASURER: readonly TutorialStep[] = [
  {
    title: 'Registrar uma entrada',
    items: [
      'No menu, abra "Lançamentos" e toque em "Nova entrada".',
      'Escolha a "Conta" e a "Categoria", informe o "Valor (R$)" e a "Data". Para dízimo ou oferta de um membro, preencha "Membro (opcional)".',
      'Toque em "Registrar a entrada". A entrada já conta no saldo.',
    ],
  },
  {
    title: 'Pedir uma saída ou um repasse',
    items: [
      'Em "Lançamentos", toque em "Pedir saída" (uma despesa) ou "Pedir repasse" (dinheiro de uma conta para outra).',
      'Preencha e toque em "Enviar o pedido". O pedido fica "Aguardando a sede" até alguém da sede aprovar.',
    ],
  },
  {
    title: 'Corrigir um lançamento',
    items: [
      'Um lançamento não se apaga: na lista de "Lançamentos", toque em "Estornar", informe o "Motivo" e toque em "Pedir o estorno".',
      'Pedido ainda não decidido? Toque em "Cancelar".',
    ],
  },
  {
    title: 'Saldos e contribuições',
    items: [
      '"Resumo financeiro" mostra receita, despesa e saldos no período. "Contas e categorias" mostra cada caixa e banco.',
      '"Contribuições" mostra o extrato de contribuição de um membro.',
      '"Caixa da EBD" e "Caixa da Cantina" mostram o dinheiro da Escola Dominical e da Cantina, só para consulta.',
    ],
  },
];

const BOARD: readonly TutorialStep[] = [
  {
    title: 'Aprovar os pedidos da sede',
    items: [
      'No menu, abra "Aprovações": ali estão as saídas, os repasses e os estornos que aguardam a sede.',
      'Toque em "Aprovar" ou em "Recusar". Para recusar, informe o motivo.',
      'O pedido que você mesmo fez é decidido por outra pessoa da sede.',
    ],
  },
  {
    title: 'Acompanhar as finanças',
    items: [
      '"Resumo financeiro" mostra receita, despesa e saldos no período. "Lançamentos" lista tudo, com filtros.',
      '"Contribuições" mostra o extrato de contribuição de um membro.',
    ],
  },
  {
    title: 'Consultar o restante',
    items: [
      '"Membros", "Agenda", "EBD" e "Cantina" ficam abertos para consulta.',
      '"Trilha de auditoria" mostra quem fez o quê e quando.',
    ],
  },
];

const SECRETARY: readonly TutorialStep[] = [
  {
    title: 'Cadastrar e buscar membros',
    items: [
      'No menu, abra "Membros". Use "Buscar pelo nome", "Situação" e "Congregação" para achar alguém.',
      'Para cadastrar, toque em "Novo membro", preencha e toque em "Cadastrar".',
    ],
  },
  {
    title: 'A ficha do membro',
    items: [
      'Toque no nome do membro para abrir a ficha. "Editar" corrige os dados.',
      'Em "Ações": "Mudar a situação", "Transferir para outra congregação" e "Registrar um fato na história".',
    ],
  },
  {
    title: 'A agenda da igreja',
    items: [
      'No menu, abra "Agenda". Veja por "Semana", "Mês" ou "Ano" e use "Imprimir" para o mural.',
      'Toque em "Novo evento", preencha o título, a data e a hora e toque em "Cadastrar". Em "Repetir", o evento vira uma série (ex.: culto toda semana).',
    ],
  },
];

const SUNDAY_SCHOOL_SECRETARY: readonly TutorialStep[] = [
  {
    title: 'Classes e alunos',
    items: [
      'No menu, abra "EBD". Toque em "Nova classe" para criar uma classe.',
      'Toque na classe e em "Matricular aluno". O aluno pode ser membro ou não. Em "Novo professor", indique quem ensina.',
    ],
  },
  {
    title: 'O domingo: chamada e oferta',
    items: [
      'Em "EBD", na parte "Domingos", escolha a "Data" e toque em "Abrir o domingo".',
      'Em cada classe, marque os presentes e preencha "Visitantes" e "Oferta (R$)". Toque em "Salvar a classe".',
      'Com todas lançadas, toque em "Fechar o domingo". O "Relatório Dominical" fica pronto para imprimir.',
    ],
  },
  {
    title: 'Revistas, cargos e caixa',
    items: [
      '"Revistas" registra quando chegam revistas e a entrega a cada classe.',
      '"Cargos e mandatos" mostra quem ocupa cada cargo da EBD. "Caixa" mostra o dinheiro da Escola Dominical.',
    ],
  },
];

const LEADER: readonly TutorialStep[] = [
  {
    title: 'Membros e agenda da sua congregação',
    items: [
      '"Membros" busca, cadastra ("Novo membro") e abre a ficha de cada membro.',
      '"Agenda" mostra os cultos e eventos. Para criar um, toque em "Novo evento".',
    ],
  },
  {
    title: 'Finanças',
    items: [
      '"Resumo financeiro" e "Lançamentos" mostram o dinheiro da sua congregação. "Contribuições" mostra o extrato de cada membro.',
      'Se o seu papel vale na sede, "Aprovações" mostra os pedidos que esperam a decisão da sede.',
    ],
  },
  {
    title: 'EBD e Cantina',
    items: [
      '"EBD" cuida das classes, dos alunos e da chamada de cada domingo.',
      '"Cantina" cuida do caixa, das vendas, do fiado, do cardápio e do estoque.',
    ],
  },
];

const ADMINISTRATOR: readonly TutorialStep[] = [
  {
    title: 'Dar acesso a uma pessoa',
    items: [
      'No menu, abra "Usuários" e toque em "Novo usuário". Informe o "E-mail", o "Nome", o "Papel" e "Onde o papel vale".',
      'Toque em "Cadastrar". A "Senha temporária" aparece uma vez só: copie e entregue à pessoa. Ela troca a senha no primeiro acesso.',
      'No cartão de cada usuário: "Atribuir papel", "Redefinir senha", "Desativar" e "Ligar a um membro".',
    ],
  },
  {
    title: 'Papéis e congregações',
    items: [
      '"Papéis" mostra o que cada papel permite. Os papéis padrão não se alteram; para outro conjunto de permissões, toque em "Novo papel".',
      '"Congregações" cadastra a sede e as congregações ("Nova congregação") e os horários de culto.',
    ],
  },
  {
    title: 'Todo o resto',
    items: [
      'Você vê todos os módulos: finanças, membros, agenda, EBD e Cantina.',
      '"Trilha de auditoria" mostra quem fez o quê e quando.',
    ],
  },
];

/** Os passos de cada papel padrão, na ordem em que são mostrados a quem tem vários. */
const BY_ROLE: ReadonlyMap<string, readonly TutorialStep[]> = new Map([
  ['Administrador', ADMINISTRATOR],
  ['Diretoria', BOARD],
  ['Dirigente', LEADER],
  ['Tesoureiro', TREASURER],
  ['Secretário', SECRETARY],
  ['Secretário da EBD', SUNDAY_SCHOOL_SECRETARY],
  ['Cantina', CANTEEN],
]);

export const DEFAULT_ROLE_NAMES: readonly string[] = [...BY_ROLE.keys()];

/**
 * O tutorial desta pessoa: o passo comum uma vez, depois os passos de cada papel PADRÃO que ela tem, cada papel uma vez (o
 * mesmo papel em duas congregações não repete). Papel personalizado não tem passos próprios.
 */
export function tutorialFor(user: CurrentUser): TutorialStep[] {
  const names = new Set(
    user.roles.filter((r) => r.isSystem).map((r) => r.roleName),
  );
  return [
    COMMON,
    ...[...BY_ROLE].flatMap(([name, steps]) => (names.has(name) ? steps : [])),
  ];
}
