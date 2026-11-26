import type {
  CurrentUser,
  EventCategory,
  Occurrence,
  OccurrencesQuery,
} from '@igreja/contracts';
import { EVENT_CATEGORIES } from '@igreja/contracts';
import { useState } from 'react';
import { Icon } from '../ui/Icon';
import { ActionMenu, FilterSheet } from '../ui/MobileSheets';
import { Link, useLocation, useSearchParams } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  STATUS_TONES,
  formatDayHeading,
  formatTimeRange,
  groupByDay,
  monthGrid,
  periodFor,
  shiftAnchor,
  type CalendarView,
} from '../calendar/logic';
import { useOccurrences } from '../calendar/queries';
import { useCongregations } from '../congregations/queries';
import { today } from '../finance/logic';
import { ErrorAlert, Field } from '../ui/Field';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

// A visão e o dia ficam na URL: voltar de um evento, recarregar ou imprimir mantém o mesmo período.
const VIEWS: { key: CalendarView; param: string; label: string }[] = [
  { key: 'week', param: 'semana', label: 'Semana' },
  { key: 'month', param: 'mes', label: 'Mês' },
  { key: 'year', param: 'ano', label: 'Ano' },
];

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível carregar a agenda. Tente novamente.';

/** AGE-01 a AGE-05: a agenda por semana, mês ou ano, com filtros; a mesma tela impressa é o relatório do período. */
export function AgendaPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <AgendaScreen user={session.user} />;
}

type Filters = Pick<
  OccurrencesQuery,
  'congregationId' | 'category' | 'department'
>;

function AgendaScreen({ user }: { user: CurrentUser }) {
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const [params, setParams] = useSearchParams();
  const [now] = useState(today);
  const view = VIEWS.find((v) => v.param === params.get('visao')) ?? VIEWS[0]!;
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(params.get('dia') ?? '')
    ? params.get('dia')!
    : now;
  const period = periodFor(view.key, anchor);

  const [filters, setFilters] = useState<Filters>({});
  const occurrences = useOccurrences({
    from: period.from,
    to: period.to,
    ...filters,
  });
  const congregations = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const names = new Map(
    (congregations.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const canCreate = hasPermissionAnywhere(user, 'calendar:write');

  const go = (next: { view?: CalendarView; anchor?: string }) => {
    const param = VIEWS.find((v) => v.key === (next.view ?? view.key))!.param;
    setParams({ visao: param, dia: next.anchor ?? anchor });
  };
  const setFilter = (key: keyof Filters, value: string) =>
    setFilters((f) => ({ ...f, [key]: value === '' ? undefined : value }));

  const list = occurrences.data ?? [];
  const link = (o: Occurrence) => `/agenda/eventos/${o.eventId}?data=${o.date}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">Agenda</h1>
          <p className="mt-1 text-sm text-muted print:hidden">
            Cultos, reuniões e eventos. Para o relatório do período, use
            Imprimir.
          </p>
        </div>
        <ActionMenu
          label="Opções"
          icon="more"
          className="flex flex-wrap gap-2 print:hidden"
        >
          {canCreate && (
            <Link
              to={`/agenda/novo?dia=${anchor}`}
              className={primaryButtonClass}
            >
              Novo evento
            </Link>
          )}
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => window.print()}
          >
            Imprimir
          </button>
        </ActionMenu>
      </div>

      {notice && <Notice>{notice}</Notice>}

      <section
        aria-label="Período e filtros"
        className={`${cardClass} print:hidden`}
      >
        {/* Uma linha só no computador; no celular a visão ocupa a primeira linha e o período e os filtros, a segunda. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Visão"
            className="flex rounded-[14px] bg-track p-1 max-lg:w-full"
          >
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={v.key === view.key}
                onClick={() => go({ view: v.key })}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] px-4 text-sm font-semibold text-soft-ink transition-colors aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm lg:h-9 lg:flex-none"
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              className={smallButtonClass}
              onClick={() => go({ anchor: shiftAnchor(view.key, anchor, -1) })}
            >
              {/* No celular só a seta; o nome continua para o leitor de tela. */}
              <Icon name="back" />
              <span className="max-lg:sr-only">Anterior</span>
            </button>
            <button
              type="button"
              className={smallButtonClass}
              onClick={() => go({ anchor: now })}
            >
              Hoje
            </button>
            <button
              type="button"
              className={smallButtonClass}
              onClick={() => go({ anchor: shiftAnchor(view.key, anchor, 1) })}
            >
              <span className="max-lg:sr-only">Próximo</span>
              <Icon name="arrow" />
            </button>
          </div>
          <FilterSheet
            compact
            active={Object.values(filters).filter(Boolean).length}
          >
            {/* w-full: no computador os campos descem para uma linha só deles. */}
            <div className="grid w-full gap-3 sm:grid-cols-3">
              {names.size > 1 && (
                <Field id="filtro-congregacao" label="Congregação">
                  {(props) => (
                    <select
                      {...props}
                      value={filters.congregationId ?? ''}
                      onChange={(e) =>
                        setFilter('congregationId', e.target.value)
                      }
                      className={fieldClass}
                    >
                      <option value="">Todas</option>
                      {(congregations.data ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              )}
              <Field id="filtro-categoria" label="Categoria">
                {(props) => (
                  <select
                    {...props}
                    value={filters.category ?? ''}
                    onChange={(e) => setFilter('category', e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Todas</option>
                    {EVENT_CATEGORIES.map((c: EventCategory) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field id="filtro-departamento" label="Departamento">
                {(props) => (
                  <input
                    {...props}
                    type="search"
                    value={filters.department ?? ''}
                    onChange={(e) => setFilter('department', e.target.value)}
                    className={fieldClass}
                  />
                )}
              </Field>
            </div>
          </FilterSheet>
        </div>
      </section>

      <section aria-labelledby="periodo" className={cardClass}>
        <h2
          id="periodo"
          className="text-lg font-semibold first-letter:uppercase"
        >
          {period.label}
        </h2>
        {occurrences.isPending ? (
          <p role="status" className="mt-3 text-sm text-muted">
            Carregando…
          </p>
        ) : occurrences.isError ? (
          <div className="mt-3">
            <ErrorAlert>{errorText(occurrences.error)}</ErrorAlert>
          </div>
        ) : (
          <>
            {view.key === 'month' && (
              <MonthGrid
                anchor={anchor}
                today={now}
                occurrences={list}
                link={link}
              />
            )}
            {/* A lista é a visão da semana e do ano, o mês no celular e o relatório impresso de qualquer período. */}
            <div
              className={view.key === 'month' ? 'md:hidden print:block' : ''}
            >
              <DayList occurrences={list} names={names} link={link} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function DayList({
  occurrences,
  names,
  link,
}: {
  occurrences: readonly Occurrence[];
  names: ReadonlyMap<string, string>;
  link: (o: Occurrence) => string;
}) {
  const groups = groupByDay(occurrences);
  if (groups.length === 0) {
    return (
      <p className="mt-3 text-sm text-soft-ink">Nenhum evento neste período.</p>
    );
  }
  return (
    <div className="mt-3 space-y-5">
      {groups.map((group) => (
        <section key={group.day} aria-labelledby={`dia-${group.day}`}>
          <h3
            id={`dia-${group.day}`}
            className="border-b border-hairline pb-1 text-sm font-semibold first-letter:uppercase"
          >
            {formatDayHeading(group.day)}
          </h3>
          <ul className="divide-y divide-hairline print:break-inside-avoid">
            {group.items.map((o) => (
              <li
                key={`${o.eventId}-${o.date}`}
                className="relative flex flex-wrap items-start justify-between gap-2 py-2.5 active:bg-track"
              >
                <div className="min-w-0">
                  <p className="text-sm">
                    <span className="font-medium tabular-nums">
                      {formatTimeRange(o.start, o.end)}
                    </span>{' '}
                    <Link
                      to={link(o)}
                      // A linha inteira é o alvo de toque (o ::after cobre o <li>), não só o título.
                      className={`font-medium underline-offset-2 after:absolute after:inset-0 hover:underline ${o.status === 'CANCELLED' ? 'line-through' : ''}`}
                    >
                      {o.title}
                    </Link>
                  </p>
                  <p className="text-xs text-muted">
                    {[
                      CATEGORY_LABELS[o.category],
                      o.location,
                      names.get(o.congregationId),
                      o.department,
                      o.responsible,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <Badge tone={STATUS_TONES[o.status]}>
                  {STATUS_LABELS[o.status]}
                  {o.overridden && ' · data alterada'}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Grade do mês (computador). Os títulos são links; o detalhe de cada evento fica na lista do celular e no impresso. */
function MonthGrid({
  anchor,
  today,
  occurrences,
  link,
}: {
  anchor: string;
  today: string;
  occurrences: readonly Occurrence[];
  link: (o: Occurrence) => string;
}) {
  const month = anchor.slice(0, 7);
  const byDay = new Map(
    groupByDay(occurrences).map((g) => [g.day, g.items] as const),
  );
  return (
    <table className="mt-3 hidden w-full table-fixed border-collapse text-xs md:table print:hidden">
      <thead>
        <tr>
          {WEEKDAY_SHORT.map((d) => (
            <th
              key={d}
              scope="col"
              className="border border-hairline bg-canvas py-1.5 font-medium text-muted"
            >
              {d}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {monthGrid(anchor).map((week) => (
          <tr key={week[0]}>
            {week.map((day) => (
              <td
                key={day}
                className={`h-24 border border-hairline p-1 align-top ${day.startsWith(month) ? '' : 'bg-canvas text-muted'}`}
              >
                <span
                  className={`inline-flex size-6 items-center justify-center rounded-full ${day === today ? 'bg-brand font-semibold text-white' : ''}`}
                >
                  {Number(day.slice(8, 10))}
                </span>
                <ul className="mt-0.5 space-y-0.5">
                  {(byDay.get(day) ?? []).map((o) => (
                    <li key={`${o.eventId}-${o.date}`} className="truncate">
                      <Link
                        to={link(o)}
                        className={`hover:underline ${o.status === 'CANCELLED' ? 'line-through' : ''}`}
                      >
                        <span className="tabular-nums">
                          {o.start.slice(11, 16)}
                        </span>{' '}
                        {o.title}
                        {o.status === 'CANCELLED' && (
                          <span className="sr-only"> (cancelado)</span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
