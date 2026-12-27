import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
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
 * A fence is given an empty folder as its project, so `#read`, `#image` and
 * `#csv` find nothing: the cache is keyed by the source alone, and would not
 * notice a file it read changing.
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

export const typstHash = (source: string): string =>
  createHash('sha256').update(`typst\n${PROCESSING}\n${source.trim()}`).digest('hex').slice(0, 16);

/** Loaded when a post first needs it: a build with no Typst in it needs no native module. */
async function createCompiler(): Promise<NodeCompiler> {
  const { NodeCompiler: Compiler } = await import('@myriaddreamin/typst-ts-node-compiler');
  mkdirSync(WORKSPACE, { recursive: true });
  return Compiler.create({ workspace: WORKSPACE });
}

let shared: Promise<NodeCompiler> | undefined;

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
  warn: (message: string) => void = () => {},
): Promise<string> {
  let compiler = await (shared ??= createCompiler());
  let svg: string | undefined;

  for (let attempt = 1; svg === undefined; attempt += 1) {
    const result = compiler.compile({ mainFileContent: `${SETUP}${source}` });
    const document = result.result;
    if (document) {
      messages(compiler, result.takeWarnings()).forEach(warn);
      svg = compiler.plainSvg(document);
      break;
    }
    const message = messages(compiler, result.takeError()).join('; ') || 'Typst gave no reason';
    if (!isDownloadFailure(message)) throw new Error(message);
    if (attempt === ATTEMPTS) {
      if (process.env.CI) throw new FatalDrawingError(`a Typst picture: ${message}`);
      throw new Error(message);
    }
    await new Promise((next) => setTimeout(next, attempt * 1000));
    // A compiler remembers a package it failed to fetch.
    compiler = await (shared = createCompiler());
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
  return prefixIds(data, `typ-${typstHash(source)}`);
}

export const rehypeTypst = (options: DrawingOptions) =>
  rehypeDrawings(
    {
      language: 'typst',
      label: 'Typst',
      alt: /^\/\/\s*alt:\s*(.+)$/m,
      hash: typstHash,
      render: renderTypst,
    },
    options,
  );
