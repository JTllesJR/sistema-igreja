import type { Contributor } from '@igreja/contracts';
import { useState } from 'react';
import { Field } from '../ui/Field';
import { fieldClass, smallButtonClass } from '../ui/styles';
import { useContributorSearch } from './queries';

/**
 * Quem contribuiu (opcional: sem membro, o dízimo é anônimo). A busca é mínima (nome e congregação) e cada busca é uma
 * leitura registrada na trilha, por isso só pergunta a partir de 2 letras.
 */
export function MemberPicker({
  member,
  onChange,
}: {
  member: Contributor | null;
  onChange: (member: Contributor | null) => void;
}) {
  const [term, setTerm] = useState('');
  const results = useContributorSearch(term, member === null);

  if (member) {
    return (
      <div className="rounded-lg border border-hairline p-3 text-sm">
        <p className="text-muted">Membro</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">{member.fullName}</span>
          <button
            type="button"
            className={smallButtonClass}
            onClick={() => onChange(null)}
          >
            Tirar o membro
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Field
        id="lanc-membro"
        label="Membro (opcional)"
        hint="Deixe em branco para entrada anônima. Digite ao menos 2 letras do nome."
      >
        {(props) => (
          <input
            {...props}
            type="search"
            value={term}
            autoComplete="off"
            onChange={(e) => setTerm(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      {results.data && (
        <ul
          aria-label="Membros encontrados"
          className="divide-y divide-hairline rounded-lg border border-hairline"
        >
          {results.data.length === 0 ? (
            <li className="p-3 text-sm text-soft-ink">Ninguém encontrado.</li>
          ) : (
            results.data.map((found) => (
              <li key={found.id}>
                <button
                  type="button"
                  onClick={() => onChange(found)}
                  className="flex min-h-11 w-full items-center px-3 text-left hover:bg-canvas"
                >
                  {found.fullName}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
