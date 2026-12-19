import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dist = resolve('dist');
const serverEntry = pathToFileURL(join(resolve('dist-server'), 'entry-server.js')).href;

const {
  render,
  renderedPage,
  allRoutes,
  metaFor,
  allPosts,
  posts,
  siteConfig,
  blogEnabled,
  blogWarnings,
  canonicalUrl,
  withBase,
  loadPostHtml,
  tagCounts,
  postsByTag,
  tagSlug,
  categoryCounts,
  postsInCategory,
  postPath,
  postSlugFromPath,
  blogIndexPath,
  structuredDataFor,
  serialiseJsonLd,
  licenseText,
  siteRights,
  configuredNewsWarnings,
  configuredSelectedWorkWarnings,
  configuredLlmsTxt,
  noticeWarnings,
  researchWarnings,
  peopleWarnings,
  openingsWarnings,
  pwaEnabled,
  pwaWarnings,
  webManifest,
  CACHE_PREFIX,
  fontSubsetsFor,
  SECTION_FONTS,
  sectionFontsIn,
} = await import(serverEntry);

const template = await readFile(join(dist, 'index.html'), 'utf8');

// Read once: the flag decides the feeds and the feed link in every page's head.
const blog = blogEnabled();

/**
 * A face is only discovered once the stylesheet has been parsed, which costs a
 * round trip on first view. Preloading starts it with the CSS. Filenames are
 * hashed by the build, so each is looked up by the name it was vendored under
 * rather than hard-coded.
 *
 * Named exactly, because a pattern loose enough to match one roman weight
 * matches the other: `/wght-normal/` once matched both faces, and every page
 * on the site preloaded the diagram sans instead of the body serif.
 */
async function fontPreload(vendored) {
  const assets = await readdir(join(dist, 'assets')).catch(() => []);
  const file = assets.find((name) => name.startsWith(vendored));
  if (!file) {
    throw new Error(
      `No built asset for ${vendored}; the preload would be dropped silently. ` +
        'Check that the face is still vendored in src/styles/fonts and declared in fonts.css.',
    );
  }
  return (
    `\n    <link rel="preload" as="font" type="font/woff2" crossorigin ` +
    `href="${escapeXml(withBase(`/assets/${file}`))}" />`
  );
}
const TITLE_TAG = /<title>[\s\S]*?<\/title>/;

if (!TITLE_TAG.test(template)) {
  throw new Error('dist/index.html has no <title> to replace; the head would not be injected.');
}

const escapeXml = (value) =>
  String(value).replace(
    /[<>&'"]/g,
    (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[char],
  );

// The body serif, wanted on every page. Italic is left to load on demand.
const preload = await fontPreload('source-serif-4-latin-wght-normal');

/*
 * The diagram sans, wanted only by pages that have a diagram. Mermaid cuts
 * each label's box to this face at build time, so until it arrives the labels
 * are drawn in a fallback and spill; preloading it removes the spill on the
 * pages it can happen on, and leaves the other 20 routes alone.
 */
const diagramPreload = await fontPreload('source-sans-3-latin-wght-normal');

/*
 * The serif's Latin Extended and Greek files, wanted only by pages whose text
 * has a character in their range. Left to the layout to discover, a file
 * arrives after the text is on screen and swaps in under the reader; asked
 * for from the head, it comes with the stylesheet. Roman only, like the basic
 * Latin preload.
 */
const subsetPreloads = {
  'latin-ext': await fontPreload('source-serif-4-latin-ext-wght-normal'),
  greek: await fontPreload('source-serif-4-greek-wght-normal'),
};

/*
 * The code face, wanted by a page with code, a key or a notebook in its text.
 * Inline code is in most posts, and a word that swaps from Menlo to JetBrains
 * Mono after the page is up moves the rest of its line.
 */
const monoPreload = await fontPreload('jetbrains-mono-latin-wght-normal');
// The shortcuts dialog is in every page, keys and all, and opens only on `?`;
// its keys are no reason to preload anything.
const hasCode = (html) =>
  /<(code|pre|kbd|samp)[\s>]/.test(
    html.replace(/<dialog class="shortcuts"[\s\S]*?<\/dialog>/g, ''),
  );

/*
 * The passage faces (`src/lib/fonts.ts`), each wanted only by a page with text
 * set in it. Without the preload the passage is laid out in Source Serif and
 * swaps when the file arrives, which moves everything under it.
 */
const sectionFontPreloads = Object.fromEntries(
  await Promise.all(
    Object.entries(SECTION_FONTS).map(async ([name, font]) => [
      name,
      await fontPreload(font.preload),
    ]),
  ),
);

/*
 * Cloudflare Web Analytics, when a token is configured: one deferred script
 * from Cloudflare, no cookies and no identifier that follows a reader between
 * sites. With no token the tag is not written at all, so the default build
 * talks to nobody.
 */
const analytics = siteConfig.analytics?.cloudflareToken
  ? `\n    <script defer src="https://static.cloudflareinsights.com/beacon.min.js" ` +
    `data-cf-beacon='${JSON.stringify({ token: siteConfig.analytics.cloudflareToken })}'></script>`
  : '';

const installable = pwaEnabled();

/*
 * `home.nameStyleRandom`: the front page's name as type or as the signature,
 * by chance. Both are in the page; this picks one before anything is painted,
 * so the other never shows first and is then swapped out. In the head of every
 * page, so the pick is made on whichever page a reader lands on and holds for
 * the visit. See `.banner__name[data-variant]` in global.css.
 */
const NAME_STYLE_PICK = siteConfig.home?.nameStyleRandom
  ? "<script>document.documentElement.dataset.nameStyle=Math.random()<0.5?'text':'signature'</script>"
  : '';

/*
 * What tells a browser the site can be installed. `mobile-web-app-capable` is
 * the standard name; Safari still reads the `apple-` one, so both are written.
 * The title is the launcher label iOS uses, which is the manifest's
 * `short_name` by another route — it reads the config rather than being typed
 * into index.html twice.
 */
const INSTALL_TAGS = [
  `<link rel="manifest" href="${escapeXml(withBase('/site.webmanifest'))}" />`,
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
  `<meta name="apple-mobile-web-app-title" content="${escapeXml(siteConfig.shortName)}" />`,
];

function head({ title, description, url, type, image, feed, jsonLd, noindex }, extraPreload = '') {
  return (
    [
      `<title>${escapeXml(title)}</title>`,
      ...(NAME_STYLE_PICK ? [NAME_STYLE_PICK] : []),
      `<meta name="description" content="${escapeXml(description)}" />`,
      // An unlisted post is out of every list the site makes, the sitemap
      // included; this keeps it out of the lists other people make of it.
      ...(noindex ? ['<meta name="robots" content="noindex" />'] : []),
      `<link rel="canonical" href="${escapeXml(url)}" />`,
      // Vite rewrites icon hrefs in index.html but not rel="manifest", and the
      // manifest is generated here anyway, so it is written with the base
      // applied. The install tags travel with it: with `pwa.enabled` off there
      // is nothing to install, so a page that claims otherwise is a lie a
      // reader only discovers after tapping Add to Home Screen.
      ...(installable ? INSTALL_TAGS : []),
      // The feed is the posts'; without a blog there is none to point at.
      ...(blog
        ? [
            `<link rel="alternate" type="application/atom+xml" title="${escapeXml(siteConfig.title)}" href="${escapeXml(canonicalUrl('/feed.xml'))}" />`,
          ]
        : []),
      ...(feed
        ? [
            `<link rel="alternate" type="application/atom+xml" title="${escapeXml(feed.title)}" href="${escapeXml(feed.href)}" />`,
          ]
        : []),
      `<meta property="og:type" content="${type}" />`,
      `<meta property="og:site_name" content="${escapeXml(siteConfig.title)}" />`,
      `<meta property="og:title" content="${escapeXml(title)}" />`,
      `<meta property="og:description" content="${escapeXml(description)}" />`,
      `<meta property="og:url" content="${escapeXml(url)}" />`,
      ...(image
        ? [
            `<meta property="og:image" content="${escapeXml(image)}" />`,
            '<meta property="og:image:width" content="1200" />',
            '<meta property="og:image:height" content="630" />',
            `<meta name="twitter:image" content="${escapeXml(image)}" />`,
          ]
        : []),
      `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
      `<meta name="twitter:title" content="${escapeXml(title)}" />`,
      `<meta name="twitter:description" content="${escapeXml(description)}" />`,
      // Already escaped for a script body by `serialiseJsonLd`; the XML escape
      // the meta tags use would turn the JSON into entities the parser rejects.
      ...(jsonLd ? [`<script type="application/ld+json">${jsonLd}</script>`] : []),
    ].join('\n    ') +
    preload +
    extraPreload +
    analytics
  );
}

function cardFor(slug) {
  const file = join(dist, 'og', `${slug}.png`);
  return existsSync(file) ? canonicalUrl(`/og/${slug}.png`) : undefined;
}

function pageFor(route) {
  const slug = postSlugFromPath(route);
  // `allPosts`: an unlisted post is still a page, and still needs its title,
  // its card and `article` as its type.
  const post = slug && allPosts.find((candidate) => candidate.slug === slug);
  const tag = /^\/tags\/([^/]+)/.exec(route)?.[1];
  const category = /^\/categories\/([^/]+)/.exec(route)?.[1];

  const data = structuredDataFor(route);

  return {
    ...metaFor(route),
    url: canonicalUrl(route),
    jsonLd: data ? serialiseJsonLd(data) : undefined,
    type: post ? 'article' : 'website',
    // The front page has its own card when render-cards.mjs drew one: with the
    // home page on, `/` is about the person, not the writing.
    image: post ? cardFor(post.slug) : (route === '/' && cardFor('home')) || cardFor('site'),
    feed: tag
      ? { title: `${siteConfig.title}: ${tag}`, href: canonicalUrl(`/tags/${tag}/feed.xml`) }
      : category
        ? {
            title: `${siteConfig.title}: ${category}`,
            href: canonicalUrl(`/categories/${category}/feed.xml`),
          }
        : undefined,
  };
}

/*
 * The front page's portrait, fetched with the stylesheet rather than after it.
 * Left to the `img` alone, the request waited for the CSS and the scripts
 * ahead of it and came in after the banner's fade had finished: on a throttled
 * load the introduction settled at 1.7s and the picture landed on its own at
 * 2.0s. Read from the markup rather than the config, so it follows whatever
 * address the component actually wrote, base and all.
 */
function portraitPreload(html) {
  const src = /<img[^>]*class="banner__avatar-image"[^>]*>/
    .exec(html)?.[0]
    .match(/src="([^"]+)"/)?.[1];
  if (!src) return '';
  // The page names the sized copy from scripts/render-avatar.mjs. If that step
  // did not write it, the front page would ship a broken portrait.
  const root = withBase('/');
  if (src.startsWith(root) && !existsSync(join(dist, src.slice(root.length - 1)))) {
    throw new Error(
      `The front page shows ${src}, which is not in dist/. Run scripts/render-avatar.mjs.`,
    );
  }
  return `\n    <link rel="preload" as="image" fetchpriority="high" href="${src}" />`;
}

function document(html, meta, { fallback = false, page } = {}) {
  // Only a page that has a diagram in it asks for the face the diagrams were
  // measured in, which is the class the build writes around every one.
  const diagrams = html.includes('mermaid-figure') ? diagramPreload : '';
  const subsets = fontSubsetsFor(html)
    .map((name) => subsetPreloads[name])
    .join('');
  const mono = hasCode(html) ? monoPreload : '';
  const faces = sectionFontsIn(html)
    .map((name) => sectionFontPreloads[name])
    .join('');
  return template
    .replace(TITLE_TAG, head(meta, diagrams + subsets + mono + faces + portraitPreload(html)))
    .replace(
      '<div id="root"></div>',
      `<div id="root"${fallback ? ' data-fallback' : ''}${page ? ` data-page="${page}"` : ''}>${html}</div>`,
    );
}

async function write(relative, contents) {
  const target = join(dist, relative);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents, 'utf8');
}

// React Router matches the location against the basename, so a prerendered
// path has to carry the base prefix; without it nothing matches and the body
// comes out empty.
const rawBase = withBase('/') || '/';
const basename = rawBase === '/' ? '/' : rawBase.replace(/\/$/, '');
const locationOf = (route) => (basename === '/' ? route : `${basename}${route}`);

for (const route of allRoutes()) {
  const html = await render(locationOf(route), basename);
  // The page drawn, which the browser loads before it hydrates this document.
  const page = renderedPage();
  // An empty body means the router matched nothing — a basename or route
  // mismatch. It is invisible in the browser, because the client renders the
  // page anyway, so fail the build instead of shipping hollow HTML.
  if (html.trim() === '') {
    throw new Error(`Prerendering ${route} produced an empty document (basename ${basename}).`);
  }
  const relative = route === '/' ? 'index.html' : `${route.replace(/^\//, '')}/index.html`;
  await write(relative, document(html, pageFor(route), { page }));
}

// Unknown paths: static hosts serve 404.html, which boots the router and
// renders whatever the path turns out to be. That is rarely the markup below —
// a missing post says "No such post", a tag nothing carries is a tag page — so
// the root is marked, and `main.tsx` renders over it rather than hydrating a
// page it cannot match.
const missing = await render(locationOf('/__not_found__'), basename);
renderedPage();
await write(
  '404.html',
  document(
    missing,
    { ...metaFor('/__not_found__'), url: canonicalUrl('/404'), type: 'website' },
    { fallback: true },
  ),
);

const iso = (date) => new Date(`${date}T00:00:00Z`).toISOString();

async function entryFor(post) {
  const url = canonicalUrl(postPath(post.slug));
  const html = await loadPostHtml(post.slug);
  return [
    '  <entry>',
    `    <title>${escapeXml(post.title)}</title>`,
    `    <link rel="alternate" type="text/html" href="${escapeXml(url)}" />`,
    `    <id>${escapeXml(url)}</id>`,
    `    <published>${iso(post.date)}</published>`,
    `    <updated>${iso(post.updated ?? post.date)}</updated>`,
    ...post.authors.map((author) => `    <author><name>${escapeXml(author.name)}</name></author>`),
    ...post.tags.map((tag) => `    <category term="${escapeXml(tag)}" />`),
    `    <summary>${escapeXml(post.summary)}</summary>`,
    // Only where the post is not under the feed's own `<rights>`.
    ...(post.license
      ? [`    <rights>Text and figures: ${escapeXml(licenseText(post.license))}</rights>`]
      : []),
    `    <content type="html">${escapeXml(html)}</content>`,
    '  </entry>',
  ].join('\n');
}

async function writeFeed({ path, title, subtitle, alternate, entries }) {
  const newest = entries[0];
  const rendered = await Promise.all(entries.map(entryFor));

  await write(
    path,
    [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<feed xmlns="http://www.w3.org/2005/Atom">',
      `  <title>${escapeXml(title)}</title>`,
      `  <subtitle>${escapeXml(subtitle)}</subtitle>`,
      `  <id>${escapeXml(canonicalUrl(alternate))}</id>`,
      `  <link rel="alternate" type="text/html" href="${escapeXml(canonicalUrl(alternate))}" />`,
      `  <link rel="self" type="application/atom+xml" href="${escapeXml(canonicalUrl(`/${path}`))}" />`,
      `  <updated>${newest ? iso(newest.updated ?? newest.date) : new Date().toISOString()}</updated>`,
      `  <rights>${escapeXml(siteRights(String(new Date().getUTCFullYear())))}</rights>`,
      ...rendered,
      '</feed>',
      '',
    ].join('\n'),
  );
}

// No blog, no feeds: `feed.xml` with no entries would still be found by a
// reader that guesses the address, and subscribing to it would say nothing.
if (blog) {
  await writeFeed({
    path: 'feed.xml',
    title: siteConfig.title,
    subtitle: siteConfig.description,
    alternate: blogIndexPath(),
    entries: posts,
  });
}

// One feed per category, for a reader who wants the shelf and not the archive.
for (const { category } of categoryCounts()) {
  await writeFeed({
    path: `categories/${category.slug}/feed.xml`,
    title: `${siteConfig.title}: ${category.label}`,
    subtitle: category.description ?? `Posts in ${category.label}.`,
    alternate: `/categories/${category.slug}`,
    entries: postsInCategory(category.slug),
  });
}

// One feed per tag, so a reader can follow a single line of work.
for (const { tag } of tagCounts()) {
  const slug = tagSlug(tag);
  await writeFeed({
    path: `tags/${slug}/feed.xml`,
    title: `${siteConfig.title}: ${tag}`,
    subtitle: `Posts tagged ${tag}.`,
    alternate: `/tags/${slug}`,
    entries: postsByTag(slug),
  });
}

await write(
  'sitemap.xml',
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    // Every route except an unlisted post's: the sitemap is a list, and a
    // crawler's index of the site is the one list a post cannot be taken
    // back out of once it is in.
    ...allRoutes()
      .filter((route) => !allPosts.some((post) => post.unlisted && postPath(post.slug) === route))
      .map((route) => {
        const post = posts.find((candidate) => postPath(candidate.slug) === route);
        const lastmod = post ? (post.updated ?? post.date) : undefined;
        return [
          '  <url>',
          `    <loc>${escapeXml(canonicalUrl(route))}</loc>`,
          lastmod ? `    <lastmod>${lastmod}</lastmod>` : null,
          '  </url>',
        ]
          .filter(Boolean)
          .join('\n');
      }),
    '</urlset>',
    '',
  ].join('\n'),
);

// The manifest and the service worker are generated rather than kept in
// public/, so they read the site's own configuration and so the worker's cache
// name changes whenever the built assets do. With `pwa.enabled` off neither is
// written: the site is a set of static pages again, and `lib/pwa-client.ts`
// retires the worker a returning reader still has.
const assetNames = (await readdir(join(dist, 'assets')).catch(() => [])).sort();
const buildStamp = createHash('sha256').update(assetNames.join('|')).digest('hex').slice(0, 12);

if (installable) {
  await write('site.webmanifest', `${JSON.stringify(webManifest(), null, 2)}\n`);

  await write(
    'sw.js',
    `/* Generated by scripts/prerender.mjs — edit that, not this. */
const CACHE = '${CACHE_PREFIX}${buildStamp}';
const START = ${JSON.stringify(withBase('/'))};
const HASHED = ${JSON.stringify(withBase('/assets/'))};

/*
 * Only the build's own assets are cache-first: their names carry a hash of
 * their contents, so a cached copy can never be out of date. Everything else,
 * pages and the files under public/ alike (a post's figures, the portrait, a
 * PDF), goes to the network first, so a reader online never sees a stale one,
 * and the cache answers when the network fails. A figure keeps its name when
 * its file is replaced; cache-first, a reader who had seen it once would have
 * kept the old picture for good.
 *
 * Only a 200 is stored. A video's partial 206 is also \`ok\`, and \`cache.put\`
 * rejects it.
 */
const keep = (request, response) => {
  if (response.status !== 200) return;
  const copy = response.clone();
  caches.open(CACHE).then((cache) => cache.put(request, copy));
};

const networkFirst = (request) =>
  fetch(request)
    .then((response) => {
      keep(request, response);
      return response;
    })
    .catch(() => caches.match(request));
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(START)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request).then((hit) => hit || caches.match(START)));
    return;
  }

  if (!new URL(request.url).pathname.startsWith(HASHED)) {
    event.respondWith(networkFirst(request).then((hit) => hit || Response.error()));
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          keep(request, response);
          return response;
        }),
    ),
  );
});
`,
  );
}

// The site described for language models (https://llmstxt.org), from the
// same records the pages are built from; see `src/lib/llms.ts`.
const llms = configuredLlmsTxt();
if (llms) await write('llms.txt', llms);

await write(
  'robots.txt',
  ['User-agent: *', 'Allow: /', `Sitemap: ${canonicalUrl('/sitemap.xml')}`, ''].join('\n'),
);

// A news list that has gone quiet is dropped from the front page, and a link
// the renderer cannot make is dropped from an entry. Both are decisions taken
// on the author's behalf, so the build says them out loud; nobody notices
// either from inside their own site.
for (const message of [
  ...blogWarnings(),
  ...configuredNewsWarnings(),
  ...configuredSelectedWorkWarnings(),
  ...noticeWarnings(),
  ...researchWarnings(),
  ...peopleWarnings(),
  ...openingsWarnings(),
  ...pwaWarnings(),
])
  console.warn(message);

console.log(
  `prerendered ${allRoutes().length} routes, 404.html, ${blog ? 'feeds, ' : ''}sitemap.xml, robots.txt` +
    (llms ? ', llms.txt' : '') +
    (installable
      ? `, site.webmanifest and sw.js (${buildStamp})`
      : '; pwa off, no manifest or worker'),
);
