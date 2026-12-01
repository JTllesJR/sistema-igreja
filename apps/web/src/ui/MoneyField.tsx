import { Field } from './Field';
import { maskMoney } from './money';
import { fieldClass } from './styles';

/** Valor em reais: texto (não `type="number"`, que aceita "1e3" e esconde a vírgula); a máscara (`maskMoney`) põe a vírgula e o `parseMoney` converte. */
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
    <Field
      id={id}
      label="Valor (R$)"
      hint="Digite só os números: a vírgula entra sozinha."
      error={error}
    >
      {(props) => (
        <input
          {...props}
          inputMode="numeric"
          placeholder="0,00"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(maskMoney(e.target.value))}
          className={fieldClass}
        />
      )}
    </Field>
  );
}
