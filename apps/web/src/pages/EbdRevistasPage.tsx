import type { CurrentUser } from '@igreja/contracts';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { today } from '../finance/logic';
import {
  CongregationSelect,
  useCongregationChoice,
} from '../sunday-school/CongregationChoice';
import {
  brDate,
  quarterLabel,
  quarterOf,
  shiftQuarter,
} from '../sunday-school/logic';
import {
  useClasses,
  useMagazines,
  useSundaySchoolMutations,
} from '../sunday-school/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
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

/** As revistas da EBD (ADR 0025, item 6): o que chegou no trimestre, o que foi entregue a cada classe e o que sobra. */
export function EbdRevistasPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <MagazinesScreen user={session.user} />;
}

function MagazinesScreen({ user }: { user: CurrentUser }) {
  const choice = useCongregationChoice(user);
  const congregationId = choice.selected?.id ?? null;
  const [quarter, setQuarter] = useState(() => quarterOf(today()));
  const magazines = useMagazines(congregationId, quarter);
  const classes = useClasses(congregationId);
  const { removeMagazine } = useSundaySchoolMutations();
  const [undo, setUndo] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const className = new Map(
    (classes.data ?? []).map((c) => [c.id, c.name] as const),
  );
  const canWrite = magazines.data?.canWrite ?? false;

  return (
    <div className="space-y-5">
      <Link
        to={`/ebd${congregationId ? `?congregacao=${congregationId}` : ''}`}
        className={backLinkClass}
      >
        <Icon name="back" />
        Voltar para a EBD
      </Link>
      <h1 className="text-xl font-semibold">Revistas da EBD</h1>
      <CongregationSelect choice={choice} />

      <div
        role="group"
        aria-label="Trimestre"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          className={smallButtonClass}
          onClick={() => setQuarter((q) => shiftQuarter(q, -1))}
        >
          Trimestre anterior
        </button>
        <h2 className="font-semibold">{quarterLabel(quarter)}</h2>
        <button
          type="button"
          className={smallButtonClass}
          onClick={() => setQuarter((q) => shiftQuarter(q, 1))}
        >
          Próximo trimestre
        </button>
      </div>
      {done && <Notice>{done}</Notice>}
      {error && <ErrorAlert>{error}</ErrorAlert>}

      {magazines.isPending && congregationId !== null ? (
        <p role="status" className="text-sm text-muted">
          Carregando…
        </p>
      ) : magazines.isError ? (
        <ErrorAlert>{errorText(magazines.error)}</ErrorAlert>
      ) : magazines.data ? (
        <>
          <section aria-labelledby="estoque" className={cardClass}>
            <h2 id="estoque" className="text-lg font-semibold">
              Estoque
            </h2>
            {magazines.data.stock.length === 0 ? (
              <p className="mt-2 text-sm text-soft-ink">
                Nenhuma revista neste trimestre.
              </p>
            ) : (
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="border-b border-hairline text-left text-xs text-muted">
                    <th scope="col" className="py-2 pr-3">
                      Título
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Chegaram
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Entregues
                    </th>
                    <th scope="col" className="py-2 text-right">
                      Sobram
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {magazines.data.stock.map((s) => (
                    <tr key={s.title}>
                      <th
                        scope="row"
                        className="py-2 pr-3 text-left font-medium"
                      >
                        {s.title}
                      </th>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {s.received}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {s.distributed}
                      </td>
                      <td className="py-2 text-right font-semibold tabular-nums">
                        {s.balance}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {canWrite && congregationId && (
            <MovementForm
              congregationId={congregationId}
              quarter={quarter}
              classes={(classes.data ?? []).filter((c) => c.active)}
              titles={magazines.data.stock.map((s) => s.title)}
              onDone={setDone}
            />
          )}

          {magazines.data.movements.length > 0 && (
            <section aria-labelledby="movimentos" className={cardClass}>
              <h2 id="movimentos" className="text-lg font-semibold">
                Movimentos
              </h2>
              <ul
                aria-label="Movimentos de revistas"
                className="mt-2 divide-y divide-hairline"
              >
                {magazines.data.movements.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <span>
                      {brDate(m.date)} ·{' '}
                      {m.kind === 'RECEIVED'
                        ? `chegaram ${m.quantity} de ${m.title}`
                        : `${m.quantity} de ${m.title} entregues à classe ${className.get(m.classId ?? '') ?? ''}`}
                    </span>
                    {canWrite && (
                      <button
                        type="button"
                        className={smallButtonClass}
                        onClick={() => setUndo(m.id)}
                      >
                        Desfazer
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : null}

      {undo && (
        <ConfirmDialog
          open
          title="Desfazer o movimento?"
          confirmLabel="Desfazer"
          tone="danger"
          pending={removeMagazine.isPending}
          onClose={() => setUndo(null)}
          onConfirm={() =>
            removeMagazine.mutate(undo, {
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
          <p>
            O movimento sai do estoque do trimestre (fica registrado na trilha).
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function MovementForm({
  congregationId,
  quarter,
  classes,
  titles,
  onDone,
}: {
  congregationId: string;
  quarter: string;
  classes: { id: string; name: string }[];
  titles: string[];
  onDone: (message: string) => void;
}) {
  const { recordMagazine } = useSundaySchoolMutations();
  const [kind, setKind] = useState<'RECEIVED' | 'DISTRIBUTED'>('RECEIVED');
  const [title, setTitle] = useState('');
  const [quantity, setQuantity] = useState('');
  const [classId, setClassId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (title.trim().length < 2) found['title'] = 'Informe o título.';
    if (!/^\d+$/.test(quantity) || Number(quantity) < 1) {
      found['quantity'] = 'Informe a quantidade.';
    }
    if (kind === 'DISTRIBUTED' && classId === '') {
      found['classId'] = 'Escolha a classe.';
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    recordMagazine.mutate(
      {
        congregationId,
        quarter,
        title: title.trim(),
        kind,
        classId: kind === 'DISTRIBUTED' ? classId : null,
        quantity: Number(quantity),
        date: today(),
      },
      {
        onSuccess: () => {
          onDone(
            kind === 'RECEIVED'
              ? `Chegada de ${quantity} revistas registrada.`
              : `Entrega de ${quantity} revistas registrada.`,
          );
          setQuantity('');
        },
        onError: (e) => setErrors({ form: errorText(e) }),
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="novo-movimento"
      className={`${cardClass} space-y-4`}
    >
      <h2 id="novo-movimento" className="text-lg font-semibold">
        Registrar
      </h2>
      {errors['form'] && <ErrorAlert>{errors['form']}</ErrorAlert>}
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="sr-only">Tipo de movimento</legend>
        {(
          [
            ['RECEIVED', 'Chegaram revistas'],
            ['DISTRIBUTED', 'Entrega a uma classe'],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="flex items-center gap-2">
            <input
              type="radio"
              name="tipo-revista"
              className="size-5"
              checked={kind === value}
              onChange={() => setKind(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="revista-titulo" label="Título" error={errors['title']}>
          {(props) => (
            <>
              <input
                {...props}
                type="text"
                list="revista-titulos"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={fieldClass}
              />
              <datalist id="revista-titulos">
                {titles.map((t) => (
                  <option key={t} value={t} aria-label={t} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field
          id="revista-quantidade"
          label="Quantidade"
          error={errors['quantity']}
        >
          {(props) => (
            <input
              {...props}
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        {kind === 'DISTRIBUTED' && (
          <Field id="revista-classe" label="Classe" error={errors['classId']}>
            {(props) => (
              <select
                {...props}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className={fieldClass}
              >
                <option value="">Escolha</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
      </div>
      <button
        type="submit"
        className={primaryButtonClass}
        disabled={recordMagazine.isPending}
      >
        Registrar
      </button>
    </form>
  );
}
