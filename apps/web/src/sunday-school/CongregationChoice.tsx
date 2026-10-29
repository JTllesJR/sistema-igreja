import type { CurrentUser } from '@igreja/contracts';
import { useSearchParams } from 'react-router';
import { hasPermission, hasPermissionAnywhere } from '../auth/permissions';
import { useCongregations } from '../congregations/queries';
import { Field } from '../ui/Field';
import { fieldClass } from '../ui/styles';

/**
 * A EBD é por congregação (ADR 0025): as telas trabalham numa de cada vez, escolhida na URL (`?congregacao=`) para voltar
 * e recarregar no mesmo lugar. Sem escolha, a sede (ou a primeira que a pessoa vê).
 */
export function useCongregationChoice(
  user: CurrentUser,
  permission = 'sunday-school:read',
) {
  const [params, setParams] = useSearchParams();
  const query = useCongregations(
    hasPermissionAnywhere(user, 'organization:read'),
  );
  const options = (query.data ?? [])
    .filter((c) => hasPermission(user, permission, c.id))
    .sort((a, b) => Number(b.isHeadquarters) - Number(a.isHeadquarters));
  const wanted = params.get('congregacao');
  const selected = options.find((c) => c.id === wanted) ?? options[0] ?? null;
  return {
    loading: query.isPending && query.fetchStatus !== 'idle',
    options,
    selected,
    canWrite:
      selected !== null &&
      hasPermission(user, 'sunday-school:write', selected.id),
    select: (id: string) => setParams({ congregacao: id }),
  };
}

export function CongregationSelect({
  choice,
}: {
  choice: ReturnType<typeof useCongregationChoice>;
}) {
  if (choice.options.length < 2) return null;
  return (
    <div className="max-w-sm print:hidden">
      <Field id="ebd-congregacao" label="Congregação">
        {(props) => (
          <select
            {...props}
            value={choice.selected?.id ?? ''}
            onChange={(e) => choice.select(e.target.value)}
            className={fieldClass}
          >
            {choice.options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </Field>
    </div>
  );
}
