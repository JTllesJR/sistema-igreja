import type { CurrentUser, Entry } from '@igreja/contracts';
import { useState } from 'react';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { useCongregations } from '../congregations/queries';
import {
  canDecide,
  groupApprovals,
  requestLabel,
  type ApprovalItem,
} from '../finance/logic';
import {
  useAccounts,
  useApprovals,
  useCategories,
  useFinanceMutations,
  useUserNames,
} from '../finance/queries';
import { formatDate } from '../members/form';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney } from '../ui/money';
import { Notice } from '../ui/Notice';
import {
  cardClass,
  dangerOutlineButtonClass,
  fieldClass,
  primaryButtonClass,
} from '../ui/styles';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** UC-13: a fila da sede. Pedidos de todas as congregações; quem aprova na sede decide, nunca quem pediu. */
export function AprovacoesPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <Queue user={session.user} />;
}

function Queue({ user }: { user: CurrentUser }) {
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const headquartersId =
    congregations.data?.find((c) => c.isHeadquarters)?.id ?? null;
  const approvals = useApprovals(true);
  const accounts = useAccounts(true);
  const categories = useCategories(true);
  const items = groupApprovals(approvals.data?.items ?? []);
  const names = useUserNames(
    (approvals.data?.items ?? []).map((e) => e.requestedBy),
  );
  const [action, setAction] = useState<{
    kind: 'approve' | 'reject';
    item: ApprovalItem;
  } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const congregationName = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const accountName = new Map(
    (accounts.data ?? []).map((a) => [a.id, a.name] as const),
  );
  const categoryName = new Map(
    (categories.data ?? []).map((c) => [c.id, c.name] as const),
  );
  // O aprovador da sede nem sempre lê as contas das outras congregações: aí mostra a congregação, não um id.
  const where = (entry: Entry) =>
    [
      accountName.get(entry.accountId),
      congregationName.get(entry.congregationId) ?? 'congregação',
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Aprovações</h1>
        <p className="mt-1 text-sm text-muted">
          Pedidos que aguardam a decisão da sede, do mais recente para o mais
          antigo.
        </p>
      </div>
      {done && <Notice>{done}</Notice>}

      {approvals.isPending ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : approvals.isError ? (
        <ErrorAlert>{errorText(approvals.error)}</ErrorAlert>
      ) : items.length === 0 ? (
        <section className={cardClass}>
          <p className="text-soft-ink">
            Nenhum pedido aguardando. Tudo em dia.
          </p>
        </section>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => {
            const first = item.entries[0]!;
            const allowed = canDecide(user, item, headquartersId);
            return (
              <li key={item.id} className={`${cardClass} space-y-3`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-soft-ink">
                      {requestLabel(first)}
                    </p>
                    <p className="text-sm text-muted">
                      {formatDate(first.occurredOn)}
                    </p>
                  </div>
                  <p className="text-2xl font-semibold whitespace-nowrap">
                    {formatMoney(first.amountCents)}
                  </p>
                </div>

                {item.isTransfer ? (
                  <dl className="divide-y divide-hairline rounded-lg border border-hairline text-sm">
                    {item.entries.map((leg) => (
                      <div key={leg.id} className="flex gap-3 px-3 py-2">
                        <dt className="w-20 flex-none text-muted">
                          {leg.direction === 'OUT' ? 'Sai de' : 'Entra em'}
                        </dt>
                        <dd className="min-w-0 break-words">{where(leg)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted">Conta</dt>
                    <dd className="min-w-0 break-words">{where(first)}</dd>
                    {first.categoryId && (
                      <>
                        <dt className="text-muted">Categoria</dt>
                        <dd>{categoryName.get(first.categoryId) ?? '—'}</dd>
                      </>
                    )}
                  </dl>
                )}

                {first.description && (
                  <p className="text-sm">"{first.description}"</p>
                )}
                <p className="text-xs text-muted">
                  Pedido por {names.get(first.requestedBy) ?? '…'}
                </p>

                {allowed ? (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      className={dangerOutlineButtonClass}
                      onClick={() => setAction({ kind: 'reject', item })}
                    >
                      Recusar
                    </button>
                    <button
                      type="button"
                      className={primaryButtonClass}
                      onClick={() => setAction({ kind: 'approve', item })}
                    >
                      Aprovar
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-soft-ink">
                    Você fez este pedido. Outra pessoa da sede decide.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {action?.kind === 'approve' && (
        <ApproveDialog
          item={action.item}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            setDone('Pedido aprovado. Já conta no saldo.');
          }}
        />
      )}
      {action?.kind === 'reject' && (
        <RejectDialog
          item={action.item}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            setDone('Pedido recusado. Quem pediu verá o motivo.');
          }}
        />
      )}
    </div>
  );
}

function ApproveDialog({
  item,
  onClose,
  onDone,
}: {
  item: ApprovalItem;
  onClose: () => void;
  onDone: () => void;
}) {
  const { approve } = useFinanceMutations();
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Aprovar o pedido?"
      confirmLabel="Aprovar"
      pending={approve.isPending}
      onClose={onClose}
      onConfirm={() =>
        approve.mutate(item.id, {
          onSuccess: onDone,
          onError: (e) => setError(errorText(e)),
        })
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        {formatMoney(item.entries[0]!.amountCents)} passa a contar no saldo.
        {item.isTransfer &&
          ' As duas pernas do repasse são aprovadas juntas.'}{' '}
        Depois de aprovado, só um estorno corrige.
      </p>
    </ConfirmDialog>
  );
}

function RejectDialog({
  item,
  onClose,
  onDone,
}: {
  item: ApprovalItem;
  onClose: () => void;
  onDone: () => void;
}) {
  const { reject } = useFinanceMutations();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Recusar o pedido?"
      confirmLabel="Recusar"
      tone="danger"
      pending={reject.isPending}
      onClose={onClose}
      onConfirm={() =>
        note.trim() === ''
          ? setError('Informe o motivo: quem pediu precisa saber o porquê.')
          : reject.mutate(
              { id: item.id, note: note.trim() },
              { onSuccess: onDone, onError: (e) => setError(errorText(e)) },
            )
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <Field id="recusa-motivo" label="Motivo">
        {(props) => (
          <textarea
            {...props}
            value={note}
            maxLength={300}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            className={`${fieldClass} h-auto py-2`}
          />
        )}
      </Field>
      <p className="text-right text-xs text-muted">{note.length}/300</p>
    </ConfirmDialog>
  );
}
