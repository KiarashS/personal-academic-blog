import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { NodeCompiler, NodeError } from '@myriaddreamin/typst-ts-node-compiler';
import { optimize } from 'svgo';
import { FatalDrawingError, rehypeDrawings, themeColours, type DrawingOptions } from './drawings';

/**
 * Typst, drawn at build time without Typst installed:
 *
 *     ```typst
 *     // alt: A square of maps between A, B, C and D
 *     #import "@preview/fletcher:0.5.8": diagram, edge
 *     #diagram($ A edge(f, ->) edge("d", g, ->) & B edge("d", h, ->) \ C edge(k, ->) & D $)
 *     ```
 *
 * The compiler is Typst itself, as a native module for Node. The source is
 * taken as written, so a picture comes over from a paper unchanged, under a
 * few settings any of its own `#set` rules override: a page that is the size
 * of the picture with nothing behind it, and 10pt New Computer Modern, the
 * letters TikZ and KaTeX use.
 *
 * Typst draws text as outlines, so the picture needs no font. Its black and
 * white follow the theme and it is cached, as TikZ's are; see drawings.ts.
 *
 * A package is fetched from packages.typst.org the first time a machine draws
 * a picture that imports it, at the exact version the import names, and kept
 * in Typst's own cache. In CI a package that cannot be fetched stops the
 * build: the picture is not wrong, and publishing its source in its place
 * would be.
 *
 * A picture may read files under `public/`, by the path the page would use:
 * `csv("/posts/a-post/loss.csv")`. The project folder Typst is given is empty,
 * and only files named by a string in the source are put in it. So the hash
 * can cover exactly what the picture was drawn from, and a file reached some
 * other way is an error, not a picture that goes stale.
 *
 * Fonts beyond Typst's own four are read from `src/content/typst-fonts/`.
 * Typst also finds those installed on the computer, which the machine that
 * publishes the site does not have, so using one is a warning.
 */

const WORKSPACE = resolve('.cache/typst');

const SETUP = [
  '#set page(width: auto, height: auto, margin: 2pt, fill: none)',
  '#set text(font: "New Computer Modern", size: 10pt)',
  '',
].join('\n');

/** How much larger than Typst's own size the picture is shown; TikZ's, so the two match. */
const SCALE = 1.15;

/** Bumped whenever SETUP or what is done to the SVG changes, so cached pictures are drawn again. */
const PROCESSING = 1;

const ATTEMPTS = 3;

/** The folders a picture may draw on, besides its own source. */
export interface TypstSources {
  /** Files it may read. */
  publicDir?: string;
  /** Fonts it may use. */
  fontDir?: string;
}

/** The families that come with Typst, as it compares them: in lower case. */
const BUILT_IN = [
  'new computer modern',
  'new computer modern math',
  'libertinus serif',
  'dejavu sans mono',
];

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/**
 * The files under `publicDir` that strings in the source name, and those that
 * a `.typ` file among them names in turn, by the path Typst will ask for.
 */
export function filesRead(source: string, publicDir?: string): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  if (!publicDir) return files;
  const scan = (text: string, from: string) => {
    for (const [, name] of text.matchAll(/"([^"\n]+)"/g)) {
      const file = name.startsWith('/') ? join(publicDir, name) : resolve(from, name);
      const path = relative(publicDir, file);
      if (files.has(path) || !file.startsWith(publicDir + sep) || !isFile(file)) continue;
      const bytes = readFileSync(file);
      files.set(path, bytes);
      if (file.endsWith('.typ')) scan(bytes.toString('utf8'), dirname(file));
    }
  };
  scan(source, publicDir);
  return files;
}

const fontFiles = (fontDir?: string): string[] =>
  fontDir && existsSync(fontDir)
    ? readdirSync(fontDir)
        .filter((name) => /\.(?:ttf|otf)$/i.test(name))
        .sort()
        .map((name) => join(fontDir, name))
    : [];

const opentype = createRequire(import.meta.url)('opentype.js') as {
  loadSync(path: string): { names: Record<string, Record<string, string> | undefined> };
};

/** The families the source asks for that only the computer it was drawn on may have. */
export function strayFonts(source: string, fontDir?: string): string[] {
  const asked = [...source.matchAll(/\bfont:\s*("[^"]*"|\([^)]*\))/g)].flatMap(([, value]) =>
    [...value.replace(/covers:\s*"[^"]*"/g, '').matchAll(/"([^"]+)"/g)].map(([, family]) => family),
  );
  if (asked.length === 0) return [];
  const known = new Set(BUILT_IN);
  for (const file of fontFiles(fontDir)) {
    const { fontFamily, preferredFamily } = opentype.loadSync(file).names;
    for (const names of [fontFamily, preferredFamily]) {
      for (const family of Object.values(names ?? {})) known.add(family.toLowerCase());
    }
  }
  return [...new Set(asked)].filter((family) => !known.has(family.toLowerCase()));
}

export function typstHash(source: string, { publicDir, fontDir }: TypstSources = {}): string {
  const hash = createHash('sha256').update(`typst\n${PROCESSING}\n${source.trim()}`);
  for (const [path, bytes] of filesRead(source, publicDir))
    hash.update(`\n${path}\n`).update(bytes);
  for (const file of fontFiles(fontDir)) hash.update(readFileSync(file));
  return hash.digest('hex').slice(0, 16);
}

/** Loaded when a post first needs it: a build with no Typst in it needs no native module. */
async function createCompiler(fontDir?: string): Promise<NodeCompiler> {
  const { NodeCompiler: Compiler } = await import('@myriaddreamin/typst-ts-node-compiler');
  mkdirSync(WORKSPACE, { recursive: true });
  return Compiler.create({
    workspace: WORKSPACE,
    fontArgs: fontDir && existsSync(fontDir) ? [{ fontPaths: [fontDir] }] : [],
  });
}

/** One for each folder of fonts, which in a build is one. */
const compilers = new Map<string | undefined, Promise<NodeCompiler>>();

function compilerFor(fontDir?: string): Promise<NodeCompiler> {
  let compiler = compilers.get(fontDir);
  if (!compiler) {
    compiler = createCompiler(fontDir);
    compilers.set(fontDir, compiler);
  }
  return compiler;
}

const messages = (compiler: NodeCompiler, error: NodeError | null): string[] =>
  error
    ? (compiler.fetchDiagnostics(error) as { message: string }[]).map(({ message }) => message)
    : [];

/** Whether Typst failed for want of a package it could not download, not for what was written. */
export const isDownloadFailure = (message: string): boolean =>
  /failed to download package/i.test(message);

/** Points as CSS pixels, scaled up a little, with the viewBox kept for scaling down. */
function sized(svg: string): string {
  return svg.replace(/<svg\b[^>]*>/, (tag) =>
    tag.replace(
      /\b(width|height)="([\d.]+)pt"/g,
      (_, side: string, value: string) =>
        `${side}="${Math.round(Number(value) * (4 / 3) * SCALE * 10) / 10}"`,
    ),
  );
}

/**
 * Ids that belong to this picture alone. Typst names a glyph by its shape, so
 * two pictures on a page would both define the same `x`, and svgo then
 * shortens every picture's ids to `a`, `b`, `c`: the second picture would be
 * lettered with the first one's glyphs.
 */
function prefixIds(svg: string, prefix: string): string {
  return svg
    .replace(/(\s)id="([^"]+)"/g, `$1id="${prefix}-$2"`)
    .replace(/((?:xlink:)?href)="#([^"]+)"/g, `$1="#${prefix}-$2"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}-$1)`);
}

export async function renderTypst(
  source: string,
  sources: TypstSources = {},
  warn: (message: string) => void = () => {},
): Promise<string> {
  const { publicDir, fontDir } = sources;
  const files = filesRead(source, publicDir);
  let compiler = await compilerFor(fontDir);
  let svg: string | undefined;

  for (let attempt = 1; svg === undefined; attempt += 1) {
    // Shared, so emptied of the last picture's files; nothing is awaited from
    // here to the drawing, so no other picture's can get in.
    compiler.resetShadow();
    for (const [path, bytes] of files) compiler.mapShadow(join(WORKSPACE, path), bytes);

    const result = compiler.compile({ mainFileContent: `${SETUP}${source}` });
    const document = result.result;
    if (document) {
      const said = messages(compiler, result.takeWarnings());
      said.forEach(warn);
      for (const family of strayFonts(source, fontDir)) {
        if (said.some((message) => message.endsWith(`: ${family.toLowerCase()}`))) continue;
        warn(
          `"${family}" is a font on this computer, not one of Typst's or in ` +
            'src/content/typst-fonts, so the published picture may be drawn in another',
        );
      }
      svg = compiler.plainSvg(document);
      break;
    }
    const message =
      messages(compiler, result.takeError()).join('; ').replaceAll(WORKSPACE, 'public') ||
      'Typst gave no reason';
    if (!isDownloadFailure(message)) throw new Error(message);
    if (attempt === ATTEMPTS) {
      if (process.env.CI) throw new FatalDrawingError(`a Typst picture: ${message}`);
      throw new Error(message);
    }
    await new Promise((next) => setTimeout(next, attempt * 1000));
    // A compiler remembers a package it failed to fetch.
    compilers.delete(fontDir);
    compiler = await compilerFor(fontDir);
  }

  const { data } = optimize(sized(themeColours(svg.replace(/\sclass="[^"]*"/g, ''))), {
    multipass: true,
    plugins: [
      {
        name: 'preset-default',
        params: { overrides: { convertColors: false, minifyStyles: false, inlineStyles: false } },
      },
      'removeXlink',
    ],
  });
  return prefixIds(data, `typ-${typstHash(source, sources)}`);
}

export const rehypeTypst = (options: DrawingOptions & TypstSources) =>
  rehypeDrawings(
    {
      language: 'typst',
      label: 'Typst',
      alt: /^\/\/\s*alt:\s*(.+)$/m,
      hash: (source) => typstHash(source, options),
      render: (source, warn) => renderTypst(source, options, warn),
    },
    options,
  );
