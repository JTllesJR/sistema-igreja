import { Field } from './Field';
import { fieldClass } from './styles';

/** Valor em reais: texto (não `type="number"`, que aceita "1e3" e esconde a vírgula); quem converte é o `parseMoney`. */
export function MoneyField({
  id,
  value,
  error,
  onChange,
}: {
  id: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <Field id={id} label="Valor (R$)" hint="Ex.: 1.234,56" error={error}>
      {(props) => (
        <input
          {...props}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={fieldClass}
        />
      )}
    </Field>
  );
}
