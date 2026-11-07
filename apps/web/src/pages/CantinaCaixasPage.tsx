import { useState } from 'react';
import { ApiError } from '../auth/http';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { CanteenHeader } from '../canteen/CanteenHeader';
import { ENTRY_LABELS, differenceText, monthToDate } from '../canteen/logic';
import { useCanteenCongregation, useRegisters } from '../canteen/queries';
import { today } from '../finance/logic';
import { brDate } from '../sunday-school/logic';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney } from '../ui/money';
import { Badge } from '../ui/Notice';
import { cardClass, fieldClass } from '../ui/styles';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível carregar os caixas.';

/**
 * O histórico dos caixas (ADR 0027, item 10): totais por forma, movimentos e o fechamento de cada dia. É também a
 * consulta do Tesoureiro (`canteen:cash-read`): sem nomes de membros nem quem deve.
 */
export function CantinaCaixasPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  // O Tesoureiro não lê a Cantina: a lista de congregações vem da consulta do caixa.
  const choice = useCanteenCongregation('cash');
  const congregationId = choice.selected?.id ?? null;
  const [period, setPeriod] = useState(() => monthToDate(today()));
  const history = useRegisters(
    congregationId ? { congregationId, ...period } : null,
  );
  const readsCanteen =
    user !== null && hasPermissionAnywhere(user, 'canteen:read');

  return (
    <div className="space-y-5">
      <CanteenHeader
        title="Caixas da Cantina"
        choice={choice}
        back={readsCanteen}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field id="caixas-de" label="De">
          {(props) => (
            <input
              {...props}
              type="date"
              value={period.from}
              max={period.to}
              onChange={(e) =>
                e.target.value &&
                setPeriod((p) => ({ ...p, from: e.target.value }))
              }
              className={fieldClass}
            />
          )}
        </Field>
        <Field id="caixas-ate" label="Até">
          {(props) => (
            <input
              {...props}
              type="date"
              value={period.to}
              min={period.from}
              onChange={(e) =>
                e.target.value &&
                setPeriod((p) => ({ ...p, to: e.target.value }))
              }
              className={fieldClass}
            />
          )}
        </Field>
      </div>

      {history.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : history.isError ? (
        <ErrorAlert>{errorText(history.error)}</ErrorAlert>
      ) : (history.data ?? []).length === 0 ? (
        <p className="text-sm text-soft-ink">Nenhum caixa no período.</p>
      ) : (
        <ul aria-label="Caixas do período" className="space-y-3">
          {(history.data ?? []).map((r) => {
            const sold =
              (r.totals.salesCents.CASH ?? 0) +
              (r.totals.salesCents.PIX ?? 0) +
              (r.totals.salesCents.CARD ?? 0) +
              (r.totals.salesCents.CREDIT ?? 0);
            return (
              <li key={r.id} className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold">{brDate(r.date)}</h2>
                  {r.closing ? (
                    <Badge
                      tone={
                        r.closing.differenceCents === 0
                          ? 'done'
                          : r.closing.differenceCents > 0
                            ? 'info'
                            : 'alert'
                      }
                    >
                      {differenceText(r.closing.differenceCents)}
                    </Badge>
                  ) : (
                    <Badge tone="wait">Aberto</Badge>
                  )}
                </div>
                <p className="text-sm text-muted">
                  Vendido {formatMoney(sold)} · troco inicial{' '}
                  {formatMoney(r.openingCents)}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  {(
                    [
                      ['Dinheiro', r.totals.salesCents.CASH],
                      ['PIX', r.totals.salesCents.PIX],
                      ['Cartão', r.totals.salesCents.CARD],
                      ['Fiado', r.totals.salesCents.CREDIT],
                    ] as const
                  ).map(([label, cents]) => (
                    <div key={label} className="rounded-lg bg-canvas p-2">
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="font-semibold tabular-nums">
                        {formatMoney(cents ?? 0)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-xs text-soft-ink">
                  {(['SUPPLY', 'WITHDRAWAL', 'EXPENSE'] as const)
                    .map(
                      (k) =>
                        `${ENTRY_LABELS[k]}: ${formatMoney(r.totals.entriesCents[k] ?? 0)}`,
                    )
                    .join(' · ')}
                  {' · '}Fiado recebido:{' '}
                  {formatMoney(
                    (r.totals.receivedCents.CASH ?? 0) +
                      (r.totals.receivedCents.PIX ?? 0) +
                      (r.totals.receivedCents.CARD ?? 0),
                  )}
                </p>
                {r.closing && (
                  <p className="mt-2 text-sm">
                    Gaveta: esperado {formatMoney(r.closing.expectedCents)},
                    contado {formatMoney(r.closing.countedCents)}
                    {r.closing.note && ` · ${r.closing.note}`}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
