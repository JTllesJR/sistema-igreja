import type { SchoolClassView, StudentView, TermView } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../auth/http';
import { describeApiError } from '../congregations/form';
import { today } from '../finance/logic';
import { formatDate, formatPhone } from '../members/form';
import {
  isActive,
  validateStudent,
  type StudentForm,
} from '../sunday-school/logic';
import { EndTermDialog } from '../sunday-school/EndTermDialog';
import { MemberSearch, type PickedMember } from '../sunday-school/MemberSearch';
import {
  useClasses,
  useStudents,
  useSundaySchoolMutations,
  useTerms,
} from '../sunday-school/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { Badge, Notice } from '../ui/Notice';
import {
  backLinkClass,
  cardClass,
  fieldClass,
  primaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import { Icon } from '../ui/Icon';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** EBD-C-02 e C-06: uma classe, os alunos matriculados, a matrícula de novos e os professores. */
export function EbdClassePage() {
  const { id = '' } = useParams();
  const classes = useClasses(undefined);

  if (classes.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando…
      </p>
    );
  }
  const found = classes.data?.find((c) => c.id === id);
  if (!found) {
    return (
      <section className={`${cardClass} space-y-3`}>
        <h1 className="text-xl font-semibold">Classe não encontrada</h1>
        {classes.isError && <ErrorAlert>{errorText(classes.error)}</ErrorAlert>}
        <Link to="/ebd" className={backLinkClass}>
          <Icon name="back" />
          Voltar para a EBD
        </Link>
      </section>
    );
  }
  const siblings = (classes.data ?? []).filter(
    (c) => c.congregationId === found.congregationId && c.active,
  );
  return <ClassView key={found.id} schoolClass={found} siblings={siblings} />;
}

type Action =
  | { kind: 'move'; student: StudentView }
  | { kind: 'edit'; student: StudentView }
  | { kind: 'anonymize'; student: StudentView }
  | { kind: 'end-term'; term: TermView };

function ClassView({
  schoolClass,
  siblings,
}: {
  schoolClass: SchoolClassView;
  siblings: SchoolClassView[];
}) {
  const congregationId = schoolClass.congregationId;
  const students = useStudents(congregationId);
  const terms = useTerms(congregationId);
  const [action, setAction] = useState<Action | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [now] = useState(today);
  const canEdit = schoolClass.canEdit;

  const mine = (students.data ?? []).filter(
    (s) => s.classId === schoolClass.id,
  );
  const teachers = (terms.data ?? []).filter(
    (t) => t.role === 'TEACHER' && t.classId === schoolClass.id,
  );
  const since = (s: StudentView) =>
    s.enrollments.find((e) => e.until === null)?.from ?? null;

  return (
    <div className="space-y-5">
      <Link to={`/ebd?congregacao=${congregationId}`} className={backLinkClass}>
        <Icon name="back" />
        Voltar para a EBD
      </Link>

      <ClassHeader schoolClass={schoolClass} />
      {done && <Notice>{done}</Notice>}

      <section aria-labelledby="alunos" className={cardClass}>
        <h2 id="alunos" className="text-lg font-semibold">
          Alunos
        </h2>
        <p className="mt-1 text-sm text-muted">
          Nomes e telefones são dados pessoais: seu acesso a esta lista fica
          registrado.
        </p>
        {students.isPending ? (
          <p role="status" className="mt-3 text-sm text-muted">
            Carregando…
          </p>
        ) : students.isError ? (
          <div className="mt-3">
            <ErrorAlert>{errorText(students.error)}</ErrorAlert>
          </div>
        ) : mine.length === 0 ? (
          <p className="mt-3 text-sm text-soft-ink">
            Nenhum aluno nesta classe.
          </p>
        ) : (
          <ul
            aria-label="Alunos da classe"
            className="mt-3 divide-y divide-hairline"
          >
            {mine.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-start justify-between gap-2 py-2.5"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {s.name ?? 'Membro anonimizado'}{' '}
                    {s.kind === 'GUEST' && <Badge>Não membro</Badge>}
                  </p>
                  <p className="text-xs text-muted">
                    {[
                      since(s) && `desde ${formatDate(since(s))}`,
                      s.phone && formatPhone(s.phone),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={smallButtonClass}
                      onClick={() => setAction({ kind: 'move', student: s })}
                    >
                      Mudar de classe ou saída
                    </button>
                    {s.kind === 'GUEST' && (
                      <>
                        <button
                          type="button"
                          className={smallButtonClass}
                          onClick={() =>
                            setAction({ kind: 'edit', student: s })
                          }
                        >
                          Corrigir dados
                        </button>
                        <button
                          type="button"
                          className={smallButtonClass}
                          onClick={() =>
                            setAction({ kind: 'anonymize', student: s })
                          }
                        >
                          Apagar dados
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && schoolClass.active && (
          <NewStudentForm schoolClass={schoolClass} onDone={setDone} />
        )}
      </section>

      <section aria-labelledby="professores" className={cardClass}>
        <h2 id="professores" className="text-lg font-semibold">
          Professores
        </h2>
        {terms.isPending ? (
          <p role="status" className="mt-3 text-sm text-muted">
            Carregando…
          </p>
        ) : teachers.length === 0 ? (
          <p className="mt-3 text-sm text-soft-ink">Nenhum professor ainda.</p>
        ) : (
          <ul
            aria-label="Professores da classe"
            className="mt-3 divide-y divide-hairline"
          >
            {teachers.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <p className="font-medium">
                    {t.memberName ?? 'Membro anonimizado'}
                  </p>
                  <p className="text-xs text-muted">
                    desde {formatDate(t.from)}
                    {t.until && ` até ${formatDate(t.until)}`}
                  </p>
                </div>
                {isActive(t, now) ? (
                  t.canEdit && (
                    <button
                      type="button"
                      className={smallButtonClass}
                      onClick={() => setAction({ kind: 'end-term', term: t })}
                    >
                      Encerrar
                    </button>
                  )
                ) : (
                  <Badge>
                    {t.until && t.until < now ? 'Encerrado' : 'Futuro'}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && schoolClass.active && (
          <NewTeacherForm schoolClass={schoolClass} onDone={setDone} />
        )}
      </section>

      {action?.kind === 'move' && (
        <MoveDialog
          student={action.student}
          current={schoolClass}
          siblings={siblings}
          onClose={() => setAction(null)}
          onDone={setDone}
        />
      )}
      {action?.kind === 'edit' && (
        <EditGuestDialog
          student={action.student}
          onClose={() => setAction(null)}
          onDone={setDone}
        />
      )}
      {action?.kind === 'anonymize' && (
        <AnonymizeDialog
          student={action.student}
          onClose={() => setAction(null)}
          onDone={setDone}
        />
      )}
      {action?.kind === 'end-term' && (
        <EndTermDialog
          term={action.term}
          onClose={() => setAction(null)}
          onDone={setDone}
        />
      )}
    </div>
  );
}

function ClassHeader({ schoolClass }: { schoolClass: SchoolClassView }) {
  const { updateClass } = useSundaySchoolMutations();
  const [name, setName] = useState(schoolClass.name);
  const [error, setError] = useState<string | null>(null);
  const save = (active: boolean) => {
    if (name.trim().length < 2) return setError('Informe o nome da classe.');
    setError(null);
    updateClass.mutate(
      { id: schoolClass.id, request: { name: name.trim(), active } },
      { onError: (e) => setError(errorText(e)) },
    );
  };

  return (
    <section aria-labelledby="titulo" className={cardClass}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 id="titulo" className="text-xl font-semibold">
          Classe {schoolClass.name}
        </h1>
        {!schoolClass.active && <Badge>Arquivada</Badge>}
      </div>
      {schoolClass.canEdit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(schoolClass.active);
          }}
          noValidate
          aria-label="Renomear classe"
          className="mt-4 flex flex-wrap items-end gap-2"
        >
          <div className="min-w-56 flex-1">
            <Field
              id="classe-nome"
              label="Nome da classe"
              error={error ?? undefined}
            >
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
            className={smallButtonClass}
            disabled={updateClass.isPending}
          >
            Renomear
          </button>
          <button
            type="button"
            className={smallButtonClass}
            disabled={updateClass.isPending}
            onClick={() => save(!schoolClass.active)}
          >
            {schoolClass.active ? 'Arquivar' : 'Reativar'}
          </button>
        </form>
      )}
    </section>
  );
}

function NewStudentForm({
  schoolClass,
  onDone,
}: {
  schoolClass: SchoolClassView;
  onDone: (message: string) => void;
}) {
  const { createStudent } = useSundaySchoolMutations();
  const empty = (): StudentForm => ({
    kind: 'MEMBER',
    memberId: null,
    name: '',
    phone: '',
    from: today(),
  });
  const [form, setForm] = useState(empty);
  const [member, setMember] = useState<PickedMember | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateStudent({ ...form, memberId: member?.id ?? null });
    setErrors(found);
    if (Object.keys(found).length > 0) return setSummary(null);
    const guest = form.kind === 'GUEST';
    createStudent.mutate(
      {
        congregationId: schoolClass.congregationId,
        classId: schoolClass.id,
        from: form.from,
        memberId: guest ? null : member!.id,
        name: guest ? form.name.trim() : null,
        phone: guest && form.phone.trim() !== '' ? form.phone.trim() : null,
      },
      {
        onSuccess: () => {
          onDone(
            `${guest ? form.name.trim() : member!.fullName} foi matriculado(a) na classe ${schoolClass.name}.`,
          );
          setForm(empty());
          setMember(null);
          setSummary(null);
        },
        onError: (e) => {
          if (e instanceof ApiError) {
            const described = describeApiError(e);
            setSummary(described.summary);
            setErrors(described.fields);
          } else setSummary(errorText(e));
        },
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Matricular aluno"
      className="mt-4 space-y-4 border-t border-hairline pt-4"
    >
      <h3 className="font-semibold">Matricular aluno</h3>
      {summary && <ErrorAlert>{summary}</ErrorAlert>}
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="sr-only">O aluno é membro?</legend>
        {(
          [
            ['MEMBER', 'É membro'],
            ['GUEST', 'Não é membro'],
          ] as const
        ).map(([kind, label]) => (
          <label key={kind} className="flex items-center gap-2">
            <input
              type="radio"
              name="tipo-aluno"
              className="size-5"
              checked={form.kind === kind}
              onChange={() => setForm((f) => ({ ...f, kind }))}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {form.kind === 'MEMBER' ? (
        <MemberSearch
          id="aluno-membro"
          label="Membro"
          congregationId={schoolClass.congregationId}
          member={member}
          error={errors['memberId']}
          onChange={setMember}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="aluno-nome" label="Nome" error={errors['name']}>
            {(props) => (
              <input
                {...props}
                type="text"
                maxLength={150}
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                className={fieldClass}
              />
            )}
          </Field>
          <Field
            id="aluno-telefone"
            label="Telefone (opcional)"
            error={errors['phone']}
          >
            {(props) => (
              <input
                {...props}
                type="tel"
                autoComplete="off"
                value={form.phone}
                onChange={(e) =>
                  setForm((f) => ({ ...f, phone: e.target.value }))
                }
                className={fieldClass}
              />
            )}
          </Field>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Field id="aluno-desde" label="Na classe desde" error={errors['from']}>
          {(props) => (
            <input
              {...props}
              type="date"
              value={form.from}
              onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))}
              className={fieldClass}
            />
          )}
        </Field>
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={createStudent.isPending}
        >
          Matricular
        </button>
      </div>
    </form>
  );
}

function NewTeacherForm({
  schoolClass,
  onDone,
}: {
  schoolClass: SchoolClassView;
  onDone: (message: string) => void;
}) {
  const { startTerm } = useSundaySchoolMutations();
  const [member, setMember] = useState<PickedMember | null>(null);
  const [from, setFrom] = useState(today);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!member) return setError('Escolha o membro.');
    setError(null);
    startTerm.mutate(
      {
        congregationId: schoolClass.congregationId,
        role: 'TEACHER',
        memberId: member.id,
        classId: schoolClass.id,
        from,
        until: null,
      },
      {
        onSuccess: () => {
          onDone(`${member.fullName} agora é professor(a) da classe.`);
          setMember(null);
        },
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Novo professor"
      className="mt-4 space-y-4 border-t border-hairline pt-4"
    >
      <h3 className="font-semibold">Novo professor</h3>
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <MemberSearch
        id="professor-membro"
        label="Professor(a)"
        congregationId={schoolClass.congregationId}
        member={member}
        onChange={setMember}
      />
      <div className="flex flex-wrap items-end gap-2">
        <Field id="professor-desde" label="Desde">
          {(props) => (
            <input
              {...props}
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={startTerm.isPending}
        >
          Adicionar professor
        </button>
      </div>
    </form>
  );
}

function MoveDialog({
  student,
  current,
  siblings,
  onClose,
  onDone,
}: {
  student: StudentView;
  current: SchoolClassView;
  siblings: SchoolClassView[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { moveStudent } = useSundaySchoolMutations();
  const others = siblings.filter((c) => c.id !== current.id);
  // '' = sair da EBD.
  const [target, setTarget] = useState(others[0]?.id ?? '');
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const name = student.name ?? 'O aluno';
  const leaving = target === '';

  return (
    <ConfirmDialog
      open
      title={`Mudar ${name} de classe`}
      confirmLabel={leaving ? 'Registrar a saída' : 'Mudar de classe'}
      tone={leaving ? 'danger' : 'primary'}
      pending={moveStudent.isPending}
      onClose={onClose}
      onConfirm={() =>
        moveStudent.mutate(
          {
            id: student.id,
            request: { classId: leaving ? null : target, date },
          },
          {
            onSuccess: () => {
              onDone(
                leaving
                  ? `${name} saiu da EBD em ${formatDate(date)}.`
                  : `${name} foi para a classe ${others.find((c) => c.id === target)?.name}.`,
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
        O histórico fica: os domingos que já passaram continuam contando {name}{' '}
        na classe {current.name}.
      </p>
      <Field id="mudar-destino" label="Para">
        {(props) => (
          <select
            {...props}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className={fieldClass}
          >
            {others.map((c) => (
              <option key={c.id} value={c.id}>
                Classe {c.name}
              </option>
            ))}
            <option value="">Sair da EBD</option>
          </select>
        )}
      </Field>
      <Field
        id="mudar-data"
        label={leaving ? 'Último dia na classe' : 'Na classe nova desde'}
      >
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
    </ConfirmDialog>
  );
}

function EditGuestDialog({
  student,
  onClose,
  onDone,
}: {
  student: StudentView;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { updateGuest } = useSundaySchoolMutations();
  const [name, setName] = useState(student.name ?? '');
  const [phone, setPhone] = useState(student.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Corrigir dados do aluno"
      confirmLabel="Salvar"
      pending={updateGuest.isPending}
      onClose={onClose}
      onConfirm={() =>
        updateGuest.mutate(
          {
            id: student.id,
            request: {
              name: name.trim(),
              phone: phone.trim() === '' ? null : phone.trim(),
            },
          },
          {
            onSuccess: () => {
              onDone('Dados do aluno corrigidos.');
              onClose();
            },
            onError: (e) => setError(errorText(e)),
          },
        )
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <Field id="corrigir-nome" label="Nome">
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={150}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      <Field id="corrigir-telefone" label="Telefone (opcional)">
        {(props) => (
          <input
            {...props}
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}

function AnonymizeDialog({
  student,
  onClose,
  onDone,
}: {
  student: StudentView;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { anonymizeStudent } = useSundaySchoolMutations();
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Apagar os dados do aluno?"
      confirmLabel="Apagar os dados"
      tone="danger"
      pending={anonymizeStudent.isPending}
      onClose={onClose}
      onConfirm={() =>
        anonymizeStudent.mutate(student.id, {
          onSuccess: () => {
            onDone('Os dados do aluno foram apagados.');
            onClose();
          },
          onError: (e) => setError(errorText(e)),
        })
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        O nome de {student.name} vira "Aluno removido" e o telefone some. Não dá
        para desfazer. A presença nos domingos continua nas contas, sem o nome.
      </p>
    </ConfirmDialog>
  );
}
