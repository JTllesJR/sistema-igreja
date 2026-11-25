import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import { MAX_PHOTO_BYTES, ProfilePhoto } from './profile-photo.js';

const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
// RIFF <4 bytes de tamanho> WEBP
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];

const file = (head: number[], size = 64) => {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  return bytes;
};

describe('ProfilePhoto (ADR 0029)', () => {
  it.each([
    ['JPEG', JPEG, 'image/jpeg'],
    ['PNG', PNG, 'image/png'],
    ['WebP', WEBP, 'image/webp'],
  ])('reconhece %s pela assinatura dos bytes', (_nome, head, type) => {
    expect(ProfilePhoto.create(file(head)).contentType).toBe(type);
  });

  it.each([
    ['vazio', new Uint8Array(0)],
    ['PDF com nome de foto', file([0x25, 0x50, 0x44, 0x46])],
    ['GIF', file([0x47, 0x49, 0x46, 0x38])],
    [
      'RIFF que não é WebP (WAV)',
      file([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]),
    ],
  ])('recusa %s', (_caso, bytes) => {
    expect(() => ProfilePhoto.create(bytes)).toThrow(ValidationError);
  });

  it('aceita exatamente 2 MB e recusa 1 byte a mais', () => {
    expect(MAX_PHOTO_BYTES).toBe(2 * 1024 * 1024);
    expect(() => ProfilePhoto.create(file(PNG, MAX_PHOTO_BYTES))).not.toThrow();
    expect(() => ProfilePhoto.create(file(PNG, MAX_PHOTO_BYTES + 1))).toThrow(
      ValidationError,
    );
  });
});
