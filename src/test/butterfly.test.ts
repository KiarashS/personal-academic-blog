import { describe, expect, it } from 'vitest';
import { flightPath, REST_TILT } from '../lib/butterfly';

describe('flightPath', () => {
  const from = { x: -300, y: 40 };
  const to = { x: 420, y: 10 };
  const path = flightPath(from, to, 90);

  it('starts where it is told and lands exactly on the letter', () => {
    expect(path).toHaveLength(91);
    expect(path[0]).toMatchObject({ x: from.x, y: from.y });
    expect(path[90]).toMatchObject({ x: to.x, y: to.y });
  });

  it('comes down onto the letter from above', () => {
    const near = path[85];
    expect(near.y).toBeLessThan(to.y);
  });

  it('banks but never flies on its side, and lands at its resting tilt', () => {
    for (const step of path) expect(Math.abs(step.rotate)).toBeLessThanOrEqual(50);
    expect(path[90].rotate).toBe(REST_TILT);
  });

  it('travels left to right with no backward jumps along the way', () => {
    const xs = path.map((step) => step.x);
    // The flutter is across the line of flight, so it can wobble, but the
    // butterfly never doubles back by more than a few pixels.
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1] - 8);
  });

  it('flies straight with the flutter off', () => {
    const calm = flightPath(from, to, 20, 0);
    expect(calm[0]).toMatchObject({ x: from.x, y: from.y });
    expect(calm[20]).toMatchObject({ x: to.x, y: to.y });
  });

  it('flies in from the right as well, facing left until it settles', () => {
    const right = flightPath({ x: 900, y: 50 }, to);
    expect(right[0]).toMatchObject({ x: 900, y: 50 });
    expect(right[90]).toMatchObject({ x: to.x, y: to.y, rotate: REST_TILT });
    expect(right[10].rotate).toBeLessThan(0);
    for (let i = 1; i < right.length; i++) {
      expect(right[i].x).toBeLessThan(right[i - 1].x + 8);
      expect(Math.abs(right[i].rotate - right[i - 1].rotate)).toBeLessThan(25);
    }
  });
});
