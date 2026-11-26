import type { CurrentUser, DashboardQuery } from '@igreja/contracts';
import { useState } from 'react';
import { FilterSheet } from '../ui/MobileSheets';
import { Link } from 'react-router';
import { hasPermission, hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { useCongregations } from '../congregations/queries';
import { useAccounts, useCategories, useDashboard } from '../finance/queries';
import { formatDate } from '../members/form';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney } from '../ui/money';
import { Notice } from '../ui/Notice';
import { cardClass, fieldClass } from '../ui/styles';

/**
 * UC-15 e a parte financeira do UC-16: o painel do período. Quem vê a igreja toda recebe o consolidado; quem vê uma
 * congregação, só ela (a API aplica o escopo). Repasses ficam à parte: não são receita nem despesa.
 */
export function ResumoFinanceiroPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <Summary user={session.user} />;
}

function Summary({ user }: { user: CurrentUser }) {
  const [query, setQuery] = useState<DashboardQuery>({});
  const dashboard = useDashboard(query);
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const accounts = useAccounts(true);
  const categories = useCategories(true);
  const headquartersId =
    congregations.data?.find((c) => c.isHeadquarters)?.id ?? null;
  const canApprove =
    headquartersId !== null &&
    hasPermission(user, 'finance:approve', headquartersId);

  // O filtro só oferece congregações cujo financeiro a pessoa lê (a API recusaria as outras com 403).
  const readable = (congregations.data ?? []).filter((c) =>
    hasPermission(user, 'finance:read', c.id),
  );
  const congregationName = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const accountName = new Map(
    (accounts.data ?? []).map((a) => [a.id, a.name] as const),
  );
  const categoryName = new Map(
    (categories.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const set = (key: keyof DashboardQuery, value: string) =>
    setQuery((q) => ({ ...q, [key]: value === '' ? undefined : value }));

  const data = dashboard.data;
  const maxCategory = Math.max(
    1,
    ...(data?.byCategory ?? []).map((c) => Math.abs(c.totalCents)),
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Resumo financeiro</h1>
        <p className="mt-1 text-sm text-muted">
          Só o que já foi confirmado. Pedidos que aguardam a sede não contam.
        </p>
      </div>

      <FilterSheet active={Object.values(query).filter(Boolean).length}>
        <section aria-label="Período" className={cardClass}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="resumo-de" label="De" hint="Padrão: início do mês">
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={query.from ?? ''}
                  onChange={(e) => set('from', e.target.value)}
                  className={fieldClass}
                />
              )}
            </Field>
            <Field id="resumo-ate" label="Até" hint="Padrão: hoje">
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={query.to ?? ''}
                  onChange={(e) => set('to', e.target.value)}
                  className={fieldClass}
                />
              )}
            </Field>
            {readable.length > 1 && (
              <Field id="resumo-congregacao" label="Congregação">
                {(props) => (
                  <select
                    {...props}
                    value={query.congregationId ?? ''}
                    onChange={(e) => set('congregationId', e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Todas as que você vê</option>
                    {readable.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            )}
          </div>
        </section>
      </FilterSheet>

      {dashboard.isPending ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : dashboard.isError ? (
        <ErrorAlert>
          {dashboard.error instanceof ApiError
            ? dashboard.error.message
            : 'Não foi possível carregar o resumo.'}
        </ErrorAlert>
      ) : (
        <>
          <p className="text-sm text-soft-ink">
            {formatDate(data!.period.from)} a {formatDate(data!.period.to)} ·{' '}
            {data!.scope === 'ORGANIZATION'
              ? 'igreja toda'
              : 'congregações que você vê'}
          </p>

          {data!.pendingApprovals > 0 && (
            <Notice tone="warn">
              {data!.pendingApprovals === 1
                ? '1 pedido aguarda a sede.'
                : `${data!.pendingApprovals} pedidos aguardam a sede.`}{' '}
              {canApprove && (
                <Link
                  to="/financeiro/aprovacoes"
                  className="inline-flex min-h-11 items-center underline"
                >
                  Ver a fila
                </Link>
              )}
            </Notice>
          )}

          <section aria-label="Totais" className={cardClass}>
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                ['Receita', data!.totals.incomeCents],
                ['Despesa', data!.totals.expenseCents],
                ['Resultado', data!.totals.resultCents],
                ['Saldo de todas as contas', data!.totalBalanceCents],
              ].map(([label, cents]) => (
                <div key={label}>
                  <dt className="text-xs font-medium text-muted">{label}</dt>
                  <dd className="text-2xl font-semibold">
                    {formatMoney(cents as number)}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs text-muted">
              Repasses no período: entraram{' '}
              {formatMoney(data!.totals.transferInCents)} e saíram{' '}
              {formatMoney(data!.totals.transferOutCents)}. Saldos iniciais
              confirmados: {formatMoney(data!.totals.openingBalanceCents)}.
              Nenhum deles é receita ou despesa.
            </p>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-labelledby="por-categoria" className={cardClass}>
              <h2 id="por-categoria" className="text-lg font-semibold">
                Por categoria
              </h2>
              {data!.byCategory.length === 0 ? (
                <p className="mt-3 text-sm text-soft-ink">
                  Nada lançado no período.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {data!.byCategory.map((c) => (
                    <li key={`${c.direction}-${c.categoryId}`}>
                      <div className="flex justify-between gap-3 text-sm">
                        <span>
                          {categoryName.get(c.categoryId) ?? 'Categoria'}{' '}
                          <span className="text-muted">
                            ({c.direction === 'IN' ? 'entrada' : 'saída'})
                          </span>
                        </span>
                        <span className="font-semibold whitespace-nowrap">
                          {formatMoney(c.totalCents)}
                        </span>
                      </div>
                      {/* A barra só reforça; o número ao lado é quem informa. */}
                      <div
                        aria-hidden="true"
                        className="mt-1 h-2 overflow-hidden rounded-full bg-track"
                      >
                        <div
                          className="h-full rounded-full bg-ink"
                          style={{
                            width: `${(Math.abs(c.totalCents) / maxCategory) * 100}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="por-congregacao" className={cardClass}>
              <h2 id="por-congregacao" className="text-lg font-semibold">
                Por congregação
              </h2>
              <ul className="mt-2 divide-y divide-hairline">
                {data!.byCongregation.map((c) => (
                  <li key={c.congregationId} className="py-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">
                        {congregationName.get(c.congregationId) ??
                          'Congregação'}
                      </span>
                      <span className="font-semibold whitespace-nowrap">
                        {formatMoney(c.balanceCents)}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      Receita {formatMoney(c.incomeCents)} · despesa{' '}
                      {formatMoney(c.expenseCents)} no período
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section aria-labelledby="saldos" className={cardClass}>
            <h2 id="saldos" className="text-lg font-semibold">
              Saldo por conta
            </h2>
            <ul className="mt-2 divide-y divide-hairline">
              {data!.accountBalances.map((a) => (
                <li
                  key={a.accountId}
                  className="flex justify-between gap-3 py-2 text-sm"
                >
                  <span>{accountName.get(a.accountId) ?? 'Conta'}</span>
                  <span className="font-semibold whitespace-nowrap">
                    {formatMoney(a.balanceCents)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
