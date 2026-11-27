import type { CurrentUser } from '@igreja/contracts';
import { hasPermission, hasPermissionAnywhere } from '../auth/permissions';
import { isCanteenOnly } from '../canteen/logic';

export type IconName =
  | 'home'
  | 'users'
  | 'building'
  | 'key'
  | 'list'
  | 'bank'
  | 'chart'
  | 'check'
  | 'shield'
  | 'clock'
  | 'calendar'
  | 'book'
  | 'cup'
  | 'tag'
  | 'dollar'
  | 'plus'
  | 'receipt'
  | 'user';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  /** Uma linha para o atalho da tela inicial. */
  description: string;
}

/**
 * O menu de quem está logado: só o que o papel e o escopo permitem (ADR 0021, seção 7). É conforto, não proteção: a API
 * responde 403 a quem abrir a rota à mão. A regra de cada item é a mesma que a API exige para a tela abrir. Entra um item
 * aqui quando a tela dele existir, para o menu nunca levar a uma página vazia.
 */
/** `headquartersId`: a sede, se conhecida. Sem ela, "Aprovações" não aparece (aprovar é decisão da sede, ADR 0015). */
export function navigationFor(
  user: CurrentUser,
  headquartersId: string | null = null,
): NavItem[] {
  const canteen: NavItem = {
    to: '/cantina',
    label: 'Cantina',
    icon: 'cup',
    description: 'Cardápio, estoque e insumos da cantina.',
  };
  // Quem tem só a Cantina vê só ela, nem o Início (ADR 0027, item 5): o celular dela abre direto no que usa. As partes
  // vêm uma a uma (ADR 0032): no "Mais" do celular e no menu lateral, um item só ("Cantina") deixava tudo escondido.
  if (isCanteenOnly(user)) {
    return [
      canteen,
      {
        to: '/cantina/vender',
        label: 'Vender',
        icon: 'dollar',
        description: 'Escolher os itens e cobrar.',
      },
      {
        to: '/cantina/pedidos',
        label: 'Pedidos',
        icon: 'receipt',
        description: 'Pedidos em aberto e recebidos hoje.',
      },
      {
        to: '/cantina/caixa',
        label: 'Caixa',
        icon: 'receipt',
        description: 'Abrir, movimentos, vendas do dia e fechamento.',
      },
      {
        to: '/cantina/fiado',
        label: 'Fiado',
        icon: 'users',
        description: 'Quem deve, receber e o limite.',
      },
      {
        to: '/cantina/clientes',
        label: 'Clientes',
        icon: 'user',
        description: 'Quem compra e não é membro.',
      },
      {
        to: '/cantina/cardapio',
        label: 'Cardápio',
        icon: 'tag',
        description: 'Produtos e preços.',
      },
      {
        to: '/cantina/estoque',
        label: 'Estoque',
        icon: 'list',
        description: 'Insumos, compras e saídas.',
      },
      {
        to: '/cantina/caixas',
        label: 'Fechamentos',
        icon: 'receipt',
        description: 'Os caixas de cada dia.',
      },
      {
        to: '/cantina/relatorios',
        label: 'Relatórios',
        icon: 'chart',
        description: 'Vendas por forma, por dia e por produto.',
      },
    ];
  }
  const items: NavItem[] = [
    {
      to: '/',
      label: 'Início',
      icon: 'home',
      description: 'Resumo e atalhos.',
    },
  ];
  if (hasPermissionAnywhere(user, 'finance:read')) {
    items.push({
      to: '/financeiro',
      label: 'Resumo financeiro',
      icon: 'chart',
      description: 'Receita, despesa, saldos e pedidos no período.',
    });
  }
  if (
    headquartersId !== null &&
    hasPermission(user, 'finance:approve', headquartersId)
  ) {
    items.push({
      to: '/financeiro/aprovacoes',
      label: 'Aprovações',
      icon: 'check',
      description: 'Pedidos que aguardam a decisão da sede.',
    });
  }
  if (hasPermissionAnywhere(user, 'finance:read')) {
    items.push(
      {
        to: '/financeiro/lancamentos',
        label: 'Lançamentos',
        icon: 'list',
        description: 'Entradas, saídas e pedidos, com filtros.',
      },
      {
        to: '/financeiro/contas',
        label: 'Contas e categorias',
        icon: 'bank',
        description: 'Caixas e bancos, saldos e categorias.',
      },
    );
  }
  if (hasPermissionAnywhere(user, 'finance:read-individual')) {
    items.push({
      to: '/financeiro/contribuicoes',
      label: 'Contribuições',
      icon: 'users',
      description: 'Extrato de contribuição de um membro.',
    });
  }
  if (hasPermissionAnywhere(user, 'members:read')) {
    items.push({
      to: '/membros',
      label: 'Membros',
      icon: 'users',
      description: 'Buscar, cadastrar e consultar a ficha dos membros.',
    });
  }
  if (hasPermissionAnywhere(user, 'calendar:read')) {
    items.push({
      to: '/agenda',
      label: 'Agenda',
      icon: 'calendar',
      description: 'Cultos, reuniões e eventos da semana, do mês e do ano.',
    });
  }
  if (hasPermissionAnywhere(user, 'sunday-school:read')) {
    items.push({
      to: '/ebd',
      label: 'EBD',
      icon: 'book',
      description: 'Classes, alunos, professores e cargos da Escola Dominical.',
    });
  } else if (hasPermissionAnywhere(user, 'sunday-school:cash-read')) {
    // O Tesoureiro vê só o caixa da EBD, sem alunos nem frequência (ADR 0025, item 7).
    items.push({
      to: '/ebd/caixa',
      label: 'Caixa da EBD',
      icon: 'book',
      description: 'Saldo e extrato do caixa da Escola Dominical.',
    });
  }
  if (hasPermissionAnywhere(user, 'canteen:read')) items.push(canteen);
  else if (hasPermissionAnywhere(user, 'canteen:cash-read')) {
    // O Tesoureiro vê só o histórico do caixa da Cantina, sem quem deve (ADR 0027, item 10).
    items.push({
      to: '/cantina/caixas',
      label: 'Caixa da Cantina',
      icon: 'cup',
      description:
        'Os caixas de cada dia: totais, sangrias, despesas e fechamento.',
    });
  }
  if (hasPermissionAnywhere(user, 'organization:read')) {
    items.push({
      to: '/congregacoes',
      label: 'Congregações',
      icon: 'building',
      description: 'A sede e as congregações da igreja.',
    });
  }
  if (hasPermission(user, 'access:manage-users')) {
    items.push({
      to: '/usuarios',
      label: 'Usuários',
      icon: 'key',
      description: 'Quem acessa o sistema e com qual papel.',
    });
    items.push({
      to: '/papeis',
      label: 'Papéis',
      icon: 'shield',
      description: 'O que cada papel deixa fazer; papéis personalizados.',
    });
  }
  if (hasPermission(user, 'audit:read')) {
    items.push({
      to: '/auditoria',
      label: 'Trilha de auditoria',
      icon: 'clock',
      description: 'Quem fez o quê e quando.',
    });
  }
  return items;
}

/**
 * "Tesoureiro · Congregação Norte", um por papel. Sem o nome da congregação (a pessoa não lê congregações, ou a lista
 * ainda não chegou), mostra "uma congregação" em vez de um id.
 */
export function describeRoles(
  user: CurrentUser,
  congregationNames: ReadonlyMap<string, string>,
): string[] {
  return user.roles.map((role) => {
    const scope =
      role.congregationId === null
        ? 'igreja toda'
        : (congregationNames.get(role.congregationId) ?? 'uma congregação');
    return `${role.roleName} · ${scope}`;
  });
}

/**
 * Qual item do menu acender: o de caminho mais longo que contém a página atual. Um link sozinho não sabe disso: "/financeiro"
 * se acharia ativo em "/financeiro/lancamentos" e o menu acenderia dois itens. "/" só vale na própria página inicial.
 */
export function activeItem(
  items: readonly NavItem[],
  pathname: string,
): string | null {
  const matches = items.filter((item) =>
    item.to === '/'
      ? pathname === '/'
      : pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
  return matches.reduce<string | null>(
    (best, item) =>
      best === null || item.to.length > best.length ? item.to : best,
    null,
  );
}

/** O botão redondo do centro da barra inferior: um destino só ("Vender") ou uma escolha numa folha ("Lançar"). */
export type CenterAction =
  | { kind: 'link'; label: string; icon: IconName; to: string }
  | { kind: 'sheet'; label: string; icon: IconName; options: NavItem[] };

export interface BottomBar {
  shortcuts: NavItem[];
  center: CenterAction | null;
}

// Quais telas viram atalho na barra inferior, na ordem; o resto fica no "Mais". Só entra o que `navigationFor` já mostra.
const SHORTCUT_PRIORITY = [
  '/',
  '/membros',
  '/agenda',
  '/financeiro',
  '/financeiro/lancamentos',
  '/ebd',
  '/ebd/caixa',
  '/cantina',
  '/cantina/caixas',
  '/congregacoes',
];

/**
 * A barra inferior do celular (ADR 0032, item 3): até 3 atalhos com o botão do centro, 4 sem ele; o "Mais" (fixo, na casca)
 * leva ao resto. O centro é a ação principal do papel. Como o menu, é conforto: a API continua barrando o que não pode.
 */
export function bottomBarFor(
  user: CurrentUser,
  headquartersId: string | null = null,
): BottomBar {
  // Com senha temporária a API só atende a troca de senha: nada de atalhos, só o "Mais" com a conta.
  if (user.mustChangePassword) return { shortcuts: [], center: null };

  if (isCanteenOnly(user)) {
    return {
      shortcuts: [
        {
          to: '/cantina',
          label: 'Cantina',
          icon: 'cup',
          description: 'Painel da Cantina.',
        },
        // Pedidos no lugar do Cardápio (ADR 0033): é onde se recebe; o Cardápio fica no "Mais".
        {
          to: '/cantina/pedidos',
          label: 'Pedidos',
          icon: 'receipt',
          description: 'Pedidos em aberto e recebidos hoje.',
        },
        {
          to: '/cantina/fiado',
          label: 'Fiado',
          icon: 'users',
          description: 'Quem deve e quanto.',
        },
      ],
      center: hasPermissionAnywhere(user, 'canteen:sell')
        ? {
            kind: 'link',
            label: 'Vender',
            icon: 'dollar',
            to: '/cantina/vender',
          }
        : null,
    };
  }

  const center: CenterAction | null = hasPermissionAnywhere(
    user,
    'finance:write',
  )
    ? {
        kind: 'sheet',
        label: 'Lançar',
        icon: 'plus',
        options: [
          {
            to: '/financeiro/lancamentos/entrada',
            label: 'Entrada',
            icon: 'plus',
            description: 'Dízimo, oferta e outras receitas.',
          },
          {
            to: '/financeiro/lancamentos/saida',
            label: 'Saída',
            icon: 'list',
            description: 'Uma despesa paga.',
          },
        ],
      }
    : null;
  const visible = navigationFor(user, headquartersId);
  const shortcuts = SHORTCUT_PRIORITY.flatMap((to) =>
    visible.filter((item) => item.to === to),
  ).slice(0, center ? 3 : 4);
  return { shortcuts, center };
}

// Campos que não abrem teclado: escolher num menu, marcar, enviar arquivo.
const NO_KEYBOARD = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'file',
  'range',
  'color',
  'image',
]);

/**
 * O campo em foco abre o teclado do celular? Enquanto abre, a barra de baixo some: no iPhone ela subiria grudada no teclado
 * e cobriria o campo; no Android ocuparia a pouca altura que sobra. `select` abre uma lista, não o teclado.
 */
export function opensKeyboard(
  element: {
    tagName: string;
    type?: string;
    isContentEditable?: boolean;
  } | null,
): boolean {
  if (!element) return false;
  if (element.isContentEditable) return true;
  if (element.tagName === 'TEXTAREA') return true;
  return element.tagName === 'INPUT' && !NO_KEYBOARD.has(element.type ?? '');
}

/**
 * O teclado está aberto: um campo de digitar em foco E a área visível (`visualViewport`) encolheu mais que 150 px. Só o
 * foco não basta: no computador, ou com teclado físico, a barra sumiria sem motivo.
 */
export function keyboardOpen(
  focused: Parameters<typeof opensKeyboard>[0],
  visibleHeight: number,
  layoutHeight: number,
): boolean {
  return opensKeyboard(focused) && layoutHeight - visibleHeight > 150;
}
