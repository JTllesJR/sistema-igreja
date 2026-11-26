import { useState, type FormEvent } from 'react';
import { FilterSheet } from '../ui/MobileSheets';
import {
  actionLabel,
  AUDIT_MODULES,
  emptyAuditFilters,
  formatInstant,
  toAuditQuery,
  validateAuditFilters,
  type AuditFilters,
} from '../audit/logic';
import { useAuditTrail } from '../audit/queries';
import { ApiError } from '../auth/http';
import type { FieldErrors } from '../congregations/form';
import { useUserNames } from '../finance/queries';
import { ErrorAlert, Field } from '../ui/Field';
import { Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../ui/styles';

/**
 * UC-04, ADR 0017: quem fez o quê e quando. A trilha nunca guarda dado pessoal (só ids e ações); quem consulta vê quem
 * leu o quê, por isso exige `audit:read` na igreja toda e a própria consulta fica registrada.
 */
export function AuditoriaPage() {
  // O formulário guarda o que a pessoa digita; `applied` é o que foi pedido à API (cada pedido é uma leitura registrada).
  const [form, setForm] = useState<AuditFilters>(emptyAuditFilters());
  const [applied, setApplied] = useState<AuditFilters>(emptyAuditFilters());
  const [errors, setErrors] = useState<FieldErrors>({});
  const trail = useAuditTrail(toAuditQuery(applied));
  const items = trail.data?.pages.flatMap((p) => p.items) ?? [];
  const names = useUserNames([
    ...items.map((i) => i.actorId),
    ...(applied.actorId ? [applied.actorId] : []),
  ]);
  const set = (key: keyof AuditFilters, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  function apply(event: FormEvent) {
    event.preventDefault();
    const found = validateAuditFilters(form);
    setErrors(found);
    if (Object.keys(found).length === 0) setApplied(form);
  }

  function onlyActor(actorId: string) {
    const next = { ...applied, actorId };
    setForm(next);
    setApplied(next);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Trilha de auditoria</h1>
        <p className="mt-1 text-sm text-muted">
          Quem fez o quê e quando, do mais recente para o mais antigo.
        </p>
      </div>
      <Notice>
        A trilha não guarda dados pessoais, só quem agiu, a ação e o registro
        afetado. Esta consulta também fica registrada.
      </Notice>

      <FilterSheet
        ownSubmit
        active={
          [applied.module, applied.from, applied.to].filter(Boolean).length
        }
      >
        <form
          onSubmit={apply}
          aria-label="Filtros"
          className={`${cardClass} grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4`}
        >
          <Field id="trilha-modulo" label="Módulo">
            {(props) => (
              <select
                {...props}
                value={form.module}
                onChange={(e) => set('module', e.target.value)}
                className={fieldClass}
              >
                <option value="">Todos</option>
                {AUDIT_MODULES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="trilha-de" label="De">
            {(props) => (
              <input
                {...props}
                type="date"
                value={form.from}
                onChange={(e) => set('from', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          <Field id="trilha-ate" label="Até" error={errors['to']}>
            {(props) => (
              <input
                {...props}
                type="date"
                value={form.to}
                onChange={(e) => set('to', e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
          <button type="submit" className={primaryButtonClass}>
            Filtrar
          </button>
        </form>
      </FilterSheet>

      {applied.actorId && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>
            Só as ações de{' '}
            <strong>{names.get(applied.actorId) ?? 'uma pessoa'}</strong>
          </span>
          <button
            type="button"
            className={smallButtonClass}
            onClick={() => onlyActor('')}
          >
            Ver de todos
          </button>
        </div>
      )}

      <section aria-label="Registros" className={`${cardClass} p-0`}>
        {trail.isPending ? (
          <p role="status" className="p-5 text-sm text-muted">
            Carregando…
          </p>
        ) : trail.isError ? (
          <div className="p-5">
            <ErrorAlert>
              {trail.error instanceof ApiError
                ? trail.error.message
                : 'Não foi possível carregar a trilha.'}
            </ErrorAlert>
          </div>
        ) : items.length === 0 ? (
          <p className="p-5 text-sm text-soft-ink">
            Nenhum registro com esses filtros.
          </p>
        ) : (
          <ul className="divide-y divide-hairline">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium">{actionLabel(item.action)}</p>
                  <p className="break-all text-muted">
                    {formatInstant(item.occurredAt)} ·{' '}
                    {names.get(item.actorId) ?? '…'}
                    {item.entityId
                      ? ` · ${item.entity} ${item.entityId.slice(0, 8)}`
                      : ''}
                  </p>
                  {item.metadata && Object.keys(item.metadata).length > 0 && (
                    <p className="break-all text-xs text-muted">
                      {Object.entries(item.metadata)
                        .map(([k, v]) => `${k}: ${String(v)}`)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                {item.actorId !== applied.actorId && (
                  <button
                    type="button"
                    className={smallButtonClass}
                    onClick={() => onlyActor(item.actorId)}
                  >
                    Só desta pessoa
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {trail.hasNextPage && (
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={trail.isFetchingNextPage}
          onClick={() => void trail.fetchNextPage()}
        >
          {trail.isFetchingNextPage ? 'Carregando…' : 'Carregar mais'}
        </button>
      )}
    </div>
  );
}
