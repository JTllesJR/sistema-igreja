import { useState, type InputHTMLAttributes } from 'react';
import { Icon } from './Icon';
import { fieldClass } from './styles';

/**
 * Campo de senha com o botão de mostrar/ocultar (o "olhinho"). Ajuda quem digita no celular a conferir a senha antes de
 * enviar. O botão é um `button` de verdade, com nome para leitor de tela e `aria-pressed`; não envia o formulário.
 */
export function PasswordInput(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>,
) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`${fieldClass} pr-12`}
      />
      <button
        type="button"
        aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        // Ao lado do campo, dentro dele; 44 px de toque como o resto da tela.
        className="absolute top-1 right-0 flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:text-ink"
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} />
      </button>
    </div>
  );
}
