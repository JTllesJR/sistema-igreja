import type {
  CurrentUser,
  EventCategory,
  EventStatus,
  Occurrence,
  RecurrenceFrequency,
} from '@igreja/contracts';
import {
  EVENT_CATEGORIES,
  EVENT_STATUSES,
  RECURRENCE_FREQUENCIES,
} from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import {
  CATEGORY_LABELS,
  FREQUENCY_LABELS,
  STATUS_LABELS,
  emptyEventForm,
  formatDayHeading,
  formatTimeRange,
  fromEvent,
  toConflictRequest,
  toEventRequest,
  validateEvent,
  writableCongregations,
  type EventForm,
  type FieldErrors,
} from '../calendar/logic';
import { useCalendarEvent, useCalendarMutations } from '../calendar/queries';
import { describeApiError } from '../congregations/form';
import { useCongregations } from '../congregations/queries';
import { today } from '../finance/logic';
import { ErrorAlert, Field } from '../ui/Field';
import { Notice } from '../ui/Notice';
import {
  backLinkClass,
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';
import { Icon } from '../ui/Icon';

/** Cadastro (`/agenda/novo?dia=`) e edição da série (`/agenda/eventos/:id/editar`), com o aviso de conflito (AGE-04). */
export function EventoFormPage() {
  const session = useSession();
  const { id } = useParams();
  if (session.status !== 'authenticated') return null;
  return id === undefined ? (
    <NewEvent user={session.user} />
  ) : (
    <EditEvent user={session.user} id={id} />
  );
}

function NewEvent({ user }: { user: CurrentUser }) {
  const [params] = useSearchParams();
  const congregations = useWritable(user);
  const day = params.get('dia');
  const [start] = useState(() =>
    /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? day! : today(),
  );
  if (congregations === null) return <Loading />;
  // Uma congregação só: já vem escolhida.
  const only = congregations.length === 1 ? congregations[0]!.id : '';
  return (
    <EventFormView
      congregations={congregations}
      initial={emptyEventForm(start, only)}
    />
  );
}

function EditEvent({ user, id }: { user: CurrentUser; id: string }) {
  const query = useCalendarEvent(id);
  const congregations = useWritable(user);
  if (query.isPending || congregations === null) return <Loading />;
  if (query.isError || !query.data.canEdit) {
    return (
      <section className={cardClass}>
        <h1 className="text-xl font-semibold">Evento não encontrado</h1>
        <Link to="/agenda" className={`${backLinkClass} mt-3`}>
          <Icon name="back" />
          Voltar para a agenda
        </Link>
      </section>
    );
  }
  // `key`: trocar de evento sem sair da página recria o formulário.
  return (
    <EventFormView
      key={query.data.id}
      eventId={query.data.id}
      overrides={query.data.overrides.length}
      congregations={congregations}
      initial={fromEvent(query.data)}
    />
  );
}

/** As congregações em que a pessoa cadastra eventos; `null` enquanto a lista não chegou. */
function useWritable(user: CurrentUser) {
  const query = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  if (query.isPending && query.fetchStatus !== 'idle') return null;
  return writableCongregations(
    user,
    (query.data ?? []).filter((c) => c.status === 'ACTIVE'),
  );
}

function Loading() {
  return (
    <p role="status" className="text-sm text-muted">
      Carregando…
    </p>
  );
}

function EventFormView({
  eventId,
  overrides = 0,
  congregations,
  initial,
}: {
  eventId?: string;
  overrides?: number;
  congregations: readonly { id: string; name: string }[];
  initial: EventForm;
}) {
  const navigate = useNavigate();
  const mutations = useCalendarMutations();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [summary, setSummary] = useState<string | null>(null);
  // Conflitos achados para ESTE preenchimento; mudar qualquer campo pede uma nova checagem.
  const [conflicts, setConflicts] = useState<Occurrence[] | null>(null);

  const editing = eventId !== undefined;
  const pending =
    mutations.create.isPending ||
    mutations.update.isPending ||
    mutations.conflicts.isPending;
  const set = <K extends keyof EventForm>(key: K, value: EventForm[K]) => {
    setConflicts(null);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const resetsOverrides =
    editing &&
    overrides > 0 &&
    (form.startDate !== initial.startDate ||
      form.startTime !== initial.startTime ||
      form.frequency !== initial.frequency ||
      form.until !== initial.until);

  const onError = (error: unknown) => {
    if (error instanceof ApiError) {
      const described = describeApiError(error);
      setSummary(described.summary);
      setErrors(described.fields);
    } else {
      setSummary('Não foi possível salvar. Tente novamente.');
    }
  };

  function save() {
    const request = toEventRequest(form);
    const options = {
      onSuccess: () =>
        void navigate(`/agenda?dia=${form.startDate}`, {
          state: { notice: `"${request.title}" foi salvo na agenda.` },
        }),
      onError,
    };
    if (editing) mutations.update.mutate({ id: eventId, request }, options);
    else mutations.create.mutate(request, options);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setSummary(null);
    const found = validateEvent(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setSummary('Corrija os campos destacados e tente de novo.');
      return;
    }
    // Já avisou e a pessoa confirmou: salva assim mesmo (o conflito avisa, não impede).
    if (conflicts !== null) return save();
    mutations.conflicts.mutate(toConflictRequest(form, eventId ?? null), {
      onSuccess: (found) => {
        if (found.length === 0) save();
        else setConflicts(found);
      },
      onError,
    });
  }

  const title = editing ? 'Editar evento' : 'Novo evento';
  return (
    <section
      aria-labelledby="titulo"
      className={`${cardClass} mx-auto max-w-2xl sm:p-6`}
    >
      <h1 id="titulo" className="text-xl font-semibold">
        {title}
      </h1>

      <form
        onSubmit={submit}
        noValidate
        className="mt-5 space-y-5"
        aria-label={title}
      >
        {summary && <ErrorAlert>{summary}</ErrorAlert>}
        {congregations.length === 0 && (
          <ErrorAlert>
            Você não cadastra eventos em nenhuma congregação ativa.
          </ErrorAlert>
        )}

        <Field
          id="congregationId"
          label="Congregação"
          error={errors['congregationId']}
        >
          {(props) => (
            <select
              {...props}
              value={form.congregationId}
              onChange={(e) => set('congregationId', e.target.value)}
              className={fieldClass}
            >
              <option value="">Escolha</option>
              {congregations.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field id="title" label="Título" error={errors['title']}>
          {(props) => (
            <input
              {...props}
              type="text"
              maxLength={120}
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="category" label="Categoria">
            {(props) => (
              <select
                {...props}
                value={form.category}
                onChange={(e) =>
                  set('category', e.target.value as EventCategory)
                }
                className={fieldClass}
              >
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="status" label="Situação">
            {(props) => (
              <select
                {...props}
                value={form.status}
                onChange={(e) => set('status', e.target.value as EventStatus)}
                className={fieldClass}
              >
                {EVENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Quando</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="start-date" label="Início (dia)" error={errors['start']}>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={form.startDate}
                  onChange={(e) => {
                    // Fim no mesmo dia por padrão: andar o início leva o fim junto, se estavam iguais.
                    if (form.endDate === form.startDate) {
                      set('endDate', e.target.value);
                    }
                    set('startDate', e.target.value);
                  }}
                  className={fieldClass}
                />
              )}
            </Field>
            <Field id="start-time" label="Início (hora)">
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
            <Field id="end-date" label="Fim (dia)" error={errors['end']}>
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
            <Field id="end-time" label="Fim (hora)">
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
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="frequency" label="Repetir">
              {(props) => (
                <select
                  {...props}
                  value={form.frequency}
                  onChange={(e) =>
                    set('frequency', e.target.value as RecurrenceFrequency | '')
                  }
                  className={fieldClass}
                >
                  <option value="">Não se repete</option>
                  {RECURRENCE_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {FREQUENCY_LABELS[f]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {form.frequency !== '' && (
              <Field
                id="until"
                label="Repetir até (opcional)"
                hint="Em branco, repete sem data para acabar."
                error={errors['recurrence.until']}
              >
                {(props) => (
                  <input
                    {...props}
                    type="date"
                    value={form.until}
                    min={form.startDate}
                    onChange={(e) => set('until', e.target.value)}
                    className={fieldClass}
                  />
                )}
              </Field>
            )}
          </div>
          {resetsOverrides && (
            <Notice tone="warn">
              Mudar o início ou a repetição desfaz as mudanças feitas em datas
              avulsas deste evento ({overrides}).
            </Notice>
          )}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="location" label="Local" error={errors['location']}>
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
          <Field
            id="department"
            label="Departamento"
            error={errors['department']}
          >
            {(props) => (
              <input
                {...props}
                type="text"
                maxLength={80}
                value={form.department}
                onChange={(e) => set('department', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
        </div>

        <Field
          id="responsible"
          label="Responsável"
          error={errors['responsible']}
        >
          {(props) => (
            <input
              {...props}
              type="text"
              maxLength={120}
              value={form.responsible}
              onChange={(e) => set('responsible', e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>

        <Field id="description" label="Descrição" error={errors['description']}>
          {(props) => (
            <textarea
              {...props}
              rows={3}
              maxLength={2000}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              className={`${fieldClass} h-auto py-2`}
            />
          )}
        </Field>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.isPublic}
            onChange={(e) => set('isPublic', e.target.checked)}
            className="size-5"
          />
          Pode ser divulgado (fora da liderança)
        </label>

        {conflicts && (
          <Notice tone="warn">
            <p className="font-medium">
              Já tem evento no mesmo local e horário:
            </p>
            <ul className="mt-1 list-disc pl-5">
              {conflicts.map((c) => (
                <li key={`${c.eventId}-${c.date}`}>
                  {c.title}, {formatDayHeading(c.start.slice(0, 10))},{' '}
                  {formatTimeRange(c.start, c.end)}
                </li>
              ))}
            </ul>
            <p className="mt-1">
              Mude o local ou o horário, ou salve assim mesmo.
            </p>
          </Notice>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={pending}
          >
            {conflicts
              ? 'Salvar mesmo assim'
              : editing
                ? 'Salvar'
                : 'Cadastrar'}
          </button>
          <Link
            to={editing ? `/agenda/eventos/${eventId}` : '/agenda'}
            className={secondaryButtonClass}
          >
            Cancelar
          </Link>
        </div>
      </form>
    </section>
  );
}
