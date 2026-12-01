import type {
  CashEntryKind,
  ClosingView,
  ReceiptMethod,
  RegisterView,
} from '@igreja/contracts';
import { useState } from 'react';
import { ApiError } from '../auth/http';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney, parseMoney, maskMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import {
  ENTRY_LABELS,
  METHOD_LABELS,
  differenceText,
  parseMoneyOrZero,
} from './logic';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useOpenOrdersCount,
} from './queries';
import { ReasonDialog } from './ReasonDialog';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

/** O caixa fechado: esperado, contado e a diferença em palavras (ADR 0027, item 10). */
export function ClosingCard({ closing }: { closing: ClosingView }) {
  const tone =
    closing.differenceCents === 0
      ? 'done'
      : closing.differenceCents > 0
        ? 'info'
        : 'alert';
  return (
    <section aria-labelledby="caixa-fechado" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="caixa-fechado" className="text-lg font-semibold">
          Caixa fechado às {time(closing.at)}
        </h2>
        <Badge tone={tone}>{differenceText(closing.differenceCents)}</Badge>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted">Esperado na gaveta</dt>
          <dd className="text-lg font-semibold tabular-nums">
            {formatMoney(closing.expectedCents)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Contado</dt>
          <dd className="text-lg font-semibold tabular-nums">
            {formatMoney(closing.countedCents)}
          </dd>
        </div>
      </dl>
      {closing.note && (
        <p className="mt-2 text-sm text-soft-ink">Observação: {closing.note}</p>
      )}
    </section>
  );
}

/**
 * Reforço, sangria e despesa do caixa aberto, com estorno; e o fechamento. Reforço e sangria são de quem vende; despesa
 * e fechar, de quem cuida da Cantina (ADR 0027, item 10).
 */
export function CashMovements({
  register,
  canSell,
  canManage,
  onDone,
}: {
  register: RegisterView;
  canSell: boolean;
  canManage: boolean;
  onDone: (message: string) => void;
}) {
  const { reverseCashEntry } = useCanteenMutations();
  const [recording, setRecording] = useState<CashEntryKind | null>(null);
  const [closing, setClosing] = useState(false);
  const [reversing, setReversing] = useState<string | null>(null);
  const sessionId = register.session!.id;
  const may = (kind: CashEntryKind) =>
    kind === 'EXPENSE' ? canManage : canSell;
  const kinds = (['SUPPLY', 'WITHDRAWAL', 'EXPENSE'] as const).filter(may);

  return (
    <section aria-labelledby="movimentos-caixa" className={cardClass}>
      <h2 id="movimentos-caixa" className="text-lg font-semibold">
        Movimentos do caixa
      </h2>
      {kinds.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {kinds.map((kind) => (
            <button
              key={kind}
              type="button"
              className={secondaryButtonClass}
              onClick={() => setRecording(kind)}
            >
              {ENTRY_LABELS[kind]}
            </button>
          ))}
        </div>
      )}
      {register.entries.length === 0 ? (
        <p className="mt-3 text-sm text-soft-ink">
          Nenhum reforço, sangria ou despesa.
        </p>
      ) : (
        <ul
          aria-label="Movimentos do caixa"
          className="mt-3 divide-y divide-hairline"
        >
          {register.entries.map((e) => (
            <li
              key={e.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            >
              <span>
                <span className="font-medium tabular-nums">
                  {time(e.createdAt)} · {ENTRY_LABELS[e.kind]}
                  {e.kind === 'EXPENSE' &&
                    ` (${METHOD_LABELS[e.method]})`} · {e.reversesId ? '−' : ''}
                  {formatMoney(e.amountCents)}
                </span>
                <span className="block text-soft-ink">{e.description}</span>
              </span>
              {e.reversed ? (
                <Badge>Estornado</Badge>
              ) : (
                e.reversesId === null &&
                may(e.kind) && (
                  <button
                    type="button"
                    className={smallButtonClass}
                    onClick={() => setReversing(e.id)}
                  >
                    Estornar
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <button
          type="button"
          className={`${secondaryButtonClass} mt-4 w-full`}
          onClick={() => setClosing(true)}
        >
          Fechar o caixa
        </button>
      )}

      {recording && (
        <EntryDialog
          sessionId={sessionId}
          kind={recording}
          onClose={() => setRecording(null)}
          onDone={onDone}
        />
      )}
      {reversing && (
        <ReasonDialog
          title="Estornar este movimento?"
          confirmLabel="Estornar"
          pending={reverseCashEntry.isPending}
          onClose={() => setReversing(null)}
          onConfirm={(reason) =>
            reverseCashEntry
              .mutateAsync({ id: reversing, reason })
              .then(() => onDone('Movimento estornado.'))
          }
        >
          <p>
            O movimento fica no histórico, e um estorno de mesmo valor desfaz o
            efeito dele no caixa.
          </p>
        </ReasonDialog>
      )}
      {closing && (
        <CloseDialog
          sessionId={sessionId}
          expectedCents={register.totals.cashInDrawerCents}
          onClose={() => setClosing(false)}
          onDone={onDone}
        />
      )}
    </section>
  );
}

const RECEIPTS: ReceiptMethod[] = ['CASH', 'PIX', 'CARD'];

function EntryDialog({
  sessionId,
  kind,
  onClose,
  onDone,
}: {
  sessionId: string;
  kind: CashEntryKind;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { recordCashEntry } = useCanteenMutations();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ReceiptMethod>('CASH');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const label = ENTRY_LABELS[kind];

  function confirm() {
    const cents = parseMoney(amount);
    if (cents === null) return setError('Informe o valor (ex.: 20,00).');
    if (description.trim().length < 3) {
      return setError(
        kind === 'EXPENSE' ? 'Diga o que foi comprado.' : 'Diga o motivo.',
      );
    }
    recordCashEntry.mutate(
      {
        sessionId,
        kind,
        method: kind === 'EXPENSE' ? method : 'CASH',
        amountCents: cents,
        description: description.trim(),
      },
      {
        onSuccess: () => {
          onDone(`${label} de ${formatMoney(cents)} registrada.`);
          onClose();
        },
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    <ConfirmDialog
      open
      title={label}
      confirmLabel={`Registrar ${label.toLowerCase()}`}
      pending={recordCashEntry.isPending}
      onClose={onClose}
      onConfirm={confirm}
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        {kind === 'SUPPLY'
          ? 'Dinheiro que entra na gaveta (troco).'
          : kind === 'WITHDRAWAL'
            ? 'Dinheiro que sai da gaveta (levado à Tesouraria, por exemplo).'
            : 'Uma compra da Cantina (gelo, gás, descartáveis).'}
      </p>
      <Field id="movimento-caixa-valor" label="Valor (R$)">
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
      {kind === 'EXPENSE' && (
        <fieldset>
          <legend className="text-sm font-medium">Pago com</legend>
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
                  name="forma-despesa"
                  className="size-5"
                  checked={method === m}
                  onChange={() => setMethod(m)}
                />
                {METHOD_LABELS[m]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Field
        id="movimento-caixa-motivo"
        label={kind === 'EXPENSE' ? 'O que foi comprado' : 'Motivo'}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={200}
            autoComplete="off"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}

function CloseDialog({
  sessionId,
  expectedCents,
  onClose,
  onDone,
}: {
  sessionId: string;
  expectedCents: number;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { closeRegister } = useCanteenMutations();
  // Pedidos ainda abertos passam para amanhã (ADR 0033): o fechamento avisa, sem impedir.
  const choice = useCanteenCongregation();
  const openOrders =
    useOpenOrdersCount(choice.selected?.id ?? null).data?.count ?? 0;
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const countedCents = counted.trim() === '' ? null : parseMoneyOrZero(counted);

  function confirm() {
    if (countedCents === null) {
      return setError('Informe quanto dinheiro há na gaveta (ex.: 72,50).');
    }
    closeRegister.mutate(
      { sessionId, request: { countedCents, note: note.trim() } },
      {
        onSuccess: (closing) => {
          onDone(`Caixa fechado. ${differenceText(closing.differenceCents)}.`);
          onClose();
        },
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    <ConfirmDialog
      open
      title="Fechar o caixa"
      confirmLabel="Fechar o caixa"
      tone="danger"
      pending={closeRegister.isPending}
      onClose={onClose}
      onConfirm={confirm}
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        Conte o dinheiro da gaveta. Depois de fechar, este caixa não aceita mais
        venda, cancelamento nem movimento.
      </p>
      <p>
        Esperado na gaveta: <strong>{formatMoney(expectedCents)}</strong>
      </p>
      {openOrders > 0 && (
        <Notice tone="warn">
          {openOrders === 1
            ? '1 pedido continua aberto e passa para amanhã.'
            : `${openOrders} pedidos continuam abertos e passam para amanhã.`}
        </Notice>
      )}
      <Field id="fechamento-contado" label="Dinheiro contado (R$)">
        {(props) => (
          <input
            {...props}
            inputMode="numeric"
            placeholder="0,00"
            autoComplete="off"
            value={counted}
            onChange={(e) => setCounted(maskMoney(e.target.value))}
            className={fieldClass}
          />
        )}
      </Field>
      {countedCents !== null && (
        <Notice tone={countedCents === expectedCents ? 'info' : 'warn'}>
          {differenceText(countedCents - expectedCents)}
        </Notice>
      )}
      <Field
        id="fechamento-observacao"
        label="Observação (opcional)"
        hint="Explique uma sobra ou falta, se houver."
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
