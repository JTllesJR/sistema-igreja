import { ValidationError } from '../../../shared/domain/domain-error.js';
import {
  detectImageType,
  MAX_IMAGE_BYTES,
  type ImageContentType,
} from '../../../shared/domain/image.js';

/** 2 MB (o mesmo limite de toda imagem do sistema, `shared/domain/image.ts`). */
export const MAX_PHOTO_BYTES = MAX_IMAGE_BYTES;

export type PhotoContentType = ImageContentType;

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
    const type = detectImageType(bytes);
    if (!type) {
      throw new ValidationError(
        'photo',
        'Envie uma foto em JPEG, PNG ou WebP.',
      );
    }
    return new ProfilePhoto(type, bytes);
  }
}
