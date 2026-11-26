import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { primaryButtonClass, secondaryButtonClass } from '../ui/styles';
import { CENTERED, cropRect, MAX_ZOOM, type PhotoCrop } from './photo';

/** Lado da prévia, em pixels: cabe com folga na tela de 375 px do celular. */
const BOX = 240;
/** Quanto cada seta do teclado move a foto, em pixels da prévia. */
const KEY_STEP = 12;
const KEY_MOVES: Record<string, [number, number]> = {
  ArrowLeft: [KEY_STEP, 0],
  ArrowRight: [-KEY_STEP, 0],
  ArrowUp: [0, KEY_STEP],
  ArrowDown: [0, -KEY_STEP],
};

/**
 * Enquadrar a foto antes de salvar: zoom no controle deslizante e arrastar (dedo ou mouse) para escolher a parte que
 * aparece. A prévia redonda usa a mesma conta do recorte (`cropRect`): o que se vê é exatamente o que é salvo.
 * Quem usa a tela passa uma `key` por arquivo: cada foto nova começa centrada e sem zoom.
 */
export function PhotoEditor({
  file,
  busy,
  onSave,
  onCancel,
}: {
  file: File;
  busy: boolean;
  onSave: (crop: PhotoCrop) => void;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [crop, setCrop] = useState<PhotoCrop>(CENTERED);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const created = URL.createObjectURL(file);
    // oxlint-disable-next-line react/set-state-in-effect -- o endereço temporário é externo ao React: criar e liberar aqui (StrictMode monta duas vezes).
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);

  const rect = size ? cropRect(size.w, size.h, crop) : null;
  const scale = rect ? BOX / rect.side : 1;

  /**
   * Move o centro pelo deslocamento na tela (e troca o zoom, se vier) e o devolve para dentro da imagem, senão o arrasto
   * "acumula" além da borda. Atualização funcional: no arrasto rápido chegam vários eventos antes de redesenhar.
   */
  function moveBy(dx: number, dy: number, zoom?: number) {
    if (!size) return;
    setCrop((prev) => {
      const k = BOX / cropRect(size.w, size.h, prev).side;
      const next = { ...prev, zoom: zoom ?? prev.zoom };
      const r = cropRect(size.w, size.h, {
        ...next,
        x: prev.x - dx / k / size.w,
        y: prev.y - dy / k / size.h,
      });
      return {
        zoom: next.zoom,
        x: (r.sx + r.side / 2) / size.w,
        y: (r.sy + r.side / 2) / size.h,
      };
    });
  }

  function pointerDown(event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY };
  }

  function pointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return;
    moveBy(event.clientX - drag.current.x, event.clientY - drag.current.y);
    drag.current = { x: event.clientX, y: event.clientY };
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const move = KEY_MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    moveBy(...move);
  }

  return (
    <div className="mt-3 space-y-3">
      {/* Botão de verdade: recebe foco e as setas do teclado, além do arrasto. */}
      <button
        type="button"
        aria-label="Prévia da foto. Arraste ou use as setas do teclado para enquadrar."
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={keyDown}
        style={{ width: BOX, height: BOX }}
        // `touch-none`: no celular, arrastar move a foto em vez de rolar a página.
        className="relative mx-auto block cursor-grab touch-none overflow-hidden rounded-full bg-track ring-1 ring-hairline select-none focus-visible:outline-2 active:cursor-grabbing sm:mx-0"
      >
        {url && (
          <img
            src={url}
            alt=""
            draggable={false}
            data-testid="foto-previa"
            onLoad={(event) =>
              setSize({
                w: event.currentTarget.naturalWidth,
                h: event.currentTarget.naturalHeight,
              })
            }
            className="absolute max-w-none"
            style={
              rect && size
                ? {
                    width: size.w * scale,
                    height: size.h * scale,
                    left: -rect.sx * scale,
                    top: -rect.sy * scale,
                  }
                : { visibility: 'hidden' }
            }
          />
        )}
      </button>

      <label className="mx-auto block max-w-60 text-sm font-medium sm:mx-0 sm:max-w-none">
        Zoom
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          onChange={(event) => moveBy(0, 0, Number(event.target.value))}
          className="mt-1 block w-full accent-brand"
        />
      </label>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onSave(crop)}
          disabled={busy || !size}
          className={primaryButtonClass}
        >
          {busy ? 'Enviando…' : 'Salvar a foto'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className={secondaryButtonClass}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
