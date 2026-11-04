import type { CalendarEventView, EventStatus } from '@igreja/contracts';
import { EVENT_STATUSES } from '@igreja/contracts';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError } from '../auth/http';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import {
  CATEGORY_LABELS,
  FREQUENCY_LABELS,
  STATUS_LABELS,
  STATUS_TONES,
  formatDayHeading,
  formatTimeRange,
  fromOccurrence,
  occurrenceOn,
  toOccurrenceRequest,
  type OccurrenceForm,
} from '../calendar/logic';
import { useCalendarEvent, useCalendarMutations } from '../calendar/queries';
import { useCongregations } from '../congregations/queries';
import { formatDate } from '../members/form';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { Badge, Notice } from '../ui/Notice';
import {
  backLinkClass,
  cardClass,
  dangerOutlineButtonClass,
  fieldClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import { Icon } from '../ui/Icon';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** Um evento (`/agenda/eventos/:id`); com `?data=`, também aquela data dele: mudar ou cancelar só ela (AGE-03). */
export function EventoPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const query = useCalendarEvent(id);

  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando…
      </p>
    );
  }
  if (query.isError) {
    return (
      <section className={`${cardClass} space-y-3`}>
        <h1 className="text-xl font-semibold">Evento não encontrado</h1>
        {!(query.error instanceof ApiError && query.error.status === 404) && (
          <ErrorAlert>{errorText(query.error)}</ErrorAlert>
        )}
        <Link to="/agenda" className={backLinkClass}>
          <Icon name="back" />
          Voltar para a agenda
        </Link>
      </section>
    );
  }
  const date = params.get('data');
  return (
    <EventView
      event={query.data}
      date={/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? date : null}
    />
  );
}

type Action = 'change' | 'cancel' | 'restore' | 'delete';

function EventView({
  event,
  date,
}: {
  event: CalendarEventView;
  date: string | null;
}) {
  const session = useSession();
  const congregations = useCongregations(
    session.status === 'authenticated' &&
      hasPermissionAnywhere(session.user, 'organization:read'),
  );
  const congregation = congregations.data?.find(
    (c) => c.id === event.congregationId,
  )?.name;
  const [action, setAction] = useState<Action | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Sem data (ou evento único), o que se mostra é o próprio evento.
  const day = event.recurrence && date ? date : null;
  const shown = day
    ? occurrenceOn(event, day)
    : { ...event, overridden: false };
  const back = `/agenda?dia=${day ?? event.start.slice(0, 10)}`;

  const rows: [string, string | null][] = [
    [
      'Quando',
      `${formatDayHeading(shown.start.slice(0, 10))}, ${formatTimeRange(shown.start, shown.end)}`,
    ],
    [
      'Repete',
      event.recurrence
        ? `${FREQUENCY_LABELS[event.recurrence.frequency]}, desde ${formatDate(event.start.slice(0, 10))}${event.recurrence.until ? ` até ${formatDate(event.recurrence.until)}` : ', sem data para acabar'}`
        : null,
    ],
    ['Local', shown.location],
    ['Congregação', congregation ?? null],
    ['Departamento', event.department],
    ['Responsável', event.responsible],
    [
      'Divulgação',
      event.isPublic ? 'Pode ser divulgado' : 'Só para a liderança',
    ],
    ['Descrição', event.description],
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link to={back} className={backLinkClass}>
        <Icon name="back" />
        Voltar para a agenda
      </Link>

      <section aria-labelledby="titulo" className={`${cardClass} sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 id="titulo" className="text-xl font-semibold">
            {event.title}
          </h1>
          <div className="flex flex-wrap gap-2">
            <Badge>{CATEGORY_LABELS[event.category]}</Badge>
            <Badge tone={STATUS_TONES[shown.status]}>
              {STATUS_LABELS[shown.status]}
            </Badge>
          </div>
        </div>

        {done && (
          <div className="mt-4">
            <Notice>{done}</Notice>
          </div>
        )}

        <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
          {rows
            .filter(([, value]) => value !== null && value !== '')
            .map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="font-medium text-muted">{label}</dt>
                <dd className="whitespace-pre-line first-letter:uppercase">
                  {value}
                </dd>
              </div>
            ))}
        </dl>

        {event.canEdit && (
          <div className="mt-6 flex flex-wrap gap-2 border-t border-hairline pt-4">
            <Link
              to={`/agenda/eventos/${event.id}/editar`}
              className={secondaryButtonClass}
            >
              {event.recurrence ? 'Editar a série' : 'Editar'}
            </Link>
            <button
              type="button"
              className={dangerOutlineButtonClass}
              onClick={() => setAction('delete')}
            >
              Excluir
            </button>
          </div>
        )}
      </section>

      {day && event.canEdit && (
        <section aria-labelledby="esta-data" className={`${cardClass} sm:p-6`}>
          <h2 id="esta-data" className="text-lg font-semibold">
            Só a data de {formatDate(day)}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {shown.overridden
              ? 'Esta data foi mudada e não segue mais a repetição.'
              : 'Mude o horário, o local ou a situação só desta data; as outras continuam iguais.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={smallButtonClass}
              onClick={() => setAction('change')}
            >
              Mudar esta data
            </button>
            {shown.status !== 'CANCELLED' && (
              <button
                type="button"
                className={smallButtonClass}
                onClick={() => setAction('cancel')}
              >
                Cancelar só esta
              </button>
            )}
            {shown.overridden && (
              <button
                type="button"
                className={smallButtonClass}
                onClick={() => setAction('restore')}
              >
                Desfazer a mudança
              </button>
            )}
          </div>
        </section>
      )}

      {action === 'delete' && (
        <DeleteDialog
          event={event}
          back={back}
          onClose={() => setAction(null)}
        />
      )}
      {day && (action === 'change' || action === 'cancel') && (
        <ChangeDialog
          event={event}
          day={day}
          initial={{
            ...fromOccurrence(shown),
            ...(action === 'cancel' ? { status: 'CANCELLED' as const } : {}),
          }}
          cancelOnly={action === 'cancel'}
          onClose={() => setAction(null)}
          onDone={setDone}
        />
      )}
      {day && action === 'restore' && (
        <RestoreDialog
          event={event}
          day={day}
          onClose={() => setAction(null)}
          onDone={setDone}
        />
      )}
    </div>
  );
}

function DeleteDialog({
  event,
  back,
  onClose,
}: {
  event: CalendarEventView;
  back: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { remove } = useCalendarMutations();
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Excluir o evento?"
      confirmLabel="Excluir"
      tone="danger"
      pending={remove.isPending}
      onClose={onClose}
      onConfirm={() =>
        remove.mutate(event.id, {
          onSuccess: () =>
            void navigate(back, {
              state: { notice: `"${event.title}" foi excluído da agenda.` },
            }),
          onError: (e) => setError(errorText(e)),
        })
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        {event.recurrence
          ? 'Todas as datas deste evento saem da agenda, inclusive as que já passaram.'
          : 'O evento sai da agenda.'}{' '}
        Para tirar só uma data, use "Cancelar só esta".
      </p>
    </ConfirmDialog>
  );
}

function ChangeDialog({
  event,
  day,
  initial,
  cancelOnly,
  onClose,
  onDone,
}: {
  event: CalendarEventView;
  day: string;
  initial: OccurrenceForm;
  cancelOnly: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { changeOccurrence } = useCalendarMutations();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof OccurrenceForm, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  function confirm() {
    if (
      `${form.endDate}T${form.endTime}` <= `${form.startDate}T${form.startTime}`
    ) {
      return setError('O fim deve ser depois do início.');
    }
    setError(null);
    changeOccurrence.mutate(
      { id: event.id, date: day, request: toOccurrenceRequest(form) },
      {
        onSuccess: () => {
          onDone(
            cancelOnly
              ? `A data de ${formatDate(day)} foi cancelada.`
              : `A data de ${formatDate(day)} foi mudada.`,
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
      title={
        cancelOnly
          ? `Cancelar só ${formatDate(day)}?`
          : `Mudar só ${formatDate(day)}`
      }
      confirmLabel={cancelOnly ? 'Cancelar esta data' : 'Salvar esta data'}
      tone={cancelOnly ? 'danger' : 'primary'}
      pending={changeOccurrence.isPending}
      onClose={onClose}
      onConfirm={confirm}
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      {cancelOnly ? (
        <p>
          A data continua na agenda marcada como cancelada; as outras datas de "
          {event.title}" não mudam.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="ocorrencia-inicio-dia" label="Início (dia)">
            {(props) => (
              <input
                {...props}
                type="date"
                value={form.startDate}
                onChange={(e) => set('startDate', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          <Field id="ocorrencia-inicio-hora" label="Início (hora)">
            {(props) => (
              <input
                {...props}
                type="time"
                value={form.startTime}
                onChange={(e) => set('startTime', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          <Field id="ocorrencia-fim-dia" label="Fim (dia)">
            {(props) => (
              <input
                {...props}
                type="date"
                value={form.endDate}
                onChange={(e) => set('endDate', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          <Field id="ocorrencia-fim-hora" label="Fim (hora)">
            {(props) => (
              <input
                {...props}
                type="time"
                value={form.endTime}
                onChange={(e) => set('endTime', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          <Field id="ocorrencia-local" label="Local">
            {(props) => (
              <input
                {...props}
                type="text"
                maxLength={120}
                value={form.location}
                onChange={(e) => set('location', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          <Field id="ocorrencia-situacao" label="Situação">
            {(props) => (
              <select
                {...props}
                value={form.status}
                onChange={(e) => set('status', e.target.value)}
                className={fieldClass}
              >
                {EVENT_STATUSES.map((s: EventStatus) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      )}
    </ConfirmDialog>
  );
}

function RestoreDialog({
  event,
  day,
  onClose,
  onDone,
}: {
  event: CalendarEventView;
  day: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { restoreOccurrence } = useCalendarMutations();
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Desfazer a mudança?"
      confirmLabel="Desfazer"
      pending={restoreOccurrence.isPending}
      onClose={onClose}
      onConfirm={() =>
        restoreOccurrence.mutate(
          { id: event.id, date: day },
          {
            onSuccess: () => {
              onDone(
                `A data de ${formatDate(day)} voltou a seguir a repetição.`,
              );
              onClose();
            },
            onError: (e) => setError(errorText(e)),
          },
        )
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        A data de {formatDate(day)} volta ao horário, ao local e à situação da
        repetição.
      </p>
    </ConfirmDialog>
  );
}
