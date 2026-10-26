import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../auth/http';
import { MemberPicker } from '../finance/MemberPicker';
import { KIND_LABELS, today } from '../finance/logic';
import { useCategories, useContributions } from '../finance/queries';
import { formatDate } from '../members/form';
import { ErrorAlert } from '../ui/Field';
import { formatMoney } from '../ui/money';
import { Notice } from '../ui/Notice';
import { cardClass, smallButtonClass } from '../ui/styles';

/** "AAAA-MM-DD" de um ano atrás, sem passar por fuso (a API conta a janela pelo dia). */
function oneYearAgo(): string {
  const [year, rest] = [today().slice(0, 4), today().slice(4)];
  return `${Number(year) - 1}${rest}`;
}

/**
 * Extrato de contribuição de um membro (ADR 0015): DADO SENSÍVEL. Só para quem tem `finance:read-individual`, e cada
 * abertura fica registrada na trilha (por isso a consulta não se repete sozinha). Sem membro escolhido, mostra a busca.
 */
export function ContribuicoesPage() {
  const { memberId } = useParams();
  const navigate = useNavigate();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Contribuições</h1>
        <p className="mt-1 text-sm text-muted">
          O extrato mostra só o que já foi confirmado, com os estornos
          descontados.
        </p>
      </div>
      <Notice>
        Este acesso é registrado na trilha de auditoria: fica anotado quem
        consultou a contribuição de quem.
      </Notice>
      {memberId ? (
        <Statement memberId={memberId} />
      ) : (
        <section className={`${cardClass} max-w-xl`}>
          <MemberPicker
            member={null}
            onChange={(m) =>
              m && void navigate(`/financeiro/contribuicoes/${m.id}`)
            }
          />
        </section>
      )}
    </div>
  );
}

function Statement({ memberId }: { memberId: string }) {
  const [lastYear, setLastYear] = useState(false);
  const statement = useContributions(
    memberId,
    lastYear ? oneYearAgo() : undefined,
  );
  const categories = useCategories(true);
  const categoryName = new Map(
    (categories.data ?? []).map((c) => [c.id, c.name] as const),
  );

  if (statement.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando…
      </p>
    );
  }
  if (statement.isError) {
    return (
      <ErrorAlert>
        {statement.error instanceof ApiError
          ? statement.error.message
          : 'Não foi possível carregar o extrato.'}
      </ErrorAlert>
    );
  }

  const data = statement.data;
  return (
    <section aria-labelledby="extrato" className={`${cardClass} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="extrato" className="text-lg font-semibold">
            {data.member.name}
          </h2>
          <p className="text-sm text-muted">
            {data.since ? `Desde ${formatDate(data.since)}` : 'Todo o período'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium text-muted">Total contribuído</p>
          <p className="text-2xl font-semibold">{formatMoney(data.netCents)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={smallButtonClass}
          aria-pressed={!lastYear}
          onClick={() => setLastYear(false)}
        >
          Todo o período
        </button>
        <button
          type="button"
          className={smallButtonClass}
          aria-pressed={lastYear}
          onClick={() => setLastYear(true)}
        >
          Últimos 12 meses
        </button>
        <Link to="/financeiro/contribuicoes" className={smallButtonClass}>
          Outro membro
        </Link>
      </div>

      {data.items.length === 0 ? (
        <p className="text-sm text-soft-ink">
          Nenhuma contribuição confirmada no período.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-hairline text-sm">
            {data.byCategory.map((c) => (
              <li
                key={c.categoryId ?? 'sem'}
                className="flex justify-between gap-3 py-2"
              >
                <span>
                  {c.categoryId
                    ? (categoryName.get(c.categoryId) ?? 'Categoria')
                    : 'Sem categoria'}
                </span>
                <span className="font-semibold">{formatMoney(c.netCents)}</span>
              </li>
            ))}
          </ul>
          <h3 className="font-semibold">Lançamentos</h3>
          <ul className="divide-y divide-hairline text-sm">
            {data.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 py-2">
                <span>
                  {formatDate(item.occurredOn)} ·{' '}
                  {item.kind === 'ORDINARY'
                    ? (item.categoryId && categoryName.get(item.categoryId)) ||
                      'Contribuição'
                    : KIND_LABELS[item.kind]}
                </span>
                <span className="font-semibold whitespace-nowrap">
                  {formatMoney(
                    item.direction === 'OUT'
                      ? -item.amountCents
                      : item.amountCents,
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
