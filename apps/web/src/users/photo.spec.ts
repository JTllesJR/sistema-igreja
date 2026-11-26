import { describe, expect, it } from 'vitest';
import { cropRect, MAX_ZOOM, pinchZoom } from './photo';

describe('cropRect (o quadrado que vira a foto de perfil)', () => {
  it('sem ajuste: o maior quadrado possível, no centro', () => {
    expect(cropRect(800, 600, { zoom: 1, x: 0.5, y: 0.5 })).toEqual({
      sx: 100,
      sy: 0,
      side: 600,
    });
  });

  it('zoom 2: o lado cai pela metade, ainda centrado no ponto escolhido', () => {
    expect(cropRect(800, 600, { zoom: 2, x: 0.5, y: 0.5 })).toEqual({
      sx: 250,
      sy: 150,
      side: 300,
    });
  });

  it('arrastado além da borda: o quadrado para na borda, nunca sai da imagem', () => {
    expect(cropRect(800, 600, { zoom: 2, x: 0, y: 1 })).toEqual({
      sx: 0,
      sy: 300,
      side: 300,
    });
    expect(cropRect(800, 600, { zoom: 2, x: 1, y: 0 })).toEqual({
      sx: 500,
      sy: 0,
      side: 300,
    });
  });

  it('zoom fora da faixa é limitado (nem menor que a imagem, nem além do máximo)', () => {
    expect(cropRect(800, 600, { zoom: 0.5, x: 0.5, y: 0.5 }).side).toBe(600);
    expect(cropRect(800, 600, { zoom: 99, x: 0.5, y: 0.5 }).side).toBe(
      600 / MAX_ZOOM,
    );
  });
});

describe('pinchZoom (dois dedos na imagem)', () => {
  it('afastar os dedos aumenta o zoom na mesma proporção; aproximar diminui', () => {
    expect(pinchZoom(1, 100, 150)).toBe(1.5);
    expect(pinchZoom(2, 200, 100)).toBe(1);
  });

  it('fica entre 1 e o máximo, por mais que os dedos se afastem ou se juntem', () => {
    expect(pinchZoom(3, 100, 1000)).toBe(MAX_ZOOM);
    expect(pinchZoom(1.2, 100, 10)).toBe(1);
  });

  it('dedos na mesma posição (distância zero no começo) não mudam o zoom', () => {
    expect(pinchZoom(2, 0, 50)).toBe(2);
  });
});
