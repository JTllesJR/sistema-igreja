import type {
  CanteenOrderView,
  PaymentMethod,
  ProductView,
} from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/http';
import { MemberSearch, type PickedMember } from '../sunday-school/MemberSearch';
import { brDate } from '../sunday-school/logic';
import { BottomSheet } from '../ui/BottomSheet';
import { ErrorAlert, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatMoney, parseMoney, maskMoney } from '../ui/money';
import {
  fieldClass,
  saleButtonClass,
  secondaryButtonClass,
} from '../ui/styles';
import { METHOD_LABELS, changeFor, type Cart } from './logic';
import {
  useCanteenMemberSearch,
  useCanteenMutations,
  useMemberCredit,
} from './queries';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** Os itens dentro da folha de cobrar: dá para corrigir a quantidade antes de confirmar. */
export function CartList({
  cart,
  products,
  onChange,
}: {
  cart: Cart;
  products: ReadonlyMap<string, ProductView>;
  onChange: (id: string, delta: number) => void;
}) {
  return (
    <ul aria-label="Carrinho" className="grid gap-1">
      {Object.entries(cart).map(([id, quantity]) => {
        const product = products.get(id);
        return (
          <li
            key={id}
            className="grid min-h-12 grid-cols-[1fr_auto_auto] items-center gap-2"
          >
            <span className="min-w-0 font-bold">{product?.name}</span>
            <span className="flex items-center rounded-full bg-track">
              <button
                type="button"
                className="grid size-11 place-items-center"
                aria-label={`Tirar um ${product?.name ?? ''}`}
                onClick={() => onChange(id, -1)}
              >
                <Icon name="minus" />
              </button>
              <span className="min-w-6 text-center font-extrabold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                className="grid size-11 place-items-center"
                aria-label={`Mais um ${product?.name ?? ''}`}
                onClick={() => onChange(id, 1)}
              >
                <Icon name="plus" />
              </button>
            </span>
            <span className="min-w-16 text-right font-bold tabular-nums">
              {formatMoney(quantity * (product?.priceCents ?? 0))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const METHODS: PaymentMethod[] = ['CASH', 'PIX', 'CARD', 'CREDIT'];

/**
 * Cobrar: a forma de pagamento; no dinheiro, o troco. Dois usos (ADR 0033):
 * - **venda rápida** (`cart`): os itens editáveis e, no fiado, a busca do membro;
 * - **receber um pedido** (`order`): os itens já estão no pedido; o fiado só vale se quem compra é membro.
 */
export function PayDialog({
  sessionId,
  congregationId,
  totalCents,
  onClose,
  onSold,
  cart,
  order,
}: {
  sessionId: string;
  congregationId: string;
  totalCents: number;
  onClose: () => void;
  onSold: (message: string) => void;
  cart?: {
    items: Cart;
    products: ReadonlyMap<string, ProductView>;
    onChange: (id: string, delta: number) => void;
  };
  order?: Pick<CanteenOrderView, 'id' | 'number' | 'buyer'>;
}) {
  const { sell, receiveOrder } = useCanteenMutations();
  const buyerIsMember = order?.buyer.kind === 'member';
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [received, setReceived] = useState('');
  const [member, setMember] = useState<PickedMember | null>(null);
  const [error, setError] = useState<string | null>(null);
  // No pedido, o membro do fiado é quem compra; na venda rápida, quem a pessoa escolher.
  const creditMemberId = order
    ? buyerIsMember
      ? order.buyer.id
      : null
    : (member?.id ?? null);
  const credit = useMemberCredit(
    method === 'CREDIT' ? congregationId : null,
    creditMemberId,
  );
  const pending = sell.isPending || receiveOrder.isPending;
  const receivedCents = parseMoney(received);
  const change =
    receivedCents === null ? null : changeFor(receivedCents, totalCents);
  // As notas que mais aparecem na gaveta, só as que cobrem o total: um toque e o troco aparece.
  const quick = [
    totalCents,
    ...[1000, 2000, 5000, 10000].filter((v) => v > totalCents).slice(0, 3),
  ];

  function confirm(event: FormEvent) {
    event.preventDefault();
    if (method === 'CREDIT' && !creditMemberId) {
      return setError(
        order ? 'Fiado só para membro.' : 'Escolha o membro do fiado.',
      );
    }
    if (method === 'CASH' && received.trim() !== '' && change === null) {
      return setError('O valor recebido não cobre o total.');
    }
    const troco =
      method === 'CASH' && change ? `. Troco: ${formatMoney(change)}` : '';
    const done = {
      onClose,
      onError: (e: unknown) => setError(errorText(e)),
    };
    if (order) {
      receiveOrder.mutate(
        { id: order.id, request: { sessionId, method } },
        {
          onSuccess: (sale) => {
            onSold(
              `Pedido Nº ${order.number} recebido: ${formatMoney(sale.totalCents)} (${METHOD_LABELS[method]})${troco}.`,
            );
            onClose();
          },
          onError: done.onError,
        },
      );
      return;
    }
    sell.mutate(
      {
        sessionId,
        items: Object.entries(cart?.items ?? {}).map(
          ([productId, quantity]) => ({
            productId,
            quantity,
          }),
        ),
        method,
        memberId: method === 'CREDIT' ? creditMemberId : null,
      },
      {
        onSuccess: (sale) => {
          onSold(
            `Venda de ${formatMoney(sale.totalCents)} registrada (${METHOD_LABELS[method]})${troco}.`,
          );
          onClose();
        },
        onError: done.onError,
      },
    );
  }

  return (
    <BottomSheet
      title={`${order ? 'Receber' : 'Cobrar'} ${formatMoney(totalCents)}`}
      onClose={onClose}
    >
      <form onSubmit={confirm} className="grid gap-4">
        {error && <ErrorAlert>{error}</ErrorAlert>}
        {cart && (
          <CartList
            cart={cart.items}
            products={cart.products}
            onChange={cart.onChange}
          />
        )}
        <fieldset>
          <legend className="text-sm font-bold">Forma de pagamento</legend>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {METHODS.map((m) => (
              <label
                key={m}
                className={`relative flex min-h-13 cursor-pointer items-center justify-center rounded-[14px] px-1 text-sm font-bold transition-colors has-disabled:opacity-45 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold-ink ${
                  method === m ? 'bg-brand text-gold' : 'bg-track text-ink'
                }`}
              >
                <input
                  type="radio"
                  name="forma-pagamento"
                  className="absolute inset-0 cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"
                  // Pedido de quem não é membro: sem fiado (regra da igreja); o motivo aparece embaixo.
                  disabled={
                    m === 'CREDIT' && order !== undefined && !buyerIsMember
                  }
                  checked={method === m}
                  onChange={() => {
                    setError(null);
                    setMethod(m);
                  }}
                />
                {METHOD_LABELS[m]}
              </label>
            ))}
          </div>
          {order && !buyerIsMember && (
            <p className="mt-2 text-sm text-soft-ink">Fiado só para membro.</p>
          )}
        </fieldset>

        {method === 'CASH' && (
          <>
            <div
              role="group"
              aria-label="Valor recebido rápido"
              className="flex flex-wrap gap-1.5"
            >
              {quick.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={receivedCents === v}
                  onClick={() => setReceived(maskMoney(String(v)))}
                  className="min-h-11 rounded-full bg-track px-3.5 font-bold aria-pressed:bg-gold-tint aria-pressed:text-gold-ink aria-pressed:ring-2 aria-pressed:ring-gold aria-pressed:ring-inset"
                >
                  {v === totalCents ? 'Exato' : formatMoney(v)}
                </button>
              ))}
            </div>
            <Field
              id="venda-recebido"
              label="Valor recebido (R$)"
              hint="Opcional: para calcular o troco."
            >
              {(props) => (
                <input
                  {...props}
                  inputMode="numeric"
                  placeholder="0,00"
                  autoComplete="off"
                  value={received}
                  onChange={(e) => setReceived(maskMoney(e.target.value))}
                  className={fieldClass}
                />
              )}
            </Field>
            {change !== null && (
              <p
                className="flex items-baseline justify-between rounded-[14px] bg-mint-tint px-3.5 py-3 font-extrabold text-mint-ink"
                aria-live="polite"
              >
                <span>Troco:</span>
                <span className="text-[22px] tabular-nums">
                  {formatMoney(change)}
                </span>
              </p>
            )}
          </>
        )}

        {method === 'CREDIT' && !order && (
          <>
            <MemberSearch
              id="venda-membro"
              label="Membro do fiado"
              congregationId={congregationId}
              member={member}
              onChange={(m) => {
                setError(null);
                setMember(m);
              }}
              useSearch={useCanteenMemberSearch}
            />
            {credit.data && (
              <p className="text-sm" aria-live="polite">
                {credit.data.debtCents === 0
                  ? 'Não deve nada na Cantina.'
                  : `Deve ${formatMoney(credit.data.debtCents)} desde ${brDate(credit.data.oldestOpenDate!)}.`}
                {credit.data.limitCents !== null &&
                  ` Limite: ${formatMoney(credit.data.limitCents)}.`}
              </p>
            )}
          </>
        )}
        {method === 'CREDIT' && order && credit.data && (
          <p className="text-sm" aria-live="polite">
            {credit.data.debtCents === 0
              ? `${order.buyer.name} não deve nada na Cantina.`
              : `${order.buyer.name} deve ${formatMoney(credit.data.debtCents)} desde ${brDate(credit.data.oldestOpenDate!)}.`}
          </p>
        )}

        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={onClose}
          >
            Voltar
          </button>
          <button
            type="submit"
            className={`${saleButtonClass} h-14`}
            disabled={pending}
          >
            <Icon name="check" />
            {order ? 'Confirmar recebimento' : 'Confirmar venda'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
