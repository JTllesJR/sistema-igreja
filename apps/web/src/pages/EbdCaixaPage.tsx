import type { CashLine, CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { today } from '../finance/logic';
import {
  CongregationSelect,
  useCongregationChoice,
} from '../sunday-school/CongregationChoice';
import { brDate } from '../sunday-school/logic';
import { useCash, useSundaySchoolMutations } from '../sunday-school/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { MoneyField } from '../ui/MoneyField';
import { formatMoney, parseMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  backLinkClass,
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';
import { Icon } from '../ui/Icon';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

const KIND_LABELS: Record<CashLine['kind'], string> = {
  OFFERING: 'Ofertas do domingo',
  INCOME: 'Entrada',
  EXPENSE: 'Saída',
  REVERSAL: 'Estorno',
};

/**
 * O caixa da EBD (ADR 0025, item 5): as ofertas dos domingos FECHADOS entram sozinhas; entradas e saídas avulsas se lançam
 * aqui e se corrigem por estorno. O Tesoureiro vê (com `cash-read`), mas não lança.
 */
export function EbdCaixaPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <CashScreen user={session.user} />;
}

function CashScreen({ user }: { user: CurrentUser }) {
  const choice = useCongregationChoice(user, 'sunday-school:cash-read');
  const congregationId = choice.selected?.id ?? null;
  const cash = useCash(congregationId);
  const [form, setForm] = useState<'IN' | 'OUT' | null>(null);
  const [reversing, setReversing] = useState<CashLine | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const seesEbd = hasPermissionAnywhere(user, 'sunday-school:read');

  return (
    <div className="space-y-5">
      {seesEbd && (
        <Link
          to={`/ebd${congregationId ? `?congregacao=${congregationId}` : ''}`}
          className={backLinkClass}
        >
          <Icon name="back" />
          Voltar para a EBD
        </Link>
      )}
      <div>
        <h1 className="text-xl font-semibold">Caixa da EBD</h1>
        <p className="mt-1 text-sm text-muted">
          As ofertas entram quando o domingo é fechado. Separado da Tesouraria.
        </p>
      </div>
      <CongregationSelect choice={choice} />
      {done && <Notice>{done}</Notice>}

      {choice.loading || (cash.isPending && congregationId !== null) ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : congregationId === null ? (
        <Notice>
          Você não acompanha o caixa da EBD de nenhuma congregação.
        </Notice>
      ) : !cash.data ? (
        <ErrorAlert>{errorText(cash.error)}</ErrorAlert>
      ) : (
        <>
          <section aria-labelledby="saldo" className={cardClass}>
            <h2 id="saldo" className="text-sm font-medium text-muted">
              Saldo
            </h2>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {formatMoney(cash.data.balanceCents)}
            </p>
            {cash.data.canWrite && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primaryButtonClass}
                  onClick={() => setForm('IN')}
                >
                  Nova entrada
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setForm('OUT')}
                >
                  Nova saída
                </button>
              </div>
            )}
          </section>

          {form && (
            <EntryForm
              congregationId={congregationId}
              direction={form}
              onClose={() => setForm(null)}
              onDone={setDone}
            />
          )}

          <section aria-labelledby="extrato" className={`${cardClass} p-0`}>
            <h2 id="extrato" className="px-5 pt-5 text-lg font-semibold">
              Extrato
            </h2>
            {cash.data.lines.length === 0 ? (
              <p className="p-5 text-sm text-soft-ink">
                Nada no caixa ainda: as ofertas aparecem quando um domingo é
                fechado.
              </p>
            ) : (
              <ul
                aria-label="Extrato do caixa"
                className="mt-3 divide-y divide-hairline"
              >
                {[...cash.data.lines].reverse().map((line, i) => (
                  <li
                    key={`${line.entryId ?? line.date}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{line.description}</p>
                      <p className="text-xs text-muted">
                        {brDate(line.date)} · {KIND_LABELS[line.kind]}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <span className="font-semibold tabular-nums">
                        {formatMoney(line.signedCents)}
                      </span>
                      <span className="text-xs text-muted tabular-nums">
                        saldo {formatMoney(line.balanceCents)}
                      </span>
                      {line.reversed && <Badge>Estornado</Badge>}
                      {cash.data.canWrite &&
                        line.entryId &&
                        !line.reversed &&
                        line.kind !== 'REVERSAL' && (
                          <button
                            type="button"
                            className={smallButtonClass}
                            onClick={() => setReversing(line)}
                          >
                            Estornar
                          </button>
                        )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {reversing && (
        <ReverseDialog
          line={reversing}
          onClose={() => setReversing(null)}
          onDone={setDone}
        />
      )}
    </div>
  );
}

function EntryForm({
  congregationId,
  direction,
  onClose,
  onDone,
}: {
  congregationId: string;
  direction: 'IN' | 'OUT';
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { recordCash } = useSundaySchoolMutations();
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState(
    direction === 'IN' ? 'Oferta avulsa' : '',
  );
  const [date, setDate] = useState(today);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const title = direction === 'IN' ? 'Nova entrada' : 'Nova saída';

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const cents = parseMoney(amount);
    if (cents === null) found['amountCents'] = 'Informe o valor (ex.: 25,00).';
    if (description.trim().length < 2) found['description'] = 'Descreva.';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    recordCash.mutate(
      {
        congregationId,
        direction,
        amountCents: cents!,
        date,
        description: description.trim(),
      },
      {
        onSuccess: () => {
          onDone(`${title} de ${formatMoney(cents!)} lançada.`);
          onClose();
        },
        onError: (e) => setErrors({ form: errorText(e) }),
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="lancamento"
      className={`${cardClass} space-y-4`}
    >
      <h2 id="lancamento" className="text-lg font-semibold">
        {title}
      </h2>
      {errors['form'] && <ErrorAlert>{errors['form']}</ErrorAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyField
          id="caixa-valor"
          value={amount}
          error={errors['amountCents']}
          onChange={setAmount}
        />
        <Field id="caixa-data" label="Data">
          {(props) => (
            <input
              {...props}
              type="date"
              value={date}
              max={today()}
              onChange={(e) => setDate(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
      </div>
      <Field
        id="caixa-descricao"
        label="Descrição"
        error={errors['description']}
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={recordCash.isPending}
        >
          Lançar
        </button>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={onClose}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

function ReverseDialog({
  line,
  onClose,
  onDone,
}: {
  line: CashLine;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { reverseCash } = useSundaySchoolMutations();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      title="Estornar o lançamento?"
      confirmLabel="Estornar"
      tone="danger"
      pending={reverseCash.isPending}
      onClose={onClose}
      onConfirm={() => {
        if (reason.trim().length < 2) return setError('Diga o motivo.');
        reverseCash.mutate(
          {
            id: line.entryId!,
            request: { date: today(), reason: reason.trim() },
          },
          {
            onSuccess: () => {
              onDone('Lançamento estornado.');
              onClose();
            },
            onError: (e) => setError(errorText(e)),
          },
        );
      }}
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p>
        Nada é apagado: entra um lançamento contrário de{' '}
        {formatMoney(Math.abs(line.signedCents))}, com o motivo.
      </p>
      <Field id="estorno-motivo" label="Motivo">
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={150}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
