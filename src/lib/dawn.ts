import { DAWNS, dawnAt } from '../../scripts/dawn.mjs';
import { createPainter, type Painter } from './dawn-gl';
import { RIM, STARTS, TILE, WHITE, grain } from './grain';

/**
 * The front page's light, drawn pixel by pixel.
 *
 * As a CSS gradient it showed rings. A light this faint is some thirty shades
 * across half a page, so each shade is a band wide enough to see, and what a
 * browser does about that differs: Chrome scatters the edges of the bands a
 * little, Safari does not. Grain laid over the gradient does not mend it,
 * since by then the shades have been rounded and the steps are in it.
 *
 * So the colour of each pixel is worked out here exactly, moved by a random
 * amount, and only then rounded. On average every point has precisely the
 * colour it should, between shades as well as on them, and there is no band to
 * have an edge. Two amounts, added: half a shade either way, which is what the
 * rounding needs, and a few shades more (`grain` in scripts/dawn.mjs) for
 * screens that show fewer shades than they are sent, and for a page that is
 * zoomed. That second one grows from nothing at the rim: starting all at once
 * it drew the rim as an edge.
 *
 * The gradient is still what moves (`.banner::before`): its animation says
 * where the light is as it opens from the butterfly, and the graphics card
 * draws it there, frame by frame (dawn-gl.ts). It is also what shows where
 * there are no scripts, or no graphics card for the opening.
 */

/** Entries in the table of colours by distance. */
const STEPS = 4096;
/** The same for the graphics card, which blends between entries and may hold no longer row. */
const FEW = 1024;

/**
 * The page's colour with the light on it, for each square of the distance from
 * the middle, as three numbers that are not yet whole.
 */
export function shades(dark: boolean, page: number[], steps = STEPS): Float32Array {
  const table = new Float32Array((steps + 1) * 3);
  for (let step = 0; step <= steps; step += 1) {
    const { colour, opacity } = dawnAt(dark ? DAWNS.dark : DAWNS.light, Math.sqrt(step / steps));
    for (let i = 0; i < 3; i += 1) {
      table[step * 3 + i] = page[i] + (colour[i] - page[i]) * opacity;
    }
  }
  return table;
}

/** A number spread evenly from -0.5 to 0.5, made one from -1 to 1 that is mostly near zero. */
const peaked = (even: number): number => Math.sign(even) * (1 - Math.sqrt(1 - 2 * Math.abs(even)));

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
export function dither(
  light: Light,
  table: Float32Array,
  spread: number,
): Uint8ClampedArray<ArrayBuffer> {
  const { width, height, middle, reach, scale } = light;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const even = grain();
  const pick = (start: number, x: number, y: number) =>
    even[((y + STARTS[start][1]) % TILE) * TILE + ((x + STARTS[start][0]) % TILE)];
  let at = 0;
  for (let y = 0; y < height; y += 1) {
    const down = ((y + 0.5) / scale - middle.y) / reach.y;
    for (let x = 0; x < width; x += 1, at += 4) {
      const across = ((x + 0.5) / scale - middle.x) / reach.x;
      const distance = across * across + down * down;
      if (distance >= 1) continue;
      const step = Math.round(distance * STEPS) * 3;
      const grown = Math.min(1, (1 - distance) * RIM) * spread;
      for (let i = 0; i < 3; i += 1) {
        const exact = table[step + i];
        // No further than white, where the grain would be cut off on one side.
        const wide = Math.min(grown, WHITE - exact);
        // Uint8ClampedArray rounds to the nearest whole shade.
        pixels[at + i] = exact + pick(i * 2, x, y) + peaked(pick(i * 2 + 1, x, y)) * wide;
      }
      pixels[at + 3] = 255;
    }
  }
  return pixels;
}

const isDark = (): boolean => {
  const { theme } = document.documentElement.dataset;
  return theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

const pageColour = (): number[] =>
  (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) ?? []).map(Number).slice(0, 3);

/**
 * Keeps `canvas` showing the light of `banner`: `data-dawn` on the banner is
 * what swaps the gradient for it. While the gradient's animation runs, a second
 * canvas beside this one shows it in motion. Drawn again for another theme or
 * another width. Returns its undoing.
 */
export function drawDawn(canvas: HTMLCanvasElement, banner: HTMLElement): () => void {
  let drawn = '';
  let timer = 0;
  let frame = 0;
  /** For the opening, made ahead of it; null once it is over, or cannot be had. */
  let painter: Painter | null | undefined;
  let painted = '';

  /** Where the light is now, and the part of the page to draw it on. */
  const measure = () => {
    const page = canvas.offsetParent;
    const gradient = getComputedStyle(banner, '::before');
    const reach = { x: parseFloat(gradient.width) / 2, y: parseFloat(gradient.height) / 2 };
    // No gradient to stand in for: in print, or with colours forced.
    if (!page || !(reach.x > 0) || !(reach.y > 0)) return null;

    const outer = page.getBoundingClientRect();
    const box = banner.getBoundingClientRect();
    const x = box.left - outer.left + parseFloat(gradient.left);
    const y = box.top - outer.top + parseFloat(gradient.top);
    const scale = window.devicePixelRatio || 1;
    // Only what is on the page, and starting on a whole device pixel, so that
    // each pixel drawn is one of the screen's and none is blended with the next.
    const left = Math.floor(Math.max(0, x - reach.x) * scale) / scale;
    const top = Math.floor(Math.max(0, y - reach.y) * scale) / scale;
    const width = Math.round((Math.min(page.clientWidth, x + reach.x) - left) * scale);
    const height = Math.round((Math.min(page.clientHeight, y + reach.y) - top) * scale);
    if (width <= 0 || height <= 0) return null;
    const light: Light = { width, height, scale, reach, middle: { x: x - left, y: y - top } };
    return { light, left, top, gradient };
  };

  const place = (
    target: HTMLCanvasElement,
    left: number,
    top: number,
    { width, height, scale }: Light,
  ) =>
    Object.assign(target.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width / scale}px`,
      height: `${height / scale}px`,
    });

  /** The light at rest, whether or not it is showing yet. */
  const draw = () => {
    const now = measure();
    const context = canvas.getContext('2d');
    const page = pageColour();
    if (!now || !context || page.length < 3) return;
    const { light, left, top } = now;
    const { width, height, scale } = light;
    const dark = isDark();
    const key = [dark, left, top, width, height, scale].join();
    if (key === drawn) return;
    canvas.width = width;
    canvas.height = height;
    context.putImageData(
      new ImageData(
        dither(light, shades(dark, page), (dark ? DAWNS.dark : DAWNS.light).grain),
        width,
        height,
      ),
      0,
      0,
    );
    place(canvas, left, top, light);
    drawn = key;
  };

  const drop = () => {
    window.cancelAnimationFrame(frame);
    frame = 0;
    painter?.release();
    painter = null;
  };

  /** The light as its animation has it at this moment. */
  const paint = (): boolean => {
    const now = measure();
    const page = pageColour();
    if (!painter || !now || page.length < 3) return false;
    const { light, left, top, gradient } = now;
    const dark = isDark();
    if (painted !== String(dark)) {
      painter.colours(shades(dark, page, FEW), page, (dark ? DAWNS.dark : DAWNS.light).grain);
      painted = String(dark);
    }
    const { a, d, e, f } = new DOMMatrixReadOnly(
      gradient.transform === 'none' ? undefined : gradient.transform,
    );
    const { middle, reach } = light;
    painter.paint(
      {
        ...light,
        middle: { x: middle.x + e, y: middle.y + f },
        reach: { x: reach.x * a, y: reach.y * d },
      },
      Number(gradient.opacity),
    );
    place(painter.canvas, left, top, light);
    return true;
  };

  /** The animation the gradient still has to run or finish, if any. */
  const opening = () =>
    banner
      .getAnimations({ subtree: true })
      .find(
        ({ effect, playState }) =>
          effect instanceof KeyframeEffect &&
          effect.target === banner &&
          effect.pseudoElement === '::before' &&
          playState !== 'finished',
      );

  const next = () => {
    if (!opening()) {
      settle();
      return;
    }
    if (paint()) frame = window.requestAnimationFrame(next);
  };

  /** Ahead of the opening, so that nothing has to be made ready as she lands. */
  const prepare = () => {
    if (painter !== undefined) return;
    painter = createPainter();
    if (!painter) return;
    painter.canvas.className = canvas.className;
    painter.canvas.setAttribute('aria-hidden', 'true');
    painter.canvas.addEventListener('webglcontextlost', () => {
      // Taken away in the middle: the gradient goes on from where it is.
      if (!painter) return;
      drop();
      delete banner.dataset.dawn;
    });
    canvas.before(painter.canvas);
    paint();
    canvas.style.visibility = 'hidden';
    draw();
  };

  /** The light at rest, or in motion, or ready for when it will be. */
  const settle = () => {
    const animation = opening();
    if (!animation) {
      draw();
      canvas.style.visibility = '';
      if (drawn) banner.dataset.dawn = '';
      drop();
      return;
    }
    prepare();
    const delay = animation.effect?.getComputedTiming().delay ?? 0;
    if (!painter || frame || Number(animation.currentTime) < delay) return;
    painter.canvas.style.visibility = 'visible';
    banner.dataset.dawn = '';
    next();
  };

  const onAnimation = (event: AnimationEvent) => {
    if (event.target === banner && event.pseudoElement === '::before') settle();
  };
  const onTheme = () => {
    // At once: a change of theme is pictured the moment after it is made.
    if (frame) paint();
    else if (drawn) draw();
  };
  const onResize = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(settle, 150);
  };

  const theme = new MutationObserver(onTheme);
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  system.addEventListener('change', onTheme);
  banner.addEventListener('animationstart', onAnimation);
  banner.addEventListener('animationend', onAnimation);
  // Called once at the start as well, which is what draws a light that is
  // there from the beginning.
  const size = new ResizeObserver(onResize);
  size.observe(document.body);
  size.observe(banner);

  return () => {
    window.clearTimeout(timer);
    drop();
    theme.disconnect();
    system.removeEventListener('change', onTheme);
    banner.removeEventListener('animationstart', onAnimation);
    banner.removeEventListener('animationend', onAnimation);
    size.disconnect();
    delete banner.dataset.dawn;
  };
}
