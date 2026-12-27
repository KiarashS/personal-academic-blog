import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { themeColours } from '../../plugins/drawings';
import { isDownloadFailure, rehypeTypst, renderTypst, typstHash } from '../../plugins/typst';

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

  it('cannot read files', async () => {
    await expect(renderTypst('#read("/package.json")')).rejects.toThrow(/file not found/);
    await expect(renderTypst('#read("../../package.json")')).rejects.toThrow(/access denied/);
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
