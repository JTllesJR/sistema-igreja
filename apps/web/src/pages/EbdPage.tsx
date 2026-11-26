import type { CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import {
  CongregationSelect,
  useCongregationChoice,
} from '../sunday-school/CongregationChoice';
import { today } from '../finance/logic';
import { brDate, lastSunday } from '../sunday-school/logic';
import {
  useClasses,
  useLessons,
  useStudents,
  useSundaySchoolMutations,
} from '../sunday-school/queries';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import { ActionMenu } from '../ui/MobileSheets';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** EBD-C-01 e EBD-01: as classes da EBD de uma congregação (com quantos alunos), os domingos e o caminho para os cargos. */
export function EbdPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <EbdScreen user={session.user} />;
}

function EbdScreen({ user }: { user: CurrentUser }) {
  const choice = useCongregationChoice(user);
  const congregationId = choice.selected?.id ?? null;
  const classes = useClasses(congregationId);
  const students = useStudents(congregationId);

  const enrolled = new Map<string, number>();
  for (const s of students.data ?? []) {
    if (s.classId) enrolled.set(s.classId, (enrolled.get(s.classId) ?? 0) + 1);
  }
  const suffix = congregationId ? `?congregacao=${congregationId}` : '';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">Escola Bíblica Dominical</h1>
          <p className="mt-1 text-sm text-muted">
            Classes, alunos, professores e cargos
            {choice.selected ? ` da ${choice.selected.name}` : ''}.
          </p>
        </div>
        <ActionMenu label="Gerenciar" icon="more">
          <Link to={`/ebd/cargos${suffix}`} className={secondaryButtonClass}>
            Cargos e mandatos
          </Link>
          <Link to={`/ebd/caixa${suffix}`} className={secondaryButtonClass}>
            Caixa
          </Link>
          <Link to={`/ebd/revistas${suffix}`} className={secondaryButtonClass}>
            Revistas
          </Link>
        </ActionMenu>
      </div>

      <CongregationSelect choice={choice} />

      {choice.loading ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : congregationId === null ? (
        <Notice>Você não acompanha a EBD de nenhuma congregação.</Notice>
      ) : (
        <section aria-labelledby="classes" className={cardClass}>
          <h2 id="classes" className="text-lg font-semibold">
            Classes
          </h2>
          {classes.isPending ? (
            <p role="status" className="mt-3 text-sm text-muted">
              Carregando…
            </p>
          ) : classes.isError ? (
            <div className="mt-3">
              <ErrorAlert>{errorText(classes.error)}</ErrorAlert>
            </div>
          ) : classes.data.length === 0 ? (
            <p className="mt-3 text-sm text-soft-ink">
              Nenhuma classe ainda.
              {choice.canWrite && ' Cadastre a primeira abaixo.'}
            </p>
          ) : (
            <ul
              aria-label="Lista de classes"
              className="mt-3 divide-y divide-hairline"
            >
              {classes.data.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-0.5"
                >
                  <Link
                    to={`/ebd/classes/${c.id}`}
                    className="inline-flex min-h-11 items-center font-medium underline-offset-2 hover:underline"
                  >
                    {c.name}
                  </Link>
                  <span className="flex items-center gap-2 text-sm text-muted">
                    {!c.active && <Badge>Arquivada</Badge>}
                    {students.data &&
                      `${enrolled.get(c.id) ?? 0} ${(enrolled.get(c.id) ?? 0) === 1 ? 'aluno' : 'alunos'}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {choice.canWrite && <NewClassForm congregationId={congregationId} />}
        </section>
      )}

      {congregationId !== null && (
        <LessonsSection congregationId={congregationId} />
      )}
    </div>
  );
}

/** EBD-01: abrir um domingo (o de hoje ou o último, por padrão) e os domingos recentes, abertos ou fechados. */
function LessonsSection({ congregationId }: { congregationId: string }) {
  const navigate = useNavigate();
  const lessons = useLessons(congregationId);
  const [date, setDate] = useState(() => lastSunday(today()));
  const link = (d: string) =>
    `/ebd/domingos/${d}?congregacao=${congregationId}`;

  return (
    <section aria-labelledby="domingos" className={cardClass}>
      <h2 id="domingos" className="text-lg font-semibold">
        Domingos
      </h2>
      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        aria-label="Abrir um domingo"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{4}-\d{2}-\d{2}$/.test(date)) void navigate(link(date));
        }}
      >
        <Field id="domingo-data" label="Data">
          {(props) => (
            <input
              {...props}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <button type="submit" className={primaryButtonClass}>
          Abrir o domingo
        </button>
      </form>
      {lessons.data && lessons.data.length > 0 && (
        <ul
          aria-label="Domingos recentes"
          className="mt-4 divide-y divide-hairline"
        >
          {lessons.data.map((l) => (
            <li
              key={l.date}
              className="flex flex-wrap items-center justify-between gap-2 py-0.5"
            >
              <Link
                to={link(l.date)}
                className="inline-flex min-h-11 items-center font-medium underline-offset-2 hover:underline"
              >
                {brDate(l.date)}
              </Link>
              <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                {l.present} presentes · {l.visitors} visitantes ·{' '}
                {formatMoney(l.offeringCents)}
                <Badge tone={l.status === 'CLOSED' ? 'done' : 'wait'}>
                  {l.status === 'CLOSED' ? 'Fechado' : 'Aberto'}
                </Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NewClassForm({ congregationId }: { congregationId: string }) {
  const { createClass } = useSundaySchoolMutations();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError('Informe o nome da classe.');
    setError(null);
    createClass.mutate(
      { congregationId, name: name.trim() },
      {
        onSuccess: () => setName(''),
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Cadastro de classe"
      className="mt-4 flex flex-wrap items-end gap-2 border-t border-hairline pt-4"
    >
      <div className="min-w-56 flex-1">
        <Field id="nova-classe" label="Nova classe" error={error ?? undefined}>
          {(props) => (
            <input
              {...props}
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
      </div>
      <button
        type="submit"
        className={primaryButtonClass}
        disabled={createClass.isPending}
      >
        Cadastrar classe
      </button>
    </form>
  );
}
