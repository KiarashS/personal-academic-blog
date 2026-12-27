import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Element, ElementContent, Root } from 'hast';
import { toString } from 'hast-util-to-string';
import { uniqueIds } from '../src/lib/svg-ids';

/**
 * What the pictures drawn by a typesetter at build time share, whichever draws
 * them: TikZ (tikz.ts) and Typst (typst.ts). A fence in, one inline SVG out in
 * the page's own ink, its alt text read from a comment on the first line, kept
 * in a cache against a hash of its source, and its source shown when it does
 * not compile.
 */

/**
 * Black becomes the text colour and white the background, so one drawing
 * serves both themes; the rest is the author's. Eight digits are a colour with
 * its opacity, which is kept beside it.
 */
export function themeColours(svg: string): string {
  const opacity = (alpha: string) => Number((Number.parseInt(alpha, 16) / 255).toFixed(3));
  return (
    svg
      .replace(
        /\b(fill|stroke)="#000000([0-9a-f]{2})"/gi,
        (_, side: string, alpha: string) =>
          `${side}="currentColor" ${side}-opacity="${opacity(alpha)}"`,
      )
      .replace(
        /\b(fill|stroke)="#ffffff([0-9a-f]{2})"/gi,
        (_, side: string, alpha: string) =>
          `style="${side}:var(--bg)" ${side}-opacity="${opacity(alpha)}"`,
      )
      .replace(/\b(fill|stroke)="(?:#000|#000000|black)"/gi, '$1="currentColor"')
      .replace(/\b(fill|stroke)="(?:#fff|#ffffff|white)"/gi, 'style="$1:var(--bg)"')
      // White inside and out: a tag may have one `style`, and a second is dropped.
      .replace(/style="([^"]*)"([^<>]*?) style="([^"]*)"/g, 'style="$1;$3"$2')
  );
}

/** Drawings by the hash of their source. */
export type DrawingCache = Record<string, string>;

export function loadDrawings(path: string): DrawingCache {
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as DrawingCache;
  } catch {
    return {};
  }
}

export function saveDrawings(path: string, cache: DrawingCache): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
}

/** A failure that must stop the build, rather than put the source in the post. */
export class FatalDrawingError extends Error {}

export interface DrawingOptions {
  cache: DrawingCache;
  /** Called after a picture is drawn, so the cache can be written. */
  onRendered?: () => void;
  onWarn?: (message: string) => void;
}

/** One kind of fence, and how it is drawn. */
export interface Drawer {
  /** The fence's language, and the class of the box its picture goes in. */
  language: string;
  /** What it is called in a message. */
  label: string;
  /** The line that gives the alt text. */
  alt: RegExp;
  /** The cache's key: the source, and whatever else the picture is drawn from. */
  hash: (source: string) => string;
  /** `warn` is for what the typesetter says about a picture it did draw. */
  render: (source: string, warn: (message: string) => void) => Promise<string>;
}

const raw = (value: string): ElementContent =>
  ({ type: 'raw', value }) as unknown as ElementContent;

export function rehypeDrawings(drawer: Drawer, options: DrawingOptions) {
  return async (tree: Root) => {
    const found: { parent: Root | Element; index: number; source: string }[] = [];
    const walk = (parent: Root | Element) => {
      parent.children.forEach((node, index) => {
        if (node.type !== 'element') return;
        if (node.tagName !== 'pre') {
          walk(node);
          return;
        }
        const code = node.children.find(
          (child): child is Element => child.type === 'element' && child.tagName === 'code',
        );
        const classes = code?.properties?.className;
        if (
          code &&
          Array.isArray(classes) &&
          classes.map(String).includes(`language-${drawer.language}`)
        ) {
          found.push({ parent, index, source: toString(code) });
        }
      });
    };
    walk(tree);
    if (found.length === 0) return;

    const seen = new Set<string>();
    for (const { parent, index, source } of found) {
      const key = drawer.hash(source);
      let svg: string | undefined = options.cache[key];
      let error: string | undefined;
      if (!svg) {
        try {
          svg = await drawer.render(source, (message) =>
            options.onWarn?.(`a ${drawer.label} picture: ${message}`),
          );
          options.cache[key] = svg;
          options.onRendered?.();
        } catch (cause) {
          if (cause instanceof FatalDrawingError) throw cause;
          error = cause instanceof Error ? cause.message : String(cause);
        }
      }

      const children = parent.children as ElementContent[];
      if (error !== undefined || !svg) {
        options.onWarn?.(`a ${drawer.label} picture could not be drawn: ${error ?? 'no output'}`);
        children[index] = {
          type: 'element',
          tagName: 'div',
          properties: { className: [`${drawer.language}-error`] },
          children: [
            {
              type: 'element',
              tagName: 'strong',
              properties: {},
              children: [{ type: 'text', value: `${drawer.label} picture could not be drawn.` }],
            },
            {
              type: 'element',
              tagName: 'pre',
              properties: {},
              children: [{ type: 'text', value: source }],
            },
          ],
        };
        continue;
      }

      const alt = drawer.alt.exec(source)?.[1]?.trim();
      children[index] = {
        type: 'element',
        tagName: 'div',
        properties: { className: [drawer.language], role: 'img', ariaLabel: alt ?? 'Diagram' },
        children: [
          raw(uniqueIds(svg.replace('<svg', '<svg aria-hidden="true" focusable="false"'), seen)),
        ],
      };
    }
  };
}
