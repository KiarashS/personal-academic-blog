/*
 * The light behind the name on the front page (`.banner::before`), worked out:
 *
 *     node scripts/draw-dawn.mjs
 *
 * writes `--light-dawn` and `--dark-dawn` into src/styles/global.css and the
 * grain they are drawn under to src/styles/grain.png. Change the colours or
 * the strength here and run it again.
 *
 * A gradient through three colours is a straight line from each to the next,
 * and where two lines meet the eye sees an edge: it read as three rings, one
 * laid on another. Here the colour is a single curve bent by the middle one,
 * and the strength falls along a cosine, flat at the middle and at the rim, in
 * enough stops that no two lines meet at an angle that shows.
 *
 * That leaves the steps of the screen itself. A light this faint is some
 * thirty shades across half a page, and each is a band wide enough to see. The
 * grain moves every pixel by a shade or so at random, which breaks their edges
 * and is too fine to be seen for itself.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';

/** Middle, bend and rim, and the strength at the middle, which muted text needs 4.5:1 on. */
const DAWNS = {
  'light-dawn': { colours: ['255 185 115', '245 160 160', '190 160 225'], strength: 0.23 },
  'dark-dawn': { colours: ['245 165 95', '225 115 115', '150 115 205'], strength: 0.17 },
};
const STOPS = 14;
/** How fast it falls away from the middle: 1 slowly, 2 quickly. */
const FALL = 1.7;
/** The grain's tile, in pixels, and the most it moves a pixel, in shades of 255. */
const GRAIN = { size: 128, shades: 3 };

const CSS = 'src/styles/global.css';

function dawn({ colours, strength }) {
  const [middle, bend, rim] = colours.map((colour) => colour.split(' ').map(Number));
  return Array.from({ length: STOPS + 1 }, (_, i) => {
    const r = i / STOPS;
    const alpha = i === STOPS ? 0 : strength * Math.cos((Math.PI * r) / 2) ** FALL;
    const colour = middle.map((from, channel) =>
      Math.round((1 - r) ** 2 * from + 2 * r * (1 - r) * bend[channel] + r * r * rim[channel]),
    );
    return `rgb(${colour.join(' ')} / ${Number((alpha * 100).toFixed(1))}%)`;
  }).join(', ');
}

/** A grey PNG with opacity: black or white pixels, each faint by a random amount. */
function grain({ size, shades }) {
  // Seeded, so that running it again changes nothing.
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const row = size * 2 + 1;
  const pixels = Buffer.alloc(size * row);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const at = y * row + 1 + x * 2;
      pixels[at] = random() < 0.5 ? 0 : 255;
      pixels[at + 1] = Math.round(random() * shades);
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 4], 8); // 8 bits a channel, grey with alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

let css = await readFile(CSS, 'utf8');
for (const [name, settings] of Object.entries(DAWNS)) {
  const declaration = new RegExp(`--${name}:[^;]*;`);
  if (!declaration.test(css)) throw new Error(`${CSS} has no --${name} to write to`);
  css = css.replace(declaration, `--${name}: ${dawn(settings)};`);
}
await writeFile(CSS, css);
await writeFile('src/styles/grain.png', grain(GRAIN));
console.log(`dawn: wrote ${Object.keys(DAWNS).join(' and ')}; format ${CSS} with prettier`);
