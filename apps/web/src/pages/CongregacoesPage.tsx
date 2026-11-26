import { useState } from 'react';
import { Link } from 'react-router';
import type { Congregation } from '@igreja/contracts';
import { ApiError } from '../auth/http';
import { useSession } from '../auth/SessionProvider';
import {
  canManageOrganization,
  describeServiceTime,
  summarizeAddress,
} from '../congregations/form';
import {
  useCongregationMutations,
  useCongregations,
} from '../congregations/queries';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorAlert } from '../ui/Field';
import { Badge } from '../ui/Notice';
import {
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

type Filter = 'ALL' | 'ACTIVE' | 'INACTIVE';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'Todas' },
  { value: 'ACTIVE', label: 'Ativas' },
  { value: 'INACTIVE', label: 'Inativas' },
];

export function CongregacoesPage() {
  const session = useSession();
  const query = useCongregations();
  const mutations = useCongregationMutations();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [actionError, setActionError] = useState<string | null>(null);
  // Ação séria à espera de confirmação no diálogo do sistema (ADR 0021).
  const [confirming, setConfirming] = useState<{
    title: string;
    text: string;
    confirmLabel: string;
    go: () => void;
  } | null>(null);

  const canManage =
    session.status === 'authenticated' && canManageOrganization(session.user);

  const run = (
    mutate: (id: string, options: object) => void,
    id: string,
    confirmation?: { title: string; text: string; confirmLabel: string },
  ) => {
    const go = () => {
      setActionError(null);
      mutate(id, {
        onError: (error: unknown) =>
          setActionError(
            error instanceof ApiError
              ? error.message
              : 'Não foi possível concluir. Tente novamente.',
          ),
      });
    };
    if (confirmation) setConfirming({ ...confirmation, go });
    else go();
  };

  const all = query.data ?? [];
  const visible = all.filter((c) => filter === 'ALL' || c.status === filter);
  const busy = Object.values(mutations).some((m) => m.isPending);

  return (
    <section aria-labelledby="congregacoes" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="congregacoes" className="text-xl font-semibold">
            Congregações
          </h1>
          {query.isSuccess && (
            <p className="text-sm text-muted">
              {all.length === 1
                ? '1 congregação'
                : `${all.length} congregações`}
            </p>
          )}
        </div>
        {canManage && (
          <Link to="/congregacoes/nova" className={primaryButtonClass}>
            Nova congregação
          </Link>
        )}
      </div>

      <div
        role="group"
        aria-label="Filtrar por situação"
        className="flex flex-wrap gap-2"
      >
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={filter === option.value}
            onClick={() => setFilter(option.value)}
            className={`h-11 rounded-lg border px-3 text-sm font-medium lg:h-10 ${
              filter === option.value
                ? 'border-ink bg-ink text-white'
                : 'border-control bg-surface text-ink hover:bg-canvas'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {actionError && <ErrorAlert>{actionError}</ErrorAlert>}

      {query.isPending && (
        <p role="status" className="text-sm text-muted">
          Carregando congregações…
        </p>
      )}

      {query.isError && (
        <div className={`${cardClass} space-y-3`}>
          <ErrorAlert>
            {query.error instanceof ApiError
              ? query.error.message
              : 'Não foi possível carregar as congregações.'}
          </ErrorAlert>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => void query.refetch()}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {query.isSuccess && visible.length === 0 && (
        <p className={`${cardClass} text-sm text-muted`}>
          {all.length === 0
            ? 'Nenhuma congregação cadastrada ainda.'
            : 'Nenhuma congregação nesta situação.'}
        </p>
      )}

      {visible.length > 0 && (
        <ul className="space-y-3">
          {visible.map((congregation) => (
            <CongregationItem
              key={congregation.id}
              congregation={congregation}
              canManage={canManage}
              busy={busy}
              onDeactivate={() =>
                run(mutations.deactivate.mutate, congregation.id, {
                  title: 'Desativar a congregação?',
                  text: `"${congregation.name}" deixa de aparecer como ativa, mas nada é apagado.`,
                  confirmLabel: 'Desativar',
                })
              }
              onReactivate={() =>
                run(mutations.reactivate.mutate, congregation.id)
              }
              onDesignate={() =>
                run(mutations.designateHeadquarters.mutate, congregation.id, {
                  title: 'Mudar a sede?',
                  text: `"${congregation.name}" passa a ser a sede. A sede atual deixa de ser sede.`,
                  confirmLabel: 'Tornar sede',
                })
              }
            />
          ))}
        </ul>
      )}

      {confirming && (
        <ConfirmDialog
          open
          title={confirming.title}
          confirmLabel={confirming.confirmLabel}
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            confirming.go();
            setConfirming(null);
          }}
        >
          <p>{confirming.text}</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function CongregationItem({
  congregation,
  canManage,
  busy,
  onDeactivate,
  onReactivate,
  onDesignate,
}: {
  congregation: Congregation;
  canManage: boolean;
  busy: boolean;
  onDeactivate: () => void;
  onReactivate: () => void;
  onDesignate: () => void;
}) {
  const inactive = congregation.status === 'INACTIVE';

  return (
    <li className={cardClass}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{congregation.name}</h2>
        {congregation.isHeadquarters && <Badge tone="info">Sede</Badge>}
        {inactive && <Badge>Inativa</Badge>}
      </div>
      <p className="mt-1 text-sm text-muted">
        {summarizeAddress(congregation.address)}
      </p>
      {congregation.serviceTimes.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-sm text-soft-ink">
          {congregation.serviceTimes.map((service) => (
            <li key={`${service.weekday}-${service.time}`}>
              {describeServiceTime(service)}
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to={`/congregacoes/${congregation.id}/editar`}
            className={smallButtonClass}
          >
            Editar
          </Link>
          {inactive ? (
            <button
              type="button"
              className={smallButtonClass}
              disabled={busy}
              onClick={onReactivate}
            >
              Reativar
            </button>
          ) : (
            <>
              {!congregation.isHeadquarters && (
                <button
                  type="button"
                  className={smallButtonClass}
                  disabled={busy}
                  onClick={onDesignate}
                >
                  Tornar sede
                </button>
              )}
              {!congregation.isHeadquarters && (
                <button
                  type="button"
                  className={smallButtonClass}
                  disabled={busy}
                  onClick={onDeactivate}
                >
                  Desativar
                </button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}
