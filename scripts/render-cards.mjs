import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchChromium } from './chromium.mjs';

const dist = resolve('dist');
const serverEntry = pathToFileURL(join(resolve('dist-server'), 'entry-server.js')).href;
const { posts, siteConfig } = await import(serverEntry);

/*
 * The logo, inlined rather than linked. The card is rendered from a string with
 * no server behind it, so a `src` would have nothing to resolve against; and at
 * 104px the frosted version is one of the few places on the site with room to
 * be seen properly.
 */
const logo = await readFile(resolve('src/content/logo.svg'), 'utf8');

/*
 * The site's serif, inlined for the same reason. Named by family alone the
 * card got whatever serif the build machine had: on a Linux runner none of
 * Iowan, Charter or Georgia, so a Times-like fallback that looked nothing like
 * the pages the link leads to. The Latin files cover every title so far; the
 * extended one adds the accented letters of names.
 */
const fontFile = (name) =>
  readFile(resolve('src/styles/fonts', name)).then((bytes) => bytes.toString('base64'));
const [serifLatin, serifLatinExt] = await Promise.all([
  fontFile('source-serif-4-latin-wght-normal.woff2'),
  fontFile('source-serif-4-latin-ext-wght-normal.woff2'),
]);
const fonts = `
  @font-face {
    font-family: 'Source Serif 4'; font-weight: 200 900;
    src: url(data:font/woff2;base64,${serifLatinExt}) format('woff2');
    unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1E00-1E9F, U+1EF2-1EFF, U+A720-A7FF;
  }
  @font-face {
    font-family: 'Source Serif 4'; font-weight: 200 900;
    src: url(data:font/woff2;base64,${serifLatin}) format('woff2');
  }`;
const SERIF = `'Source Serif 4', Georgia, serif`;
const SANS = `-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;

const MIME = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

/*
 * A post's banner, as a data URI to lay behind its card. The page is rendered
 * from a string with no server behind it, so a `src` would have nothing to
 * resolve against. Only a file under public/ can be used: a banner hosted
 * somewhere else, or a YouTube still, would make the card wait on a network
 * the build may not have.
 */
async function backdrop(banner) {
  const src = banner?.poster ?? banner?.src ?? '';
  if (!src.startsWith('/')) return '';
  const type = MIME[extname(src).toLowerCase()];
  if (!type) return '';
  try {
    const bytes = await readFile(join(resolve('public'), src));
    return `data:${type};base64,${bytes.toString('base64')}`;
  } catch {
    // Warned about by the markdown plugin already; the plain card still works.
    return '';
  }
}

const escapeHtml = (value) =>
  String(value).replace(
    /[<>&"]/g,
    (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[char],
  );

/** Matches the site's serif and palette so a shared link looks like the page. */
function card({ eyebrow, title, footer, backdrop: image }) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>${fonts}
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; display: flex; flex-direction: column;
    background: #fdfdfc; color: #1b1b18;
    font-family: ${SERIF};
  }
  /*
   * A post's banner runs as a band across the top rather than behind the type.
   * A scrim cannot promise contrast it does not know the artwork of: over a
   * light banner, white title text measures 3.7:1 even at 72% black, which is
   * below what the plain card gets by simply not being on top of a picture.
   */
  .band { height: 240px; flex: none; background-size: cover; background-position: center; }
  .body {
    flex: 1; display: flex; flex-direction: column; justify-content: space-between;
    padding: 80px;
  }
  .band + .body { padding: 56px 80px; }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 40px; }
  .eyebrow {
    font-family: ${SANS};
    font-size: 24px; letter-spacing: 0.12em; text-transform: uppercase; color: #6a6a62;
  }
  .logo { width: 104px; height: 104px; flex: none; margin-top: -14px; }
  .band + .body .logo { width: 76px; height: 76px; margin-top: -8px; }
  h1 { font-size: 68px; line-height: 1.15; letter-spacing: -0.02em; font-weight: 600; }
  .band + .body h1 { font-size: 56px; }
  .rule { height: 3px; width: 120px; background: #7a3b2e; }
  footer {
    font-family: ${SANS};
    font-size: 26px; color: #6a6a62; display: flex; justify-content: space-between;
  }
</style></head>
<body>
  ${image ? `<div class="band" style="background-image: url(&quot;${image}&quot;)"></div>` : ''}
  <div class="body">
    <div class="top">
      <div class="eyebrow">${escapeHtml(eyebrow)}</div>
      <div class="logo">${logo}</div>
    </div>
    <h1>${escapeHtml(title)}</h1>
    <div>
      <div class="rule"></div>
      <footer><span>${escapeHtml(footer.left)}</span><span>${escapeHtml(footer.right)}</span></footer>
    </div>
  </div>
</body></html>`;
}

/*
 * The front page's own card, when the site has a front page about its owner:
 * the name, the line under it there, and the portrait in its accent ring, the
 * way the page itself opens. A shared link to a person's site is recognised by
 * the face before anything is read. Without a local portrait it keeps the
 * logo in its place.
 */
async function portrait(src) {
  if (!src?.startsWith('/')) return '';
  const type = MIME[extname(src).toLowerCase()];
  if (!type) return '';
  try {
    const bytes = await readFile(join(resolve('public'), src));
    return `data:${type};base64,${bytes.toString('base64')}`;
  } catch {
    return '';
  }
}

function homeCard({ name, tagline, footer, photo }) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>${fonts}
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; display: flex; align-items: center; gap: 72px;
    padding: 80px 88px; background: #fdfdfc; color: #1b1b18; font-family: ${SERIF};
  }
  .text { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: center; }
  h1 { font-size: 76px; line-height: 1.08; letter-spacing: -0.02em; font-weight: 600; }
  .rule { height: 4px; width: 96px; background: #7a3b2e; border-radius: 2px; margin: 34px 0 30px; }
  p { font-size: 38px; line-height: 1.3; color: #3f3f39; text-wrap: balance; }
  footer { margin-top: auto; font-family: ${SANS}; font-size: 26px; color: #6a6a62; }
  .photo { width: 380px; height: 380px; flex: none; border-radius: 50%; padding: 6px; background: #7a3b2e; }
  .photo img { width: 100%; height: 100%; display: block; border-radius: 50%; object-fit: cover; border: 6px solid #fdfdfc; }
  .logo { width: 220px; height: 220px; flex: none; }
</style></head>
<body>
  <div class="text">
    <h1>${escapeHtml(name)}</h1>
    <div class="rule"></div>
    <p>${escapeHtml(tagline)}</p>
    <footer>${escapeHtml(footer)}</footer>
  </div>
  ${photo ? `<div class="photo"><img alt="" src="${photo}"></div>` : `<div class="logo">${logo}</div>`}
</body></html>`;
}

const home = siteConfig.features.home === true && (siteConfig.home.tagline || siteConfig.tagline);

const targets = [
  ...(home
    ? [
        {
          slug: 'home',
          html: homeCard({
            name: siteConfig.title,
            tagline: siteConfig.home.tagline || siteConfig.tagline,
            footer: siteConfig.url.replace(/^https?:\/\//, ''),
            photo: await portrait(siteConfig.home.avatar),
          }),
        },
      ]
    : []),
  {
    slug: 'site',
    html: card({
      eyebrow: siteConfig.title,
      title: siteConfig.tagline,
      footer: { left: siteConfig.url.replace(/^https?:\/\//, ''), right: '' },
    }),
  },
  ...(await Promise.all(
    posts.map(async (post) => ({
      slug: post.slug,
      html: card({
        eyebrow: siteConfig.title,
        title: post.title,
        footer: {
          left: post.authors.map((author) => author.name).join(', '),
          right: post.date,
        },
        backdrop: await backdrop(post.banner),
      }),
    })),
  )),
];

await mkdir(join(dist, 'og'), { recursive: true });

const browser = await launchChromium();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

for (const { slug, html } of targets) {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ type: 'png' });
  await writeFile(join(dist, 'og', `${slug}.png`), png);
}

await browser.close();
console.log(`cards: rendered ${targets.length} social images`);
