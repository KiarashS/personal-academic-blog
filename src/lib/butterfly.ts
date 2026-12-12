/**
 * Sent on `window` each time the front page's signature starts writing, the
 * first time and each replay on a click; `detail.finished` is how long the
 * writing takes, in milliseconds. The butterfly waits for it.
 */
export const SIGNATURE_PLAY = 'signature:play';

export interface SignaturePlay {
  finished: number;
}

export interface Point {
  x: number;
  y: number;
}

/** A place on the flight and the way the butterfly faces there, in degrees (0 is head up). */
export interface FlightStep extends Point {
  rotate: number;
}

/** The tilt it rests at on the letter, leaning into the name. */
export const REST_TILT = -14;

const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;

/**
 * The flight from `from` to `to` as `steps + 1` evenly timed places.
 *
 * One cubic curve carries it: out of the start rising, and down onto the
 * letter from above, the way a butterfly drops onto a flower rather than
 * gliding in level. On that, a flutter across the line of flight, a few rises
 * and dips that die away towards the landing so it settles rather than lands
 * mid-bob. Time is eased out: quick across the page, slowing as it arrives.
 *
 * It faces where it is going, which is what makes the path read as flight:
 * the heading is the direction of travel, held within 50 degrees of upright
 * (a butterfly banks but does not fly on its side), and turns to the resting
 * tilt over the last fifth.
 */
export function flightPath(from: Point, to: Point, steps = 90, flutter = 1): FlightStep[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const span = Math.hypot(dx, dy) || 1;
  // Out rising a little, in from above.
  const c1 = { x: from.x + dx * 0.4, y: from.y + dy * 0.2 - span * 0.12 };
  const c2 = { x: to.x - dx * 0.12, y: to.y - span * 0.3 };
  // Across the line of flight.
  const normal = { x: -dy / span, y: dx / span };
  const amplitude = Math.min(34, span * 0.08) * flutter;

  const place = (t: number): Point => {
    const u = 1 - (1 - t) ** 2.2;
    const wave = Math.sin(t * Math.PI * 7) * amplitude * (1 - t) ** 1.6;
    return {
      x: cubic(from.x, c1.x, c2.x, to.x, u) + normal.x * wave,
      y: cubic(from.y, c1.y, c2.y, to.y, u) + normal.y * wave,
    };
  };

  const points = Array.from({ length: steps + 1 }, (_, i) => place(i / steps));
  return points.map((point, i) => {
    const t = i / steps;
    const ahead = points[Math.min(i + 1, steps)];
    const behind = points[Math.max(i - 1, 0)];
    const heading = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI + 90;
    const wrapped = ((((heading + 180) % 360) + 360) % 360) - 180;
    const flying = Math.max(-50, Math.min(50, wrapped));
    const settle = Math.min(1, Math.max(0, (t - 0.8) / 0.2));
    const rotate = flying + (REST_TILT - flying) * settle;
    return {
      x: Number(point.x.toFixed(2)),
      y: Number(point.y.toFixed(2)),
      rotate: Number(rotate.toFixed(2)),
    };
  });
}
