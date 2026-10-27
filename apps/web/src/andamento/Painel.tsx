import { Badge } from '../ui/Notice';
import { cardClass } from '../ui/styles';
import {
  agruparPorModulo,
  casosDeUso,
  resumir,
  type Status,
} from './casos-de-uso';

const rotulos: Record<
  Status,
  { texto: string; tom: 'done' | 'wait' | 'info' | 'neutral' }
> = {
  concluido: { texto: 'Concluído', tom: 'done' },
  entregue: { texto: 'Em parte', tom: 'wait' },
  backend: { texto: 'Backend pronto', tom: 'info' },
  planejado: { texto: 'Planejado', tom: 'neutral' },
};

export function Painel() {
  const resumo = resumir(casosDeUso);
  const grupos = agruparPorModulo(casosDeUso);

  return (
    <div className="space-y-6">
      <section aria-labelledby="resumo" className={cardClass}>
        <h2 id="resumo" className="text-lg font-semibold">
          Casos de uso do MVP
        </h2>
        <div
          role="progressbar"
          aria-valuenow={resumo.percentualEntregue}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Casos de uso concluídos ou em parte"
          className="mt-3 h-3 overflow-hidden rounded-full bg-track"
        >
          <div
            className="h-full bg-done-ink"
            style={{ width: `${resumo.percentualEntregue}%` }}
          />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <Numero rotulo="Total" valor={resumo.total} />
          <Numero rotulo="Concluídos" valor={resumo.concluidos} />
          <Numero rotulo="Em parte" valor={resumo.entregues} />
          <Numero rotulo="Backend pronto" valor={resumo.backend} />
          <Numero rotulo="Planejados" valor={resumo.planejados} />
        </dl>
        <p className="mt-3 text-sm text-muted">
          “Concluído” significa API e tela prontas, conferidas de ponta a ponta
          no navegador contra o banco de verdade. “Em parte” funciona, mas falta
          um pedaço do caso, dito no título.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {grupos.map(([modulo, itens]) => (
          <section key={modulo} aria-label={modulo} className={cardClass}>
            <h2 className="font-semibold">{modulo}</h2>
            <ul className="mt-3 divide-y divide-hairline">
              {itens.map((caso) => {
                const rotulo = rotulos[caso.status];
                return (
                  <li
                    key={caso.id}
                    className="flex items-start justify-between gap-3 py-2 text-sm"
                  >
                    <span>
                      <span className="font-mono text-xs text-muted">
                        {caso.id}
                      </span>{' '}
                      {caso.titulo}
                    </span>
                    <Badge tone={rotulo.tom}>{rotulo.texto}</Badge>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div>
      <dt className="text-muted">{rotulo}</dt>
      <dd className="text-2xl font-semibold">{valor}</dd>
    </div>
  );
}
