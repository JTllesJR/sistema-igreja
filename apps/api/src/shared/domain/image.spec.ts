import { describe, expect, it } from 'vitest';
import { detectImageType } from './image.js';

const bytes = (...values: number[]) => new Uint8Array(values);

describe('detectImageType', () => {
  it('reconhece JPEG, PNG e WebP pelos primeiros bytes', () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(
      detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)),
    ).toBe('image/png');
    expect(
      detectImageType(
        bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50),
      ),
    ).toBe('image/webp');
  });

  it('qualquer outra coisa (texto, PDF renomeado) não é imagem', () => {
    expect(detectImageType(new TextEncoder().encode('%PDF-1.7'))).toBeNull();
    expect(detectImageType(bytes())).toBeNull();
  });
});
