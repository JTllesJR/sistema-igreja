import type { CurrentUser, LessonView } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { useCongregationChoice } from '../sunday-school/CongregationChoice';
import { brDate } from '../sunday-school/logic';
import { useLesson, useSundaySchoolMutations } from '../sunday-school/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { parseMoney, maskMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  backLinkClass,
  cardClass,
  dangerOutlineButtonClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';
import { Icon } from '../ui/Icon';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** Oferta: vazio ou zero valem zero (classe sem oferta); o resto passa pela leitura estrita de dinheiro. */
const offeringOf = (text: string): number | null =>
  /^\s*(R\$\s*)?0*([,.]0*)?\s*$/.test(text) ? 0 : parseMoney(text);

/** EBD-01 a 05: o domingo de uma congregação, com a chamada por classe, o fechamento e a reabertura. */
export function EbdDomingoPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <LessonScreen user={session.user} />;
}

function LessonScreen({ user }: { user: CurrentUser }) {
  const { date = '' } = useParams();
  const choice = useCongregationChoice(user);
  const congregationId = choice.selected?.id ?? null;
  const lesson = useLesson(congregationId, date);
  const [done, setDone] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'close' | 'reopen' | null>(null);
  const back = `/ebd?congregacao=${congregationId ?? ''}`;

  if (choice.loading || lesson.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando…
      </p>
    );
  }
  if (lesson.isError || !lesson.data) {
    return (
      <section className={`${cardClass} space-y-3`}>
        <h1 className="text-xl font-semibold">Domingo não encontrado</h1>
        {lesson.isError && <ErrorAlert>{errorText(lesson.error)}</ErrorAlert>}
        <Link to={back} className={backLinkClass}>
          <Icon name="back" />
          Voltar para a EBD
        </Link>
      </section>
    );
  }
  const data = lesson.data;
  const closed = data.status === 'CLOSED';
  const anyRecorded = data.classes.some((c) => c.record !== null);

  return (
    <div className="space-y-5">
      <Link to={back} className={backLinkClass}>
        <Icon name="back" />
        Voltar para a EBD
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">Domingo {brDate(date)}</h1>
            <Badge tone={closed ? 'done' : 'wait'}>
              {closed ? 'Fechado' : 'Aberto'}
            </Badge>
          </div>
          {choice.selected && (
            <p className="mt-1 text-sm text-muted">{choice.selected.name}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {anyRecorded && (
            <Link
              to={`/ebd/domingos/${date}/relatorio?congregacao=${data.congregationId}`}
              className={secondaryButtonClass}
            >
              Relatório Dominical
            </Link>
          )}
          {data.canClose && !closed && anyRecorded && (
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => setDialog('close')}
            >
              Fechar o domingo
            </button>
          )}
          {data.canClose && closed && (
            <button
              type="button"
              className={dangerOutlineButtonClass}
              onClick={() => setDialog('reopen')}
            >
              Reabrir
            </button>
          )}
        </div>
      </div>

      {done && <Notice>{done}</Notice>}
      {closed && (
        <Notice>
          Este domingo está fechado: os lançamentos não mudam mais. Para
          corrigir, quem fecha reabre com um motivo.
        </Notice>
      )}
      {!closed && data.reopenReason && (
        <Notice tone="warn">Reaberto: {data.reopenReason}</Notice>
      )}
      <p className="text-sm text-muted">
        Nomes de alunos são dados pessoais: seu acesso a esta chamada fica
        registrado.
      </p>

      {data.classes.length === 0 ? (
        <Notice>Nenhuma classe cadastrada nesta congregação.</Notice>
      ) : (
        data.classes.map((c) => (
          <ClassRoll
            key={`${c.classId}-${closed}`}
            date={date}
            entry={c}
            editable={data.canWrite && !closed}
            onDone={setDone}
          />
        ))
      )}

      {dialog === 'close' && (
        <CloseDialog
          lesson={data}
          onClose={() => setDialog(null)}
          onDone={setDone}
        />
      )}
      {dialog === 'reopen' && (
        <ReopenDialog
          lesson={data}
          onClose={() => setDialog(null)}
          onDone={setDone}
        />
      )}
    </div>
  );
}

function ClassRoll({
  date,
  entry,
  editable,
  onDone,
}: {
  date: string;
  entry: LessonView['classes'][number];
  editable: boolean;
  onDone: (message: string) => void;
}) {
  const { recordClass } = useSundaySchoolMutations();
  const [present, setPresent] = useState(
    () => new Set(entry.record?.presentStudentIds ?? []),
  );
  const [visitors, setVisitors] = useState(String(entry.record?.visitors ?? 0));
  const [offering, setOffering] = useState(
    entry.record?.offeringCents
      ? maskMoney(String(entry.record.offeringCents))
      : '',
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const prefix = `classe-${entry.classId}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const visitorsCount = Number(visitors);
    if (!/^\d+$/.test(visitors.trim()) || visitorsCount > 9_999) {
      found['visitors'] = 'Informe o número de visitantes (zero ou mais).';
    }
    const cents = offeringOf(offering);
    if (cents === null)
      found['offeringCents'] =
        'Valor inválido: maior que o limite de um lançamento.';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    recordClass.mutate(
      {
        date,
        classId: entry.classId,
        request: {
          presentStudentIds: [...present],
          visitors: visitorsCount,
          offeringCents: cents!,
        },
      },
      {
        onSuccess: () => onDone(`Classe ${entry.name} lançada.`),
        onError: (e) => setErrors({ form: errorText(e) }),
      },
    );
  }

  const toggle = (id: string) =>
    setPresent((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section aria-labelledby={`${prefix}-titulo`} className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${prefix}-titulo`} className="text-lg font-semibold">
          Classe {entry.name}
        </h2>
        {entry.record && <Badge tone="done">Lançada</Badge>}
      </div>
      <form
        onSubmit={submit}
        noValidate
        aria-label={`Lançamento da classe ${entry.name}`}
        className="mt-3 space-y-4"
      >
        {errors['form'] && <ErrorAlert>{errors['form']}</ErrorAlert>}
        <fieldset disabled={!editable}>
          <legend className="text-sm font-medium">
            Chamada ({present.size} de {entry.students.length} presentes)
          </legend>
          {entry.students.length === 0 ? (
            <p className="mt-1 text-sm text-soft-ink">
              Nenhum aluno matriculado nesta data.
            </p>
          ) : (
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {entry.students.map((s) => (
                <li key={s.id}>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={present.has(s.id)}
                      onChange={() => toggle(s.id)}
                    />
                    {s.name ?? 'Membro anonimizado'}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <div className="flex flex-wrap items-end gap-3">
          <Field
            id={`${prefix}-visitantes`}
            label="Visitantes"
            error={errors['visitors']}
          >
            {(props) => (
              <input
                {...props}
                inputMode="numeric"
                disabled={!editable}
                value={visitors}
                onChange={(e) => setVisitors(e.target.value)}
                className={`${fieldClass} w-32`}
              />
            )}
          </Field>
          <Field
            id={`${prefix}-oferta`}
            label="Oferta (R$)"
            hint="Em branco = sem oferta."
            error={errors['offeringCents']}
          >
            {(props) => (
              <input
                {...props}
                inputMode="numeric"
                placeholder="0,00"
                autoComplete="off"
                disabled={!editable}
                value={offering}
                onChange={(e) => setOffering(maskMoney(e.target.value))}
                className={`${fieldClass} w-40`}
              />
            )}
          </Field>
          {editable && (
            <button
              type="submit"
              className={primaryButtonClass}
              disabled={recordClass.isPending}
            >
              Salvar a classe
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

function CloseDialog({
  lesson,
  onClose,
  onDone,
}: {
  lesson: LessonView;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { closeLesson } = useSundaySchoolMutations();
  const [error, setError] = useState<string | null>(null);
  const missing = lesson.classes.filter((c) => c.record === null);
  return (
    <ConfirmDialog
      open
      title="Fechar o domingo?"
      confirmLabel="Fechar"
      pending={closeLesson.isPending}
      onClose={onClose}
      onConfirm={() =>
        closeLesson.mutate(
          { congregationId: lesson.congregationId, date: lesson.date },
          {
            onSuccess: () => {
              onDone(`Domingo ${brDate(lesson.date)} fechado.`);
              onClose();
            },
            onError: (e) => setError(errorText(e)),
          },
        )
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        Depois de fechado, nada muda. Para corrigir, será preciso reabrir com um
        motivo.
      </p>
      {missing.length > 0 && (
        <p>Ainda sem lançamento: {missing.map((c) => c.name).join(', ')}.</p>
      )}
    </ConfirmDialog>
  );
}

function ReopenDialog({
  lesson,
  onClose,
  onDone,
}: {
  lesson: LessonView;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { reopenLesson } = useSundaySchoolMutations();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Reabrir o domingo?"
      confirmLabel="Reabrir"
      tone="danger"
      pending={reopenLesson.isPending}
      onClose={onClose}
      onConfirm={() => {
        if (reason.trim().length < 3) return setError('Diga o motivo.');
        reopenLesson.mutate(
          {
            congregationId: lesson.congregationId,
            date: lesson.date,
            reason: reason.trim(),
          },
          {
            onSuccess: () => {
              onDone(`Domingo ${brDate(lesson.date)} reaberto.`);
              onClose();
            },
            onError: (e) => setError(errorText(e)),
          },
        );
      }}
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>A reabertura fica registrada, com o motivo.</p>
      <Field id="reabrir-motivo" label="Motivo">
        {(props) => (
          <textarea
            {...props}
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${fieldClass} h-auto py-2`}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
