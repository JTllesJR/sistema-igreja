import type { CurrentUser } from '@igreja/contracts';
import { useMutation } from '@tanstack/react-query';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useApis } from '../api/context';
import { ApiError } from '../auth/http';
import { hasPermissionAnywhere } from '../auth/permissions';
import { useSession, useSessionManager } from '../auth/SessionProvider';
import { useCongregations } from '../congregations/queries';
import { describeRoles } from '../shell/navigation';
import { TutorialCard } from '../tutorial/Tutorial';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Notice';
import {
  cardClass,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../ui/styles';
import { Avatar } from '../users/Avatar';
import { displayName } from '../users/logic';
import { PhotoEditor } from '../users/PhotoEditor';
import { BottomSheet } from '../ui/BottomSheet';
import { cropToSquare, type PhotoCrop } from '../users/photo';

export function ContaPage() {
  const session = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const congregations = useCongregations(
    user !== null && hasPermissionAnywhere(user, 'organization:read'),
  );

  // O RequireAuth já garante isso; a checagem estreita o tipo e protege contra uso fora dele.
  if (user === null) return null;
  const roles = describeRoles(
    user,
    new Map((congregations.data ?? []).map((c) => [c.id, c.name])),
  );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className={`${cardClass} flex items-center gap-4 sm:p-6`}>
        <Avatar
          userId={user.id}
          photoId={user.photoId}
          name={displayName(user)}
          className="size-16 bg-brand text-xl font-semibold text-gold"
        />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">
            {displayName(user)}
          </h1>
          <p className="text-sm break-all text-muted">{user.email}</p>
        </div>
      </section>

      {user.name === null && (
        <Notice tone="warn">
          Você ainda não informou o seu nome. Preencha abaixo: é como você vai
          aparecer para as outras pessoas (em vez do e-mail).
        </Notice>
      )}

      <NameForm user={user} />

      <PhotoForm user={user} />

      <section aria-labelledby="papeis" className={`${cardClass} sm:p-6`}>
        <h2 id="papeis" className="font-semibold">
          Seus papéis
        </h2>
        {roles.length === 0 ? (
          <p className="mt-2 text-sm text-soft-ink">Nenhum papel atribuído.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm font-medium">
            {roles.map((role, index) => (
              <li key={index}>{role}</li>
            ))}
          </ul>
        )}
      </section>

      <TutorialCard user={user} />

      <AccountActions />
    </div>
  );
}

function NameForm({ user }: { user: CurrentUser }) {
  const { account } = useApis();
  const sessionManager = useSessionManager();
  const [name, setName] = useState(user.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const rename = useMutation({
    mutationFn: (value: string) => account.rename(value),
    // A casca e o início leem o nome da sessão: recarrega quem está logado.
    onSuccess: () => sessionManager.reloadUser(),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    if (name.trim().length < 2) {
      setError('Informe o nome (ao menos 2 letras).');
      return;
    }
    setError(null);
    rename.mutate(name, {
      onSuccess: () => setSaved(true),
      onError: (e) =>
        setError(
          e instanceof ApiError
            ? e.message
            : 'Não foi possível salvar. Tente novamente.',
        ),
    });
  }

  return (
    <section aria-labelledby="seu-nome" className={`${cardClass} sm:p-6`}>
      <h2 id="seu-nome" className="font-semibold">
        Seu nome
      </h2>
      <form
        onSubmit={submit}
        noValidate
        className="mt-3 flex flex-wrap items-start gap-3"
      >
        <div className="min-w-0 flex-1">
          <Field
            id="conta-nome"
            label="Nome"
            hint="Como você aparece nas telas."
            error={error ?? undefined}
          >
            {(props) => (
              <input
                {...props}
                autoComplete="name"
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={fieldClass}
              />
            )}
          </Field>
        </div>
        <button
          type="submit"
          disabled={rename.isPending}
          // Alinhado à caixa de texto (abaixo do rótulo), não à dica embaixo dela; no celular, vai para a linha de baixo.
          className={`${primaryButtonClass} w-full sm:mt-6 sm:w-auto`}
        >
          {rename.isPending ? 'Salvando…' : 'Salvar o nome'}
        </button>
      </form>
      {saved && (
        <div role="status" className="mt-3">
          <Notice>Nome salvo.</Notice>
        </div>
      )}
    </section>
  );
}

/**
 * A foto de perfil (ADR 0029). No celular, o seletor oferece a galeria ou a câmera (sem `capture`, que obrigaria a
 * câmera). A tela recorta o centro em 512×512 antes de enviar: arquivo pequeno e sem EXIF. O servidor confere tipo e tamanho.
 */
function PhotoForm({ user }: { user: CurrentUser }) {
  const { account } = useApis();
  const sessionManager = useSessionManager();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // A imagem escolhida, enquanto a pessoa a enquadra (antes de enviar).
  const [editing, setEditing] = useState<File | null>(null);
  const failed = (e: unknown) =>
    setError(
      e instanceof ApiError
        ? e.message
        : 'Não foi possível usar esta foto. Tente outra.',
    );
  // A casca e esta tela leem a foto da sessão: depois de trocar, recarrega quem está logado.
  const change = useMutation({
    mutationFn: async ({ file, crop }: { file: File; crop: PhotoCrop }) =>
      account.changePhoto(await cropToSquare(file, crop)),
    onSuccess: async () => {
      await sessionManager.reloadUser();
      setEditing(null);
      setDone('Foto salva.');
    },
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: () => account.removePhoto(),
    onSuccess: async () => {
      await sessionManager.reloadUser();
      setDone('Foto removida.');
    },
    onError: failed,
  });
  const busy = change.isPending || remove.isPending;
  function cancel() {
    setEditing(null);
    setError(null);
  }

  function chosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Limpa: escolher o MESMO arquivo de novo (depois de um erro) precisa disparar outra vez.
    event.target.value = '';
    if (!file) return;
    setError(null);
    setDone(null);
    setEditing(file);
  }

  return (
    <section aria-labelledby="sua-foto" className={`${cardClass} sm:p-6`}>
      <h2 id="sua-foto" className="font-semibold">
        Sua foto
      </h2>
      <p className="mt-1 text-sm text-muted">
        Aparece no menu e na lista de usuários, só para quem é da sua igreja.
        Depois de escolher, uma janela abre para ajustar o zoom e enquadrar.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        {/* O rótulo faz o papel do botão: abre o seletor (no celular, galeria ou câmera). */}
        <label
          className={`${primaryButtonClass} cursor-pointer has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2`}
        >
          {user.photoId ? 'Trocar a foto' : 'Escolher uma foto'}
          <input
            type="file"
            accept="image/*"
            onChange={chosen}
            disabled={busy}
            className="sr-only"
          />
        </label>
        {user.photoId && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setDone(null);
              remove.mutate();
            }}
            disabled={busy}
            className={secondaryButtonClass}
          >
            {remove.isPending ? 'Removendo…' : 'Remover a foto'}
          </button>
        )}
      </div>
      {error && !editing && (
        <div className="mt-3">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      {editing && (
        // Um modal: no celular a folha sobe de baixo; no computador, janela no meio. Esc ou o X cancelam.
        <BottomSheet title="Ajustar a foto" onClose={cancel}>
          <PhotoEditor
            // Um editor novo por arquivo: zoom e posição recomeçam do centro.
            key={editing.name + editing.lastModified}
            file={editing}
            busy={change.isPending}
            onSave={(crop) => {
              // Nova tentativa: o aviso da anterior (ex.: sem conexão) não pode ficar ao lado de "Foto salva".
              setError(null);
              setDone(null);
              change.mutate({ file: editing, crop });
            }}
            onCancel={cancel}
          />
          {/* O cartão fica atrás do fundo escuro: a falha no envio aparece aqui, com o enquadramento mantido. */}
          {error && <Notice tone="danger">{error}</Notice>}
        </BottomSheet>
      )}
      {done && (
        <div role="status" className="mt-3">
          <Notice>{done}</Notice>
        </div>
      )}
    </section>
  );
}

function AccountActions() {
  const sessionManager = useSessionManager();
  const navigate = useNavigate();

  async function sair() {
    await sessionManager.logout();
    void navigate('/entrar', { replace: true });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Link to="/trocar-senha" className={secondaryButtonClass}>
        Trocar a senha
      </Link>
      <button
        type="button"
        onClick={() => void sair()}
        className={secondaryButtonClass}
      >
        Sair
      </button>
    </div>
  );
}
