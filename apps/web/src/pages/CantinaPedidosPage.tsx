import type { CanteenOrderView } from '@igreja/contracts';
import { useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../auth/http';
import { BuyerPicker } from '../canteen/BuyerPicker';
import { CanteenHeader } from '../canteen/CanteenHeader';
import { openSince } from '../canteen/logic';
import { PayDialog } from '../canteen/PayDialog';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useOrders,
  useRegister,
} from '../canteen/queries';
import { today } from '../finance/logic';
import { BottomSheet } from '../ui/BottomSheet';
import { ErrorAlert } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  dangerOutlineButtonClass,
  primaryButtonClass,
  saleButtonClass,
  secondaryButtonClass,
} from '../ui/styles';
import { tintClass, tintFor } from '../ui/tint';
import { Toast } from '../ui/Toast';
import { initials } from '../users/logic';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

const summary = (order: CanteenOrderView) =>
  order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ');

/**
 * Pedidos (ADR 0033): os abertos (os de dias anteriores primeiro, com o selo e a faixa de aviso) e os recebidos hoje.
 * Tocar abre o pedido: mudar itens e cliente, Receber ou Cancelar.
 */
export function CantinaPedidosPage() {
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const date = today();
  const [view, setView] = useState<'open' | 'received'>('open');
  const orders = useOrders(congregationId, view, date);
  const [selected, setSelected] = useState<CanteenOrderView | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const list = orders.data ?? [];
  // Guarda o último visto: ao receber ou cancelar, o pedido some da lista recarregada antes do aviso; se a folha
  // desmontasse ali, o React Query não chamaria o onSuccess do mutate e o aviso não apareceria.
  const current = selected
    ? (list.find((o) => o.id === selected.id) ?? selected)
    : null;
  const older = list.filter((o) => openSince(o.createdAt, date).days > 0);
  const oldest = older[0] ? openSince(older[0].createdAt, date).date : null;

  return (
    <div className="space-y-4">
      <CanteenHeader title="Pedidos" choice={choice} />
      {done && <Toast key={done} title={done} onDone={() => setDone(null)} />}
      {congregationId && (
        <>
          <div role="tablist" aria-label="Pedidos" className="flex gap-1">
            {(
              [
                ['open', 'Em aberto'],
                ['received', 'Recebidos hoje'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={view === key}
                onClick={() => setView(key)}
                className="min-h-11 border-b-3 px-3 font-bold text-muted transition-colors aria-selected:border-gold aria-selected:text-ink [&:not([aria-selected=true])]:border-transparent"
              >
                {label}
              </button>
            ))}
          </div>

          {orders.isPending ? (
            <p role="status" className="text-sm text-muted">
              Carregando…
            </p>
          ) : orders.isError ? (
            <ErrorAlert>{errorText(orders.error)}</ErrorAlert>
          ) : (
            <section
              aria-label={view === 'open' ? 'Em aberto' : 'Recebidos hoje'}
              className="space-y-3"
            >
              {/* O resumo forte no topo, como no Nex. */}
              <div>
                <h2 className="text-[26px] font-extrabold tracking-tight">
                  {view === 'open' ? 'Em aberto' : 'Recebidos hoje'} (
                  {list.length})
                </h2>
                <p className="font-bold text-soft-ink">
                  Total:{' '}
                  {formatMoney(list.reduce((sum, o) => sum + o.totalCents, 0))}
                </p>
              </div>
              {view === 'open' && older.length > 0 && (
                <Notice tone="warn">
                  {older.length}{' '}
                  {older.length === 1
                    ? 'pedido de dia anterior'
                    : 'pedidos de dias anteriores'}{' '}
                  esperando pagamento, o mais antigo de {oldest}.
                </Notice>
              )}
              {list.length === 0 ? (
                <p className="text-sm text-soft-ink">
                  {view === 'open'
                    ? 'Nenhum pedido aberto. Os pedidos nascem no Vender.'
                    : 'Nenhum pedido recebido hoje.'}
                </p>
              ) : (
                <ul aria-label="Pedidos" className="grid gap-2">
                  {list.map((order, index) => {
                    const since = openSince(order.createdAt, date);
                    return (
                      <li
                        key={order.id}
                        style={{ '--i': index } as React.CSSProperties}
                        className="motion-safe:animate-rise"
                      >
                        <button
                          type="button"
                          disabled={view !== 'open'}
                          onClick={() => setSelected(order)}
                          className="grid w-full gap-2 rounded-[18px] bg-surface p-3 text-left"
                        >
                          <span className="grid grid-cols-[48px_1fr_auto] items-center gap-3">
                            <span
                              aria-hidden="true"
                              className={`grid size-12 place-items-center rounded-full text-[17px] font-extrabold ${tintClass(tintFor(order.buyer.name))}`}
                            >
                              {initials(order.buyer.name)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-base font-extrabold">
                                Nº {order.number} · {order.buyer.name}
                              </span>
                              <span className="block truncate text-[13px] text-soft-ink">
                                {summary(order)}
                              </span>
                            </span>
                            <span className="text-[17px] font-extrabold tabular-nums">
                              {formatMoney(order.totalCents)}
                            </span>
                          </span>
                          {view === 'open' && since.days > 0 && (
                            <span className="pl-15">
                              <Badge tone="wait">
                                Aberto desde {since.date}
                              </Badge>
                            </span>
                          )}
                          {view === 'received' && (
                            <span className="pl-15">
                              <Badge tone="done">Recebido</Badge>
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {current && (
            <OrderSheet
              order={current}
              congregationId={congregationId}
              date={date}
              onClose={() => setSelected(null)}
              onDone={(message) => {
                setSelected(null);
                setDone(message);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

/** O pedido aberto: itens (+/−), adicionar itens, trocar cliente, Receber e Cancelar. */
function OrderSheet({
  order,
  congregationId,
  date,
  onClose,
  onDone,
}: {
  order: CanteenOrderView;
  congregationId: string;
  date: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const register = useRegister(congregationId, date);
  const { updateOrder, cancelOrder } = useCanteenMutations();
  const [step, setStep] = useState<'view' | 'buyer' | 'pay'>('view');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const session = register.data?.session ?? null;
  const canReceive = session !== null && session.closing === null;
  const busy = updateOrder.isPending || cancelOrder.isPending;
  const failed = (e: unknown) => setError(errorText(e));

  function change(productId: string, delta: number) {
    const items = order.items
      .map((i) => ({
        productId: i.productId,
        quantity: i.productId === productId ? i.quantity + delta : i.quantity,
      }))
      .filter((i) => i.quantity > 0);
    if (items.length === 0) {
      return setError(
        'O pedido precisa de ao menos um item. Para desistir, cancele o pedido.',
      );
    }
    setError(null);
    updateOrder.mutate(
      { id: order.id, request: { items } },
      { onError: failed },
    );
  }

  if (step === 'buyer') {
    return (
      <BuyerPicker
        congregationId={congregationId}
        title="Trocar cliente"
        busy={busy}
        onClose={() => setStep('view')}
        onPick={(buyer) =>
          updateOrder.mutate(
            { id: order.id, request: { buyer } },
            { onSuccess: () => setStep('view'), onError: failed },
          )
        }
      />
    );
  }
  if (step === 'pay' && session) {
    return (
      <PayDialog
        sessionId={session.id}
        congregationId={congregationId}
        totalCents={order.totalCents}
        order={order}
        onClose={() => setStep('view')}
        onSold={onDone}
      />
    );
  }

  return (
    <BottomSheet title={`Pedido Nº ${order.number}`} onClose={onClose}>
      <div className="grid gap-4">
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate font-extrabold">{order.buyer.name}</p>
          <button
            type="button"
            className="min-h-11 shrink-0 rounded-full px-3 text-sm font-bold text-gold-ink"
            onClick={() => setStep('buyer')}
          >
            Trocar cliente
          </button>
        </div>
        <ul aria-label="Itens do pedido" className="grid gap-1">
          {order.items.map((i) => (
            <li
              key={i.productId}
              className="grid min-h-12 grid-cols-[1fr_auto_auto] items-center gap-2"
            >
              <span className="min-w-0">
                <span className="block font-bold">{i.name}</span>
                {!i.available && (
                  <span className="text-[13px] text-wait-ink">
                    Fora do cardápio: recebe com o preço guardado.
                  </span>
                )}
              </span>
              <span className="flex items-center rounded-full bg-track">
                <button
                  type="button"
                  disabled={busy}
                  className="grid size-11 place-items-center"
                  aria-label={`Tirar um ${i.name}`}
                  onClick={() => change(i.productId, -1)}
                >
                  <Icon name="minus" />
                </button>
                <span className="min-w-6 text-center font-extrabold tabular-nums">
                  {i.quantity}
                </span>
                <button
                  type="button"
                  disabled={busy || !i.available}
                  className="grid size-11 place-items-center"
                  aria-label={`Mais um ${i.name}`}
                  onClick={() => change(i.productId, 1)}
                >
                  <Icon name="plus" />
                </button>
              </span>
              <span className="min-w-16 text-right font-bold tabular-nums">
                {formatMoney(i.quantity * i.unitPriceCents)}
              </span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between text-lg font-extrabold">
          <span>Total</span>
          <span className="tabular-nums">{formatMoney(order.totalCents)}</span>
        </p>
        <Link
          to={`/cantina/vender?pedido=${order.id}&congregacao=${congregationId}`}
          className={secondaryButtonClass}
        >
          Adicionar itens
        </Link>
        {canReceive ? (
          <button
            type="button"
            className={`${saleButtonClass} h-14`}
            disabled={busy}
            onClick={() => setStep('pay')}
          >
            Receber {formatMoney(order.totalCents)}
          </button>
        ) : (
          <div className="grid gap-2">
            <Notice tone="warn">
              Para receber, o caixa de hoje precisa estar aberto.
            </Notice>
            <Link
              to={`/cantina/caixa?congregacao=${congregationId}`}
              className={primaryButtonClass}
            >
              Ir para o Caixa
            </Link>
          </div>
        )}
        {confirming ? (
          <div className="grid gap-2 rounded-[14px] bg-alert-tint p-3 text-alert-ink">
            <p className="text-sm font-semibold">
              Cancelar o pedido Nº {order.number}? Ele sai da lista de abertos.
            </p>
            <button
              type="button"
              className={dangerOutlineButtonClass}
              disabled={busy}
              onClick={() =>
                cancelOrder.mutate(order.id, {
                  onSuccess: () =>
                    onDone(`Pedido Nº ${order.number} cancelado.`),
                  onError: failed,
                })
              }
            >
              Sim, cancelar o pedido
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={dangerOutlineButtonClass}
            disabled={busy}
            onClick={() => setConfirming(true)}
          >
            Cancelar pedido
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
