import { parseFrontmatter } from './frontmatter';
import { excerpt, readingMinutes, toPlainText } from './markdown-text';
import { RESERVED_SLUGS } from './routes';
import { commentState } from './comments';
import { tagSlug } from './format';
import { FONT_NAMES, sectionFont } from './fonts';
import { mediaKind } from './media';
import { resolveLicense } from './license';
import type {
  Banner,
  Heading,
  PostFrontmatter,
  PostMeta,
  Publication,
  PublicationKind,
  Revision,
} from './types';

const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-/;

/**
 * A category is written as either its slug or its label — `research-notes` and
 * `Research Notes` are the same shelf — so both are reduced to the slug here
 * and matched against the configured list elsewhere.
 */
export function categorySlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function slugFromPath(path: string): string {
  const base = path.split('/').pop() ?? path;
  return base.replace(/\.mdx?$/, '').replace(DATE_PREFIX, '');
}

/** Falls back to the filename's date prefix when frontmatter omits `date`. */
function dateFromPath(path: string): string {
  const base = path.split('/').pop() ?? '';
  const match = DATE_PREFIX.exec(base);
  return match ? match[0].slice(0, 10) : '';
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A calendar day written `YYYY-MM-DD` that exists: `2026-02-30` has the shape
 * and no day behind it, and the feed's `toISOString()` throws on it.
 */
export function isDay(value: unknown): boolean {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

/**
 * What stops a post being published, said in terms of the file: no date at
 * all, or a date the build cannot read. Without this the build got as far as
 * the feed and died there on `RangeError: Invalid time value`, naming neither
 * the post nor the field.
 *
 * A date is never guessed. A file's modification time is the moment of the
 * checkout on every CI build, and the deploy fetches one commit, so git has
 * no first-commit date to give either.
 *
 * Drafts are left alone until they are published: a build never includes
 * one, so an undated draft is a post still being written.
 */
export function dateProblems(path: string, raw: string, today: string): string[] {
  const { data } = parseFrontmatter<Record<string, unknown>>(raw);
  if (data.draft === true) return [];

  const file = path.split('/').pop() ?? path;
  const dir = path.slice(0, path.length - file.length);
  const problems: string[] = [];
  const shape = `a day written YYYY-MM-DD, such as ${today}`;
  // As the author wrote it: YAML hands over a number for `20260302`.
  const shown = (value: unknown): string =>
    typeof value === 'string' ? value : JSON.stringify(value);

  if (data.date === undefined || data.date === null || data.date === '') {
    const prefix = DATE_PREFIX.exec(file)?.[0].slice(0, 10);
    if (prefix === undefined) {
      problems.push(
        `${path} has no date. Add \`date: ${today}\` to its frontmatter, or start the ` +
          `filename with the date: ${dir}${today}-${file}`,
      );
    } else if (!isDay(prefix)) {
      problems.push(
        `${path}: the date in the filename, ${prefix}, is not a day that exists. ` +
          `Rename the file, or add \`date:\` to its frontmatter.`,
      );
    }
  } else if (!isDay(data.date)) {
    problems.push(`${path}: date "${shown(data.date)}" is not ${shape}.`);
  }

  if (data.updated !== undefined && data.updated !== null && !isDay(data.updated)) {
    problems.push(`${path}: updated "${shown(data.updated)}" is not ${shape}.`);
  }
  if (Array.isArray(data.revisions)) {
    for (const entry of data.revisions) {
      const date = (entry as Record<string, unknown> | null)?.date;
      if (date !== undefined && date !== null && date !== '' && !isDay(date)) {
        problems.push(`${path}: the revision dated "${shown(date)}" is not ${shape}.`);
      }
    }
  }
  return problems;
}

/**
 * The post's revision history, newest first. What a returning reader wants to
 * know is what changed since they last read it, and the header's "updated"
 * date links straight to this block, so the entry that date names belongs at
 * the top rather than at the end of a list. An entry without a date is
 * dropped: it has nothing to sort or display.
 */
function revisionsFrom(entries: unknown): Revision[] {
  if (!Array.isArray(entries)) return [];

  // Frontmatter is whatever the author typed, so a field that is not a string
  // is treated as absent rather than stringified into the page.
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');

  return entries
    .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
    .map((entry) => ({ date: text(entry.date), note: text(entry.note) }))
    .filter((revision) => revision.date !== '')
    .sort((a, b) => b.date.localeCompare(a.date));
}

const PUBLICATION_FIELDS = [
  'title',
  'status',
  'venue',
  'year',
  'doi',
  'url',
  'pdf',
  'code',
  'data',
] as const;

const PUBLICATION_KINDS = new Set<PublicationKind>(['paper', 'project']);

/**
 * The publication block, keeping only the fields we know and only the values
 * that are text. A `year:` written as a number in YAML is still a year, so it
 * is read as one; anything else is dropped rather than printed as `[object
 * Object]` on the page.
 *
 * `kind` is checked against the two it can be rather than passed through: a
 * mistyped `projekt` would otherwise reach the page as a kind nothing knows how
 * to label. An unrecognised one falls back to a paper, which is what the block
 * meant before there was a choice.
 */
function publicationFrom(value: unknown): Publication | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const source = value as Record<string, unknown>;

  const kind = typeof source.kind === 'string' ? source.kind.trim().toLowerCase() : '';

  const entries = PUBLICATION_FIELDS.map((field): [string, string] | undefined => {
    const raw = source[field];
    if (typeof raw === 'string' && raw.trim()) return [field, raw.trim()];
    if (typeof raw === 'number' && Number.isFinite(raw)) return [field, String(raw)];
    return undefined;
  }).filter((entry): entry is [string, string] => entry !== undefined);

  const known = PUBLICATION_KINDS.has(kind as PublicationKind)
    ? { kind: kind as PublicationKind }
    : {};

  return entries.length > 0 ? { ...known, ...Object.fromEntries(entries) } : undefined;
}

/** The crop a banner falls back to, by what it turns out to be. */
const BANNER_RATIO = { image: '3 / 1', video: '16 / 9', youtube: '16 / 9' } as const;

/**
 * The banner, from either form an author can write it in: a bare path, or a
 * block with the fields that only some banners need. Defaults are filled in
 * here so no component has to guess, and a `src` nobody can render is dropped
 * rather than turned into a broken image at the top of the post.
 */
export function bannerFrom(value: unknown): Banner | undefined {
  const raw: Partial<Banner> =
    typeof value === 'string' ? { src: value } : !!value && typeof value === 'object' ? value : {};

  const src = typeof raw.src === 'string' ? raw.src.trim() : '';
  const kind = src ? mediaKind(src) : undefined;
  if (!kind) return undefined;

  const text = (field: unknown): string | undefined =>
    typeof field === 'string' && field.trim() ? field.trim() : undefined;

  return {
    src,
    alt: typeof raw.alt === 'string' ? raw.alt : '',
    title: typeof raw.title === 'string' ? raw.title : '',
    poster: text(raw.poster),
    autoplay: kind !== 'image' && raw.autoplay === true,
    ratio: text(raw.ratio) ?? BANNER_RATIO[kind],
  };
}

/**
 * What the build should say about a post's banner. A banner is the one thing
 * on a post its author sees least: it is above the fold, so they scroll past
 * it, and a `src` with a typo leaves a gap rather than an error.
 */
export function bannerWarnings(slug: string, value: unknown): string[] {
  if (value === undefined || value === null) return [];

  const src =
    typeof value === 'string'
      ? value
      : typeof (value as { src?: unknown }).src === 'string'
        ? ((value as { src: string }).src ?? '')
        : '';

  if (!src.trim()) {
    return [`${slug}: \`banner\` has no \`src\`, so nothing is shown.`];
  }
  if (!mediaKind(src)) {
    return [
      `${slug}: banner “${src.trim()}” is not a picture, a video file or a YouTube ` +
        'link, so nothing is shown. Give it a file extension, or check the URL.',
    ];
  }

  const options = typeof value === 'object' ? (value as Partial<Banner>) : {};
  const problems: string[] = [];
  if (mediaKind(src) === 'image') {
    if (options.autoplay !== undefined) {
      problems.push(`${slug}: \`banner.autoplay\` does nothing to a picture.`);
    }
    if (options.poster !== undefined) {
      problems.push(`${slug}: \`banner.poster\` does nothing to a picture.`);
    }
  }
  return problems;
}

export interface RawPost {
  path: string;
  raw: string;
}

export interface BuiltPost {
  meta: Omit<PostMeta, 'headings'>;
  /** Markdown body, for the renderer. */
  body: string;
  /** Prose only, for search and reading time. */
  plainText: string;
}

/** Everything derivable from a post file without running the render pipeline. */
export function buildPost({ path, raw }: RawPost): BuiltPost {
  const { data, content } = parseFrontmatter<PostFrontmatter>(raw);
  const plainText = toPlainText(content);
  const revisions = revisionsFrom(data.revisions);
  const newest = revisions[0]?.date;

  return {
    meta: {
      slug: data.slug ?? slugFromPath(path),
      title: data.title ?? slugFromPath(path),
      date: data.date ?? dateFromPath(path),
      // One `updated` still drives the header, the feed and the sitemap; a
      // history just means it no longer has to be maintained by hand.
      updated: data.updated ?? newest,
      revisions,
      series:
        typeof data.series === 'string' && data.series.trim() ? data.series.trim() : undefined,
      part: typeof data.part === 'number' ? data.part : undefined,
      publication: publicationFrom(data.publication),
      category:
        typeof data.category === 'string' && data.category.trim()
          ? categorySlug(data.category)
          : undefined,
      tags: readTags(data.tags).tags,
      authorIds: Array.isArray(data.authors) ? data.authors.map(String) : [],
      summary: data.summary ?? excerpt(plainText),
      readingMinutes: readingMinutes(plainText),
      doi: data.doi,
      banner: bannerFrom(data.banner),
      comments: commentState(data.comments),
      draft: data.draft === true,
      featured: data.featured === true,
      featuredSection: data.featured === true && data.featuredSection === true,
      unlisted: data.unlisted === true,
      license: resolveLicense(data.license),
      // On by default: only a written `false` takes the links away.
      share: data.share !== false,
      cite: data.cite !== false,
      butterfly: data.butterfly !== false,
      font: sectionFont(data.font),
    },
    body: content,
    plainText,
  };
}

export interface SelectOptions {
  /** Drafts and future-dated posts are visible in dev, never in a build. */
  includeUnpublished: boolean;
  /** Today, as `YYYY-MM-DD`. Injected so the test suite is not time-dependent. */
  today: string;
}

function publishable(post: PostMeta, { includeUnpublished, today }: SelectOptions): boolean {
  if (includeUnpublished) return true;
  if (post.draft) return false;
  // A post dated ahead of today waits for its date instead of appearing early.
  return !post.date || post.date <= today;
}

export function selectPosts<T extends PostMeta>(posts: T[], options: SelectOptions): T[] {
  const seen = new Set<string>();

  return (
    posts
      .filter((post) => publishable(post, options))
      .sort((a, b) =>
        a.date === b.date ? a.title.localeCompare(b.title) : b.date.localeCompare(a.date),
      )
      // Sorting first means a duplicated slug resolves to the newer post.
      .filter((post) => {
        if (RESERVED_SLUGS.has(post.slug)) {
          console.warn(
            `Post slug "${post.slug}" is reserved: with the home feature on it would ` +
              'shadow a page of the blog index. Rename the file or set `slug:` in its frontmatter.',
          );
        }
        if (seen.has(post.slug)) {
          console.warn(`Duplicate post slug "${post.slug}" — keeping the newer post.`);
          return false;
        }
        seen.add(post.slug);
        return true;
      })
  );
}

/**
 * The posts that appear in lists. An unlisted post is still built and still
 * answers at its address; it is only this that leaves it out, so every list
 * that goes through here agrees on what is hidden.
 */
export function listed<T extends { unlisted: boolean }>(list: readonly T[]): T[] {
  return list.filter((post) => !post.unlisted);
}

/**
 * What the build should say about a post's `unlisted` setting.
 *
 * A value that is not `true` or `false` is the failure worth catching:
 * `unlisted: yes` in YAML is the string "yes", which would otherwise be read as
 * "listed" and put the post in the index it was meant to stay out of. And a
 * post both featured and unlisted is asking to be pinned to a list it is not
 * in; unlisted wins, and the build says so.
 */
export function unlistedWarnings(slug: string, written: unknown, featured: unknown): string[] {
  if (written === undefined || written === null || written === false) return [];
  if (written !== true) {
    return [
      `${slug}: \`unlisted: ${JSON.stringify(written)}\` is not true or false, so the post ` +
        'stays listed. Write `unlisted: true` to leave it out of the index.',
    ];
  }
  if (featured === true) {
    return [
      `${slug}: \`featured\` and \`unlisted\` are both set. An unlisted post is in no list ` +
        'to be pinned to, so it stays unlisted and `featured` does nothing.',
    ];
  }
  return [];
}

/**
 * A post's tags, read the way they were meant rather than the way YAML parsed
 * them, and what was left out on the way.
 *
 * `tags: guide` is a string in YAML, not a list of one, and `tags: guide,
 * writing` is one string with a comma in it; both are taken as the tags they
 * name. From a list, an empty item, a `null` (a bare `-`, or `[guide, null]`)
 * and anything that is not a word or a number are dropped, as is a tag with no
 * letter or digit a URL can carry, which would otherwise link to `/tags/`, and
 * a second spelling of a tag already there (`ML` after `ml`), which would be
 * the same page twice.
 */
export function readTags(value: unknown): { tags: string[]; dropped: string[] } {
  if (value === undefined || value === null) return { tags: [], dropped: [] };
  const items: unknown[] = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [value];
  const tags: string[] = [];
  const dropped: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (typeof item !== 'string' && typeof item !== 'number') {
      dropped.push(`${JSON.stringify(item) ?? String(item)} (not a word)`);
      continue;
    }
    const tag = String(item).trim();
    const slug = tagSlug(tag);
    if (!tag) dropped.push('an empty tag');
    else if (!slug) dropped.push(`"${tag}" (no letter or digit for its address)`);
    else if (seen.has(slug)) dropped.push(`"${tag}" (the same tag as one before it)`);
    else {
      seen.add(slug);
      tags.push(tag);
    }
  }
  return { tags, dropped };
}

/** What the build should say about a post's tags: anything `readTags` dropped. */
export function tagWarnings(slug: string, written: unknown): string[] {
  const { dropped } = readTags(written);
  if (dropped.length === 0) return [];
  return [
    `${slug}: left out of \`tags\`: ${dropped.join(', ')}. ` +
      'Write them as a list of words, `tags: [guide, writing]`.',
  ];
}

/**
 * What the build should say about a post's `share` setting. Like `unlisted`,
 * only `true` and `false` mean anything: `share: no` is the string "no" in
 * YAML, which leaves the links where they are, and the author should hear so.
 */
export function shareWarnings(slug: string, written: unknown): string[] {
  return switchWarnings(slug, 'share', written, 'the share links stay');
}

/** The same for `cite`, which takes the "Cite this post" block away. */
export function citeWarnings(slug: string, written: unknown): string[] {
  return switchWarnings(slug, 'cite', written, 'the citation block stays');
}

/** The same for `butterfly`, which keeps the butterfly from the end of the text. */
export function butterflyWarnings(slug: string, written: unknown): string[] {
  return switchWarnings(slug, 'butterfly', written, 'the butterfly still lands');
}

/**
 * What the build should say about a post's `font`: only a name it does not
 * have, since the post is then left in the body face.
 */
export function fontWarnings(slug: string, written: unknown): string[] {
  if (written === undefined || written === null || sectionFont(written)) return [];
  return [
    `${slug}: \`font: ${JSON.stringify(written)}\` is not a font this site has, so the post ` +
      `stays in the body face. The names are: ${FONT_NAMES.join(', ')}.`,
  ];
}

/** A section that is on unless a post writes `false`, told it was given something else. */
function switchWarnings(slug: string, field: string, written: unknown, outcome: string): string[] {
  if (written === undefined || written === null || typeof written === 'boolean') return [];
  return [
    `${slug}: \`${field}: ${JSON.stringify(written)}\` is not true or false, so ${outcome}. ` +
      `Write \`${field}: false\` to leave it off this post.`,
  ];
}

/**
 * The posts for the blog index's Featured section: those marked featured that
 * ask for the section too, in the order the list has them, newest first, as
 * many as `limit` (0 or less for none). The list itself keeps every post in
 * date order; pinning adds a section above it and moves nothing.
 */
export function pickFeatured<T extends { featured: boolean; featuredSection: boolean }>(
  list: T[],
  limit: number,
): T[] {
  return list
    .filter((post) => post.featured && post.featuredSection)
    .slice(0, Math.max(0, Math.floor(limit)));
}

/**
 * What the build should say about a post's `featuredSection`: only `true`
 * means anything, and only beside `featured: true`, since the section lists
 * featured posts and a post not marked featured is not one.
 */
export function featuredSectionWarnings(
  slug: string,
  featured: unknown,
  written: unknown,
): string[] {
  if (written === undefined || written === null || written === false) return [];
  if (written !== true) {
    return [
      `${slug}: \`featuredSection: ${JSON.stringify(written)}\` is not true or false, so the ` +
        'post is not in the Featured section. Write `featuredSection: true` to put it there.',
    ];
  }
  if (featured !== true) {
    return [
      `${slug}: \`featuredSection: true\` without \`featured: true\` does nothing. ` +
        'Add `featured: true` to put the post in the Featured section.',
    ];
  }
  return [];
}

export interface SeriesMember {
  series?: string;
  part?: number;
  date: string;
}

/**
 * The posts of one series, in reading order: by `part` where an author has
 * numbered them, by date otherwise. A numbered post always comes before an
 * unnumbered one, so half-numbered series still read sensibly rather than
 * interleaving.
 */
export function seriesParts<T extends SeriesMember>(list: readonly T[], name: string): T[] {
  return list
    .filter((post) => post.series === name)
    .sort((a, b) => {
      if (a.part !== undefined && b.part !== undefined) return a.part - b.part;
      if (a.part !== undefined) return -1;
      if (b.part !== undefined) return 1;
      return a.date.localeCompare(b.date);
    });
}

export interface Relatable {
  slug: string;
  date: string;
  tags: string[];
  category?: string;
}

/**
 * Posts closest to this one: the same category counts for as much as three
 * shared tags, since it is the coarser and more deliberate signal, and ties go
 * to the newer post. A post with neither a shared tag nor the same category is
 * not related, only adjacent. A `categoryWeight` of zero ranks on tags alone,
 * which is what the site does with the categories feature switched off.
 */
export function rankRelated<T extends Relatable>(
  list: readonly T[],
  current: T,
  limit: number,
  slugify: (tag: string) => string,
  categoryWeight = 3,
): T[] {
  const wanted = new Set(current.tags.map(slugify));

  return list
    .filter((candidate) => candidate.slug !== current.slug)
    .map((candidate) => ({
      post: candidate,
      score:
        candidate.tags.filter((tag) => wanted.has(slugify(tag))).length +
        (current.category && candidate.category === current.category ? categoryWeight : 0),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.post.date.localeCompare(a.post.date))
    .slice(0, limit)
    .map((entry) => entry.post);
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Collects the `h2`/`h3` headings a post page turns into its contents list. */
export function tableOfContents(headings: Heading[], minimum = 3): Heading[] {
  return headings.length >= minimum ? headings : [];
}
