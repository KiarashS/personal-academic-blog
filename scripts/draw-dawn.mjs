/*
 * Writes the front page's light into src/styles/global.css, as the stops of
 * the `--light-dawn` and `--dark-dawn` gradients:
 *
 *     node scripts/draw-dawn.mjs
 *
 * The colours and the strength are in `scripts/dawn.mjs`. Enough stops that no
 * two of the straight lines between them meet at an angle that shows.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { DAWNS, dawnAt } from './dawn.mjs';

const STOPS = 14;
const CSS = 'src/styles/global.css';

let css = await readFile(CSS, 'utf8');
for (const [theme, dawn] of Object.entries(DAWNS)) {
  const stops = Array.from({ length: STOPS + 1 }, (_, i) => {
    const { colour, opacity } = dawnAt(dawn, i / STOPS);
    return `rgb(${colour.map(Math.round).join(' ')} / ${Number((opacity * 100).toFixed(1))}%)`;
  });
  const declaration = new RegExp(`--${theme}-dawn:[^;]*;`);
  if (!declaration.test(css)) throw new Error(`${CSS} has no --${theme}-dawn to write to`);
  css = css.replace(declaration, `--${theme}-dawn: ${stops.join(', ')};`);
}
await writeFile(CSS, css);
console.log(`dawn: wrote --light-dawn and --dark-dawn; format ${CSS} with prettier`);
