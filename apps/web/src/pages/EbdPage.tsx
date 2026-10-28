import type { CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import {
  CongregationSelect,
  useCongregationChoice,
} from '../sunday-school/CongregationChoice';
import {
  useClasses,
  useStudents,
  useSundaySchoolMutations,
} from '../sunday-school/queries';
import { ErrorAlert, Field } from '../ui/Field';
import { Badge, Notice } from '../ui/Notice';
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

/** EBD-C-01: as classes da EBD de uma congregação, com quantos alunos cada uma tem, e o caminho para os cargos. */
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
        <div>
          <h1 className="text-xl font-semibold">Escola Bíblica Dominical</h1>
          <p className="mt-1 text-sm text-muted">
            Classes, alunos, professores e cargos
            {choice.selected ? ` da ${choice.selected.name}` : ''}.
          </p>
        </div>
        <Link to={`/ebd/cargos${suffix}`} className={secondaryButtonClass}>
          Cargos e mandatos
        </Link>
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
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <Link
                    to={`/ebd/classes/${c.id}`}
                    className="font-medium underline-offset-2 hover:underline"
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
    </div>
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
