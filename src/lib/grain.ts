/**
 * Blue noise: a tile of random numbers in which near neighbours differ, so
 * that it has detail only at the scale of single pixels. The eye takes in the
 * mean of it and not the grain, where plain random numbers clump into specks.
 */

export const TILE = 128;
/** Pixels to either side that a neighbour counts as near. */
const NEAR = 3;
const WEIGHTS = Array.from({ length: NEAR * 2 + 1 }, (_, i) =>
  Math.exp(-((i - NEAR) ** 2) / (2 * 1.5 ** 2)),
);
const TOTAL = WEIGHTS.reduce((sum, weight) => sum + weight, 0);

/** `from` averaged along rows (`step` 1) or columns (`step` TILE), the edges joined up. */
function blur(from: Float32Array, step: number): Float32Array {
  return from.map((_, at) => {
    const along = step === 1 ? at % TILE : Math.floor(at / TILE);
    const start = at - along * step;
    return (
      WEIGHTS.reduce(
        (sum, weight, i) => sum + weight * from[start + ((along + i - NEAR + TILE) % TILE) * step],
        0,
      ) / TOTAL
    );
  });
}

let tile: Float32Array | undefined;

/**
 * TILE by TILE numbers from -0.5 to 0.5, each step between them used once, so
 * their mean is exactly zero. White noise, less its own blur, put back to an
 * even spread, a few times over. Made once, and the same for every drawing.
 */
export function grain(): Float32Array {
  if (tile) return tile;
  const count = TILE * TILE;
  let noise = Float32Array.from({ length: count }, () => Math.random() - 0.5);
  for (let round = 0; round < 5; round += 1) {
    const low = blur(blur(noise, 1), TILE);
    const high = noise.map((value, at) => value - low[at]);
    const order = Uint32Array.from({ length: count }, (_, at) => at).sort(
      (a, b) => high[a] - high[b],
    );
    noise = new Float32Array(count);
    order.forEach((at, rank) => {
      noise[at] = (rank + 0.5) / count - 0.5;
    });
  }
  tile = noise;
  return tile;
}

/**
 * Where in the tile each use of it starts, far enough apart to be unrelated:
 * a pair for each of red, green and blue.
 */
export const STARTS = [
  [0, 0],
  [37, 71],
  [89, 23],
  [59, 101],
  [13, 47],
  [107, 83],
] as const;

/** The wider grain is whole where the square of the distance is a third short of the rim. */
export const RIM = 3;
/** The most a pixel can be before the half shade that rounding needs. */
export const WHITE = 254.5;
