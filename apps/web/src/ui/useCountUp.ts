import { useEffect, useState } from 'react';

/**
 * Os números do Início contam de 0 até o valor em 600 ms, desacelerando no fim (ADR 0032). É só enfeite: o leitor de tela
 * e quem pediu ao aparelho menos movimento recebem o valor final na hora.
 */
export function useCountUp(target: number): number {
  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [shown, setShown] = useState(reduced ? target : 0);

  useEffect(() => {
    if (reduced) {
      setShown(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 600);
      setShown(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);

  return shown;
}
