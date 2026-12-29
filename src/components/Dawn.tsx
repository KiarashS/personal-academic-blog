import { useEffect, useRef } from 'react';
import { drawDawn } from '../lib/dawn';

/**
 * The canvas the front page's light is drawn on, beside the banner and behind
 * everything on the page; see `src/lib/dawn.ts`.
 */
export function Dawn() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const banner = canvas?.nextElementSibling;
    return canvas && banner instanceof HTMLElement ? drawDawn(canvas, banner) : undefined;
  }, []);

  return <canvas aria-hidden="true" className="dawn" ref={ref} />;
}
