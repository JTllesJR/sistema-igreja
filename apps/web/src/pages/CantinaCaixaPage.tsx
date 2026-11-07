import type {
  PaymentMethod,
  ProductView,
  RegisterView,
  SaleView,
} from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/http';
import { hasPermission } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { CanteenHeader } from '../canteen/CanteenHeader';
import { CashMovements, ClosingCard } from '../canteen/CashPanel';
import {
  METHOD_LABELS,
  cartTotal,
  changeCart,
  changeFor,
  type Cart,
  parseMoneyOrZero,
} from '../canteen/logic';
import {
  useCanteenCongregation,
  useCanteenMemberSearch,
  useCanteenMutations,
  useMemberCredit,
  useProducts,
  useRegister,
} from '../canteen/queries';
import { ReasonDialog } from '../canteen/ReasonDialog';
import { today } from '../finance/logic';
import { MemberSearch, type PickedMember } from '../sunday-school/MemberSearch';
import { brDate } from '../sunday-school/logic';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney, parseMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * CAN-05 a CAN-08: o caixa rápido, feito para o celular (ADR 0027, item 6). Produtos como botões grandes; o total e o
 * "Cobrar" numa barra fixa no rodapé, à mão do polegar. O dia é o do celular (ADR 0027, item 9).
 */
export function CantinaCaixaPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const date = today();
  const register = useRegister(congregationId, date);
  const products = useProducts(congregationId);
  const { cancelSale } = useCanteenMutations();
  const [cart, setCart] = useState<Cart>({});
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState<SaleView | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const can = (permission: string) =>
    user !== null &&
    congregationId !== null &&
    hasPermission(user, permission, congregationId);
  const forSale = (products.data ?? []).filter((p) => p.active);
  const byId = new Map((products.data ?? []).map((p) => [p.id, p] as const));
  const prices = new Map(forSale.map((p) => [p.id, p.priceCents] as const));
  const total = cartTotal(cart, prices);
  const count = Object.values(cart).reduce((sum, q) => sum + q, 0);
  const open = register.data?.session ?? null;
  // Fechado, o caixa só mostra o resumo e o fechamento (ADR 0027, item 10).
  const closed = open?.closing ?? null;
  const selling = open !== null && closed === null && can('canteen:sell');

  return (
    // Espaço embaixo para a barra fixa não cobrir o fim da lista.
    <div className={`space-y-5 ${count > 0 ? 'pb-28' : ''}`}>
      <CanteenHeader title="Caixa" choice={choice} />
      {done && <Notice>{done}</Notice>}

      {register.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : register.isError ? (
        <ErrorAlert>{errorText(register.error)}</ErrorAlert>
      ) : !open ? (
        can('canteen:manage') && congregationId ? (
          <OpenRegister
            congregationId={congregationId}
            date={date}
            onOpened={() => setDone('Caixa aberto. Boas vendas!')}
          />
        ) : (
          <Notice tone="warn">
            O caixa de hoje ainda não foi aberto. Peça a quem cuida da Cantina.
          </Notice>
        )
      ) : (
        <>
          {selling && (
            <ProductGrid
              products={forSale}
              cart={cart}
              onAdd={(id) => {
                setDone(null);
                setCart((c) => changeCart(c, id, 1));
              }}
            />
          )}
          {count > 0 && (
            <CartList
              cart={cart}
              products={byId}
              onChange={(id, delta) => setCart((c) => changeCart(c, id, delta))}
            />
          )}
          {closed && <ClosingCard closing={closed} />}
          <Summary register={register.data!} />
          {!closed && (
            <CashMovements
              register={register.data!}
              canSell={can('canteen:sell')}
              canManage={can('canteen:manage')}
              onDone={setDone}
            />
          )}
          <SalesList
            sales={register.data!.sales}
            products={byId}
            canCancel={closed === null && can('canteen:sell')}
            onCancel={setCancelling}
          />
        </>
      )}

      {selling && count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-hairline bg-surface px-4 py-3 shadow-[0_-2px_8px_rgba(0,0,0,0.06)] lg:left-[264px] print:hidden">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted">
                {count} {count === 1 ? 'item' : 'itens'}
              </p>
              <p
                className="text-xl font-semibold tabular-nums"
                aria-live="polite"
              >
                {formatMoney(total)}
              </p>
            </div>
            <button
              type="button"
              className={`${primaryButtonClass} min-w-32`}
              onClick={() => setPaying(true)}
            >
              Cobrar
            </button>
          </div>
        </div>
      )}

      {paying && open && congregationId && (
        <PayDialog
          sessionId={open.id}
          congregationId={congregationId}
          cart={cart}
          totalCents={total}
          onClose={() => setPaying(false)}
          onSold={(message) => {
            setCart({});
            setDone(message);
          }}
        />
      )}
      {cancelling && (
        <ReasonDialog
          title={`Cancelar a venda de ${formatMoney(cancelling.totalCents)}?`}
          confirmLabel="Cancelar venda"
          pending={cancelSale.isPending}
          onClose={() => setCancelling(null)}
          onConfirm={(reason) =>
            cancelSale
              .mutateAsync({ id: cancelling.id, reason })
              .then(() => setDone('Venda cancelada.'))
          }
        >
          <p>
            A venda continua no histórico, marcada como cancelada, e sai das
            contas do caixa.
          </p>
        </ReasonDialog>
      )}
    </div>
  );
}

function OpenRegister({
  congregationId,
  date,
  onOpened,
}: {
  congregationId: string;
  date: string;
  onOpened: () => void;
}) {
  const { openRegister } = useCanteenMutations();
  const [opening, setOpening] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseMoneyOrZero(opening);
    if (cents === null) return setError('Valor inválido (ex.: 50,00).');
    openRegister.mutate(
      { congregationId, date, openingCents: cents },
      { onSuccess: onOpened, onError: (e) => setError(errorText(e)) },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="abrir-caixa"
      className={`${cardClass} space-y-4`}
    >
      <div>
        <h2 id="abrir-caixa" className="text-lg font-semibold">
          Abrir o caixa de hoje
        </h2>
        <p className="text-sm text-muted">{brDate(date)}</p>
      </div>
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <Field
        id="caixa-troco"
        label="Troco na gaveta (R$)"
        hint="O dinheiro que já está no caixa. Pode ser zero."
      >
        {(props) => (
          <input
            {...props}
            inputMode="decimal"
            autoComplete="off"
            value={opening}
            onChange={(e) => setOpening(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      <button
        type="submit"
        className={`${primaryButtonClass} w-full sm:w-auto`}
        disabled={openRegister.isPending}
      >
        Abrir o caixa
      </button>
    </form>
  );
}

function ProductGrid({
  products,
  cart,
  onAdd,
}: {
  products: ProductView[];
  cart: Cart;
  onAdd: (id: string) => void;
}) {
  if (products.length === 0) {
    return (
      <Notice tone="warn">Nenhum produto à venda. Cadastre no Cardápio.</Notice>
    );
  }
  return (
    <section aria-labelledby="produtos-titulo" className="space-y-2">
      <h2 id="produtos-titulo" className="text-sm font-medium text-soft-ink">
        Toque para pôr no carrinho
      </h2>
      <ul
        aria-label="Produtos à venda"
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
      >
        {products.map((p) => {
          const quantity = cart[p.id] ?? 0;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onAdd(p.id)}
                className={`relative flex min-h-20 w-full flex-col items-start justify-center rounded-xl border p-3 text-left active:scale-[0.98] ${
                  quantity > 0
                    ? 'border-brand bg-brand/5'
                    : 'border-hairline bg-surface'
                }`}
              >
                <span className="font-medium">{p.name}</span>
                <span className="text-sm tabular-nums text-soft-ink">
                  {formatMoney(p.priceCents)}
                </span>
                {quantity > 0 && (
                  <span className="absolute top-2 right-2 rounded-full bg-brand px-2 text-xs font-semibold text-white">
                    {quantity}
                    <span className="sr-only"> no carrinho</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CartList({
  cart,
  products,
  onChange,
}: {
  cart: Cart;
  products: ReadonlyMap<string, ProductView>;
  onChange: (id: string, delta: number) => void;
}) {
  return (
    <section aria-labelledby="carrinho-titulo" className={cardClass}>
      <h2 id="carrinho-titulo" className="text-lg font-semibold">
        Carrinho
      </h2>
      <ul aria-label="Carrinho" className="mt-2 divide-y divide-hairline">
        {Object.entries(cart).map(([id, quantity]) => {
          const product = products.get(id);
          return (
            <li
              key={id}
              className="flex items-center justify-between gap-2 py-2"
            >
              <span className="min-w-0">
                {quantity}× {product?.name}
              </span>
              <span className="flex items-center gap-2">
                <span className="tabular-nums">
                  {formatMoney(quantity * (product?.priceCents ?? 0))}
                </span>
                <button
                  type="button"
                  className={`${smallButtonClass} w-11`}
                  aria-label={`Tirar um ${product?.name ?? ''}`}
                  onClick={() => onChange(id, -1)}
                >
                  −
                </button>
                <button
                  type="button"
                  className={`${smallButtonClass} w-11`}
                  aria-label={`Mais um ${product?.name ?? ''}`}
                  onClick={() => onChange(id, 1)}
                >
                  +
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Summary({ register }: { register: RegisterView }) {
  const { totals } = register;
  const rows: [string, number][] = [
    ['Dinheiro na gaveta', totals.cashInDrawerCents],
    ['PIX', (totals.salesCents.PIX ?? 0) + (totals.receivedCents.PIX ?? 0)],
    [
      'Cartão',
      (totals.salesCents.CARD ?? 0) + (totals.receivedCents.CARD ?? 0),
    ],
    ['Vendido fiado', totals.salesCents.CREDIT ?? 0],
  ];
  return (
    <section aria-labelledby="resumo-caixa" className={cardClass}>
      <h2 id="resumo-caixa" className="text-lg font-semibold">
        Resumo do caixa
      </h2>
      <p className="text-xs text-muted">
        Troco inicial de {formatMoney(register.session?.openingCents ?? 0)};
        recebimentos de fiado, reforços, sangrias e despesas em dinheiro já
        contados na gaveta.
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        {rows.map(([label, cents]) => (
          <div key={label} className="rounded-lg bg-canvas p-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {formatMoney(cents)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function SalesList({
  sales,
  products,
  canCancel,
  onCancel,
}: {
  sales: SaleView[];
  products: ReadonlyMap<string, ProductView>;
  canCancel: boolean;
  onCancel: (sale: SaleView) => void;
}) {
  return (
    <section aria-labelledby="vendas-titulo" className={cardClass}>
      <h2 id="vendas-titulo" className="text-lg font-semibold">
        Vendas de hoje
      </h2>
      {sales.length === 0 ? (
        <p className="mt-2 text-sm text-soft-ink">Nenhuma venda ainda.</p>
      ) : (
        <ul
          aria-label="Vendas de hoje"
          className="mt-2 divide-y divide-hairline"
        >
          {[...sales].reverse().map((s) => (
            <li key={s.id} className="space-y-1 py-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium tabular-nums">
                  {time(s.soldAt)} · {METHOD_LABELS[s.method]} ·{' '}
                  {formatMoney(s.totalCents)}
                </span>
                {s.cancelled ? (
                  <Badge>Cancelada</Badge>
                ) : (
                  canCancel && (
                    <button
                      type="button"
                      className={smallButtonClass}
                      onClick={() => onCancel(s)}
                    >
                      Cancelar
                    </button>
                  )
                )}
              </div>
              <p className="text-soft-ink">
                {s.items
                  .map(
                    (i) =>
                      `${i.quantity}× ${products.get(i.productId)?.name ?? 'produto'}`,
                  )
                  .join(', ')}
                {s.memberName && ` · ${s.memberName}`}
              </p>
              {s.cancelled && (
                <p className="text-xs text-muted">
                  Motivo: {s.cancelled.reason}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const METHODS: PaymentMethod[] = ['CASH', 'PIX', 'CARD', 'CREDIT'];

/** Cobrar: a forma de pagamento; no dinheiro, o troco; no fiado, o membro e quanto ele já deve. */
function PayDialog({
  sessionId,
  congregationId,
  cart,
  totalCents,
  onClose,
  onSold,
}: {
  sessionId: string;
  congregationId: string;
  cart: Cart;
  totalCents: number;
  onClose: () => void;
  onSold: (message: string) => void;
}) {
  const { sell } = useCanteenMutations();
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [received, setReceived] = useState('');
  const [member, setMember] = useState<PickedMember | null>(null);
  const [error, setError] = useState<string | null>(null);
  const credit = useMemberCredit(
    method === 'CREDIT' ? congregationId : null,
    member?.id ?? null,
  );
  const receivedCents = parseMoney(received);
  const change =
    receivedCents === null ? null : changeFor(receivedCents, totalCents);

  function confirm() {
    if (method === 'CREDIT' && !member) {
      return setError('Escolha o membro do fiado.');
    }
    if (method === 'CASH' && received.trim() !== '' && change === null) {
      return setError('O valor recebido não cobre o total.');
    }
    sell.mutate(
      {
        sessionId,
        items: Object.entries(cart).map(([productId, quantity]) => ({
          productId,
          quantity,
        })),
        method,
        memberId: method === 'CREDIT' ? member!.id : null,
      },
      {
        onSuccess: (sale) => {
          onSold(
            `Venda de ${formatMoney(sale.totalCents)} registrada (${METHOD_LABELS[method]})${
              method === 'CASH' && change
                ? `. Troco: ${formatMoney(change)}`
                : ''
            }.`,
          );
          onClose();
        },
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    <ConfirmDialog
      open
      title={`Cobrar ${formatMoney(totalCents)}`}
      confirmLabel="Confirmar venda"
      pending={sell.isPending}
      onClose={onClose}
      onConfirm={confirm}
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <fieldset>
        <legend className="text-sm font-medium">Forma de pagamento</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {METHODS.map((m) => (
            <label
              key={m}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 ${
                method === m ? 'border-brand bg-brand/5' : 'border-hairline'
              }`}
            >
              <input
                type="radio"
                name="forma-pagamento"
                className="size-5"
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
      </fieldset>

      {method === 'CASH' && (
        <>
          <Field
            id="venda-recebido"
            label="Valor recebido (R$)"
            hint="Opcional: para calcular o troco."
          >
            {(props) => (
              <input
                {...props}
                inputMode="decimal"
                autoComplete="off"
                value={received}
                onChange={(e) => setReceived(e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          {change !== null && (
            <p className="text-base font-semibold" aria-live="polite">
              Troco: {formatMoney(change)}
            </p>
          )}
        </>
      )}

      {method === 'CREDIT' && (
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
    </ConfirmDialog>
  );
}
