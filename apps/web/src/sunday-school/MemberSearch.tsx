import { useState } from 'react';
import { Field } from '../ui/Field';
import { fieldClass, smallButtonClass } from '../ui/styles';
import { useMemberSearch } from './queries';

export interface PickedMember {
  id: string;
  fullName: string;
}

/**
 * Escolher um membro DESTA congregação (aluno, professor, cargo; na Cantina, o cliente do fiado). A busca é a mínima do
 * módulo (id e nome) e cada uma é uma leitura registrada na trilha, por isso só pergunta a partir de 2 letras.
 * `useSearch`: o hook de busca do módulo que usa (cada um tem a sua rota, auditada); o padrão é o da EBD.
 */
export function MemberSearch({
  id,
  label,
  congregationId,
  member,
  error,
  onChange,
  useSearch = useMemberSearch,
}: {
  id: string;
  label: string;
  congregationId: string;
  member: PickedMember | null;
  error?: string | undefined;
  onChange: (member: PickedMember | null) => void;
  useSearch?: typeof useMemberSearch;
}) {
  const [term, setTerm] = useState('');
  const results = useSearch(congregationId, term, member === null);

  if (member) {
    return (
      <div className="rounded-lg border border-hairline p-3 text-sm">
        <p className="text-muted">{label}</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">{member.fullName}</span>
          <button
            type="button"
            className={smallButtonClass}
            onClick={() => onChange(null)}
          >
            Trocar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Field
        id={id}
        label={label}
        error={error}
        hint="Digite ao menos 2 letras do nome."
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
            <li className="p-3 text-sm text-soft-ink">
              Ninguém encontrado nesta congregação.
            </li>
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
