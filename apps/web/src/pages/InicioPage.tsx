import type { CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../auth/http';
import { hasPermission, hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { useCongregations, useHeadquartersId } from '../congregations/queries';
import { groupApprovals, requestLabel } from '../finance/logic';
import {
  useAccounts,
  useApprovals,
  useDashboard,
  useEntries,
} from '../finance/queries';
import { STATUS_LABELS, STATUSES } from '../members/form';
import { useMemberStats } from '../members/queries';
import { homeBlocksFor } from '../shell/home';
import { navigationFor } from '../shell/navigation';
import { ErrorAlert, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatMoney } from '../ui/money';
import { Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';

/**
 * Tela inicial (fatia 3): os blocos que as permissões da pessoa alcançam (`homeBlocksFor`), um embaixo do outro no
 * celular, primeiro o que pede ação. Cada bloco busca o próprio dado; um que falhe não derruba os outros.
 */
export function InicioPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const headquartersId = useHeadquartersId(
    user !== null && hasPermissionAnywhere(user, 'organization:read'),
  );
  if (user === null) return null;

  const blocks = homeBlocksFor(user, headquartersId);
  const shortcuts = navigationFor(user, headquartersId).filter(
    (i) => i.to !== '/',
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Início</h1>
        <p className="mt-1 text-sm text-muted">{user.email}</p>
      </div>

      {shortcuts.length === 0 && (
        <Notice>
          Sua conta ainda não tem nenhum papel com acesso a telas. Peça ao
          administrador da sua igreja para atribuir um.
        </Notice>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        {blocks.map((block) => {
          switch (block) {
            case 'approvals':
              return <ApprovalsBlock key={block} />;
            case 'finance':
              return <FinanceBlock key={block} user={user} />;
            case 'my-requests':
              return <MyRequestsBlock key={block} user={user} />;
            case 'members':
              return <MembersBlock key={block} user={user} />;
            case 'admin':
              return <AdminBlock key={block} user={user} />;
          }
        })}
      </div>

      {shortcuts.length > 0 && (
        <section aria-labelledby="atalhos">
          <h2 id="atalhos" className="text-lg font-semibold">
            Todas as áreas
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shortcuts.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className={`${cardClass} flex h-full items-start gap-3 p-4 hover:border-control`}
                >
                  <Icon name={item.icon} />
                  <span>
                    <span className="block font-semibold">{item.label}</span>
                    <span className="mt-0.5 block text-sm text-muted">
                      {item.description}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Um bloco: cartão com título (que dá nome à região para o leitor de tela) e o conteúdo. */
function Block({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`${cardClass} space-y-4`}>
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

const loading = (
  <p role="status" className="text-sm text-muted">
    Carregando…
  </p>
);

// Só a mensagem da API vai para a tela: um erro de programação ou de rede viria em inglês e sem o que fazer.
const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível carregar. Tente novamente.';

/** A fila da sede: quantos pedidos e os três mais recentes. Decidir é na tela da fila, com o diálogo de confirmação. */
function ApprovalsBlock() {
  const approvals = useApprovals(true);
  const congregations = useCongregations();
  const names = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );

  return (
    <Block id="inicio-fila" title="Aprovações da sede">
      {approvals.isPending ? (
        loading
      ) : approvals.isError ? (
        <ErrorAlert>{errorText(approvals.error)}</ErrorAlert>
      ) : (
        (() => {
          const items = groupApprovals(approvals.data.items);
          const more = approvals.data.total > approvals.data.items.length;
          if (items.length === 0) {
            return (
              <p className="text-soft-ink">
                Nenhum pedido aguardando. Tudo em dia.
              </p>
            );
          }
          return (
            <>
              <p className="font-medium">
                {more ? 'Mais de ' : ''}
                {items.length === 1
                  ? '1 pedido aguarda a decisão.'
                  : `${items.length} pedidos aguardam a decisão.`}
              </p>
              <ul className="divide-y divide-hairline text-sm">
                {items.slice(0, 3).map((item) => {
                  const first = item.entries[0]!;
                  return (
                    <li
                      key={item.id}
                      className="flex justify-between gap-3 py-2"
                    >
                      <span>
                        {requestLabel(first)}
                        <span className="block text-muted">
                          {first.description ??
                            names.get(first.congregationId) ??
                            ''}
                        </span>
                      </span>
                      <span className="font-semibold whitespace-nowrap">
                        {formatMoney(first.amountCents)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <Link to="/financeiro/aprovacoes" className={primaryButtonClass}>
                Abrir a fila
              </Link>
            </>
          );
        })()
      )}
    </Block>
  );
}

/** O mês até hoje: receita, despesa e saldo; os saldos por congregação (igreja toda) ou por conta (uma congregação). */
function FinanceBlock({ user }: { user: CurrentUser }) {
  const dashboard = useDashboard({});
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const names = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const canWrite = hasPermissionAnywhere(user, 'finance:write');

  return (
    <Block id="inicio-financeiro" title="Financeiro do mês">
      {dashboard.isPending ? (
        loading
      ) : dashboard.isError ? (
        <ErrorAlert>{errorText(dashboard.error)}</ErrorAlert>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-3">
            {[
              ['Receita', dashboard.data.totals.incomeCents],
              ['Despesa', dashboard.data.totals.expenseCents],
              ['Saldo', dashboard.data.totalBalanceCents],
            ].map(([label, cents]) => (
              <div key={label}>
                <dt className="text-xs font-medium text-muted">{label}</dt>
                <dd className="text-lg font-semibold sm:text-xl">
                  {formatMoney(cents as number)}
                </dd>
              </div>
            ))}
          </dl>
          {dashboard.data.scope === 'ORGANIZATION' ? (
            <ul
              aria-label="Saldo por congregação"
              className="divide-y divide-hairline text-sm"
            >
              {dashboard.data.byCongregation.map((c) => (
                <li
                  key={c.congregationId}
                  className="flex justify-between gap-3 py-2"
                >
                  <span>{names.get(c.congregationId) ?? 'Congregação'}</span>
                  <span className="font-semibold">
                    {formatMoney(c.balanceCents)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <AccountBalances balances={dashboard.data.accountBalances} />
          )}
          <div className="flex flex-wrap gap-3">
            {canWrite && (
              <Link
                to="/financeiro/lancamentos/entrada"
                className={primaryButtonClass}
              >
                Nova entrada
              </Link>
            )}
            <Link to="/financeiro" className={secondaryButtonClass}>
              Ver o resumo
            </Link>
          </div>
        </>
      )}
    </Block>
  );
}

function AccountBalances({
  balances,
}: {
  balances: { accountId: string; balanceCents: number }[];
}) {
  // Os nomes vêm de `/finance/accounts`, o mesmo cache do resumo financeiro.
  const accounts = new Map(
    (useAccounts(true).data ?? []).map((a) => [a.id, a.name] as const),
  );
  if (balances.length === 0) {
    return <p className="text-sm text-soft-ink">Nenhuma conta ainda.</p>;
  }
  return (
    <ul
      aria-label="Saldo por conta"
      className="divide-y divide-hairline text-sm"
    >
      {balances.map((a) => (
        <li key={a.accountId} className="flex justify-between gap-3 py-2">
          <span>{accounts.get(a.accountId) ?? 'Conta'}</span>
          <span className="font-semibold">{formatMoney(a.balanceCents)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Os pedidos que a própria pessoa fez e ainda esperam a sede. */
function MyRequestsBlock({ user }: { user: CurrentUser }) {
  // shortcut: olha só os 100 pendentes mais recentes da igreja; se a fila passar disso, filtrar por quem pediu na API.
  const entries = useEntries({ status: 'PENDING', limit: 100, offset: 0 });
  const mine = (entries.data?.items ?? []).filter(
    (e) => e.requestedBy === user.id,
  );

  return (
    <Block id="inicio-pedidos" title="Seus pedidos aguardando a sede">
      {entries.isPending ? (
        loading
      ) : entries.isError ? (
        <ErrorAlert>{errorText(entries.error)}</ErrorAlert>
      ) : mine.length === 0 ? (
        <p className="text-soft-ink">Nenhum pedido seu aguardando a sede.</p>
      ) : (
        <ul className="divide-y divide-hairline text-sm">
          {mine.slice(0, 5).map((entry) => (
            <li key={entry.id} className="flex justify-between gap-3 py-2">
              <span>
                {requestLabel(entry)}
                {entry.description && (
                  <span className="block text-muted">{entry.description}</span>
                )}
              </span>
              <span className="font-semibold whitespace-nowrap">
                {formatMoney(
                  entry.direction === 'OUT'
                    ? -entry.amountCents
                    : entry.amountCents,
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/financeiro/lancamentos" className={secondaryButtonClass}>
        Ver os lançamentos
      </Link>
    </Block>
  );
}

/** Membros por situação e a busca; a contagem é só número, mas a API a registra na trilha (ADR 0018). */
function MembersBlock({ user }: { user: CurrentUser }) {
  const stats = useMemberStats(true);
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const canWrite = hasPermissionAnywhere(user, 'members:write');

  function search(event: FormEvent) {
    event.preventDefault();
    // O nome buscado vai no estado da navegação, nunca na URL (histórico e logs guardariam dado pessoal; ADR 0006).
    void navigate('/membros', { state: { search: term.trim() } });
  }

  return (
    <Block id="inicio-membros" title="Membros">
      {stats.isPending ? (
        loading
      ) : stats.isError ? (
        <ErrorAlert>{errorText(stats.error)}</ErrorAlert>
      ) : (
        <dl className="grid grid-cols-2 gap-3">
          {STATUSES.map((status) => (
            <div key={status}>
              <dt className="text-xs font-medium text-muted">
                {STATUS_LABELS[status]}
              </dt>
              <dd className="text-lg font-semibold">
                {stats.data.totals[status]}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <form onSubmit={search} className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Field id="inicio-busca" label="Buscar membro pelo nome">
            {(props) => (
              <input
                {...props}
                type="search"
                value={term}
                autoComplete="off"
                onChange={(e) => setTerm(e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
        </div>
        <button type="submit" className={secondaryButtonClass}>
          Buscar
        </button>
      </form>
      {canWrite && (
        <Link to="/membros/novo" className={primaryButtonClass}>
          Novo membro
        </Link>
      )}
    </Block>
  );
}

function AdminBlock({ user }: { user: CurrentUser }) {
  return (
    <Block id="inicio-admin" title="Administração">
      <div className="flex flex-wrap gap-3">
        {hasPermission(user, 'access:manage-users') && (
          <>
            <Link to="/usuarios/novo" className={primaryButtonClass}>
              Novo usuário
            </Link>
            <Link to="/usuarios" className={secondaryButtonClass}>
              Usuários
            </Link>
            <Link to="/papeis" className={secondaryButtonClass}>
              Papéis
            </Link>
          </>
        )}
        {hasPermission(user, 'organization:manage') && (
          <Link to="/congregacoes/nova" className={secondaryButtonClass}>
            Nova congregação
          </Link>
        )}
      </div>
    </Block>
  );
}
