import type { CanteenUnit, SupplyView } from '@igreja/contracts';
import { CANTEEN_UNITS } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/http';
import { CanteenHeader } from '../canteen/CanteenHeader';
import {
  REASON_LABELS,
  UNIT_LABELS,
  formatAmount,
  parseQuantity,
} from '../canteen/logic';
import {
  useCanteenCongregation,
  useCanteenMutations,
  useStock,
} from '../canteen/queries';
import { today } from '../finance/logic';
import { brDate } from '../sunday-school/logic';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert, Field } from '../ui/Field';
import { formatMoney, parseMoney, maskMoney } from '../ui/money';
import { Badge, Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Não foi possível concluir. Tente novamente.';

/** CAN-01 a CAN-03: os insumos com o saldo e o alerta de mínimo; compra, consumo e perda num toque. */
export function CantinaEstoquePage() {
  const choice = useCanteenCongregation();
  const congregationId = choice.selected?.id ?? null;
  const stock = useStock(congregationId);
  const { removeMovement } = useCanteenMutations();
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<{
    supply: SupplyView;
    direction: 'IN' | 'OUT';
  } | null>(null);
  const [undo, setUndo] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const supplies = stock.data?.supplies ?? [];
  const byId = new Map(supplies.map((s) => [s.id, s] as const));

  return (
    <div className="space-y-5">
      <CanteenHeader title="Estoque" choice={choice} />
      {done && <Notice>{done}</Notice>}
      {error && <ErrorAlert>{error}</ErrorAlert>}
      {congregationId && !adding && (
        <button
          type="button"
          className={`${primaryButtonClass} w-full sm:w-auto`}
          onClick={() => setAdding(true)}
        >
          Novo insumo
        </button>
      )}
      {congregationId && adding && (
        <SupplyForm
          congregationId={congregationId}
          onCancel={() => setAdding(false)}
          onSaved={(name) => {
            setDone(`${name} cadastrado.`);
            setAdding(false);
          }}
        />
      )}

      {stock.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : stock.isError ? (
        <ErrorAlert>{errorText(stock.error)}</ErrorAlert>
      ) : supplies.length === 0 ? (
        <p className="text-sm text-soft-ink">Nenhum insumo ainda.</p>
      ) : (
        <ul aria-label="Insumos" className="space-y-3">
          {supplies.map((s) => (
            <li key={s.id} className={cardClass}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-medium">{s.name}</h2>
                  <p className="text-lg font-semibold tabular-nums">
                    {formatAmount(s.balanceMilli, s.unit)}
                  </p>
                  <p className="text-xs text-muted">
                    mínimo {formatAmount(s.minimumMilli, s.unit)}
                  </p>
                </div>
                {s.belowMinimum && <Badge tone="wait">Abaixo do mínimo</Badge>}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setMoving({ supply: s, direction: 'IN' })}
                >
                  Entrou
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setMoving({ supply: s, direction: 'OUT' })}
                >
                  Saiu
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(stock.data?.movements ?? []).length > 0 && (
        <section aria-labelledby="movimentos" className={cardClass}>
          <h2 id="movimentos" className="text-lg font-semibold">
            Últimos movimentos
          </h2>
          <ul className="mt-2 divide-y divide-hairline">
            {(stock.data?.movements ?? []).slice(0, 20).map((m) => {
              const supply = byId.get(m.supplyId);
              return (
                <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <span>
                    {brDate(m.date)} · {REASON_LABELS[m.reason]} de{' '}
                    {supply
                      ? `${formatAmount(m.quantityMilli, supply.unit)} de ${supply.name}`
                      : ''}
                    {m.note && ` (${m.note})`}
                  </span>
                  <button
                    type="button"
                    className={smallButtonClass}
                    onClick={() => setUndo(m.id)}
                  >
                    Desfazer
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {moving && (
        <MovementDialog
          supply={moving.supply}
          direction={moving.direction}
          onClose={() => setMoving(null)}
          onDone={(message) => {
            setError(null);
            setDone(message);
          }}
        />
      )}
      {undo && (
        <ConfirmDialog
          open
          title="Desfazer o movimento?"
          confirmLabel="Desfazer"
          tone="danger"
          pending={removeMovement.isPending}
          onClose={() => setUndo(null)}
          onConfirm={() =>
            removeMovement.mutate(undo, {
              onSuccess: () => {
                setError(null);
                setDone('Movimento desfeito.');
                setUndo(null);
              },
              onError: (e) => {
                setError(errorText(e));
                setUndo(null);
              },
            })
          }
        >
          <p>O movimento sai do estoque (fica registrado na trilha).</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function MovementDialog({
  supply,
  direction,
  onClose,
  onDone,
}: {
  supply: SupplyView;
  direction: 'IN' | 'OUT';
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { recordMovement } = useCanteenMutations();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState<'CONSUMPTION' | 'LOSS'>('CONSUMPTION');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const incoming = direction === 'IN';

  function confirm() {
    const milli = parseQuantity(amount);
    if (milli === null) return setError('Informe a quantidade (ex.: 1,5).');
    if (!incoming && reason === 'LOSS' && note.trim() === '') {
      return setError('Diga o motivo da perda.');
    }
    recordMovement.mutate(
      {
        supplyId: supply.id,
        reason: incoming ? 'PURCHASE' : reason,
        quantityMilli: milli,
        note: note.trim() === '' ? null : note.trim(),
        date: today(),
      },
      {
        onSuccess: () => {
          onDone(
            `${incoming ? 'Entrada' : 'Saída'} de ${formatAmount(milli, supply.unit)} de ${supply.name} registrada.`,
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
      title={`${incoming ? 'Entrou' : 'Saiu'}: ${supply.name}`}
      confirmLabel="Registrar"
      pending={recordMovement.isPending}
      onClose={onClose}
      onConfirm={confirm}
    >
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <Field
        id="movimento-quantidade"
        label={`Quantidade (${UNIT_LABELS[supply.unit]})`}
        hint="Ex.: 1,5"
      >
        {(props) => (
          <input
            {...props}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      {!incoming && (
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="text-sm font-medium">Por quê?</legend>
          {(
            [
              ['CONSUMPTION', 'Consumo'],
              ['LOSS', 'Perda'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="motivo-saida"
                className="size-5"
                checked={reason === value}
                onChange={() => setReason(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      <Field
        id="movimento-observacao"
        label={
          !incoming && reason === 'LOSS'
            ? 'Motivo da perda'
            : 'Observação (opcional)'
        }
      >
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}

function SupplyForm({
  congregationId,
  onCancel,
  onSaved,
}: {
  congregationId: string;
  onCancel: () => void;
  onSaved: (name: string) => void;
}) {
  const { createSupply } = useCanteenMutations();
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<CanteenUnit>('un');
  const [cost, setCost] = useState('');
  const [minimum, setMinimum] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    // Custo e mínimo podem ficar em branco (zero): doação, ou insumo sem alerta.
    const costCents = cost.trim() === '' ? 0 : parseMoney(cost);
    const minimumMilli = minimum.trim() === '' ? 0 : parseQuantity(minimum);
    if (name.trim().length < 2) found['name'] = 'Informe o nome.';
    if (costCents === null) found['costCents'] = 'Valor inválido (ex.: 6,50).';
    if (minimumMilli === null)
      found['minimumMilli'] = 'Quantidade inválida (ex.: 2).';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    createSupply.mutate(
      {
        congregationId,
        name: name.trim(),
        unit,
        costCents: costCents!,
        minimumMilli: minimumMilli!,
      },
      {
        onSuccess: () => onSaved(name.trim()),
        onError: (e) => setErrors({ form: errorText(e) }),
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="novo-insumo"
      className={`${cardClass} space-y-4`}
    >
      <h2 id="novo-insumo" className="text-lg font-semibold">
        Novo insumo
      </h2>
      {errors['form'] && <ErrorAlert>{errors['form']}</ErrorAlert>}
      <Field id="insumo-nome" label="Nome" error={errors['name']}>
        {(props) => (
          <input
            {...props}
            type="text"
            maxLength={60}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="insumo-unidade" label="Unidade">
          {(props) => (
            <select
              {...props}
              value={unit}
              onChange={(e) => setUnit(e.target.value as CanteenUnit)}
              className={fieldClass}
            >
              {CANTEEN_UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABELS[u]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field
          id="insumo-custo"
          label="Custo (R$, opcional)"
          error={errors['costCents']}
        >
          {(props) => (
            <input
              {...props}
              inputMode="numeric"
              placeholder="0,00"
              autoComplete="off"
              value={cost}
              onChange={(e) => setCost(maskMoney(e.target.value))}
              className={fieldClass}
            />
          )}
        </Field>
        <Field
          id="insumo-minimo"
          label="Estoque mínimo (opcional)"
          error={errors['minimumMilli']}
        >
          {(props) => (
            <input
              {...props}
              inputMode="decimal"
              autoComplete="off"
              value={minimum}
              onChange={(e) => setMinimum(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={createSupply.isPending}
        >
          Cadastrar
        </button>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={onCancel}
        >
          Cancelar
        </button>
      </div>
      <p className="text-xs text-muted">
        Custo de referência:{' '}
        {cost ? formatMoney(parseMoney(cost) ?? 0) : 'nenhum'}.
      </p>
    </form>
  );
}
