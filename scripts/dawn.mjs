/*
 * The light behind the name on the front page, as a curve: what
 * `scripts/draw-dawn.mjs` writes into the stylesheet as a gradient, and
 * `src/lib/dawn.ts` draws pixel by pixel. Change the colours or the strength
 * here, and run `node scripts/draw-dawn.mjs`.
 *
 * Two neighbouring colours and no more. It went through three, peach to pink to
 * violet, and each had a zone of its own that read as a layer laid on the last.
 * The strength has no corner anywhere, the rim included, where it and how fast
 * it is falling both reach nothing.
 *
 * `grain` is how far, in shades of 255, a pixel may be moved at random. One is
 * enough for a screen that shows every shade; many show a quarter of them, and
 * there the light falls into rings unless the grain spans four.
 */

/** Middle and rim, and the strength at the middle, which muted text needs 4.5:1 on. */
export const DAWNS = {
  light: {
    colours: [
      [255, 180, 120],
      [245, 155, 150],
    ],
    strength: 0.28,
    grain: 4,
  },
  dark: {
    colours: [
      [245, 160, 95],
      [225, 120, 105],
    ],
    strength: 0.17,
    grain: 3,
  },
};

/** How fast it falls away from the middle: 2 slowly, 3 quickly. */
const FALL = 2.3;

/** The colour and its opacity at `r` of the way from the middle to the rim. */
export function dawnAt({ colours, strength }, r) {
  const [middle, rim] = colours;
  return {
    colour: middle.map((from, i) => from + (rim[i] - from) * r * r),
    opacity: r >= 1 ? 0 : strength * (1 - r * r) ** FALL,
  };
}
