import type { CurrentUser } from '@igreja/contracts';
import { useState } from 'react';
import { useApis } from '../api/context';
import { useSessionManager } from '../auth/SessionProvider';
import { cardClass, secondaryButtonClass } from '../ui/styles';
import { TutorialDialog } from './TutorialDialog';
import { tutorialFor } from './steps';

/**
 * Abre sozinho no primeiro acesso (ADR 0030), já DEPOIS da troca da senha temporária. Concluir ou pular avisa o servidor,
 * que guarda a data por usuário: não volta em outro aparelho. Se o aviso falhar (sem rede), o tutorial some agora e
 * reaparece no próximo acesso, o que é inofensivo.
 */
export function FirstAccessTutorial({ user }: { user: CurrentUser }) {
  const { account } = useApis();
  const sessionManager = useSessionManager();
  const [open, setOpen] = useState(true);

  if (!open || !user.tutorialPending || user.mustChangePassword) return null;

  function close() {
    setOpen(false);
    account
      .seeTutorial()
      .then(() => sessionManager.reloadUser())
      .catch(() => undefined);
  }

  return <TutorialDialog steps={tutorialFor(user)} onClose={close} />;
}

/** O cartão "Tutorial" de "Minha conta": rever não muda nada no servidor, então só abre a mesma janela. */
export function TutorialCard({ user }: { user: CurrentUser }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="tutorial" className={`${cardClass} sm:p-6`}>
      <h2 id="tutorial" className="font-semibold">
        Tutorial
      </h2>
      <p className="mt-1 text-sm text-soft-ink">
        O passo a passo do que o seu papel permite fazer no sistema.
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${secondaryButtonClass} mt-3 w-full sm:w-auto`}
      >
        Ver o tutorial
      </button>
      {open && (
        <TutorialDialog
          steps={tutorialFor(user)}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
