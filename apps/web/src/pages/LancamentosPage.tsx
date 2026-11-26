import type {
  CurrentUser,
  Entry,
  EntryStatus,
  ListEntriesQuery,
} from '@igreja/contracts';
import { ENTRY_STATUSES } from '@igreja/contracts';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { formatDate } from '../members/form';
import {
  canCancel,
  canReverse,
  KIND_LABELS,
  STATUS_LABELS,
  STATUS_TONES,
  today,
} from '../finance/logic';
import {
  useAccounts,
  useCategories,
  useEntries,
  useFinanceMutations,
  useUserNames,
} from '../finance/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { ActionMenu, FilterSheet } from '../ui/MobileSheets';
import { formatMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

const PAGE_SIZE = 20;

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** UC-12 a UC-14: lançamentos com filtros e paginação, e as ações de cancelar e estornar na própria linha. */
export function LancamentosPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <EntriesScreen user={session.user} />;
}

type Filters = Pick<
  ListEntriesQuery,
  'accountId' | 'categoryId' | 'status' | 'from' | 'to'
>;

function EntriesScreen({ user }: { user: CurrentUser }) {
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const [filters, setFilters] = useState<Filters>({});
  const [offset, setOffset] = useState(0);
  const entries = useEntries({ ...filters, limit: PAGE_SIZE, offset });
  const accounts = useAccounts(true);
  const categories = useCategories(true);
  const names = useUserNames(
    (entries.data?.items ?? []).map((e) => e.requestedBy),
  );
  const [action, setAction] = useState<{
    kind: 'cancel' | 'reverse';
    entry: Entry;
  } | null>(null);

  const accountName = new Map(
    (accounts.data ?? []).map((a) => [a.id, a.name] as const),
  );
  const categoryName = new Map(
    (categories.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const canWrite = hasPermissionAnywhere(user, 'finance:write');

  const setFilter = (key: keyof Filters, value: string) => {
    setOffset(0);
    setFilters((f) => ({ ...f, [key]: value === '' ? undefined : value }));
  };

  const describe = (entry: Entry) => {
    const named =
      entry.description ??
      (entry.categoryId ? categoryName.get(entry.categoryId) : undefined);
    return {
      title: named ?? KIND_LABELS[entry.kind],
      details: [
        // O tipo só vai aos detalhes quando o título não é ele mesmo.
        entry.kind !== 'ORDINARY' && named ? KIND_LABELS[entry.kind] : null,
        entry.categoryId && entry.description
          ? categoryName.get(entry.categoryId)
          : null,
        accountName.get(entry.accountId),
        entry.member?.name ?? (entry.memberLinked ? 'membro vinculado' : null),
        `pedido por ${names.get(entry.requestedBy) ?? '…'}`,
        entry.status === 'REJECTED' && entry.decisionNote
          ? `motivo da recusa: ${entry.decisionNote}`
          : null,
      ]
        .filter(Boolean)
        .join(' · '),
      // Saída aparece com sinal: o valor guardado é sempre positivo, o sentido diz se entra ou sai.
      amount: formatMoney(
        entry.direction === 'OUT' ? -entry.amountCents : entry.amountCents,
      ),
    };
  };

  const actions = (entry: Entry) => (
    <div className="flex flex-wrap justify-end gap-2">
      {canCancel(user, entry) && (
        <button
          type="button"
          className={smallButtonClass}
          onClick={() => setAction({ kind: 'cancel', entry })}
        >
          Cancelar
        </button>
      )}
      {canReverse(user, entry) && (
        <button
          type="button"
          className={smallButtonClass}
          onClick={() => setAction({ kind: 'reverse', entry })}
        >
          Estornar
        </button>
      )}
      {entry.reversedBy !== null && <Badge>Estornado</Badge>}
    </div>
  );

  const page = entries.data;
  const lastShown = page ? Math.min(offset + page.items.length, page.total) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">Lançamentos</h1>
          <p className="mt-1 text-sm text-muted">
            Do mais recente para o mais antigo.
          </p>
        </div>
        {canWrite && (
          <ActionMenu label="Novo lançamento">
            <Link
              to="/financeiro/lancamentos/entrada"
              className={primaryButtonClass}
            >
              Nova entrada
            </Link>
            <Link
              to="/financeiro/lancamentos/saida"
              className={secondaryButtonClass}
            >
              Pedir saída
            </Link>
            <Link
              to="/financeiro/lancamentos/repasse"
              className={secondaryButtonClass}
            >
              Pedir repasse
            </Link>
          </ActionMenu>
        )}
      </div>

      {notice && <Notice>{notice}</Notice>}

      <FilterSheet active={Object.values(filters).filter(Boolean).length}>
        <section aria-label="Filtros" className={cardClass}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Field id="filtro-conta" label="Conta">
              {(props) => (
                <select
                  {...props}
                  value={filters.accountId ?? ''}
                  onChange={(e) => setFilter('accountId', e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Todas</option>
                  {(accounts.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field id="filtro-categoria" label="Categoria">
              {(props) => (
                <select
                  {...props}
                  value={filters.categoryId ?? ''}
                  onChange={(e) => setFilter('categoryId', e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Todas</option>
                  {(categories.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field id="filtro-situacao" label="Situação">
              {(props) => (
                <select
                  {...props}
                  value={filters.status ?? ''}
                  onChange={(e) => setFilter('status', e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Todas</option>
                  {ENTRY_STATUSES.map((s: EntryStatus) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field id="filtro-de" label="De">
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={filters.from ?? ''}
                  onChange={(e) => setFilter('from', e.target.value)}
                  className={fieldClass}
                />
              )}
            </Field>
            <Field id="filtro-ate" label="Até">
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={filters.to ?? ''}
                  onChange={(e) => setFilter('to', e.target.value)}
                  className={fieldClass}
                />
              )}
            </Field>
          </div>
        </section>
      </FilterSheet>

      <section aria-label="Lançamentos" className={`${cardClass} p-0`}>
        {entries.isPending ? (
          <p role="status" className="p-5 text-sm text-muted">
            Carregando…
          </p>
        ) : entries.isError ? (
          <div className="p-5">
            <ErrorAlert>{errorText(entries.error)}</ErrorAlert>
          </div>
        ) : page!.items.length === 0 ? (
          <p className="p-5 text-sm text-soft-ink">
            Nenhum lançamento com esses filtros.
          </p>
        ) : (
          <>
            {/* Computador: tabela. */}
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b border-hairline bg-canvas text-left text-xs font-medium text-muted">
                  <th scope="col" className="px-4 py-2.5">
                    Data
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Lançamento
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Situação
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Valor
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {page!.items.map((entry) => {
                  const d = describe(entry);
                  return (
                    <tr key={entry.id} className="align-top">
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDate(entry.occurredOn)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{d.title}</p>
                        <p className="text-xs text-muted">{d.details}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONES[entry.status]}>
                          {STATUS_LABELS[entry.status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                        {d.amount}
                      </td>
                      <td className="px-4 py-3">{actions(entry)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Celular: cartões. */}
            <ul className="divide-y divide-hairline md:hidden">
              {page!.items.map((entry) => {
                const d = describe(entry);
                return (
                  <li key={entry.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">{d.title}</p>
                        <p className="text-xs text-muted">
                          {formatDate(entry.occurredOn)} · {d.details}
                        </p>
                      </div>
                      <span className="font-semibold whitespace-nowrap">
                        {d.amount}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={STATUS_TONES[entry.status]}>
                        {STATUS_LABELS[entry.status]}
                      </Badge>
                      {actions(entry)}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-4 py-3 text-sm text-muted">
              <span>
                {offset + 1}–{lastShown} de {page!.total}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={smallButtonClass}
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Anteriores
                </button>
                <button
                  type="button"
                  className={smallButtonClass}
                  disabled={lastShown >= page!.total}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Próximos
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {action?.kind === 'cancel' && (
        <CancelDialog entry={action.entry} onClose={() => setAction(null)} />
      )}
      {action?.kind === 'reverse' && (
        <ReverseDialog entry={action.entry} onClose={() => setAction(null)} />
      )}
    </div>
  );
}

function CancelDialog({
  entry,
  onClose,
}: {
  entry: Entry;
  onClose: () => void;
}) {
  const { cancel } = useFinanceMutations();
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Cancelar o pedido?"
      confirmLabel="Cancelar o pedido"
      tone="danger"
      pending={cancel.isPending}
      onClose={onClose}
      onConfirm={() =>
        cancel.mutate(entry.id, {
          onSuccess: onClose,
          onError: (e) => setError(errorText(e)),
        })
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        O pedido de {formatMoney(entry.amountCents)} sai da fila da sede e não
        poderá ser aprovado. Ele continua no histórico como cancelado.
        {entry.kind === 'TRANSFER' &&
          ' As duas pernas do repasse são canceladas juntas.'}
      </p>
    </ConfirmDialog>
  );
}

function ReverseDialog({
  entry,
  onClose,
}: {
  entry: Entry;
  onClose: () => void;
}) {
  const { requestReversal } = useFinanceMutations();
  const [reason, setReason] = useState('');
  const [occurredOn, setOccurredOn] = useState(today());
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    if (reason.trim() === '') return setError('Informe o motivo do estorno.');
    if (occurredOn < entry.occurredOn) {
      return setError('O estorno não pode ser anterior ao lançamento.');
    }
    setError(null);
    requestReversal.mutate(
      { id: entry.id, request: { reason: reason.trim(), occurredOn } },
      { onSuccess: onClose, onError: (e) => setError(errorText(e)) },
    );
  }

  return (
    <ConfirmDialog
      open
      title="Estornar o lançamento?"
      confirmLabel="Pedir o estorno"
      tone="danger"
      pending={requestReversal.isPending}
      onClose={onClose}
      onConfirm={confirm}
    >
      <p>
        Nada é apagado: o estorno é um lançamento novo, de sentido contrário, de{' '}
        {formatMoney(entry.amountCents)}. Ele aguarda a aprovação da sede.
      </p>
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <Field id="estorno-motivo" label="Motivo">
        {(props) => (
          <textarea
            {...props}
            value={reason}
            maxLength={300}
            rows={3}
            onChange={(e) => setReason(e.target.value)}
            className={`${fieldClass} h-auto py-2`}
          />
        )}
      </Field>
      <Field id="estorno-data" label="Data do estorno">
        {(props) => (
          <input
            {...props}
            type="date"
            value={occurredOn}
            min={entry.occurredOn}
            onChange={(e) => setOccurredOn(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
