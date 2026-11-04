import { useState, type ReactNode } from 'react';
import { ApiError } from '../auth/http';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { fieldClass } from '../ui/styles';

/**
 * Cancelar com motivo (venda ou recebimento de fiado): nada se apaga, o cancelamento fica registrado com o porquê
 * (ADR 0027, item 9). `onConfirm` devolve a promessa da API; o erro dela aparece aqui mesmo.
 */
export function ReasonDialog({
  title,
  confirmLabel,
  children,
  pending,
  onConfirm,
  onClose,
}: {
  title: string;
  confirmLabel: string;
  children: ReactNode;
  pending: boolean;
  onConfirm: (reason: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    if (reason.trim().length < 3) {
      setError('Diga o motivo (ao menos 3 letras).');
      return;
    }
    onConfirm(reason.trim()).then(onClose, (e: unknown) =>
      setError(
        e instanceof ApiError
          ? e.message
          : 'Não foi possível cancelar. Tente novamente.',
      ),
    );
  }

  return (
    <ConfirmDialog
      open
      title={title}
      confirmLabel={confirmLabel}
      tone="danger"
      pending={pending}
      onClose={onClose}
      onConfirm={confirm}
    >
      {children}
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <Field id="cancelamento-motivo" label="Motivo">
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={200}
            autoComplete="off"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
