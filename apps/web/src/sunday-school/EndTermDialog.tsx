import type { TermView } from '@igreja/contracts';
import { useState } from 'react';
import { ApiError } from '../auth/http';
import { today } from '../finance/logic';
import { formatDate } from '../members/form';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { fieldClass } from '../ui/styles';
import { useSundaySchoolMutations } from './queries';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** Encerrar um mandato (cargo ou professor): a data é o último dia; o histórico fica. */
export function EndTermDialog({
  term,
  onClose,
  onDone,
}: {
  term: TermView;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { endTerm } = useSundaySchoolMutations();
  const [until, setUntil] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const name = term.memberName ?? 'o membro';
  return (
    <ConfirmDialog
      open
      title={`Encerrar o mandato de ${name}?`}
      confirmLabel="Encerrar"
      tone="danger"
      pending={endTerm.isPending}
      onClose={onClose}
      onConfirm={() =>
        endTerm.mutate(
          { id: term.id, until },
          {
            onSuccess: () => {
              onDone(`Mandato de ${name} encerrado em ${formatDate(until)}.`);
              onClose();
            },
            onError: (e) => setError(errorText(e)),
          },
        )
      }
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        O mandato fica no histórico; os relatórios dos domingos até essa data
        continuam mostrando {name}.
      </p>
      <Field id="encerrar-data" label="Último dia">
        {(props) => (
          <input
            {...props}
            type="date"
            value={until}
            min={term.from}
            onChange={(e) => setUntil(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
