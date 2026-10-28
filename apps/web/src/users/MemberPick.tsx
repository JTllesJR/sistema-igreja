import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useApis } from '../api/context';
import { Field } from '../ui/Field';
import { fieldClass, smallButtonClass } from '../ui/styles';

export interface PickedMember {
  id: string;
  fullName: string;
}

/**
 * Escolher a ficha de membro de uma conta (ADR 0026). Usa a busca de membros (o Administrador lê membros) e cada busca vai
 * para a trilha, por isso só pergunta a partir de 2 letras e não repete sozinha.
 */
export function MemberPick({
  id,
  member,
  onChange,
}: {
  id: string;
  member: PickedMember | null;
  onChange: (member: PickedMember | null) => void;
}) {
  const { members } = useApis();
  const [term, setTerm] = useState('');
  const search = term.trim();
  const results = useQuery({
    queryKey: ['members', 'pick', search],
    queryFn: () => members.list({ search, limit: 10 }),
    enabled: member === null && search.length >= 2,
    staleTime: 0,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (member) {
    return (
      <div className="rounded-lg border border-hairline p-3 text-sm">
        <p className="text-muted">Ficha de membro</p>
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
        label="Ficha de membro (opcional)"
        hint="Quem usa o sistema costuma ser membro. Digite ao menos 2 letras do nome."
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
          {results.data.items.length === 0 ? (
            <li className="p-3 text-sm text-soft-ink">Ninguém encontrado.</li>
          ) : (
            results.data.items.map((found) => (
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
