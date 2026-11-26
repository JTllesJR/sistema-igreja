import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApis } from '../api/context';

/** Lado do quadrado da foto de perfil, em pixels (ADR 0029). O dobro do maior avatar (64 px) em tela de alta densidade. */
export const PHOTO_SIZE = 512;

/** Até onde a pessoa pode aproximar: 4× já mostra só o rosto numa foto de corpo inteiro. */
export const MAX_ZOOM = 4;

/** O enquadramento escolhido no editor: o zoom (1 = o maior quadrado que cabe) e o centro, em fração da largura e da altura. */
export interface PhotoCrop {
  zoom: number;
  x: number;
  y: number;
}

export const CENTERED: PhotoCrop = { zoom: 1, x: 0.5, y: 0.5 };

/** Pinça com dois dedos: o zoom acompanha a razão entre a distância dos dedos agora e antes, entre 1× e o máximo. */
export function pinchZoom(zoom: number, before: number, after: number): number {
  if (before <= 0) return zoom;
  return Math.min(Math.max((zoom * after) / before, 1), MAX_ZOOM);
}

/**
 * O quadrado (em pixels da imagem) que vira a foto. É a MESMA conta para a prévia do editor e para o recorte final: o que a
 * pessoa vê é o que é salvo. O quadrado nunca sai da imagem (centro perto da borda para na borda).
 */
export function cropRect(
  width: number,
  height: number,
  crop: PhotoCrop,
): { sx: number; sy: number; side: number } {
  const zoom = Math.min(Math.max(crop.zoom, 1), MAX_ZOOM);
  const side = Math.min(width, height) / zoom;
  const clamp = (center: number, length: number) =>
    Math.min(Math.max(center * length - side / 2, 0), length - side);
  return { sx: clamp(crop.x, width), sy: clamp(crop.y, height), side };
}

/**
 * Recorta o quadrado escolhido (`cropRect`) em 512×512 e recodifica (WebP; JPEG onde o navegador não gera WebP, como o
 * Safari antigo). Recodificar também apaga o EXIF, inclusive a localização GPS da foto do celular (ADR 0029).
 */
export async function cropToSquare(
  file: Blob,
  crop: PhotoCrop = CENTERED,
  size = PHOTO_SIZE,
): Promise<Blob> {
  // `from-image`: respeita a rotação que o celular grava no EXIF (senão a selfie sai deitada). O <img> do editor faz o mesmo.
  const image = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  });
  const { sx, sy, side } = cropRect(image.width, image.height, crop);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Este navegador não consegue preparar a foto.');
  context.drawImage(image, sx, sy, side, side, 0, 0, size, size);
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
  return usePhotoUrl('user-photo', photoId, () => users.photo(userId));
}

/**
 * O endereço de uma foto guardada (ADR 0029): de usuário ou de produto (ADR 0033). `kind` separa os caches; o `photoId`,
 * que muda a cada troca, é a chave: foto nova nunca aparece velha.
 */
export function usePhotoUrl(
  kind: string,
  photoId: string | null,
  fetchPhoto: () => Promise<Blob>,
): string | null {
  const photo = useQuery({
    queryKey: [kind, photoId],
    queryFn: fetchPhoto,
    enabled: photoId !== null,
    staleTime: Infinity,
    retry: false,
  });
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photo.data || photoId === null) return;
    const created = URL.createObjectURL(photo.data);
    // oxlint-disable-next-line react/set-state-in-effect -- o endereço temporário é externo ao React: criar e liberar aqui.
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [photo.data, photoId]);

  // Sem foto (ou removida), não há o que mostrar, mesmo que o endereço antigo ainda esteja no estado.
  return photoId === null || !photo.data ? null : url;
}
