import type { ReceiptMethod } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/http';
import { hasPermission } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { CanteenHeader } from '../canteen/CanteenHeader';
import {
  METHOD_LABELS,
  daysBetween,
  debtBadge,
  parseMoneyOrZero,
} from '../canteen/logic';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useDebtors,
  useMemberCredit,
  useRegister,
} from '../canteen/queries';
import { ReasonDialog } from '../canteen/ReasonDialog';
import { today } from '../finance/logic';
import { brDate } from '../sunday-school/logic';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney, parseMoney, maskMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import { tintClass, tintFor } from '../ui/tint';
import { initials } from '../users/logic';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** CAN-09 e CAN-10: quem deve, desde quando, o limite da congregação e o recebimento. Dado sensível: leitura auditada. */
export function CantinaFiadoPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const date = today();
  const debtors = useDebtors(congregationId);
  const register = useRegister(congregationId, date);
  const [selected, setSelected] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const can = (permission: string) =>
    user !== null &&
    congregationId !== null &&
    hasPermission(user, permission, congregationId);

  return (
    <div className="space-y-5">
      <CanteenHeader title="Fiado" choice={choice} />
      {done && <Notice>{done}</Notice>}
      {debtors.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : debtors.isError ? (
        <ErrorAlert>{errorText(debtors.error)}</ErrorAlert>
      ) : (
        debtors.data &&
        congregationId && (
          <>
            <CreditLimit
              congregationId={congregationId}
              limitCents={debtors.data.limitCents}
              canEdit={can('canteen:manage')}
              onSaved={setDone}
            />
            <section aria-labelledby="devedores" className="space-y-3">
              {/* O resumo forte no topo: quantos devem e quanto, de uma vez (ADR 0032). */}
              <div>
                <h2
                  id="devedores"
                  className="text-[26px] font-extrabold tracking-tight"
                >
                  Quem deve ({debtors.data.debtors.length})
                </h2>
                <p className="font-bold text-soft-ink">
                  Total:{' '}
                  {formatMoney(
                    debtors.data.debtors.reduce(
                      (sum, d) => sum + d.debtCents,
                      0,
                    ),
                  )}
                </p>
              </div>
              {debtors.data.debtors.length === 0 ? (
                <p className="text-sm text-soft-ink">
                  Ninguém deve na Cantina.
                </p>
              ) : (
                <ul aria-label="Quem deve" className="grid gap-2">
                  {debtors.data.debtors.map((d, index) => {
                    const days = daysBetween(d.oldestOpenDate, date);
                    const badge = debtBadge(d.debtCents, days);
                    return (
                      <li
                        key={d.memberId}
                        style={{ '--i': index } as React.CSSProperties}
                        className="rounded-[18px] bg-surface p-3 motion-safe:animate-rise"
                      >
                        <button
                          type="button"
                          aria-expanded={selected === d.memberId}
                          onClick={() =>
                            setSelected(
                              selected === d.memberId ? null : d.memberId,
                            )
                          }
                          className="grid min-h-12 w-full grid-cols-[48px_1fr_auto] items-center gap-3 text-left"
                        >
                          <span
                            aria-hidden="true"
                            className={`grid size-12 place-items-center rounded-full text-[17px] font-extrabold ${tintClass(tintFor(d.fullName))}`}
                          >
                            {initials(d.fullName)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-base font-extrabold">
                              {d.fullName}
                            </span>
                            <span className="text-[13px] text-soft-ink">
                              desde {brDate(d.oldestOpenDate)} ({days}{' '}
                              {days === 1 ? 'dia' : 'dias'})
                            </span>
                          </span>
                          <span className="text-[17px] font-extrabold tabular-nums">
                            {formatMoney(d.debtCents)}
                          </span>
                        </button>
                        <div className="mt-2 pl-15">
                          <Badge tone={badge.tone}>{badge.text}</Badge>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            {selected && (
              <Statement
                congregationId={congregationId}
                memberId={selected}
                sessionId={register.data?.session?.id ?? null}
                canSell={can('canteen:sell')}
                onDone={setDone}
              />
            )}
          </>
        )
      )}
    </div>
  );
}

function CreditLimit({
  congregationId,
  limitCents,
  canEdit,
  onSaved,
}: {
  congregationId: string;
  limitCents: number | null;
  canEdit: boolean;
  onSaved: (message: string) => void;
}) {
  const { setCreditLimit } = useCanteenMutations();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = (cents: number | null) =>
    setCreditLimit.mutate(
      { congregationId, limitCents: cents },
      {
        onSuccess: () => {
          setEditing(false);
          onSaved(
            cents === null
              ? 'Limite retirado: vale só a regra do mês.'
              : cents === 0
                ? 'Fiado desligado nesta congregação.'
                : `Limite do fiado: ${formatMoney(cents)}.`,
          );
        },
        onError: (e) => setError(errorText(e)),
      },
    );

  function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseMoneyOrZero(value);
    if (cents === null) return setError('Valor inválido (ex.: 100,00).');
    save(cents);
  }

  const current =
    limitCents === null
      ? 'Sem limite (vale só a regra do mês)'
      : limitCents === 0
        ? 'Fiado desligado'
        : formatMoney(limitCents);

  return (
    <section aria-labelledby="limite-fiado" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="limite-fiado" className="text-sm font-medium text-muted">
            Limite do fiado por membro
          </h2>
          <p className="text-lg font-semibold">{current}</p>
        </div>
        {canEdit && !editing && (
          <button
            type="button"
            className={smallButtonClass}
            onClick={() => {
              setValue('');
              setError(null);
              setEditing(true);
            }}
          >
            Alterar
          </button>
        )}
      </div>
      {editing && (
        <form onSubmit={submit} noValidate className="mt-3 space-y-3">
          {error && <ErrorAlert>{error}</ErrorAlert>}
          <Field
            id="limite-valor"
            label="Novo limite (R$)"
            hint="Zero desliga o fiado nesta congregação."
          >
            {(props) => (
              <input
                {...props}
                inputMode="numeric"
                placeholder="0,00"
                autoComplete="off"
                value={value}
                onChange={(e) => setValue(maskMoney(e.target.value))}
                className={fieldClass}
              />
            )}
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="submit"
              className={primaryButtonClass}
              disabled={setCreditLimit.isPending}
            >
              Salvar limite
            </button>
            {limitCents !== null && (
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => save(null)}
              >
                Tirar o limite
              </button>
            )}
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => setEditing(false)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/** O extrato de um membro: fiados e recebimentos; receber e cancelar recebimento. */
function Statement({
  congregationId,
  memberId,
  sessionId,
  canSell,
  onDone,
}: {
  congregationId: string;
  memberId: string;
  sessionId: string | null;
  canSell: boolean;
  onDone: (message: string) => void;
}) {
  const credit = useMemberCredit(congregationId, memberId);
  const { cancelPayment } = useCanteenMutations();
  const [receiving, setReceiving] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);

  if (credit.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando…
      </p>
    );
  }
  if (credit.isError) return <ErrorAlert>{errorText(credit.error)}</ErrorAlert>;
  const view = credit.data;

  return (
    <section aria-labelledby="extrato-fiado" className={cardClass}>
      <h2 id="extrato-fiado" className="text-lg font-semibold">
        {view.fullName}
      </h2>
      <p className="text-sm">
        Deve <strong>{formatMoney(view.debtCents)}</strong>
        {view.oldestOpenDate && ` desde ${brDate(view.oldestOpenDate)}`}.
      </p>
      {canSell && view.debtCents > 0 && (
        <div className="mt-3">
          {sessionId ? (
            <button
              type="button"
              className={`${primaryButtonClass} w-full sm:w-auto`}
              onClick={() => setReceiving(true)}
            >
              Receber
            </button>
          ) : (
            <Notice tone="warn">
              Para receber, abra o caixa de hoje na tela do Caixa.
            </Notice>
          )}
        </div>
      )}
      <ul
        aria-label="Extrato do fiado"
        className="mt-3 divide-y divide-hairline"
      >
        {[...view.entries].reverse().map((e) => (
          <li
            key={e.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
          >
            <span>
              {brDate(e.date)} ·{' '}
              {e.kind === 'SALE'
                ? 'Compra fiado'
                : `Pagou (${METHOD_LABELS[e.method]})`}{' '}
              ·{' '}
              <span className="tabular-nums">{formatMoney(e.amountCents)}</span>
              {e.cancelled && (
                <span className="block text-xs text-muted">
                  Cancelado: {e.cancelled.reason}
                </span>
              )}
            </span>
            {e.cancelled ? (
              <Badge>Cancelado</Badge>
            ) : (
              canSell &&
              e.kind === 'PAYMENT' && (
                <button
                  type="button"
                  className={smallButtonClass}
                  onClick={() => setCancelling(e.id)}
                >
                  Cancelar
                </button>
              )
            )}
          </li>
        ))}
      </ul>

      {receiving && sessionId && (
        <ReceiveDialog
          sessionId={sessionId}
          memberId={memberId}
          name={view.fullName}
          debtCents={view.debtCents}
          onClose={() => setReceiving(false)}
          onDone={onDone}
        />
      )}
      {cancelling && (
        <ReasonDialog
          title="Cancelar este recebimento?"
          confirmLabel="Cancelar recebimento"
          pending={cancelPayment.isPending}
          onClose={() => setCancelling(null)}
          onConfirm={(reason) =>
            cancelPayment
              .mutateAsync({ id: cancelling, reason })
              .then(() => onDone('Recebimento cancelado; a dívida voltou.'))
          }
        >
          <p>O valor volta a ser dívida do membro.</p>
        </ReasonDialog>
      )}
    </section>
  );
}

const RECEIPTS: ReceiptMethod[] = ['CASH', 'PIX', 'CARD'];

function ReceiveDialog({
  sessionId,
  memberId,
  name,
  debtCents,
  onClose,
  onDone,
}: {
  sessionId: string;
  memberId: string;
  name: string;
  debtCents: number;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { receivePayment } = useCanteenMutations();
  const [amount, setAmount] = useState(maskMoney(String(debtCents)));
  const [method, setMethod] = useState<ReceiptMethod>('PIX');
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    const cents = parseMoney(amount);
    if (cents === null) return setError('Informe o valor (ex.: 7,00).');
    receivePayment.mutate(
      { sessionId, memberId, amountCents: cents, method },
      {
        onSuccess: () => {
          onDone(
            `Recebido ${formatMoney(cents)} de ${name} (${METHOD_LABELS[method]}).`,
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
      title={`Receber de ${name}`}
      confirmLabel="Registrar recebimento"
      pending={receivePayment.isPending}
      onClose={onClose}
      onConfirm={confirm}
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>Deve {formatMoney(debtCents)}. Pode receber uma parte.</p>
      <Field id="recebimento-valor" label="Valor recebido (R$)">
        {(props) => (
          <input
            {...props}
            inputMode="numeric"
            placeholder="0,00"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(maskMoney(e.target.value))}
            className={fieldClass}
          />
        )}
      </Field>
      <fieldset>
        <legend className="text-sm font-medium">Como pagou</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {RECEIPTS.map((m) => (
            <label
              key={m}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 ${
                method === m ? 'border-brand bg-brand/5' : 'border-hairline'
              }`}
            >
              <input
                type="radio"
                name="forma-recebimento"
                className="size-5"
                checked={method === m}
                onChange={() => setMethod(m)}
              />
              {METHOD_LABELS[m]}
            </label>
          ))}
        </div>
      </fieldset>
    </ConfirmDialog>
  );
}
