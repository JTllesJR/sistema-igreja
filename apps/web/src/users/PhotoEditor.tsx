import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { primaryButtonClass, secondaryButtonClass } from '../ui/styles';
import {
  CENTERED,
  cropRect,
  MAX_ZOOM,
  pinchZoom,
  type PhotoCrop,
} from './photo';

/** Diâmetro do círculo de recorte, em pixels: o que fica dentro dele é a foto salva. */
const CIRCLE = 240;
/** Margem em volta do círculo onde a imagem aparece acinzentada (cabe na tela de 375 px do celular). */
const PAD = 30;
const OUTER = CIRCLE + 2 * PAD;
/** Quanto cada seta do teclado move a foto, em pixels da prévia. */
const KEY_STEP = 12;
const KEY_MOVES: Record<string, [number, number]> = {
  ArrowLeft: [KEY_STEP, 0],
  ArrowRight: [-KEY_STEP, 0],
  ArrowUp: [0, KEY_STEP],
  ArrowDown: [0, -KEY_STEP],
};

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/**
 * Enquadrar a foto antes de salvar. Um dedo (ou o mouse) arrasta; dois dedos fazem pinça para o zoom; o controle
 * deslizante e as setas do teclado fazem o mesmo para quem não usa toque. O círculo marca o que vai ser salvo e o resto
 * da imagem fica acinzentado. A prévia usa a mesma conta do recorte (`cropRect`): o que se vê é exatamente o que é salvo.
 * Quem usa a tela passa uma `key` por arquivo: cada foto nova começa centrada e sem zoom.
 */
export function PhotoEditor({
  file,
  busy,
  onSave,
  onCancel,
  shape = 'circle',
}: {
  file: File;
  busy: boolean;
  onSave: (crop: PhotoCrop) => void;
  onCancel: () => void;
  /** O desenho do recorte: círculo no perfil, quadrado no produto (ADR 0033). A foto salva é quadrada nos dois. */
  shape?: 'circle' | 'square';
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [crop, setCrop] = useState<PhotoCrop>(CENTERED);
  // Os dedos (ou o mouse) que estão na imagem agora, pela identidade de cada ponteiro.
  const pointers = useRef(new Map<number, Point>());

  useEffect(() => {
    const created = URL.createObjectURL(file);
    // oxlint-disable-next-line react/set-state-in-effect -- o endereço temporário é externo ao React: criar e liberar aqui (StrictMode monta duas vezes).
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);

  const rect = size ? cropRect(size.w, size.h, crop) : null;
  const scale = rect ? CIRCLE / rect.side : 1;

  /**
   * Move o centro pelo deslocamento na tela, troca o zoom se vier (valor ou conta sobre o atual) e devolve o centro para
   * dentro da imagem, senão o arrasto "acumula" além da borda. Atualização funcional: no arrasto e na pinça chegam vários
   * eventos antes de redesenhar, e nenhum pode se perder.
   */
  function moveBy(
    dx: number,
    dy: number,
    zoom?: number | ((current: number) => number),
  ) {
    if (!size) return;
    setCrop((prev) => {
      const k = CIRCLE / cropRect(size.w, size.h, prev).side;
      const asked = typeof zoom === 'function' ? zoom(prev.zoom) : zoom;
      const z = Math.min(Math.max(asked ?? prev.zoom, 1), MAX_ZOOM);
      const r = cropRect(size.w, size.h, {
        zoom: z,
        x: prev.x - dx / k / size.w,
        y: prev.y - dy / k / size.h,
      });
      return {
        zoom: z,
        x: (r.sx + r.side / 2) / size.w,
        y: (r.sy + r.side / 2) / size.h,
      };
    });
  }

  function pointerDown(event: PointerEvent<HTMLButtonElement>) {
    // O toque já fica preso ao elemento onde começou; o mouse precisa pedir, senão o arrasto "escapa" ao sair da prévia.
    if (event.pointerType === 'mouse') {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  }

  function pointerMove(event: PointerEvent<HTMLButtonElement>) {
    const all = pointers.current;
    const before = all.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    const other = [...all].find(([id]) => id !== event.pointerId)?.[1];
    all.set(event.pointerId, now);

    if (!other) {
      moveBy(now.x - before.x, now.y - before.y);
      return;
    }
    // Pinça: a distância entre os dedos dá o zoom e o ponto do meio arrasta a foto.
    const from = middle(before, other);
    const to = middle(now, other);
    moveBy(to.x - from.x, to.y - from.y, (current) =>
      pinchZoom(current, distance(before, other), distance(now, other)),
    );
  }

  function pointerEnd(event: PointerEvent<HTMLButtonElement>) {
    pointers.current.delete(event.pointerId);
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const move = KEY_MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    moveBy(...move);
  }

  return (
    <div className="space-y-4">
      {/* Botão de verdade: recebe foco e as setas do teclado, além do arrasto e da pinça. */}
      <button
        type="button"
        aria-label="Prévia da foto. Arraste para enquadrar, faça pinça com dois dedos para o zoom, ou use as setas do teclado."
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerEnd}
        onPointerCancel={pointerEnd}
        onKeyDown={keyDown}
        style={{ width: OUTER, height: OUTER }}
        // `touch-none`: no celular, arrastar e fazer pinça mexem na foto, e não rolam nem ampliam a página.
        className="relative mx-auto block cursor-grab touch-none overflow-hidden rounded-2xl bg-track select-none focus-visible:outline-2 active:cursor-grabbing"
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
                    left: PAD - rect.sx * scale,
                    top: PAD - rect.sy * scale,
                  }
                : { visibility: 'hidden' }
            }
          />
        )}
        {/* O círculo do recorte: a sombra enorme acinzenta tudo o que fica fora dele. */}
        <span
          aria-hidden="true"
          data-testid="foto-circulo"
          style={{ inset: PAD }}
          className={`pointer-events-none absolute shadow-[0_0_0_9999px_rgb(15_23_42/0.55)] ring-2 ring-white ${shape === 'circle' ? 'rounded-full' : 'rounded-[13px]'}`}
        />
      </button>

      <label className="mx-auto block w-60 text-sm font-medium">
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

      <div className="grid grid-cols-2 gap-3">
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
