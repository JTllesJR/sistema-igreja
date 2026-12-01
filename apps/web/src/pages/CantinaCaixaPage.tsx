import type { ProductView, RegisterView, SaleView } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/http';
import { hasPermission } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { CanteenHeader } from '../canteen/CanteenHeader';
import { CashMovements, ClosingCard } from '../canteen/CashPanel';
import { METHOD_LABELS, parseMoneyOrZero } from '../canteen/logic';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useProducts,
  useRegister,
} from '../canteen/queries';
import { ReasonDialog } from '../canteen/ReasonDialog';
import { today } from '../finance/logic';
import { brDate } from '../sunday-school/logic';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney, maskMoney } from '../ui/money';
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
 * CAN-05 a CAN-08: o caixa do dia (ADR 0027): abrir com o troco, o resumo, os movimentos, as vendas do dia e o fechamento.
 * Vender fica numa tela própria (`/cantina/vender`, ADR 0033): aqui não aparece produto nenhum.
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
  const [cancelling, setCancelling] = useState<SaleView | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const can = (permission: string) =>
    user !== null &&
    congregationId !== null &&
    hasPermission(user, permission, congregationId);
  const byId = new Map((products.data ?? []).map((p) => [p.id, p] as const));
  const open = register.data?.session ?? null;
  // Fechado, o caixa só mostra o resumo e o fechamento (ADR 0027, item 10).
  const closed = open?.closing ?? null;

  return (
    <div className="space-y-5">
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
            inputMode="numeric"
            placeholder="0,00"
            autoComplete="off"
            value={opening}
            onChange={(e) => setOpening(maskMoney(e.target.value))}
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
