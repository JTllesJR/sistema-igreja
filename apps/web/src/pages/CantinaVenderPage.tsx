import type { CanteenCategoryView, ProductView } from '@igreja/contracts';
import { useLayoutEffect, useRef, useState } from 'react';
import { ApiError } from '../auth/http';
import { hasPermission } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { CanteenHeader } from '../canteen/CanteenHeader';
import {
  cartTotal,
  changeCart,
  filterProducts,
  type Cart,
} from '../canteen/logic';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useCategories,
  useOrders,
  useProducts,
  useRegister,
} from '../canteen/queries';
import { BuyerPicker } from '../canteen/BuyerPicker';
import { PayDialog } from '../canteen/PayDialog';
import { ProductPhoto } from '../canteen/ProductPhoto';
import { today } from '../finance/logic';
import { ErrorAlert } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatMoney } from '../ui/money';
import { Notice } from '../ui/Notice';
import { primaryButtonClass, saleButtonClass } from '../ui/styles';
import { Toast } from '../ui/Toast';

import { Link, useNavigate, useSearchParams } from 'react-router';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/**
 * Vender (ADR 0032 e 0033): só escolher os itens. Busca, abas de categoria, grade com foto; o total e o "Escolher cliente"
 * numa barra logo acima da barra inferior. Escolhido o cliente, nasce o pedido (recebe-se depois, em Pedidos); "Sem nome,
 * receber agora" é a venda rápida. Com `?pedido=<id>`, os itens vão para um pedido aberto. Sem caixa aberto não se vende.
 */
export function CantinaVenderPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const date = today();
  const register = useRegister(congregationId, date);
  const products = useProducts(congregationId);
  const categories = useCategories(congregationId);
  const { createOrder, updateOrder } = useCanteenMutations();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Modo "Adicionar ao Nº 31": vem da tela do pedido.
  const addingTo = params.get('pedido');
  const openOrders = useOrders(addingTo ? congregationId : null, 'open', date);
  const target = (openOrders.data ?? []).find((o) => o.id === addingTo) ?? null;
  const [cart, setCart] = useState<Cart>({});
  const [step, setStep] = useState<'grid' | 'buyer' | 'pay'>('grid');
  const [error, setError] = useState<string | null>(null);
  // A venda ou o pedido concluído vira um aviso que desce do topo.
  const [sold, setSold] = useState<string | null>(null);
  // O último produto tocado, para o "+1" subir só nele (e não ao tirar um).
  const [lastAdded, setLastAdded] = useState<{ id: string; n: number } | null>(
    null,
  );

  const canSell =
    user !== null &&
    congregationId !== null &&
    hasPermission(user, 'canteen:sell', congregationId);
  const forSale = (products.data ?? []).filter((p) => p.active);
  const byId = new Map((products.data ?? []).map((p) => [p.id, p] as const));
  const prices = new Map(forSale.map((p) => [p.id, p.priceCents] as const));
  const total = cartTotal(cart, prices);
  const count = Object.values(cart).reduce((sum, q) => sum + q, 0);
  const open = register.data?.session ?? null;
  const closed = open?.closing ?? null;
  const suffix = congregationId ? `?congregacao=${congregationId}` : '';
  const items = Object.entries(cart).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
  const clear = () => {
    setCart({});
    setLastAdded(null);
    setStep('grid');
  };

  function addToOrder() {
    if (!target) return;
    // Os que já estavam somam a quantidade; os novos entram (com o preço de agora, no servidor).
    const merged = new Map(target.items.map((i) => [i.productId, i.quantity]));
    for (const { productId, quantity } of items) {
      merged.set(productId, (merged.get(productId) ?? 0) + quantity);
    }
    updateOrder.mutate(
      {
        id: target.id,
        request: {
          items: [...merged].map(([productId, quantity]) => ({
            productId,
            quantity,
          })),
        },
      },
      {
        onSuccess: () => {
          clear();
          void navigate(`/cantina/pedidos${suffix}`);
        },
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    // Espaço embaixo para a barra do carrinho não cobrir o fim da grade.
    <div className={`space-y-5 ${count > 0 ? 'pb-24' : ''}`}>
      <CanteenHeader title="Vender" choice={choice} />
      {sold && <Toast key={sold} title={sold} onDone={() => setSold(null)} />}
      {error && <ErrorAlert>{error}</ErrorAlert>}
      {target && (
        <Notice>
          Adicionando itens ao pedido Nº {target.number} de {target.buyer.name}.
        </Notice>
      )}

      {register.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : register.isError ? (
        <ErrorAlert>{errorText(register.error)}</ErrorAlert>
      ) : !open || closed ? (
        <div className="space-y-3">
          <Notice tone="warn">
            {closed
              ? 'O caixa de hoje já foi fechado: não dá mais para vender hoje.'
              : 'Para vender, abra o caixa de hoje primeiro.'}
          </Notice>
          {!closed && (
            <Link
              to={`/cantina/caixa${suffix}`}
              className={`${primaryButtonClass} w-full sm:w-auto`}
            >
              Ir para o Caixa
            </Link>
          )}
        </div>
      ) : !canSell ? (
        <Notice tone="warn">Seu papel não vende na Cantina.</Notice>
      ) : (
        <ProductGrid
          products={forSale}
          categories={categories.data ?? []}
          cart={cart}
          lastAdded={lastAdded}
          onAdd={(id) => {
            setError(null);
            setCart((c) => changeCart(c, id, 1));
            setLastAdded((last) => ({ id, n: (last?.n ?? 0) + 1 }));
          }}
          onRemove={(id) => {
            setCart((c) => changeCart(c, id, -1));
            setLastAdded(null);
          }}
        />
      )}

      {open && !closed && canSell && count > 0 && (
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
          {target ? (
            <button
              type="button"
              className={`${saleButtonClass} min-w-28`}
              disabled={updateOrder.isPending}
              onClick={addToOrder}
            >
              Adicionar ao Nº {target.number}
            </button>
          ) : (
            <button
              type="button"
              className={`${saleButtonClass} min-w-28`}
              onClick={() => setStep('buyer')}
            >
              Escolher cliente
            </button>
          )}
        </section>
      )}

      {step === 'buyer' && open && congregationId && (
        <BuyerPicker
          congregationId={congregationId}
          busy={createOrder.isPending}
          onClose={() => setStep('grid')}
          onQuickSale={() => setStep('pay')}
          onPick={(buyer, name) =>
            createOrder.mutate(
              { sessionId: open.id, buyer, items },
              {
                onSuccess: (order) => {
                  clear();
                  setSold(
                    `Pedido Nº ${order.number} de ${name}: ${formatMoney(order.totalCents)}. Receba em Pedidos.`,
                  );
                },
                onError: (e) => {
                  setStep('grid');
                  setError(errorText(e));
                },
              },
            )
          }
        />
      )}

      {step === 'pay' && open && congregationId && (
        <PayDialog
          sessionId={open.id}
          congregationId={congregationId}
          totalCents={total}
          cart={{
            items: cart,
            products: byId,
            onChange: (id, delta) => setCart((c) => changeCart(c, id, delta)),
          }}
          onClose={() => setStep('grid')}
          onSold={(message) => {
            clear();
            setSold(message);
          }}
        />
      )}
    </div>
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

/**
 * As abas de categoria do Vender (ADR 0033): "Todos" e uma por categoria, roláveis sem rolar a página, com o traço dourado
 * que desliza até a aba tocada (ADR 0032). O traço mede a aba depois de desenhar; com movimento reduzido, só aparece.
 */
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
