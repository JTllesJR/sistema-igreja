import { Link } from 'react-router';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Notice } from '../ui/Notice';
import { backLinkClass, fieldClass } from '../ui/styles';
import type { useCanteenCongregation } from './queries';

/**
 * O topo das telas da Cantina: voltar, o título e, se a pessoa atua em mais de uma congregação, a escolha dela. Pensado
 * para o celular (ADR 0027, item 6): uma coluna, alvos de 44 px.
 */
export function CanteenHeader({
  title,
  choice,
  back = true,
}: {
  title: string;
  choice: ReturnType<typeof useCanteenCongregation>;
  back?: boolean;
}) {
  const suffix = choice.selected ? `?congregacao=${choice.selected.id}` : '';
  return (
    <div className="space-y-3">
      {back && (
        // No celular a barra de baixo já leva a qualquer parte da Cantina: o "voltar" só aparece no computador (ADR 0032).
        <Link
          to={`/cantina${suffix}`}
          className={`${backLinkClass} max-lg:hidden`}
        >
          <Icon name="back" />
          Voltar para a Cantina
        </Link>
      )}
      <div>
        <h1 className="text-[26px] font-extrabold tracking-tight">{title}</h1>
        {choice.selected && choice.options.length < 2 && (
          <p className="text-sm font-semibold text-soft-ink">
            {choice.selected.name}
          </p>
        )}
      </div>
      {/* Sem congregação (a API respondeu "sem acesso" ou a pessoa não atua em nenhuma): diz o porquê, não deixa a tela vazia. */}
      {!choice.loading && choice.options.length === 0 && (
        <Notice tone="danger">
          Você não tem acesso a esta parte da Cantina em nenhuma congregação.
        </Notice>
      )}
      {choice.options.length > 1 && (
        <Field id="cantina-congregacao" label="Congregação">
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
      )}
    </div>
  );
}
