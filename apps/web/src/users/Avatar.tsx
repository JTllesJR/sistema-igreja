import { initials } from './logic';
import { useUserPhoto } from './photo';

/**
 * O círculo de uma pessoa: a foto de perfil (ADR 0029) ou, sem foto, as iniciais. Decorativo (`aria-hidden`): o nome
 * está sempre escrito ao lado. `className` traz tamanho e cores (cada tela tem as suas).
 */
export function Avatar({
  userId,
  photoId,
  name,
  className,
}: {
  userId: string;
  photoId: string | null;
  name: string;
  className: string;
}) {
  const url = useUserPhoto(userId, photoId);

  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center overflow-hidden rounded-full ${className}`}
    >
      {url ? (
        <img
          src={url}
          alt=""
          data-testid="avatar-foto"
          className="size-full object-cover"
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
