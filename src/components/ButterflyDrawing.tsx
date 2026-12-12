/*
 * The butterfly on the front page, drawn as a monarch seen from above, head
 * up, in a box from -50 to 50: golden wings, black veins and a black border
 * along the outer edges carrying two rows of white dots, and a cluster of
 * white spots near each forewing's tip. One side is drawn and the other
 * mirrored; each wing is clipped to its own outline, so the border band and
 * the veins stay inside it. Each side is one group, which is what the
 * stylesheet folds about the body to beat the wings.
 */

const FORE = 'M-2-3C-10-15-25-31-41-36C-47-38-51-33-49-26C-47-16-41-6-34-1C-24 3-12 3-2 1Z';
const HIND = 'M-2 2C-14 0-30 4-36 14C-40 22-37 32-29 36C-21 40-11 34-6 24C-3 16-2 9-2 2Z';
/** The outer margins, where the border band and its dots run. */
const FORE_EDGE = 'M-41-36C-47-38-51-33-49-26C-47-16-41-6-34-1';
const HIND_EDGE = 'M-36 14C-40 22-37 32-29 36C-21 40-11 34-6 24';
const FORE_VEINS =
  'M-3-2-30-31M-3-2-44-27M-4-1-46-17M-5 0-40-6M-3-2-36-32M-18-13-22-20-30-21M-14-5-24-9-34-12';
const HIND_VEINS = 'M-3 3-33 17M-3 4-35 27M-3 5-27 35M-3 6-17 36M-3 7-9 28M-12 8-20 14-24 22';

type Dot = [x: number, y: number, r: number];
const FORE_DOTS: Dot[] = [
  [-46, -31, 1.3],
  [-48, -25, 1.2],
  [-47, -19, 1.2],
  [-45, -13, 1.1],
  [-42, -8, 1.1],
  [-38, -4, 1],
  [-43, -29, 1],
  [-44, -23, 0.9],
  [-43, -17, 0.9],
  [-41, -12, 0.9],
];
const APEX_DOTS: Dot[] = [
  [-38, -30, 1.6],
  [-33, -29, 1.3],
  [-36, -25, 1.2],
  [-30, -25, 1],
];
const HIND_DOTS: Dot[] = [
  [-37, 19, 1.1],
  [-37, 25, 1.1],
  [-34, 31, 1.1],
  [-29, 35, 1.1],
  [-23, 36, 1.1],
  [-17, 34, 1.1],
  [-12, 30, 1],
  [-34, 21, 0.9],
  [-33, 27, 0.9],
  [-29, 31, 0.9],
  [-23, 32, 0.9],
  [-17, 30, 0.9],
];

const dots = (list: Dot[]) =>
  list.map(([cx, cy, r]) => (
    <circle className="butterfly__dot" cx={cx} cy={cy} key={`${cx},${cy}`} r={r} />
  ));

/** One side's two wings, the left as drawn. */
function Wings() {
  return (
    <>
      <g clipPath="url(#butterfly-fore-clip)">
        <path d={FORE} fill="url(#butterfly-fore)" />
        <path className="butterfly__vein" d={FORE_VEINS} />
        <path className="butterfly__band" d={FORE_EDGE} />
        <path className="butterfly__rim" d={FORE} />
        {dots(APEX_DOTS)}
        {dots(FORE_DOTS)}
      </g>
      <g clipPath="url(#butterfly-hind-clip)">
        <path d={HIND} fill="url(#butterfly-hind)" />
        <path className="butterfly__vein" d={HIND_VEINS} />
        <path className="butterfly__band" d={HIND_EDGE} />
        <path className="butterfly__rim" d={HIND} />
        {dots(HIND_DOTS)}
      </g>
    </>
  );
}

export function ButterflyDrawing() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="-50 -50 100 100">
      <defs>
        <clipPath id="butterfly-fore-clip">
          <path d={FORE} />
        </clipPath>
        <clipPath id="butterfly-hind-clip">
          <path d={HIND} />
        </clipPath>
        {/* Darker gold at the body, brightening towards the edges. */}
        <radialGradient cx="0" cy="0" gradientUnits="userSpaceOnUse" id="butterfly-fore" r="52">
          <stop offset="0" stopColor="#b45309" />
          <stop offset="0.35" stopColor="#f59e0b" />
          <stop offset="0.75" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#fcd34d" />
        </radialGradient>
        <radialGradient cx="0" cy="0" gradientUnits="userSpaceOnUse" id="butterfly-hind" r="44">
          <stop offset="0" stopColor="#b45309" />
          <stop offset="0.4" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#fcd34d" />
        </radialGradient>
      </defs>
      <g className="butterfly__wing">
        <Wings />
      </g>
      <g className="butterfly__wing">
        <g transform="scale(-1 1)">
          <Wings />
        </g>
      </g>
      <path className="butterfly__antenna" d="M-1-11C-4-20-8-26-12-30M1-11C4-20 8-26 12-30" />
      <circle className="butterfly__body" cx="-12" cy="-30" r="1.6" />
      <circle className="butterfly__body" cx="12" cy="-30" r="1.6" />
      <ellipse className="butterfly__body" cx="0" cy="4" rx="2.6" ry="14" />
      <circle className="butterfly__body" cx="0" cy="-11" r="3" />
      <circle className="butterfly__dot" cx="0" cy="-12" r="0.8" />
      <circle className="butterfly__dot" cx="-1" cy="-2" r="0.6" />
      <circle className="butterfly__dot" cx="1" cy="3" r="0.6" />
    </svg>
  );
}
