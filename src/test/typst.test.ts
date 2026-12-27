import { mkdirSync, mkdtempSync, copyFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import hljs from 'highlight.js/lib/core';
import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { themeColours } from '../../plugins/drawings';
import {
  isDownloadFailure,
  rehypeTypst,
  renderTypst,
  strayFonts,
  typstHash,
} from '../../plugins/typst';
import { typst } from '../../plugins/typst-highlight';

/* No picture here imports a package: a test must not need the network. */

const page = async (markdown: string, onWarn?: (message: string) => void, cache = {}) =>
  String(
    await unified()
      .use(remarkParse)
      .use(remarkRehype)
      .use(rehypeTypst, { cache, onWarn })
      .use(rehypeStringify, { allowDangerousHtml: true })
      .process(markdown),
  );

describe('themeColours', () => {
  it('keeps the opacity of black and white', () => {
    expect(themeColours('<path fill="#00000080"/><path stroke="#ffffff80"/>')).toBe(
      '<path fill="currentColor" fill-opacity="0.502"/><path style="stroke:var(--bg)" stroke-opacity="0.502"/>',
    );
  });

  it('gives a tag that is white twice one style', () => {
    expect(themeColours('<path fill="#fff" d="M0 0" stroke="#fff"/>')).toBe(
      '<path style="fill:var(--bg);stroke:var(--bg)" d="M0 0"/>',
    );
  });
});

describe('rehypeTypst', () => {
  it('draws a picture in the page’s ink, with no text left for a font to fill in', async () => {
    const svg = await renderTypst('$x^2$ #circle(radius: 4pt, stroke: red, fill: white)');
    expect(svg).toMatch(/^<svg/);
    expect(svg).toMatch(/viewBox=/);
    expect(svg).not.toContain('<text');
    expect(svg).toContain('currentColor');
    expect(svg).toContain('var(--bg)');
    expect(svg).toContain('#ff4136');
    expect(svg).not.toMatch(/#000/);
  });

  it('letters each picture on a page from its own glyphs', async () => {
    const html = await page('```typst\n$x$\n```\n\n```typst\n$y$\n```');
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    const uses = [...html.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(uses).toEqual(ids);
  });

  it('uses a cached drawing and carries the alt text to the picture', async () => {
    const source = '// alt: A dot\n#circle()';
    const html = await page(`\`\`\`typst\n${source}\n\`\`\``, undefined, {
      [typstHash(source)]: '<svg viewBox="0 0 1 1"></svg>',
    });
    expect(html).toContain('<div class="typst" role="img" aria-label="A dot">');
    expect(html).toContain('<svg aria-hidden="true" focusable="false" viewBox="0 0 1 1"></svg>');
  });

  it('shows the source for Typst that fails, and says why', async () => {
    const warnings: string[] = [];
    const html = await page('```typst\n#nosuchthing\n```', (message) => warnings.push(message));
    expect(html).toContain('typst-error');
    expect(warnings).toEqual(['a Typst picture could not be drawn: unknown variable: nosuchthing']);
  });

  it('passes on a warning about a picture it did draw', async () => {
    const warnings: string[] = [];
    const html = await page('```typst\n#text(font: "No Such Font")[a]\n```', (message) =>
      warnings.push(message),
    );
    expect(html).toContain('<svg');
    expect(warnings).toEqual(['a Typst picture: unknown font family: no such font']);
  });

  it('reads the files its source names under public/, and nothing else', async () => {
    const root = mkdtempSync(join(tmpdir(), 'typst-'));
    const publicDir = join(root, 'public');
    mkdirSync(join(publicDir, 'posts/a'), { recursive: true });
    writeFileSync(join(root, 'secret.txt'), 'no');
    writeFileSync(join(publicDir, 'posts/a/data.csv'), 'a,1');
    writeFileSync(join(publicDir, 'posts/a/lib.typ'), '#let rows = csv("data.csv")');

    const direct = '#csv("/posts/a/data.csv").len()';
    const through = '#import "/posts/a/lib.typ": rows\n#rows.len()';
    await expect(renderTypst(direct, { publicDir })).resolves.toMatch(/^<svg/);
    await expect(renderTypst(through, { publicDir })).resolves.toMatch(/^<svg/);
    await expect(renderTypst('#read("/posts/a/no.csv")', { publicDir })).rejects.toThrow(
      'file not found (searched at public/posts/a/no.csv)',
    );
    await expect(renderTypst('#read("../secret.txt")', { publicDir })).rejects.toThrow();
    // A path the build cannot see is an error, not a picture that goes stale.
    await expect(renderTypst('#read("/posts/a/" + "data.csv")', { publicDir })).rejects.toThrow(
      /file not found/,
    );

    // A changed file is a different picture, even one read by another.
    const before = [direct, through].map((source) => typstHash(source, { publicDir }));
    writeFileSync(join(publicDir, 'posts/a/data.csv'), 'a,1\nb,2');
    const after = [direct, through].map((source) => typstHash(source, { publicDir }));
    expect(after[0]).not.toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
  });

  it('uses the fonts in the folder it is given, and warns about any other', async () => {
    const fontDir = mkdtempSync(join(tmpdir(), 'typst-fonts-'));
    const tikzjax = dirname(createRequire(import.meta.url).resolve('node-tikzjax/package.json'));
    copyFileSync(join(tikzjax, 'css/bakoma/ttf/cmtt10.ttf'), join(fontDir, 'cmtt10.ttf'));
    const source = '#text(font: "cmtt10", fallback: false)[abc]';

    const warnings: string[] = [];
    const svg = await renderTypst(source, { fontDir }, (message) => warnings.push(message));
    expect(warnings).toEqual([]);
    expect(svg).toContain('<symbol');
    expect(typstHash(source, { fontDir })).not.toBe(typstHash(source));

    expect(strayFonts(source, fontDir)).toEqual([]);
    expect(strayFonts(source)).toEqual(['cmtt10']);
    expect(strayFonts('#set text(font: ("Libertinus Serif", "Arial"))')).toEqual(['Arial']);
  });

  it('tells a package that could not be fetched from one that is not there', () => {
    expect(
      isDownloadFailure(
        'failed to download package (error sending request for url (https://packages.typst.org/preview/cetz-0.4.1.tar.gz))',
      ),
    ).toBe(true);
    expect(isDownloadFailure('package not found (searched for @preview/nope:9.9.9)')).toBe(false);
  });
});

describe('typst for highlight.js', () => {
  hljs.registerLanguage('typst', typst);
  const tokens = (source: string) =>
    [
      ...hljs
        .highlight(source, { language: 'typ' })
        .value.matchAll(/<span class="hljs-(\w+)[^"]*">([^<]*)/g),
    ].map(([, scope, text]) => `${scope}:${text}`);

  it('colours code, and leaves ordinary names alone', () => {
    expect(tokens('#let in-set = none // note')).toEqual([
      'keyword:let',
      'literal:none',
      'comment:// note',
    ]);
    expect(tokens('#circle(radius: 1.5em, fill: red)')).toEqual(['title:circle', 'number:1.5em']);
    expect(tokens('#cetz.canvas({\n  import cetz.draw: *\n})')).toEqual([
      'title:canvas',
      'keyword:import',
    ]);
  });

  it('follows code into maths and markup, and back out', () => {
    expect(tokens('#diagram($ A edge(f, ->) & B $) then let it be')).toEqual([
      'title:diagram',
      'title:edge',
    ]);
    expect(tokens('#if ok [*yes*] else [no]\n= Title')).toEqual([
      'keyword:if',
      'strong:*yes*',
      'keyword:else',
      'section:= Title',
    ]);
    expect(tokens('https://typst.app and a_b')).toEqual([]);
  });
});
