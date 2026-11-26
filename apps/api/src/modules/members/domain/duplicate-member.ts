/**
 * O mínimo para reconhecer a mesma pessoa sem CPF (o cadastro não tem): o nome normalizado (`PersonName.searchKey`),
 * o e-mail e a data de nascimento (`aaaa-mm-dd`). Usado pela importação por planilha (ADR 0031).
 */
export interface DuplicateKey {
  nameKey: string;
  email: string | null;
  birthDate: string | null;
}

/**
 * Provável mesma pessoa: mesmo nome E (mesmo e-mail OU mesma data de nascimento), comparando só os campos preenchidos
 * dos DOIS lados. Se nenhum campo é comparável, não há o que diferenciar e basta o nome. Homônimo legítimo que cair aqui
 * continua cadastrável à mão (o cadastro manual não confere duplicados).
 */
export function isProbableDuplicate(a: DuplicateKey, b: DuplicateKey): boolean {
  if (a.nameKey !== b.nameKey) return false;
  const comparable = (['email', 'birthDate'] as const).filter(
    (field) => a[field] !== null && b[field] !== null,
  );
  if (comparable.length === 0) return true;
  return comparable.some((field) => a[field] === b[field]);
}
