import type { CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { ApiError } from '../auth/http';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { isCanteenOnly } from '../canteen/logic';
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
import {
  firstName,
  greeting,
  homeBlocksFor,
  quickActionsFor,
} from '../shell/home';
import { CHURCH_NAME } from '../ui/ChurchMark';
import { ErrorAlert, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatMoney } from '../ui/money';
import { Notice } from '../ui/Notice';
import { cardClass, fieldClass, secondaryButtonClass } from '../ui/styles';
import { tintClass, tintFor } from '../ui/tint';
import { useCountUp } from '../ui/useCountUp';

/**
 * Tela inicial (fatia 3, refeita com a identidade do ADR 0023): saudação, os números do mês e, em duas colunas, o que pede
 * ação (fila, pedidos, saldos) e os atalhos. Tudo montado das permissões (`homeBlocksFor`, `quickActionsFor`): quem tem
 * vários papéis vê a soma. Cada bloco busca o próprio dado; um que falhe não derruba os outros.
 */
export function InicioPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const headquartersId = useHeadquartersId(
    user !== null && hasPermissionAnywhere(user, 'organization:read'),
  );
  if (user === null) return null;
  // Quem tem só a Cantina não tem o que ver aqui: a tela inicial dela é a Cantina (ADR 0027).
  if (isCanteenOnly(user)) return <Navigate to="/cantina" replace />;

  const blocks = homeBlocksFor(user, headquartersId);
  const actions = quickActionsFor(user, headquartersId);
  const has = (block: (typeof blocks)[number]) => blocks.includes(block);

  return (
    <div className="space-y-6">
      <Hero user={user} />

      {(has('finance') || has('members') || has('approvals')) && (
        <Numbers
          finance={has('finance')}
          members={has('members')}
          approvals={has('approvals')}
        />
      )}

      {user.name === null && (
        <Notice tone="warn">
          Você ainda não informou o seu nome.{' '}
          <Link to="/conta" className="font-medium underline">
            Informe em Minha conta
          </Link>{' '}
          para as pessoas verem quem você é, e não o seu e-mail.
        </Notice>
      )}

      {blocks.length === 0 && actions.length === 0 && (
        <Notice>
          Sua conta ainda não tem nenhum papel com acesso a telas. Peça ao
          administrador da sua igreja para atribuir um.
        </Notice>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {has('approvals') && <ApprovalsBlock />}
          {has('my-requests') && <MyRequestsBlock user={user} />}
          {has('finance') && <BalancesBlock user={user} />}
        </div>
        <div className="space-y-6">
          {actions.length > 0 && <QuickActions actions={actions} />}
          {has('members') && <MembersBlock />}
        </div>
      </div>
    </div>
  );
}

/** A faixa de boas-vindas: saudação pela hora, a data por extenso e o brasão como marca d'água. */
function Hero({ user }: { user: CurrentUser }) {
  // O instante em que a tela abriu: renderizar de novo não muda a saudação nem a data.
  const [now] = useState(() => new Date());
  const first = firstName(user.name);
  const date = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);

  return (
    <section
      aria-labelledby="saudacao"
      className="relative overflow-hidden rounded-[26px] bg-brand px-6 pt-7 pb-16 text-on-brand sm:px-8"
      style={{
        backgroundImage:
          'radial-gradient(circle at 85% 50%, rgb(212 175 55 / 0.18), transparent 45%)',
      }}
    >
      <img
        src="/logo.png"
        alt=""
        width={160}
        height={170}
        className="pointer-events-none absolute -top-4 -right-6 hidden h-44 w-auto opacity-20 sm:block"
      />
      <div className="relative">
        <p className="font-display text-sm font-semibold tracking-wide text-gold first-letter:uppercase">
          {date}
        </p>
        <h1
          id="saudacao"
          className="mt-1 text-[26px] font-extrabold tracking-tight text-white sm:text-3xl"
        >
          {greeting(now.getHours())}
          {first ? `, ${first}` : ''}
        </h1>
        <p className="mt-1 text-sm text-on-brand-muted">{CHURCH_NAME}</p>
      </div>
    </section>
  );
}

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível carregar. Tente novamente.';

/** Um cartão com título (que dá nome à região para o leitor de tela) e, à direita, um link opcional. */
function Block({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`${cardClass} space-y-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const loading = (
  <p role="status" className="text-sm text-muted">
    Carregando…
  </p>
);

/** Link pequeno no canto do cartão ("Abrir a fila →"). */
function CornerLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-gold-ink hover:underline"
    >
      {children}
      <Icon name="arrow" />
    </Link>
  );
}

/** Os números do mês, cada um num cartão do mesmo tamanho. Só os que a pessoa pode ver. */
function Numbers({
  finance,
  members,
  approvals,
}: {
  finance: boolean;
  members: boolean;
  approvals: boolean;
}) {
  return (
    // Os cartões sobem sobre a faixa marinha do Início (ADR 0032).
    <section aria-label="Números do mês" className="relative -mt-16 px-3">
      <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4 xl:grid-cols-5">
        {finance && <FinanceNumbers />}
        {approvals && <PendingNumber />}
        {members && <MembersNumber />}
      </dl>
    </section>
  );
}

function Tile({
  label,
  value,
  icon,
  format = String,
  index,
}: {
  label: string;
  /** O número conta até o valor; um texto ("…" carregando, "—" com erro) aparece como está. */
  value: number | string;
  icon: Parameters<typeof Icon>[0]['name'];
  format?: (value: number) => string;
  index: number;
}) {
  return (
    // Cada grupo da lista de definições tem só o rótulo e o valor (o HTML não permite outra coisa ali); o ícone vai DENTRO
    // do rótulo, escondido do leitor de tela.
    <div
      style={{ '--i': index } as React.CSSProperties}
      className="grid gap-1.5 rounded-[18px] bg-surface p-3.5 shadow-[0_6px_16px_-10px_rgb(14_26_51/0.35)] motion-safe:animate-rise"
    >
      <dt className="flex items-center gap-2 text-[13px] leading-tight font-semibold text-soft-ink">
        <span
          aria-hidden="true"
          className={`flex size-9 flex-none items-center justify-center rounded-xl ${tintClass(tintFor(label))}`}
        >
          <Icon name={icon} />
        </span>
        <span>{label}</span>
      </dt>
      <dd className="-order-1 text-lg font-extrabold break-words sm:text-2xl tracking-tight tabular-nums">
        {typeof value === 'number' ? (
          <CountUp value={value} format={format} />
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function CountUp({
  value,
  format,
}: {
  value: number;
  format: (value: number) => string;
}) {
  return format(useCountUp(value));
}

function FinanceNumbers() {
  const dashboard = useDashboard({});
  const value = (cents: number | undefined) =>
    dashboard.isError ? '—' : (cents ?? '…');
  return (
    <>
      <Tile
        label="Saldo"
        icon="bank"
        index={0}
        format={formatMoney}
        value={value(dashboard.data?.totalBalanceCents)}
      />
      <Tile
        label="Receita do mês"
        icon="chart"
        index={1}
        format={formatMoney}
        value={value(dashboard.data?.totals.incomeCents)}
      />
      <Tile
        label="Despesa do mês"
        icon="list"
        index={2}
        format={formatMoney}
        value={value(dashboard.data?.totals.expenseCents)}
      />
    </>
  );
}

function PendingNumber() {
  const approvals = useApprovals(true);
  const count = approvals.data
    ? groupApprovals(approvals.data.items).length
    : undefined;
  return (
    <Tile
      label="Aguardando a sede"
      icon="check"
      index={3}
      value={approvals.isError ? '—' : (count ?? '…')}
    />
  );
}

function MembersNumber() {
  const stats = useMemberStats(true);
  return (
    <Tile
      label="Membros ativos"
      icon="users"
      index={4}
      value={stats.isError ? '—' : (stats.data?.totals.ACTIVE ?? '…')}
    />
  );
}

/** A fila da sede: os três pedidos mais recentes. Decidir é na tela da fila, com o diálogo de confirmação. */
function ApprovalsBlock() {
  const approvals = useApprovals(true);
  const congregations = useCongregations();
  const names = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const items = approvals.data ? groupApprovals(approvals.data.items) : [];
  const more =
    approvals.data !== undefined &&
    approvals.data.total > approvals.data.items.length;

  return (
    <Block
      id="inicio-fila"
      title="Aprovações da sede"
      action={<CornerLink to="/financeiro/aprovacoes">Abrir a fila</CornerLink>}
    >
      {approvals.isPending ? (
        loading
      ) : approvals.isError ? (
        <ErrorAlert>{errorText(approvals.error)}</ErrorAlert>
      ) : items.length === 0 ? (
        <p className="text-soft-ink">Nenhum pedido aguardando. Tudo em dia.</p>
      ) : (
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
                <li key={item.id} className="flex justify-between gap-3 py-2.5">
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
        </>
      )}
    </Block>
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
    <Block
      id="inicio-pedidos"
      title="Seus pedidos aguardando a sede"
      action={
        <CornerLink to="/financeiro/lancamentos">Ver os lançamentos</CornerLink>
      }
    >
      {entries.isPending ? (
        loading
      ) : entries.isError ? (
        <ErrorAlert>{errorText(entries.error)}</ErrorAlert>
      ) : mine.length === 0 ? (
        <p className="text-soft-ink">Nenhum pedido seu aguardando a sede.</p>
      ) : (
        <ul className="divide-y divide-hairline text-sm">
          {mine.slice(0, 5).map((entry) => (
            <li key={entry.id} className="flex justify-between gap-3 py-2.5">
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
    </Block>
  );
}

/** Saldos: por congregação para quem vê a igreja toda; por conta para quem vê uma congregação. */
function BalancesBlock({ user }: { user: CurrentUser }) {
  const dashboard = useDashboard({});
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const accounts = useAccounts(true);
  const congregationName = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const accountName = new Map(
    (accounts.data ?? []).map((a) => [a.id, a.name] as const),
  );

  const rows =
    dashboard.data?.scope === 'ORGANIZATION'
      ? dashboard.data.byCongregation.map((c) => ({
          key: c.congregationId,
          name: congregationName.get(c.congregationId) ?? 'Congregação',
          cents: c.balanceCents,
        }))
      : (dashboard.data?.accountBalances ?? []).map((a) => ({
          key: a.accountId,
          name: accountName.get(a.accountId) ?? 'Conta',
          cents: a.balanceCents,
        }));

  return (
    <Block
      id="inicio-saldos"
      title="Saldos"
      action={<CornerLink to="/financeiro">Ver o resumo</CornerLink>}
    >
      {dashboard.isPending ? (
        loading
      ) : dashboard.isError ? (
        <ErrorAlert>{errorText(dashboard.error)}</ErrorAlert>
      ) : rows.length === 0 ? (
        <p className="text-soft-ink">Nenhuma conta ainda.</p>
      ) : (
        <ul
          aria-label={
            dashboard.data.scope === 'ORGANIZATION'
              ? 'Saldo por congregação'
              : 'Saldo por conta'
          }
          className="divide-y divide-hairline text-sm"
        >
          {rows.map((row) => (
            <li key={row.key} className="flex justify-between gap-3 py-2.5">
              <span>{row.name}</span>
              <span className="font-semibold">{formatMoney(row.cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function QuickActions({
  actions,
}: {
  actions: ReturnType<typeof quickActionsFor>;
}) {
  return (
    <Block id="inicio-atalhos" title="Atalhos">
      <ul className="grid gap-2">
        {actions.map((action) => (
          <li key={action.to}>
            <Link
              to={action.to}
              className="group flex min-h-12 items-center gap-3 rounded-lg border border-hairline px-3 text-sm font-medium hover:border-gold hover:bg-gold-tint"
            >
              <span className="text-gold-ink">
                <Icon name={action.icon} />
              </span>
              <span className="flex-1">{action.label}</span>
              <span className="text-muted group-hover:text-gold-ink">
                <Icon name="arrow" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Block>
  );
}

/** Membros por situação e a busca; a contagem é só número, mas a API a registra na trilha (ADR 0018). */
function MembersBlock() {
  const stats = useMemberStats(true);
  const navigate = useNavigate();
  const [term, setTerm] = useState('');

  function search(event: FormEvent) {
    event.preventDefault();
    // O nome buscado vai no estado da navegação, nunca na URL (histórico e logs guardariam dado pessoal; ADR 0006).
    void navigate('/membros', { state: { search: term.trim() } });
  }

  return (
    <Block
      id="inicio-membros"
      title="Membros"
      action={<CornerLink to="/membros">Ver todos</CornerLink>}
    >
      <form onSubmit={search} className="flex items-end gap-2">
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
          <Icon name="search" />
          <span className="sr-only">Buscar</span>
        </button>
      </form>
      {stats.isPending ? (
        loading
      ) : stats.isError ? (
        <ErrorAlert>{errorText(stats.error)}</ErrorAlert>
      ) : (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {STATUSES.map((status) => (
            <div key={status} className="flex justify-between gap-2">
              <dt className="text-muted">{STATUS_LABELS[status]}</dt>
              <dd className="font-semibold">{stats.data.totals[status]}</dd>
            </div>
          ))}
        </dl>
      )}
    </Block>
  );
}
