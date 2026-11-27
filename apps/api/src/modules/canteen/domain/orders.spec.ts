import { describe, expect, it } from 'vitest';
import { thrownBy } from '../../../shared/testing/thrown-by.js';
import { OrderAlreadyReceivedError, OrderCancelledError } from './errors.js';
import { assertReceivable, Order, type Buyer } from './orders.js';
import {
  actor,
  congId,
  orderId,
  orgId,
  productId,
} from './testing/fixtures.js';

const make = (
  buyer: Buyer,
  items = [{ productId: productId(1), quantity: 2, unitPriceCents: 600 }],
) =>
  Order.create({
    id: orderId(1),
    organizationId: orgId(),
    congregationId: congId(1),
    number: 1,
    buyer,
    items,
    createdBy: actor(),
    createdAt: new Date('2026-11-26T15:00:00Z'),
  });
const ana: Buyer = { kind: 'name', name: 'Ana' };

describe('pedido da Cantina (ADR 0033)', () => {
  it('nasce aberto, com o total da quantidade vezes o preço guardado', () => {
    const order = make(ana, [
      { productId: productId(1), quantity: 2, unitPriceCents: 600 },
      { productId: productId(2), quantity: 1, unitPriceCents: 450 },
    ]);
    expect(order).toMatchObject({ status: 'OPEN', totalCents: 1650 });
  });

  it('sem itens, produto repetido ou nome digitado curto: recusa', () => {
    expect(thrownBy(() => make(ana, []))).toMatchObject({ field: 'items' });
    expect(
      thrownBy(() =>
        make(ana, [
          { productId: productId(1), quantity: 1, unitPriceCents: 600 },
          { productId: productId(1), quantity: 1, unitPriceCents: 600 },
        ]),
      ),
    ).toMatchObject({ field: 'items' });
    expect(thrownBy(() => make({ kind: 'name', name: 'A' }))).toMatchObject({
      field: 'name',
    });
  });

  it('muda itens e comprador enquanto aberto; cancelado não muda mais', () => {
    const order = make(ana);
    order.changeItems([
      { productId: productId(3), quantity: 3, unitPriceCents: 200 },
    ]);
    order.changeBuyer({ kind: 'member', memberId: 'm1' });
    expect(order).toMatchObject({ totalCents: 600, buyer: { kind: 'member' } });
    order.cancel(actor(), new Date());
    expect(order.status).toBe('CANCELLED');
    expect(thrownBy(() => order.changeItems(order.items))).toBeInstanceOf(
      OrderCancelledError,
    );
  });

  it('só se recebe aberto e sem venda valendo', () => {
    const order = make(ana);
    expect(() => assertReceivable(order, null)).not.toThrow();
    expect(thrownBy(() => assertReceivable(order, 'venda-1'))).toBeInstanceOf(
      OrderAlreadyReceivedError,
    );
    order.cancel(actor(), new Date());
    expect(thrownBy(() => assertReceivable(order, null))).toBeInstanceOf(
      OrderCancelledError,
    );
  });
});
