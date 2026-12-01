import type { CurrentUser } from '@igreja/contracts';
import { describe, expect, it } from 'vitest';
import {
  barShares,
  strongestDay,
  todayStatus,
  cartTotal,
  changeCart,
  debtBadge,
  filterProducts,
  formatPhone,
  openSince,
  productInitials,
  changeFor,
  daysBetween,
  differenceText,
  monthToDate,
  formatAmount,
  formatQuantity,
  isCanteenOnly,
  parseMoneyOrZero,
  parseQuantity,
} from './logic';
import { formatMoney } from '../ui/money';

const user = (...permissions: string[][]): CurrentUser =>
  ({
    roles: permissions.map((p) => ({ permissions: p, congregationId: 'c1' })),
  }) as unknown as CurrentUser;

describe('só a Cantina', () => {
  it('é quem tem apenas permissões da Cantina', () => {
    expect(isCanteenOnly(user(['canteen:read', 'canteen:manage']))).toBe(true);
    expect(isCanteenOnly(user(['canteen:read'], ['calendar:read']))).toBe(
      false,
    );
    expect(isCanteenOnly(user(['*']))).toBe(false);
    expect(isCanteenOnly(user())).toBe(false);
  });
});

describe('quantidades em milésimos', () => {
  it('lê o que a pessoa digita, com vírgula, sem ponto flutuante', () => {
    expect(parseQuantity('1,5')).toBe(1500);
    expect(parseQuantity('0,25')).toBe(250);
    expect(parseQuantity(' 12 ')).toBe(12_000);
    expect(parseQuantity('0,001')).toBe(1);
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity('1.5')).toBeNull();
    expect(parseQuantity('1,2345')).toBeNull();
    expect(parseQuantity('')).toBeNull();
  });

  it('escreve sem zeros sobrando, com a unidade e o plural', () => {
    expect(formatQuantity(1500)).toBe('1,5');
    expect(formatQuantity(2000)).toBe('2');
    expect(formatQuantity(-250)).toBe('-0,25');
    expect(formatAmount(1500, 'kg')).toBe('1,5 kg');
    expect(formatAmount(3000, 'un')).toBe('3 unidades');
    expect(formatAmount(1000, 'pct')).toBe('1 pacote');
  });
});

describe('carrinho do caixa', () => {
  it('soma, tira e some ao chegar a zero; não passa de 99', () => {
    let cart = changeCart({}, 'pastel', 1);
    cart = changeCart(cart, 'pastel', 1);
    cart = changeCart(cart, 'refri', 1);
    expect(cart).toEqual({ pastel: 2, refri: 1 });
    expect(changeCart(cart, 'refri', -1)).toEqual({ pastel: 2 });
    expect(changeCart({ pastel: 98 }, 'pastel', 5)).toEqual({ pastel: 99 });
  });

  it('o total usa os preços do cardápio', () => {
    const prices = new Map([
      ['pastel', 700],
      ['refri', 500],
    ]);
    expect(cartTotal({ pastel: 2, refri: 1 }, prices)).toBe(1900);
    expect(cartTotal({}, prices)).toBe(0);
  });

  it('o troco: recebido menos o total; sem troco se faltar', () => {
    expect(changeFor(2000, 1900)).toBe(100);
    expect(changeFor(1900, 1900)).toBe(0);
    expect(changeFor(1800, 1900)).toBeNull();
  });
});

describe('valores onde zero vale', () => {
  it('vazio e zero são zero; o resto segue o parseMoney', () => {
    for (const zero of ['', '0', '0,00', 'R$ 0', ' ']) {
      expect(parseMoneyOrZero(zero)).toBe(0);
    }
    expect(parseMoneyOrZero('50')).toBe(5000);
    expect(parseMoneyOrZero('-5')).toBeNull();
    expect(parseMoneyOrZero('abc')).toBeNull();
  });
});

it('conta dias de calendário', () => {
  expect(daysBetween('2026-10-02', '2026-11-01')).toBe(30);
  expect(daysBetween('2026-11-01', '2026-11-01')).toBe(0);
});

describe('fechamento', () => {
  it('a diferença em palavras: confere, sobra ou falta', () => {
    expect(differenceText(0)).toBe('Confere');
    expect(differenceText(150)).toMatch(/^Sobra de R\$\s?1,50$/);
    expect(differenceText(-100)).toMatch(/^Falta de R\$\s?1,00$/);
  });

  it('o período padrão vai do dia 1º do mês até hoje', () => {
    expect(monthToDate('2026-11-04')).toEqual({
      from: '2026-11-01',
      to: '2026-11-04',
    });
  });
});

describe('filterProducts (busca do Vender)', () => {
  const products = [
    { name: 'Coxinha' },
    { name: 'Pão de queijo' },
    { name: 'Refrigerante lata' },
  ];
  it('acha por parte do nome, sem caixa e sem acento', () => {
    expect(filterProducts(products, 'coxi')).toEqual([{ name: 'Coxinha' }]);
    expect(filterProducts(products, 'PAO')).toEqual([
      { name: 'Pão de queijo' },
    ]);
  });
  it('busca vazia (ou só espaços) devolve todos', () => {
    expect(filterProducts(products, '  ')).toEqual(products);
  });

  it('aba de categoria (ADR 0033): "Todos" é null; a aba filtra; aba e busca combinam', () => {
    const menu = [
      { name: 'Coxinha', categoryId: 'lanches' },
      { name: 'Pastel', categoryId: 'lanches' },
      { name: 'Suco', categoryId: 'bebidas' },
      { name: 'Pipoca', categoryId: null },
    ];
    expect(filterProducts(menu, '', null)).toHaveLength(4);
    expect(filterProducts(menu, '', 'lanches').map((p) => p.name)).toEqual([
      'Coxinha',
      'Pastel',
    ]);
    expect(filterProducts(menu, 'pas', 'lanches').map((p) => p.name)).toEqual([
      'Pastel',
    ]);
    expect(filterProducts(menu, 'suco', 'lanches')).toEqual([]);
  });
});

describe('productInitials (quadrado do produto sem foto)', () => {
  it('duas palavras de verdade dão as duas iniciais', () => {
    expect(productInitials('Pastel de carne')).toBe('PC');
    expect(productInitials('Cachorro-quente')).toBe('CQ');
  });
  it('uma palavra só dá as duas primeiras letras', () => {
    expect(productInitials('Coxinha')).toBe('CO');
    expect(productInitials('Pé')).toBe('PÉ');
  });
});

describe('debtBadge (selo de quem deve)', () => {
  it('até 30 dias: diz quanto deve', () => {
    expect(debtBadge(1800, 30)).toEqual({
      tone: 'peach',
      text: `Deve ${formatMoney(1800)}`,
    });
  });
  it('mais de 30 dias: fiado bloqueado (regra da igreja, ADR 0027)', () => {
    expect(debtBadge(1800, 31)).toEqual({
      tone: 'alert',
      text: 'Mais de 30 dias · fiado bloqueado',
    });
  });
});

describe('formatPhone (cliente da Cantina)', () => {
  it('celular com 9 dígitos depois do DDD e fixo com 8', () => {
    expect(formatPhone('27999991234')).toBe('(27) 99999-1234');
    expect(formatPhone('2733334444')).toBe('(27) 3333-4444');
  });
});

describe('openSince (pedidos de dias anteriores)', () => {
  it('pedido de hoje: 0 dias; de ontem à noite (horário de Brasília): 1 dia, com a data dd/mm', () => {
    expect(openSince('2026-11-26T14:00:00.000Z', '2026-11-26')).toEqual({
      days: 0,
      date: '26/11',
    });
    // 23h30 de 25/11 em Brasília já é 26/11 em UTC: continua sendo "de ontem".
    expect(openSince('2026-11-26T02:30:00.000Z', '2026-11-26')).toEqual({
      days: 1,
      date: '25/11',
    });
  });
});

describe('gráficos e tela inicial da Cantina', () => {
  it('barShares: cada valor em % do maior; tudo zero dá zeros', () => {
    expect(barShares([500, 250, 0])).toEqual([100, 50, 0]);
    expect(barShares([300, 100])).toEqual([100, 33]);
    expect(barShares([0, 0])).toEqual([0, 0]);
    expect(barShares([])).toEqual([]);
  });

  it('strongestDay: o de maior total; no empate, o primeiro; sem dias, nulo', () => {
    const days = [
      { date: '2026-11-20', totalCents: 1000 },
      { date: '2026-11-21', totalCents: 3000 },
      { date: '2026-11-22', totalCents: 3000 },
    ];
    expect(strongestDay(days)).toEqual(days[1]);
    expect(strongestDay([])).toBeNull();
  });

  it('todayStatus: sem caixa, aberto ou fechado', () => {
    expect(todayStatus(undefined)).toBe('not-open');
    expect(todayStatus({ closing: null })).toBe('open');
    expect(todayStatus({ closing: { countedCents: 0 } })).toBe('closed');
  });
});
