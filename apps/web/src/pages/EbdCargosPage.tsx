import type { CurrentUser, TermRole, TermView } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { today } from '../finance/logic';
import { formatDate } from '../members/form';
import {
  CongregationSelect,
  useCongregationChoice,
} from '../sunday-school/CongregationChoice';
import { EndTermDialog } from '../sunday-school/EndTermDialog';
import { OFFICE_ROLES, ROLE_LABELS, officeBoard } from '../sunday-school/logic';
import { MemberSearch, type PickedMember } from '../sunday-school/MemberSearch';
import { useSundaySchoolMutations, useTerms } from '../sunday-school/queries';
import { ErrorAlert, Field } from '../ui/Field';
import { Notice } from '../ui/Notice';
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

/**
 * EBD-C-03 a C-05: quem ocupa cada cargo da EBD hoje e quem ocupou antes. Trocar alguém é encerrar o mandato e abrir
 * outro; o Relatório Dominical usa quem estava no cargo NAQUELE domingo (ADR 0025, item 3).
 */
export function EbdCargosPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <OfficesScreen user={session.user} />;
}

function OfficesScreen({ user }: { user: CurrentUser }) {
  const choice = useCongregationChoice(user);
  const congregationId = choice.selected?.id ?? null;
  const terms = useTerms(congregationId);
  const [now] = useState(today);
  const [ending, setEnding] = useState<TermView | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const board = officeBoard(terms.data ?? [], now);

  return (
    <div className="space-y-5">
      <Link
        to={congregationId ? `/ebd?congregacao=${congregationId}` : '/ebd'}
        className={backLinkClass}
      >
        <Icon name="back" />
        Voltar para a EBD
      </Link>
      <div>
        <h1 className="text-xl font-semibold">Cargos e mandatos da EBD</h1>
        <p className="mt-1 text-sm text-muted">
          Superintendentes e secretário(a). Os professores ficam em cada classe.
        </p>
      </div>
      <CongregationSelect choice={choice} />
      {done && <Notice>{done}</Notice>}

      {terms.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : terms.isError ? (
        <ErrorAlert>{errorText(terms.error)}</ErrorAlert>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {board.map(({ role, current, past }) => (
            <section
              key={role}
              aria-labelledby={`cargo-${role}`}
              className={cardClass}
            >
              <h2 id={`cargo-${role}`} className="font-semibold">
                {ROLE_LABELS[role]}
              </h2>
              {current ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {current.memberName ?? 'Membro anonimizado'}
                    </p>
                    <p className="text-xs text-muted">
                      desde {formatDate(current.from)}
                      {current.until && ` até ${formatDate(current.until)}`}
                    </p>
                  </div>
                  {current.canEdit && (
                    <button
                      type="button"
                      className={smallButtonClass}
                      onClick={() => setEnding(current)}
                    >
                      Encerrar mandato
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-sm text-soft-ink">Vago.</p>
              )}
              {past.length > 0 && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer py-3 text-muted">
                    Anteriores ({past.length})
                  </summary>
                  <ul className="mt-1 space-y-1">
                    {past.map((t) => (
                      <li key={t.id}>
                        {t.memberName ?? 'Membro anonimizado'}:{' '}
                        {formatDate(t.from)} a{' '}
                        {t.until ? formatDate(t.until) : 'hoje'}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          ))}
        </div>
      )}

      {choice.canWrite && congregationId && (
        <NewTermForm congregationId={congregationId} onDone={setDone} />
      )}
      {ending && (
        <EndTermDialog
          term={ending}
          onClose={() => setEnding(null)}
          onDone={setDone}
        />
      )}
    </div>
  );
}

function NewTermForm({
  congregationId,
  onDone,
}: {
  congregationId: string;
  onDone: (message: string) => void;
}) {
  const { startTerm } = useSundaySchoolMutations();
  const [role, setRole] = useState<TermRole>('SUPERINTENDENT_1');
  const [member, setMember] = useState<PickedMember | null>(null);
  const [from, setFrom] = useState(today);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!member) return setError('Escolha o membro.');
    setError(null);
    startTerm.mutate(
      {
        congregationId,
        role,
        memberId: member.id,
        classId: null,
        from,
        until: null,
      },
      {
        onSuccess: () => {
          onDone(`${member.fullName} agora é ${ROLE_LABELS[role]}.`);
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
      aria-labelledby="novo-mandato"
      className={`${cardClass} space-y-4`}
    >
      <h2 id="novo-mandato" className="text-lg font-semibold">
        Novo mandato
      </h2>
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="mandato-cargo" label="Cargo">
          {(props) => (
            <select
              {...props}
              value={role}
              onChange={(e) => setRole(e.target.value as TermRole)}
              className={fieldClass}
            >
              {OFFICE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field id="mandato-desde" label="Desde">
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
      </div>
      <MemberSearch
        id="mandato-membro"
        label="Membro"
        congregationId={congregationId}
        member={member}
        onChange={setMember}
      />
      <button
        type="submit"
        className={primaryButtonClass}
        disabled={startTerm.isPending}
      >
        Abrir mandato
      </button>
    </form>
  );
}
