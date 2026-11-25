import { ValidationError } from '../../../shared/domain/domain-error.js';

/** 2 MB: a tela manda ~50 KB (recorte de 512 px); o limite só barra quem pula a tela. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type PhotoContentType = 'image/jpeg' | 'image/png' | 'image/webp';

const SIGNATURES: readonly {
  type: PhotoContentType;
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

/**
 * Foto de perfil já validada (ADR 0029). O tipo vem da ASSINATURA dos bytes, nunca da extensão nem do `Content-Type`
 * que o navegador diz: um PDF renomeado para `.jpg` não passa.
 */
export class ProfilePhoto {
  private constructor(
    readonly contentType: PhotoContentType,
    readonly bytes: Uint8Array,
  ) {}

  static create(bytes: Uint8Array): ProfilePhoto {
    if (bytes.length > MAX_PHOTO_BYTES) {
      throw new ValidationError('photo', 'A foto deve ter no máximo 2 MB.');
    }
    const signature = SIGNATURES.find((s) => s.matches(bytes));
    if (!signature) {
      throw new ValidationError(
        'photo',
        'Envie uma foto em JPEG, PNG ou WebP.',
      );
    }
    return new ProfilePhoto(signature.type, bytes);
  }
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return (
    bytes.length >= prefix.length && prefix.every((v, i) => bytes[i] === v)
  );
}
