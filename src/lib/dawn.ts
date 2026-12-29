import { DAWNS, dawnAt } from '../../scripts/dawn.mjs';

/**
 * The front page's light, drawn pixel by pixel once it has settled.
 *
 * As a CSS gradient it showed rings. A light this faint is some thirty shades
 * across half a page, so each shade is a band wide enough to see, and what a
 * browser does about that differs: Chrome scatters the edges of the bands a
 * little, Safari does not. Grain laid over the gradient does not mend it,
 * since by then the shades have been rounded and the steps are in it.
 *
 * So the colour of each pixel is worked out here exactly, moved by a random
 * amount of up to a shade either way, and only then rounded. On average every
 * point has precisely the colour it should, between shades as well as on them,
 * and there is no band to have an edge. The noise is one shade in 255.
 *
 * The gradient still does everything else (`.banner::before`): it opens from
 * the butterfly, which is a movement and shows no rings, and it is there while
 * this has not run or cannot.
 */

/** Entries in the table of colours by distance, and in the table of noise. */
const STEPS = 4096;
const NOISE = 1 << 16;

/**
 * The page's colour with the light on it, for each square of the distance from
 * the middle, as three numbers that are not yet whole.
 */
export function shades(dark: boolean, page: number[]): Float32Array {
  const table = new Float32Array((STEPS + 1) * 3);
  for (let step = 0; step <= STEPS; step += 1) {
    const { colour, opacity } = dawnAt(dark ? DAWNS.dark : DAWNS.light, Math.sqrt(step / STEPS));
    for (let i = 0; i < 3; i += 1) {
      table[step * 3 + i] = page[i] + (colour[i] - page[i]) * opacity;
    }
  }
  return table;
}

/** Two dice, not one, so that the grain is as fine between two shades as on one. */
function dice(): Float32Array {
  return Float32Array.from({ length: NOISE }, () => Math.random() - Math.random());
}

/** The light in its own box, `scale` device pixels to one of the page's. */
export interface Light {
  width: number;
  height: number;
  /** The middle and the reach of the ellipse, in the page's pixels from the box's corner. */
  middle: { x: number; y: number };
  reach: { x: number; y: number };
  scale: number;
}

/** Every pixel of the light, opaque inside the ellipse and clear outside it. */
export function dither(light: Light, table: Float32Array): Uint8ClampedArray<ArrayBuffer> {
  const { width, height, middle, reach, scale } = light;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const noise = dice();
  let at = 0;
  for (let y = 0; y < height; y += 1) {
    const down = ((y + 0.5) / scale - middle.y) / reach.y;
    // Each row starts somewhere else in the noise, so no pattern repeats.
    let die = Math.floor(Math.random() * NOISE);
    for (let x = 0; x < width; x += 1, at += 4) {
      const across = ((x + 0.5) / scale - middle.x) / reach.x;
      const distance = across * across + down * down;
      if (distance >= 1) continue;
      const step = Math.round(distance * STEPS) * 3;
      // Uint8ClampedArray rounds to the nearest whole shade.
      pixels[at] = table[step] + noise[die++ & (NOISE - 1)];
      pixels[at + 1] = table[step + 1] + noise[die++ & (NOISE - 1)];
      pixels[at + 2] = table[step + 2] + noise[die++ & (NOISE - 1)];
      pixels[at + 3] = 255;
    }
  }
  return pixels;
}

const isDark = (): boolean => {
  const { theme } = document.documentElement.dataset;
  return theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

/**
 * Keeps `canvas` showing the light of `banner`, from when the gradient has
 * settled: `data-dawn` on the banner is what swaps one for the other. Drawn
 * again for another theme or another width. Returns its undoing.
 */
export function drawDawn(canvas: HTMLCanvasElement, banner: HTMLElement): () => void {
  let drawn = '';
  let timer = 0;

  const draw = () => {
    const page = canvas.offsetParent;
    const gradient = getComputedStyle(banner, '::before');
    const reach = { x: parseFloat(gradient.width) / 2, y: parseFloat(gradient.height) / 2 };
    // No gradient to stand in for: in print, or with colours forced.
    if (!page || !(reach.x > 0) || !(reach.y > 0)) return;

    const frame = page.getBoundingClientRect();
    const box = banner.getBoundingClientRect();
    const x = box.left - frame.left + parseFloat(gradient.left);
    const y = box.top - frame.top + parseFloat(gradient.top);
    const scale = window.devicePixelRatio || 1;
    // Only what is on the page, and starting on a whole device pixel, so that
    // each pixel drawn is one of the screen's and none is blended with the next.
    const left = Math.floor(Math.max(0, x - reach.x) * scale) / scale;
    const top = Math.floor(Math.max(0, y - reach.y) * scale) / scale;
    const width = Math.round((Math.min(page.clientWidth, x + reach.x) - left) * scale);
    const height = Math.round((Math.min(page.clientHeight, y + reach.y) - top) * scale);
    if (width <= 0 || height <= 0) return;

    const dark = isDark();
    const key = [dark, left, top, width, height, scale].join();
    if (key === drawn) return;

    const context = canvas.getContext('2d');
    if (!context) return;
    const colour = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) ?? []).map(
      Number,
    );
    if (colour.length < 3) return;
    canvas.width = width;
    canvas.height = height;
    const light = { width, height, scale, reach, middle: { x: x - left, y: y - top } };
    context.putImageData(new ImageData(dither(light, shades(dark, colour)), width, height), 0, 0);
    Object.assign(canvas.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width / scale}px`,
      height: `${height / scale}px`,
    });
    drawn = key;
    banner.dataset.dawn = '';
  };

  /** Now, unless the gradient is still on its way, which ends in `animationend`. */
  const settle = () => {
    const moving = banner
      .getAnimations({ subtree: true })
      .some(
        ({ effect, playState }) =>
          effect instanceof KeyframeEffect &&
          effect.target === banner &&
          effect.pseudoElement === '::before' &&
          playState !== 'finished',
      );
    if (!moving) draw();
  };

  const onEnd = (event: AnimationEvent) => {
    if (event.target === banner && event.pseudoElement === '::before') settle();
  };
  const onTheme = () => {
    // At once: a change of theme is pictured the moment after it is made.
    if (drawn) draw();
  };
  const onResize = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(settle, 150);
  };

  const theme = new MutationObserver(onTheme);
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  system.addEventListener('change', onTheme);
  banner.addEventListener('animationend', onEnd);
  // Called once at the start as well, which is what draws a light that is
  // there from the beginning.
  const size = new ResizeObserver(onResize);
  size.observe(document.body);
  size.observe(banner);

  return () => {
    window.clearTimeout(timer);
    theme.disconnect();
    system.removeEventListener('change', onTheme);
    banner.removeEventListener('animationend', onEnd);
    size.disconnect();
    delete banner.dataset.dawn;
  };
}
