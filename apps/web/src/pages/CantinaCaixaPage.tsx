import type {
  CanteenCategoryView,
  PaymentMethod,
  ProductView,
  RegisterView,
  SaleView,
} from '@igreja/contracts';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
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
  filterProducts,
  type Cart,
  parseMoneyOrZero,
} from '../canteen/logic';
import {
  useCanteenCongregation,
  useCanteenMemberSearch,
  useCanteenMutations,
  useCategories,
  useMemberCredit,
  useProducts,
  useRegister,
} from '../canteen/queries';
import { ProductPhoto } from '../canteen/ProductPhoto';
import { ReasonDialog } from '../canteen/ReasonDialog';
import { today } from '../finance/logic';
import { MemberSearch, type PickedMember } from '../sunday-school/MemberSearch';
import { brDate } from '../sunday-school/logic';
import { BottomSheet } from '../ui/BottomSheet';
import { ErrorAlert, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatMoney, parseMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  saleButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import { Toast } from '../ui/Toast';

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
 * CAN-05 a CAN-08: o caixa rápido, feito para o celular (ADR 0027, item 6; visual da ADR 0032). Grade de produtos com
 * busca; o total e o "Cobrar" numa barra logo acima da barra inferior, à mão do polegar; cobrar abre uma folha de baixo.
 * A venda grava e o carrinho limpa na hora: as animações só acompanham. O dia é o do celular (ADR 0027, item 9).
 */
export function CantinaCaixaPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const date = today();
  const register = useRegister(congregationId, date);
  const products = useProducts(congregationId);
  const categories = useCategories(congregationId);
  const { cancelSale } = useCanteenMutations();
  const [cart, setCart] = useState<Cart>({});
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState<SaleView | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // A venda concluída vira um aviso que desce do topo; o resto das mensagens continua no topo da tela.
  const [sold, setSold] = useState<string | null>(null);
  // O último produto tocado, para o "+1" subir só nele (e não ao tirar um).
  const [lastAdded, setLastAdded] = useState<{ id: string; n: number } | null>(
    null,
  );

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
    <div className={`space-y-5 ${count > 0 ? 'pb-24' : ''}`}>
      <CanteenHeader title="Caixa" choice={choice} />
      {done && <Notice>{done}</Notice>}
      {sold && <Toast key={sold} title={sold} onDone={() => setSold(null)} />}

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
              categories={categories.data ?? []}
              cart={cart}
              lastAdded={lastAdded}
              onAdd={(id) => {
                setDone(null);
                setCart((c) => changeCart(c, id, 1));
                setLastAdded((last) => ({ id, n: (last?.n ?? 0) + 1 }));
              }}
              onRemove={(id) => {
                setCart((c) => changeCart(c, id, -1));
                setLastAdded(null);
              }}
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
        // Logo acima da barra inferior no celular (76 px + 8 de folga); no computador, no pé da área de conteúdo.
        <section
          aria-label="Carrinho"
          className="fixed inset-x-2 bottom-[calc(84px+env(safe-area-inset-bottom))] z-10 mx-auto flex max-w-3xl items-center gap-3 rounded-[20px] bg-brand py-2 pr-2 pl-4 text-on-brand shadow-[0_10px_24px_-10px_rgb(14_26_51/0.6)] lg:bottom-4 lg:left-[calc(264px+1rem)] lg:right-4 print:hidden"
        >
          <span className="text-sm font-bold">
            {count} {count === 1 ? 'item' : 'itens'}
          </span>
          {/* A `key` muda com o total: o número salta a cada toque. */}
          <span
            key={total}
            className="flex-1 text-center text-[22px] font-extrabold tracking-tight tabular-nums motion-safe:animate-bump"
            aria-live="polite"
          >
            {formatMoney(total)}
          </span>
          <button
            type="button"
            className={`${saleButtonClass} min-w-28`}
            onClick={() => setPaying(true)}
          >
            Cobrar
          </button>
        </section>
      )}

      {paying && open && congregationId && (
        <PayDialog
          sessionId={open.id}
          congregationId={congregationId}
          cart={cart}
          products={byId}
          totalCents={total}
          onChange={(id, delta) => setCart((c) => changeCart(c, id, delta))}
          onClose={() => setPaying(false)}
          onSold={(message) => {
            setCart({});
            setLastAdded(null);
            setSold(message);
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
  categories,
  cart,
  lastAdded,
  onAdd,
  onRemove,
}: {
  products: ProductView[];
  categories: CanteenCategoryView[];
  cart: Cart;
  lastAdded: { id: string; n: number } | null;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<string | null>(null);
  // Só as abas que têm algo à venda: uma aba vazia no balcão só faz a pessoa tocar à toa.
  const tabs = categories.filter((c) =>
    products.some((p) => p.categoryId === c.id),
  );
  const current = tabs.some((c) => c.id === tab) ? tab : null;
  if (products.length === 0) {
    return (
      <Notice tone="warn">Nenhum produto à venda. Cadastre no Cardápio.</Notice>
    );
  }
  const shown = filterProducts(products, query, current);
  return (
    <section aria-label="Produtos" className="space-y-3">
      <label className="flex min-h-12 items-center gap-2 rounded-full bg-track px-4 text-soft-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-gold-ink">
        <Icon name="search" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar produto"
          aria-label="Buscar produto"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
        />
      </label>
      {tabs.length > 0 && (
        <CategoryTabs
          tabs={[{ id: null, name: 'Todos' }, ...tabs]}
          current={current}
          onChange={setTab}
        />
      )}
      {shown.length === 0 ? (
        <p className="py-6 text-center text-soft-ink">
          {query.trim()
            ? `Nenhum produto com “${query.trim()}”.`
            : 'Nenhum produto nesta categoria.'}
        </p>
      ) : (
        <ul
          aria-label="Produtos à venda"
          className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2 sm:grid-cols-[repeat(auto-fill,minmax(120px,1fr))]"
        >
          {shown.map((p) => {
            const quantity = cart[p.id] ?? 0;
            const flying = lastAdded?.id === p.id ? lastAdded.n : null;
            return (
              <li key={p.id} className="relative">
                <button
                  type="button"
                  onClick={() => onAdd(p.id)}
                  // O nome primeiro: é por ele que se procura o produto (e o "Tirar um..." do lado não confunde).
                  aria-label={`${p.name}, ${formatMoney(p.priceCents)}${quantity > 0 ? `, ${quantity} no carrinho` : ''}`}
                  className="grid w-full gap-1 rounded-[18px] bg-surface p-1.5 text-left shadow-[0_1px_2px_rgb(15_23_42/0.06)] transition-transform active:scale-[0.96]"
                >
                  {/* A `key` muda a cada toque: o quadrado afunda e volta de novo. Sem foto, as iniciais na cor do nome. */}
                  <span key={quantity} className="motion-safe:animate-pop">
                    <ProductPhoto
                      product={p}
                      className="aspect-square w-full max-w-full rounded-[13px] text-2xl"
                    />
                  </span>
                  <span className="px-1 pt-0.5 text-base font-extrabold tabular-nums">
                    {formatMoney(p.priceCents)}
                  </span>
                  <span className="line-clamp-2 min-h-[2.5em] px-1 pb-1 text-[13px] leading-tight font-semibold text-soft-ink">
                    {p.name}
                  </span>
                  {quantity > 0 && (
                    <span className="absolute top-0 right-0 grid h-7.5 min-w-7.5 place-items-center rounded-full bg-brand px-2 font-extrabold text-gold ring-3 ring-canvas motion-safe:animate-badge">
                      {quantity}
                    </span>
                  )}
                </button>
                {flying !== null && (
                  <span
                    key={flying}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/4 left-1/2 -ml-5 rounded-full bg-gold-tint px-2.5 py-0.5 font-extrabold text-gold-ink opacity-0 motion-safe:animate-fly motion-reduce:hidden"
                  >
                    +1
                  </span>
                )}
                {quantity > 0 && (
                  <button
                    type="button"
                    onClick={() => onRemove(p.id)}
                    aria-label={`Tirar um ${p.name}`}
                    className="absolute top-0 left-0 grid size-11 place-items-center"
                  >
                    <span className="grid size-7.5 place-items-center rounded-full bg-surface text-ink shadow-[0_1px_4px_rgb(15_23_42/0.25)]">
                      <Icon name="minus" />
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Os itens dentro da folha de cobrar: dá para corrigir a quantidade antes de confirmar. */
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

/** Cobrar: os itens, a forma de pagamento; no dinheiro, o troco; no fiado, o membro e quanto ele já deve. */
function PayDialog({
  sessionId,
  congregationId,
  cart,
  products,
  totalCents,
  onChange,
  onClose,
  onSold,
}: {
  sessionId: string;
  congregationId: string;
  cart: Cart;
  products: ReadonlyMap<string, ProductView>;
  totalCents: number;
  onChange: (id: string, delta: number) => void;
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
  // As notas que mais aparecem na gaveta, só as que cobrem o total: um toque e o troco aparece.
  const quick = [
    totalCents,
    ...[1000, 2000, 5000, 10000].filter((v) => v > totalCents).slice(0, 3),
  ];

  function confirm(event: FormEvent) {
    event.preventDefault();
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
    <BottomSheet title={`Cobrar ${formatMoney(totalCents)}`} onClose={onClose}>
      <form onSubmit={confirm} className="grid gap-4">
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <CartList cart={cart} products={products} onChange={onChange} />
        <fieldset>
          <legend className="text-sm font-bold">Forma de pagamento</legend>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {METHODS.map((m) => (
              <label
                key={m}
                className={`relative flex min-h-13 cursor-pointer items-center justify-center rounded-[14px] px-1 text-sm font-bold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold-ink ${
                  method === m ? 'bg-brand text-gold' : 'bg-track text-ink'
                }`}
              >
                <input
                  type="radio"
                  name="forma-pagamento"
                  className="absolute inset-0 cursor-pointer appearance-none opacity-0"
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
                  onClick={() =>
                    setReceived((v / 100).toFixed(2).replace('.', ','))
                  }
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
                  inputMode="decimal"
                  autoComplete="off"
                  value={received}
                  onChange={(e) => setReceived(e.target.value)}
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
            disabled={sell.isPending}
          >
            <Icon name="check" />
            Confirmar venda
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

/**
 * As abas de categoria do Vender (ADR 0033): "Todos" e uma por categoria, roláveis sem rolar a página, com o traço dourado
 * que desliza até a aba tocada (ADR 0032). O traço mede a aba depois de desenhar; com movimento reduzido, só aparece.
 */
function CategoryTabs({
  tabs,
  current,
  onChange,
}: {
  tabs: { id: string | null; name: string }[];
  current: string | null;
  onChange: (id: string | null) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [ink, setInk] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const active = list.current?.querySelector<HTMLElement>(
      '[aria-selected="true"]',
    );
    // oxlint-disable-next-line react/set-state-in-effect -- a posição do traço vem do tamanho da aba já desenhada.
    if (active)
      setInk({ left: active.offsetLeft + 12, width: active.offsetWidth - 24 });
  }, [current, tabs.length]);

  return (
    <div
      ref={list}
      role="tablist"
      aria-label="Categorias"
      className="relative -mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none]"
    >
      {tabs.map((t) => (
        <button
          key={t.id ?? 'todos'}
          type="button"
          role="tab"
          aria-selected={t.id === current}
          onClick={() => onChange(t.id)}
          className="min-h-11 flex-none px-3 font-bold whitespace-nowrap text-muted transition-colors aria-selected:text-ink"
        >
          {t.name}
        </button>
      ))}
      {ink && (
        <span
          aria-hidden="true"
          className="absolute bottom-1 h-[3px] rounded-full bg-gold transition-[left,width] duration-250 ease-[var(--ease-out-soft)]"
          style={{ left: ink.left, width: ink.width }}
        />
      )}
    </div>
  );
}
