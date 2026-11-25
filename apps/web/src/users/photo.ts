import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApis } from '../api/context';

/** Lado do quadrado da foto de perfil, em pixels (ADR 0029). O dobro do maior avatar (64 px) em tela de alta densidade. */
export const PHOTO_SIZE = 512;

/**
 * Recorta o CENTRO da imagem num quadrado de 512×512 e recodifica (WebP; JPEG onde o navegador não gera WebP, como o
 * Safari antigo). Recodificar também apaga o EXIF, inclusive a localização GPS da foto do celular (ADR 0029).
 */
export async function cropToSquare(
  file: Blob,
  size = PHOTO_SIZE,
): Promise<Blob> {
  // `from-image`: respeita a rotação que o celular grava no EXIF (senão a selfie sai deitada).
  const image = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Este navegador não consegue preparar a foto.');
  context.drawImage(
    image,
    (image.width - side) / 2,
    (image.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  image.close();

  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  const webp = await encode('image/webp');
  // `toBlob` cai para PNG quando não sabe o tipo pedido: aí JPEG fica bem menor.
  const blob = webp?.type === 'image/webp' ? webp : await encode('image/jpeg');
  if (!blob) throw new Error('Não foi possível preparar a foto.');
  return blob;
}

/**
 * O endereço (object URL) da foto de um usuário, ou `null` enquanto carrega ou se não há foto. O `<img>` não consegue
 * mandar o token de acesso (ele fica só na memória, ADR 0011), então a foto vem por `fetch` autenticado. A chave do
 * cache é o `photoId`, que muda a cada troca: foto nova nunca aparece velha.
 */
export function useUserPhoto(
  userId: string,
  photoId: string | null,
): string | null {
  const { users } = useApis();
  const photo = useQuery({
    queryKey: ['user-photo', photoId],
    queryFn: () => users.photo(userId),
    enabled: photoId !== null,
    staleTime: Infinity,
    retry: false,
  });
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photo.data || photoId === null) {
      setUrl(null);
      return;
    }
    const created = URL.createObjectURL(photo.data);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [photo.data, photoId]);

  return url;
}
