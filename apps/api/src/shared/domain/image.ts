/**
 * O que é uma imagem aceita no sistema (ADR 0029): JPEG, PNG ou WebP, reconhecidos pela ASSINATURA dos bytes, nunca pela
 * extensão nem pelo `Content-Type` que o navegador diz (um PDF renomeado para `.jpg` não passa). Compartilhado pela foto de
 * perfil (`identity-access`) e pela foto do produto (`canteen`), sem um módulo importar o outro.
 */

/** 2 MB: a tela manda ~50 KB (recorte de 512 px); o limite só barra quem pula a tela. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type ImageContentType = 'image/jpeg' | 'image/png' | 'image/webp';

const SIGNATURES: readonly {
  type: ImageContentType;
  matches: (b: Uint8Array) => boolean;
}[] = [
  { type: 'image/jpeg', matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  {
    type: 'image/png',
    matches: (b) =>
      startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    // RIFF ???? WEBP: os bytes 4 a 7 são o tamanho, por isso não entram na comparação.
    type: 'image/webp',
    matches: (b) =>
      startsWith(b, [0x52, 0x49, 0x46, 0x46]) &&
      startsWith(b.subarray(8), [0x57, 0x45, 0x42, 0x50]),
  },
];

export function detectImageType(bytes: Uint8Array): ImageContentType | null {
  return SIGNATURES.find((s) => s.matches(bytes))?.type ?? null;
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return (
    bytes.length >= prefix.length && prefix.every((v, i) => bytes[i] === v)
  );
}
