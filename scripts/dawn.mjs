/*
 * The light behind the name on the front page, as a curve: what
 * `scripts/draw-dawn.mjs` writes into the stylesheet as a gradient, and
 * `src/lib/dawn.ts` draws pixel by pixel. Change the colours or the strength
 * here, and run `node scripts/draw-dawn.mjs`.
 *
 * A gradient through three colours is a straight line from each to the next,
 * and where two lines meet the eye sees an edge: it read as three rings, one
 * laid on another. Here the colour is a single curve bent by the middle one,
 * and the strength falls along a cosine, flat at the middle and at the rim.
 */

/** Middle, bend and rim, and the strength at the middle, which muted text needs 4.5:1 on. */
export const DAWNS = {
  light: {
    colours: [
      [255, 185, 115],
      [245, 160, 160],
      [190, 160, 225],
    ],
    strength: 0.23,
  },
  dark: {
    colours: [
      [245, 165, 95],
      [225, 115, 115],
      [150, 115, 205],
    ],
    strength: 0.17,
  },
};

/** How fast it falls away from the middle: 1 slowly, 2 quickly. */
const FALL = 1.7;

/** The colour and its opacity at `r` of the way from the middle to the rim. */
export function dawnAt({ colours, strength }, r) {
  const [middle, bend, rim] = colours;
  return {
    colour: middle.map(
      (from, i) => (1 - r) ** 2 * from + 2 * r * (1 - r) * bend[i] + r * r * rim[i],
    ),
    opacity: r >= 1 ? 0 : strength * Math.cos((Math.PI * r) / 2) ** FALL,
  };
}
