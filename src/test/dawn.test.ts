import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAWNS, dawnAt } from '../../scripts/dawn.mjs';
import { dither, shades, type Light } from '../lib/dawn';

const light: Light = {
  width: 900,
  height: 600,
  scale: 1,
  middle: { x: 450, y: 300 },
  reach: { x: 440, y: 290 },
};

/** How far the mean of each ring around the middle is from the colour it should be, in shades. */
function worstRing(pixels: ArrayLike<number>, table: Float32Array): number {
  const RINGS = 100;
  const off = Array.from({ length: RINGS * 3 }, () => ({ sum: 0, count: 0 }));
  for (let y = 0; y < light.height; y += 1) {
    for (let x = 0; x < light.width; x += 1) {
      const across = (x + 0.5 - light.middle.x) / light.reach.x;
      const down = (y + 0.5 - light.middle.y) / light.reach.y;
      const distance = across ** 2 + down ** 2;
      if (distance >= 1) continue;
      const step = Math.round(distance * (table.length / 3 - 1)) * 3;
      for (let i = 0; i < 3; i += 1) {
        const ring = off[Math.floor(Math.sqrt(distance) * RINGS) * 3 + i];
        ring.sum += pixels[(y * light.width + x) * 4 + i] - table[step + i];
        ring.count += 1;
      }
    }
  }
  return Math.max(...off.filter(({ count }) => count > 2000).map((r) => Math.abs(r.sum / r.count)));
}

describe.each([
  ['light', false, [253, 253, 252]],
  ['dark', true, [20, 20, 15]],
])('the %s dawn', (theme, dark, page) => {
  const table = shades(dark, page);
  const { grain } = DAWNS[dark ? 'dark' : 'light'];
  const drawn = dither(light, table, grain);

  it('is the right colour on average at every distance, so it has no rings', () => {
    expect(worstRing(drawn, table)).toBeLessThan(0.1);

    // What a gradient does: the nearest shade for each pixel. If this passed,
    // the measure above would be measuring nothing.
    const rounded = drawn.map((_, at) => {
      const x = (((at >> 2) % light.width) + 0.5 - light.middle.x) / light.reach.x;
      const y = (Math.floor((at >> 2) / light.width) + 0.5 - light.middle.y) / light.reach.y;
      const step = Math.round(Math.min(1, x ** 2 + y ** 2) * (table.length / 3 - 1)) * 3;
      return at % 4 === 3 ? 255 : table[step + (at % 4)];
    });
    expect(worstRing(rounded, table)).toBeGreaterThan(0.3);
  });

  it('meets the page at the rim, and is clear outside it', () => {
    expect([...table.slice(-3)]).toEqual(page);
    expect(drawn[3]).toBe(0);
  });

  it('has no edge at the rim: the grain comes in from nothing', () => {
    const moved = [0, 0];
    const count = [0, 0];
    for (let y = 0; y < light.height; y += 1) {
      for (let x = 0; x < light.width; x += 1) {
        const across = (x + 0.5 - light.middle.x) / light.reach.x;
        const down = (y + 0.5 - light.middle.y) / light.reach.y;
        const r = Math.hypot(across, down);
        const ring = r >= 0.98 && r < 1 ? 0 : r >= 0.7 && r < 0.72 ? 1 : -1;
        if (ring < 0) continue;
        const at = (y * light.width + x) * 4;
        const step = Math.round(r * r * (table.length / 3 - 1)) * 3;
        moved[ring] += Math.abs(drawn[at] - table[step]);
        count[ring] += 1;
      }
    }
    expect(moved[0] / count[0]).toBeLessThan(0.1);
    expect(moved[1] / count[1]).toBeGreaterThan(0.5);
  });

  it('keeps its rings away on a screen with a quarter of the shades', () => {
    const coarse = (pixels: ArrayLike<number>) =>
      Array.from(pixels, (value) => (Math.round((value / 255) * 63) / 63) * 255);
    // Inside the rim, where the grain is whole.
    const inner = { ...light, width: 500, height: 330, middle: { x: 250, y: 165 } };
    const spread = (pixels: number[]) => {
      const sums = Array.from({ length: 50 }, () => ({ sum: 0, count: 0 }));
      for (let y = 0; y < inner.height; y += 1) {
        for (let x = 0; x < inner.width; x += 1) {
          const across = (x + 0.5 - inner.middle.x) / inner.reach.x;
          const down = (y + 0.5 - inner.middle.y) / inner.reach.y;
          const r = Math.hypot(across, down);
          const step = Math.round(r * r * (table.length / 3 - 1)) * 3;
          const ring = sums[Math.floor(r * 50)];
          // Blue on the light theme and red on the dark one change the most.
          const i = dark ? 0 : 2;
          ring.sum += pixels[(y * inner.width + x) * 4 + i] - table[step + i];
          ring.count += 1;
        }
      }
      const means = sums.filter(({ count }) => count > 800).map(({ sum, count }) => sum / count);
      return Math.max(...means) - Math.min(...means);
    };
    expect(spread(coarse(dither(inner, table, grain)))).toBeLessThan(dark ? 1 : 0.5);
    expect(spread(coarse(dither(inner, table, 0)))).toBeGreaterThan(1.5);
  });

  it('is the gradient in the stylesheet', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    const stops = [
      ...(css
        .match(new RegExp(`--${theme}-dawn:([^;]*);`))?.[1]
        .matchAll(/rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)%\)/g) ?? []),
    ].map(([, ...numbers]) => numbers.map(Number));
    expect(stops.length).toBeGreaterThan(8);
    stops.forEach((stop, i) => {
      const { colour, opacity } = dawnAt(DAWNS[dark ? 'dark' : 'light'], i / (stops.length - 1));
      expect(stop.slice(0, 3)).toEqual(colour.map(Math.round));
      expect(stop[3]).toBeCloseTo(opacity * 100, 0);
    });
  });
});
