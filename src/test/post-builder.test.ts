import { describe, expect, it } from 'vitest';
import {
  buildPost,
  categorySlug,
  pickFeatured,
  featuredSectionWarnings,
  listed,
  rankRelated,
  selectPosts,
  seriesParts,
  slugFromPath,
  tableOfContents,
  butterflyWarnings,
  citeWarnings,
  readTags,
  shareWarnings,
  tagWarnings,
  unlistedWarnings,
} from '../lib/post-builder';
import { toPlainText, readingMinutes } from '../lib/markdown-text';
import type { Heading, PostMeta } from '../lib/types';

const post = (path: string, raw: string) => ({ path, raw });
const options = { includeUnpublished: false, today: '2026-06-01' };

function meta(overrides: Partial<PostMeta>): PostMeta {
  return {
    slug: 'x',
    title: 'X',
    date: '2026-01-01',
    comments: 'on',
    revisions: [],
    tags: [],
    authorIds: [],
    summary: '',
    readingMinutes: 1,
    draft: false,
    featured: false,
    featuredSection: false,
    unlisted: false,
    share: true,
    cite: true,
    butterfly: true,
    headings: [],
    ...overrides,
  };
}

describe('slugFromPath', () => {
  it('strips the directory, extension and date prefix', () => {
    expect(slugFromPath('../content/posts/2026-08-19-bootstrap.md')).toBe('bootstrap');
  });

  it('leaves undated filenames alone', () => {
    expect(slugFromPath('notes.md')).toBe('notes');
  });
});

describe('buildPost', () => {
  it('falls back to the filename for date and slug', () => {
    const { meta: built } = buildPost(
      post('posts/2026-05-04-a-title.md', '---\ntitle: A title\n---\nbody'),
    );
    expect(built.slug).toBe('a-title');
    expect(built.date).toBe('2026-05-04');
  });

  it('keeps author ids and defaults the summary to an excerpt', () => {
    const { meta: built } = buildPost(
      post('posts/x.md', '---\ntitle: X\nauthors: [you]\n---\nA sentence of prose.'),
    );
    expect(built.authorIds).toEqual(['you']);
    expect(built.summary).toBe('A sentence of prose.');
  });

  it('separates the body from the frontmatter', () => {
    const built = buildPost(post('posts/x.md', '---\ntitle: X\n---\n# Heading\n\ntext'));
    expect(built.body).toBe('# Heading\n\ntext');
    expect(built.plainText).toBe('Heading text');
  });
});

describe('selectPosts', () => {
  const posts = [
    meta({ slug: 'old', title: 'Old', date: '2026-01-01' }),
    meta({ slug: 'new', title: 'New', date: '2026-05-01' }),
    meta({ slug: 'hidden', title: 'Hidden', date: '2026-04-01', draft: true }),
    meta({ slug: 'later', title: 'Later', date: '2026-09-01' }),
  ];

  it('sorts newest first and drops drafts and future dates in a build', () => {
    expect(selectPosts(posts, options).map((p) => p.title)).toEqual(['New', 'Old']);
  });

  it('keeps drafts and future posts in development', () => {
    expect(
      selectPosts(posts, { ...options, includeUnpublished: true }).map((p) => p.title),
    ).toEqual(['Later', 'New', 'Hidden', 'Old']);
  });

  it('publishes a post on its own date, not the day after', () => {
    const today = [meta({ slug: 'today', title: 'Today', date: options.today })];
    expect(selectPosts(today, options)).toHaveLength(1);
  });

  it('drops a duplicate slug rather than rendering two posts at one URL', () => {
    const dupes = [
      meta({ slug: 'same', title: 'First', date: '2026-01-01' }),
      meta({ slug: 'same', title: 'Second', date: '2026-02-01' }),
    ];
    expect(selectPosts(dupes, options).map((p) => p.title)).toEqual(['Second']);
  });
});

describe('tableOfContents', () => {
  const heading = (id: string): Heading => ({ id, text: id, depth: 2 });

  it('is empty when a post has too few sections to navigate', () => {
    expect(tableOfContents([heading('a'), heading('b')])).toEqual([]);
  });

  it('lists the headings once there are enough', () => {
    const headings = [heading('a'), heading('b'), heading('c')];
    expect(tableOfContents(headings)).toEqual(headings);
  });
});

describe('toPlainText', () => {
  it('removes code, math and link targets', () => {
    const text = toPlainText(
      'See `x` and $a^2$ and\n\n```js\nconst y = 1;\n```\n\n[docs](http://e.org).',
    );
    expect(text).toBe('See and and docs.');
  });

  it('drops abbreviation definitions, which the page does not show', () => {
    const text = toPlainText(
      '*[SGD]: stochastic gradient descent\n*[AUC]: area under the ROC curve\n\nWe fit by SGD.',
    );
    expect(text).toBe('We fit by SGD.');
  });

  it('drops alert and theorem markers and labels, which the page turns into words', () => {
    const text = toPlainText(
      '> [!THEOREM] Convexity {#thm-convex}\n> It holds.\n\n> [!TIP]- Folded\n> Inside.',
    );
    expect(text).toBe('Convexity It holds. Folded Inside.');
  });

  it('drops display math blocks whole', () => {
    expect(toPlainText('before\n\n$$\n\\int_0^1 x\\,dx\n$$\n\nafter')).toBe('before after');
  });

  it('never reports less than a minute of reading', () => {
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes('word '.repeat(440).trim())).toBe(2);
  });
});

describe('pickFeatured', () => {
  // As `selectPosts` leaves it: newest first.
  const list = [
    meta({ slug: 'newest', date: '2026-03-01' }),
    meta({ slug: 'pinned-newer', date: '2026-02-15', featured: true, featuredSection: true }),
    meta({ slug: 'marked-only', date: '2026-02-10', featured: true }),
    meta({ slug: 'older', date: '2026-02-01' }),
    meta({ slug: 'pinned', date: '2026-01-01', featured: true, featuredSection: true }),
    meta({ slug: 'pinned-oldest', date: '2025-12-01', featured: true, featuredSection: true }),
  ];

  it('takes the newest featured posts, as many as asked for', () => {
    expect(pickFeatured(list, 2).map((post) => post.slug)).toEqual(['pinned-newer', 'pinned']);
  });

  it('shows none for 0, or for a count that is not a sensible one', () => {
    expect(pickFeatured(list, 0)).toEqual([]);
    expect(pickFeatured(list, -1)).toEqual([]);
    expect(pickFeatured(list, 2.7)).toHaveLength(2);
  });

  it('leaves out a featured post that does not ask for the section', () => {
    expect(pickFeatured(list, 5).map((post) => post.slug)).not.toContain('marked-only');
  });

  it('moves nothing in the list it is given', () => {
    pickFeatured(list, 3);
    expect(list.map((post) => post.slug)[0]).toBe('newest');
  });
});

describe('featuredSection', () => {
  it('counts only beside featured: true', () => {
    const both = buildPost(
      post('a.md', '---\ntitle: A\nfeatured: true\nfeaturedSection: true\n---\nBody.'),
    );
    const alone = buildPost(post('b.md', '---\ntitle: B\nfeaturedSection: true\n---\nBody.'));
    const marked = buildPost(post('c.md', '---\ntitle: C\nfeatured: true\n---\nBody.'));
    expect(both.meta.featuredSection).toBe(true);
    expect(alone.meta.featuredSection).toBe(false);
    expect(marked.meta).toMatchObject({ featured: true, featuredSection: false });
  });

  it('says so when it is not a boolean, or is set without featured', () => {
    expect(featuredSectionWarnings('p', true, 'yes')[0]).toContain('is not true or false');
    expect(featuredSectionWarnings('p', undefined, true)[0]).toContain('does nothing');
    expect(featuredSectionWarnings('p', true, true)).toEqual([]);
    expect(featuredSectionWarnings('p', undefined, false)).toEqual([]);
    expect(featuredSectionWarnings('p', true, undefined)).toEqual([]);
  });
});

describe('unlisted', () => {
  it('is off unless the frontmatter says true', () => {
    const on = buildPost(post('a.md', '---\ntitle: A\nunlisted: true\n---\nBody.'));
    const yes = buildPost(post('b.md', '---\ntitle: B\nunlisted: yes\n---\nBody.'));
    const none = buildPost(post('c.md', '---\ntitle: C\n---\nBody.'));
    expect(on.meta.unlisted).toBe(true);
    // YAML reads `yes` as a string. Guessing it meant true would be kind here,
    // and would make `unlisted: no` — also a string — hide a post too.
    expect(yes.meta.unlisted).toBe(false);
    expect(none.meta.unlisted).toBe(false);
  });

  it('leaves the post out of lists and keeps the order of the rest', () => {
    const list = [
      meta({ slug: 'new', date: '2026-03-01' }),
      meta({ slug: 'hidden', date: '2026-02-01', unlisted: true }),
      meta({ slug: 'old', date: '2026-01-01' }),
    ];
    expect(listed(list).map((p) => p.slug)).toEqual(['new', 'old']);
  });

  it('still leaves a published post selected, so it keeps its page', () => {
    const selected = selectPosts([meta({ slug: 'hidden', unlisted: true })], options);
    expect(selected.map((p) => p.slug)).toEqual(['hidden']);
  });

  it('says so when the value is not a boolean', () => {
    expect(unlistedWarnings('p', 'yes', undefined)[0]).toContain('is not true or false');
    expect(unlistedWarnings('p', true, undefined)).toEqual([]);
    expect(unlistedWarnings('p', false, true)).toEqual([]);
    expect(unlistedWarnings('p', undefined, true)).toEqual([]);
  });

  it('says so when a post is both featured and unlisted', () => {
    expect(unlistedWarnings('p', true, true)[0]).toContain('stays unlisted');
  });
});

describe('share', () => {
  it('is on unless the frontmatter says false', () => {
    const off = buildPost(post('a.md', '---\ntitle: A\nshare: false\n---\nBody.'));
    const on = buildPost(post('b.md', '---\ntitle: B\nshare: true\n---\nBody.'));
    const none = buildPost(post('c.md', '---\ntitle: C\n---\nBody.'));
    const no = buildPost(post('d.md', '---\ntitle: D\nshare: no\n---\nBody.'));
    expect(off.meta.share).toBe(false);
    expect(on.meta.share).toBe(true);
    expect(none.meta.share).toBe(true);
    // `no` is a string in YAML, so the links stay, and the build says why.
    expect(no.meta.share).toBe(true);
  });

  it('says so when the value is not a boolean', () => {
    expect(shareWarnings('p', 'no')[0]).toContain('`share: "no"` is not true or false');
    expect(shareWarnings('p', false)).toEqual([]);
    expect(shareWarnings('p', true)).toEqual([]);
    expect(shareWarnings('p', undefined)).toEqual([]);
  });
});

describe('cite', () => {
  it('is on unless the frontmatter says false', () => {
    const off = buildPost(post('a.md', '---\ntitle: A\ncite: false\n---\nBody.'));
    const none = buildPost(post('b.md', '---\ntitle: B\n---\nBody.'));
    const no = buildPost(post('c.md', '---\ntitle: C\ncite: no\n---\nBody.'));
    expect(off.meta.cite).toBe(false);
    expect(none.meta.cite).toBe(true);
    expect(no.meta.cite).toBe(true);
  });

  it('says so when the value is not a boolean', () => {
    expect(citeWarnings('p', 'no')[0]).toBe(
      'p: `cite: "no"` is not true or false, so the citation block stays. ' +
        'Write `cite: false` to leave it off this post.',
    );
    expect(citeWarnings('p', false)).toEqual([]);
    expect(citeWarnings('p', undefined)).toEqual([]);
  });
});

describe('butterfly', () => {
  it('lands unless the frontmatter says false', () => {
    const off = buildPost(post('a.md', '---\ntitle: A\nbutterfly: false\n---\nBody.'));
    const none = buildPost(post('b.md', '---\ntitle: B\n---\nBody.'));
    expect(off.meta.butterfly).toBe(false);
    expect(none.meta.butterfly).toBe(true);
    expect(butterflyWarnings('p', 'no')[0]).toContain('`butterfly: "no"` is not true or false');
    expect(butterflyWarnings('p', false)).toEqual([]);
  });
});

describe('revisions', () => {
  const withRevisions = (yaml: string) =>
    buildPost(post('posts/2026-01-05-x.md', `---\ntitle: X\ndate: 2026-01-05\n${yaml}---\n\nBody.`))
      .meta;

  it('reads a dated changelog and puts the newest entry first', () => {
    const meta = withRevisions(
      [
        'revisions:',
        '  - date: 2026-02-19',
        '    note: Corrected the variance.',
        '  - date: 2026-03-02',
        '    note: Added the notebook.',
        '',
      ].join('\n'),
    );

    expect(meta.revisions).toEqual([
      { date: '2026-03-02', note: 'Added the notebook.' },
      { date: '2026-02-19', note: 'Corrected the variance.' },
    ]);
  });

  it('derives `updated` from the newest revision', () => {
    const meta = withRevisions(
      [
        'revisions:',
        '  - date: 2026-02-19',
        '    note: One.',
        '  - date: 2026-03-02',
        '    note: Two.',
        '',
      ].join('\n'),
    );
    expect(meta.updated).toBe('2026-03-02');
  });

  it('keeps an explicit `updated` over the revision dates', () => {
    const meta = withRevisions(
      ['updated: 2026-04-01', 'revisions:', '  - date: 2026-03-02', '    note: One.', ''].join(
        '\n',
      ),
    );
    expect(meta.updated).toBe('2026-04-01');
  });

  it('drops an entry with no date, which there is nothing to show for', () => {
    const meta = withRevisions(
      ['revisions:', '  - note: Undated.', '  - date: 2026-03-02', ''].join('\n'),
    );
    expect(meta.revisions).toEqual([{ date: '2026-03-02', note: '' }]);
  });

  it('is empty, not undefined, when the post has no history', () => {
    expect(withRevisions('').revisions).toEqual([]);
    expect(withRevisions('').updated).toBeUndefined();
  });

  it('ignores a `revisions` field that is not a list', () => {
    expect(withRevisions('revisions: yesterday\n').revisions).toEqual([]);
  });
});

describe('seriesParts', () => {
  const member = (slug: string, date: string, series?: string, part?: number) => ({
    slug,
    date,
    series,
    part,
  });

  const list = [
    member('three', '2026-03-01', 'Bootstrap', 3),
    member('one', '2026-01-01', 'Bootstrap', 1),
    member('elsewhere', '2026-02-01', 'Other', 1),
    member('two', '2026-02-01', 'Bootstrap', 2),
    member('loose', '2026-04-01'),
  ];

  it('keeps only the named series, in part order', () => {
    expect(seriesParts(list, 'Bootstrap').map((post) => post.slug)).toEqual([
      'one',
      'two',
      'three',
    ]);
  });

  it('falls back to date order when nothing is numbered', () => {
    const undated = [
      member('later', '2026-05-01', 'Notes'),
      member('earlier', '2026-01-01', 'Notes'),
    ];
    expect(seriesParts(undated, 'Notes').map((post) => post.slug)).toEqual(['earlier', 'later']);
  });

  it('puts numbered parts before unnumbered ones rather than interleaving', () => {
    const mixed = [
      member('unnumbered', '2026-01-01', 'Notes'),
      member('second', '2026-05-01', 'Notes', 2),
      member('first', '2026-06-01', 'Notes', 1),
    ];
    expect(seriesParts(mixed, 'Notes').map((post) => post.slug)).toEqual([
      'first',
      'second',
      'unnumbered',
    ]);
  });

  it('is empty for a series nobody wrote', () => {
    expect(seriesParts(list, 'Nothing')).toEqual([]);
  });
});

describe('series frontmatter', () => {
  const meta = (yaml: string) =>
    buildPost(post('posts/2026-01-05-x.md', `---\ntitle: X\ndate: 2026-01-05\n${yaml}---\n\nBody.`))
      .meta;

  it('reads the name and the part', () => {
    const built = meta('series: Running this blog\npart: 2\n');
    expect(built.series).toBe('Running this blog');
    expect(built.part).toBe(2);
  });

  it('treats a blank series as no series', () => {
    expect(meta('series: "   "\n').series).toBeUndefined();
  });

  it('ignores a part that is not a number', () => {
    expect(meta('series: X\npart: second\n').part).toBeUndefined();
  });
});

describe('categorySlug', () => {
  it('takes a label or a slug to the same value', () => {
    expect(categorySlug('AI in Healthcare')).toBe('ai-in-healthcare');
    expect(categorySlug('ai-in-healthcare')).toBe('ai-in-healthcare');
    expect(categorySlug('  Research Notes  ')).toBe('research-notes');
  });
});

describe('category frontmatter', () => {
  const built = (yaml: string) =>
    buildPost(post('posts/2026-01-05-x.md', `---\ntitle: X\ndate: 2026-01-05\n${yaml}---\n\nBody.`))
      .meta;

  it('stores the slug, however the post wrote it', () => {
    expect(built('category: Machine Learning\n').category).toBe('machine-learning');
  });

  it('leaves a post with no category uncategorised', () => {
    expect(built('').category).toBeUndefined();
    expect(built('category: "  "\n').category).toBeUndefined();
  });
});

describe('rankRelated', () => {
  const slugify = (tag: string) => tag.toLowerCase();
  const item = (slug: string, date: string, tags: string[], category?: string) => ({
    slug,
    date,
    tags,
    category,
  });

  const current = item('here', '2026-05-01', ['bootstrap', 'stats'], 'machine-learning');

  it('ranks a shared category above a single shared tag', () => {
    const list = [
      current,
      item('same-category', '2026-01-01', [], 'machine-learning'),
      item('one-tag', '2026-04-01', ['stats'], 'tutorials'),
    ];
    expect(rankRelated(list, current, 4, slugify).map((entry) => entry.slug)).toEqual([
      'same-category',
      'one-tag',
    ]);
  });

  it('lets enough shared tags outweigh the category', () => {
    // The category is worth three tags, so four shared tags beat it.
    const wide = item('here', '2026-05-01', ['bootstrap', 'stats', 'x', 'y'], 'machine-learning');
    const list = [
      wide,
      item('same-category', '2026-01-01', [], 'machine-learning'),
      item('four-tags', '2026-01-01', ['bootstrap', 'stats', 'x', 'y'], 'tutorials'),
    ];
    expect(rankRelated(list, wide, 4, slugify).map((entry) => entry.slug)).toEqual([
      'four-tags',
      'same-category',
    ]);
  });

  it('ranks on tags alone at weight zero, which is categories switched off', () => {
    const list = [
      current,
      item('same-category', '2026-01-01', [], 'machine-learning'),
      item('one-tag', '2026-04-01', ['stats'], 'tutorials'),
    ];
    expect(rankRelated(list, current, 4, slugify, 0).map((entry) => entry.slug)).toEqual([
      'one-tag',
    ]);
  });

  it('excludes a post sharing neither a tag nor the category', () => {
    const list = [current, item('elsewhere', '2026-04-01', ['unrelated'], 'mathematics')];
    expect(rankRelated(list, current, 4, slugify)).toEqual([]);
  });

  it('breaks ties by date, newest first, and never returns the post itself', () => {
    const list = [
      current,
      item('older', '2026-01-01', ['stats']),
      item('newer', '2026-04-01', ['stats']),
    ];
    expect(rankRelated(list, current, 4, slugify).map((entry) => entry.slug)).toEqual([
      'newer',
      'older',
    ]);
  });

  it('honours the limit', () => {
    const list = [
      current,
      item('a', '2026-04-01', ['stats']),
      item('b', '2026-03-01', ['stats']),
      item('c', '2026-02-01', ['stats']),
    ];
    expect(rankRelated(list, current, 2, slugify)).toHaveLength(2);
  });

  it('still works for a post with no category at all', () => {
    const plain = item('plain', '2026-05-01', ['stats']);
    const list = [plain, item('other', '2026-04-01', ['stats'], 'tutorials')];
    expect(rankRelated(list, plain, 4, slugify).map((entry) => entry.slug)).toEqual(['other']);
  });
});

describe('the publication block', () => {
  const built = (block: string) =>
    buildPost(
      post(
        'src/content/posts/2026-01-01-x.md',
        ['---', 'title: X', block, '---', '', 'Body.'].join('\n'),
      ),
    ).meta.publication;

  it('reads a paper by default, with no kind of its own', () => {
    const publication = built(['publication:', '  venue: A journal', '  year: 2026'].join('\n'));
    expect(publication).toEqual({ venue: 'A journal', year: '2026' });
  });

  it('reads a project, with the name that stands in for a venue', () => {
    const publication = built(
      ['publication:', '  kind: project', '  title: hazard-tools', '  status: Maintained'].join(
        '\n',
      ),
    );
    expect(publication).toEqual({ kind: 'project', title: 'hazard-tools', status: 'Maintained' });
  });

  it('treats a kind it does not know as a paper rather than passing it on', () => {
    const publication = built(['publication:', '  kind: projekt', '  title: X'].join('\n'));
    expect(publication).toEqual({ title: 'X' });
  });

  it('is not created by a kind alone, which describes nothing', () => {
    expect(built(['publication:', '  kind: project'].join('\n'))).toBeUndefined();
  });
});

describe('tags', () => {
  const tagsOf = (fm: string) =>
    buildPost(post('t.md', `---\ntitle: T\n${fm}\n---\nBody.`)).meta.tags;

  it('is an empty list when the post has none, however that is written', () => {
    expect(tagsOf('')).toEqual([]);
    expect(tagsOf('tags:')).toEqual([]);
    expect(tagsOf('tags: []')).toEqual([]);
  });

  it('takes a single word, or words with commas, as the tags they name', () => {
    expect(tagsOf('tags: guide')).toEqual(['guide']);
    expect(tagsOf('tags: guide, writing')).toEqual(['guide', 'writing']);
    expect(tagsOf('tags: "machine learning"')).toEqual(['machine learning']);
    expect(tagsOf('tags: 2026')).toEqual(['2026']);
  });

  it('drops empty, null and nameless tags, and a second spelling of one', () => {
    expect(tagsOf('tags: [guide, ""]')).toEqual(['guide']);
    expect(tagsOf('tags: [guide, null]')).toEqual(['guide']);
    expect(tagsOf('tags:\n  - guide\n  -')).toEqual(['guide']);
    expect(tagsOf('tags: [guide, "!!"]')).toEqual(['guide']);
    expect(tagsOf('tags: [ML, ml, " ml "]')).toEqual(['ML']);
    expect(tagsOf('tags: [guide, {a: 1}, [x]]')).toEqual(['guide']);
    expect(tagsOf('tags: [" spaced "]')).toEqual(['spaced']);
  });

  it('says what it left out, and nothing when it left out nothing', () => {
    expect(tagWarnings('p', ['guide', 'writing'])).toEqual([]);
    expect(tagWarnings('p', 'guide')).toEqual([]);
    expect(tagWarnings('p', undefined)).toEqual([]);
    const [message] = tagWarnings('p', ['guide', '', null, 'ML', 'ml']);
    expect(message).toContain('p: left out of `tags`');
    expect(message).toContain('an empty tag');
    expect(message).toContain('null (not a word)');
    expect(message).toContain('"ml" (the same tag as one before it)');
    expect(readTags(['یادگیری']).dropped[0]).toContain('no letter or digit for its address');
  });
});
