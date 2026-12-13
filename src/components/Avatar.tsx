import { useEffect, useRef } from 'react';
import { avatarCopyPath, isUrl } from '../lib/avatar';
import { withBase } from '../lib/urls';
import { siteConfig } from '../site.config';
import { cometRuns } from '../lib/comet';

/**
 * The light that runs once round the rim on hover; see `src/lib/comet.ts`.
 * Its tail is about 150px on a desktop portrait, and the pill's ten dashes
 * left it in 15px bands; 32 leave steps too small to see. Each frame only
 * turns the svg, so the extra dashes cost nothing while it moves.
 */
const GLINT = cometRuns(24, 32);

/**
 * The portrait beside the name. A file kept under `public/` needs the
 * deployment's base; a URL is left alone.
 *
 * A build shows the 416px copy the build writes (`src/lib/avatar.ts`); the dev
 * server has no such copy and shows the original. Both bundles of a build see
 * the same `PROD`, so the server's markup and the browser's agree.
 *
 * `decoding="async"` and an explicit aspect ratio in the stylesheet keep it
 * from shifting the banner as it loads, which on a page that is one screen
 * tall would move every line under it.
 *
 * The request that matters is the build's: `portraitPreload` in
 * scripts/prerender.mjs puts a high-priority preload in the head, ahead of the
 * stylesheet and the scripts. React also writes a preload for this `img` at
 * the top of the body, at the low priority images start with; the browser
 * fetches the file once either way.
 */
/**
 * One lap of the light: the whole svg turns once, from the top back to it,
 * fading in at the start and out at the end. A turn of a circle about its
 * centre moves every point along it at the same speed, and a transform and an
 * opacity are what a browser animates off the main thread, so the lap stays
 * even when the page is busy; moving each dash's offset instead repainted all
 * ten every frame.
 */
const LAP: Keyframe[] = [
  { opacity: 0, transform: 'rotate(-90deg)' },
  { offset: 0.18, opacity: 1 },
  { offset: 0.72, opacity: 1 },
  { opacity: 0, transform: 'rotate(270deg)' },
];
const LAP_TIMING: KeyframeAnimationOptions = {
  duration: 1600,
  easing: 'cubic-bezier(0.37, 0, 0.63, 1)',
};

/**
 * Sends the light round once each time a mouse or pen comes onto the
 * portrait. Started from a script, not `:hover`: tied to the hover, the light
 * vanished mid-lap the moment the pointer left and jumped back to the top when
 * it returned. Now a lap, once begun, finishes, and a pointer that leaves and
 * comes back during it does not restart it. Nothing for a touch, which has no
 * resting pointer, or for a reader who asks for less motion.
 */
function useGlint() {
  const portrait = useRef<HTMLDivElement>(null);
  const glint = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const root = portrait.current;
    const light = glint.current;
    if (!root || !light || typeof light.animate !== 'function') return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lap: Animation | undefined;

    const run = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || still.matches) return;
      if (lap?.playState === 'running') return;
      lap = light.animate(LAP, LAP_TIMING);
    };

    root.addEventListener('pointerenter', run);
    return () => {
      root.removeEventListener('pointerenter', run);
      lap?.cancel();
    };
  }, []);

  return { glint, portrait };
}

export function Avatar({ src }: { src: string }) {
  const shown = isUrl(src) ? src : withBase(import.meta.env.PROD ? avatarCopyPath(src) : src);
  const { glint, portrait } = useGlint();

  return (
    <div className="banner__avatar" ref={portrait}>
      <img alt={siteConfig.title} className="banner__avatar-image" decoding="async" src={shown} />
      {/* The rim, drawn once on arrival, and the light that runs round it on
          hover; `.banner__avatar-ring` in global.css. */}
      <svg aria-hidden="true" className="banner__avatar-ring" focusable="false">
        <circle className="banner__avatar-rim" pathLength={100} />
      </svg>
      <svg
        aria-hidden="true"
        className="banner__avatar-ring banner__avatar-glint"
        focusable="false"
        ref={glint}
      >
        {GLINT.map((run) => (
          <circle key={run.strokeDasharray} pathLength={100} style={run} />
        ))}
      </svg>
    </div>
  );
}
