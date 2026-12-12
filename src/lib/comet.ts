/**
 * A light with a fading tail, run along an outline: the Featured pill's border
 * and the portrait's rim. A stroke has one colour along its length, so the
 * tail is several faint dashes laid over each other, each a `pathLength={100}`
 * shape with one of these styles.
 *
 * Each pattern is 100 long, a share of the outline whatever its size. All the
 * dashes end at the head, `tail` along; the first runs the whole length of the
 * tail and each after it starts one step nearer the head, so a point on the
 * tail is under more of them the nearer the head it is. Each one's opacity is
 * chosen so that what they add up to climbs as the square of the distance from
 * the tip: from nearly nothing at the tip, where the tail once stopped at a
 * fifth of the colour in a visible edge, to all of it at the head.
 */
export function cometRuns(tail = 30, steps = 10) {
  const reached = (k: number) => (k / steps) ** 2;
  return Array.from({ length: steps }, (_, index) => {
    const before = reached(index);
    const opacity = index === steps - 1 ? 1 : 1 - (1 - reached(index + 1)) / (1 - before);
    const start = (index * tail) / steps;
    return {
      opacity: Number(opacity.toFixed(3)),
      strokeDasharray: `0 ${start} ${tail - start} ${100 - tail}`,
    };
  });
}
