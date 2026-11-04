import type { ClassNumbers, CurrentUser } from '@igreja/contracts';
import { Link, useParams } from 'react-router';
import { useSession } from '../auth/SessionProvider';
import { ApiError } from '../auth/http';
import { useCongregationChoice } from '../sunday-school/CongregationChoice';
import {
  ROLE_LABELS,
  brDate,
  delta,
  reportTitle,
} from '../sunday-school/logic';
import { useReport } from '../sunday-school/queries';
import { CHURCH_NAME } from '../ui/ChurchMark';
import { ErrorAlert } from '../ui/Field';
import { formatMoney } from '../ui/money';
import { Notice } from '../ui/Notice';
import { backLinkClass, cardClass, secondaryButtonClass } from '../ui/styles';
import { Icon } from '../ui/Icon';

const COLUMNS: { key: keyof ClassNumbers; label: string }[] = [
  { key: 'enrolled', label: 'Matriculados' },
  { key: 'present', label: 'Presentes' },
  { key: 'absent', label: 'Ausentes' },
  { key: 'visitors', label: 'Visitantes' },
  { key: 'total', label: 'Total' },
];

/**
 * O Relatório Dominical (ADR 0025, item 8): pronto para ler em voz alta e imprimir. O título é o exato que a igreja pediu;
 * os cargos são os vigentes NAQUELE domingo; a comparação é com o domingo anterior que teve lançamentos.
 */
export function EbdRelatorioPage() {
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return <ReportScreen user={session.user} />;
}

function ReportScreen({ user }: { user: CurrentUser }) {
  const { date = '' } = useParams();
  const choice = useCongregationChoice(user);
  const congregationId = choice.selected?.id ?? null;
  const report = useReport(congregationId, date);
  const back = `/ebd/domingos/${date}?congregacao=${congregationId ?? ''}`;

  if (choice.loading || report.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Carregando…
      </p>
    );
  }
  if (report.isError || !report.data) {
    return (
      <section className={`${cardClass} space-y-3`}>
        <h1 className="text-xl font-semibold">Relatório indisponível</h1>
        <ErrorAlert>
          {report.error instanceof ApiError
            ? report.error.message
            : 'Não foi possível carregar o relatório.'}
        </ErrorAlert>
        <Link to={back} className={backLinkClass}>
          <Icon name="back" />
          Voltar para o domingo
        </Link>
      </section>
    );
  }
  const r = report.data;
  const before = new Map(
    (r.previous?.classes ?? []).map((c) => [c.classId, c] as const),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Link to={back} className={secondaryButtonClass}>
          Voltar para o domingo
        </Link>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={() => window.print()}
        >
          Imprimir
        </button>
      </div>
      {r.status === 'OPEN' && (
        <div className="print:hidden">
          <Notice tone="warn">
            Este domingo ainda está aberto: os números podem mudar até o
            fechamento.
          </Notice>
        </div>
      )}

      <article className={`${cardClass} space-y-5 sm:p-6`}>
        <h1 className="text-xl font-semibold">
          {reportTitle(CHURCH_NAME, r.date)}
        </h1>

        {r.officers.length > 0 && (
          <section aria-labelledby="diretoria">
            <h2 id="diretoria" className="font-semibold">
              Diretoria da EBD
            </h2>
            <ul className="mt-1 text-sm">
              {r.officers.map((o) => (
                <li key={o.role}>
                  {ROLE_LABELS[o.role]}: {o.memberName ?? 'Membro anonimizado'}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="quadro">
          <h2 id="quadro" className="font-semibold">
            Quadro das classes
          </h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline text-left text-xs text-muted">
                  <th scope="col" className="py-2 pr-3">
                    Classe
                  </th>
                  {COLUMNS.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      className="py-2 pr-3 text-right"
                    >
                      {c.label}
                    </th>
                  ))}
                  <th scope="col" className="py-2 text-right">
                    Oferta
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {r.classes.map((c) => (
                  <tr key={c.classId}>
                    <th scope="row" className="py-2 pr-3 text-left font-medium">
                      {c.name}
                    </th>
                    {COLUMNS.map((col) => (
                      <td
                        key={col.key}
                        className="py-2 pr-3 text-right tabular-nums"
                      >
                        {c[col.key]}
                      </td>
                    ))}
                    <td className="py-2 text-right tabular-nums">
                      {formatMoney(c.offeringCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink font-semibold">
                  <th scope="row" className="py-2 pr-3 text-left">
                    Total
                  </th>
                  {COLUMNS.map((col) => (
                    <td
                      key={col.key}
                      className="py-2 pr-3 text-right tabular-nums"
                    >
                      {r.total[col.key]}
                    </td>
                  ))}
                  <td className="py-2 text-right tabular-nums">
                    {formatMoney(r.total.offeringCents)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section aria-labelledby="comparacao">
          <h2 id="comparacao" className="font-semibold">
            Comparação com o domingo anterior
          </h2>
          {r.previous === null ? (
            <p className="mt-1 text-sm text-soft-ink">
              Primeiro domingo com lançamentos: ainda não há com o que comparar.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">
                Domingo {brDate(r.previous.date)}: {r.previous.total.present}{' '}
                presentes, {r.previous.total.visitors} visitantes, total{' '}
                {r.previous.total.total}, oferta{' '}
                {formatMoney(r.previous.total.offeringCents)}.
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {r.classes.map((c) => {
                  const prev = before.get(c.classId);
                  return (
                    <li key={c.classId}>
                      {c.name}:{' '}
                      {prev
                        ? `presentes ${delta(c.present, prev.present)}, total ${delta(c.total, prev.total)}`
                        : 'não estava no domingo anterior'}
                    </li>
                  );
                })}
                <li className="font-semibold">
                  Geral: presentes{' '}
                  {delta(r.total.present, r.previous.total.present)}, total{' '}
                  {delta(r.total.total, r.previous.total.total)}, oferta{' '}
                  {formatMoney(
                    r.total.offeringCents - r.previous.total.offeringCents,
                  )}
                </li>
              </ul>
            </>
          )}
        </section>
      </article>
    </div>
  );
}
