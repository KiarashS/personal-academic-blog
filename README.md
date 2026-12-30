# An academic blog

A small React site for publishing academic writing: Markdown posts with math,
diagrams, code and citations, plus the machinery a blog needs — pagination,
search, tags, author pages, comments, a feed.

Everything is rendered when the site is built. Markdown becomes HTML in Node,
equations become KaTeX markup, diagrams become SVG, and every route is written
out as a real HTML file. Readers get pages that work before any JavaScript
runs; the client bundle then takes over for instant navigation.

## Running it

```bash
npm install
npx playwright install chromium   # once, for rendering diagrams and cards

# Without that download the build uses the newest Chromium already in
# Playwright's browser folder (PLAYWRIGHT_BROWSERS_PATH), as sandboxes and CI
# images with a browser baked in have. To name one yourself:
#   export CHROMIUM_EXECUTABLE=/path/to/chrome

npm run dev        # http://localhost:5173, drafts and future posts included
npm test           # unit tests for the content pipeline
npm run lint       # eslint, stylelint and prettier
npm run lint:fix   # the same, applying what can be fixed
npm run build      # diagrams, type-check, bundle, cards, avatar, prerender → dist/
npm run preview    # serve the build locally
npm run links      # every internal link in dist resolves (--external checks the rest)
npm run audit:a11y # axe-core over one page of each kind, phone and desktop
npm run diagrams   # re-render diagrams and charts only
npm run cards      # re-render social images only
```

`npm run build` runs six stages: `diagrams` (Mermaid diagrams and Vega-Lite
charts to SVG), `vite build` (client bundle, during which TikZ and Typst
pictures and algorithms are set), `vite build --ssr` (server bundle), `render-cards`
(social images), `render-avatar` (the front page's portrait at 416px), and
`prerender` (one HTML file per route, plus feeds, sitemap and robots.txt).

## Writing a post

Add a Markdown file to `src/content/posts/`. The filename becomes the URL, with
a leading date stripped: `2026-01-05-writing-a-post.md` is served at
`/blog/writing-a-post`. The date prefix is optional when the frontmatter has a
`date`.

```markdown
---
title: Writing a post
date: 2026-01-05 # YYYY-MM-DD; may come from the filename prefix instead
updated: 2026-01-12 # optional
authors: [you] # ids from src/content/authors.ts
category: Tutorials # one of siteConfig.categories; optional
tags: [guide, writing]
summary: One or two sentences for the index and search results.
draft: false # drafts appear in dev, never in a build
featured: false # true: marked "Featured" in the lists (Pagination)
featuredSection: false # true, with featured: also in the Featured section (Pagination)
license: CC BY 4.0 # optional: text and figures, if not the site's (Licence)
unlisted: false # true: published at its address, left out of every list
share: true # false: no Share section (share links, copy link, print)
cite: true # false: no "Cite this post" block
butterfly: true # false: no butterfly at the end of the text (The butterfly at the end of a post)
comments: true # false: no thread; readonly: the thread, no box (Comments on a post)
font: garamond # optional: the whole post in another face, below
series: Running this blog # optional; groups multi-part posts
part: 1 # optional; position within the series
revisions: # optional history; see below
  - date: 2026-01-12
    note: What changed, in a line.
slug: custom-url # optional override
doi: 10.5281/zenodo.123 # optional, linked from the post header
banner: /figures/rig.jpg # optional opening picture or video (Banners and video)
publication: # optional: the paper or project behind the post (The work behind a post)
  kind: paper # or project
  title: A title for the paper
  status: Preprint
  venue: Journal of Statistical Software
  year: 2026
  doi: 10.5281/zenodo.123
  url: https://arxiv.org/abs/2601.01234
  pdf: /posts/my-post/paper.pdf
  code: https://github.com/you/replication
  data: https://doi.org/10.5281/zenodo.124
numbered: false # true: sections numbered 1, 1.1, 1.1.1 (Numbered sections)
numberWithin: post # or section: equations and figures as (2.1), Figure 2.1 (Numbered sections)
smartQuotes: false # true: curly quotes and dashes in this post (Quotes and dashes)
macros: # optional KaTeX shorthands for this post's maths (Macros)
  \loss: \mathcal{L}
  \KL: 'D_{\mathrm{KL}}\left(#1 \,\Vert\, #2\right)'
---

Body text.
```

That is every field a post's frontmatter can hold. A post needs a date, here
or in its filename; everything else is optional, though a post with no `title`
is titled by its filename. The name in brackets after a comment is the section
that says more. `banner` also has a longer form, with `alt`, `title`, `poster`,
`autoplay` and `ratio`, under Banners and video. A test holds this list to the
`PostFrontmatter` type in `src/lib/types.ts`, so a field added there and not
here fails the build's checks.

`tags` can be empty or left out, and the post simply has none: no Tags section
at its foot and no tag row on its card. A single tag needs no brackets,
`tags: guide`, and `tags: guide, writing` is two. An empty item, a `null`, a
tag with no letter or digit for its address (a-z, 0-9) and a second spelling of
one already listed (`ML` after `ml`) are dropped, and the build says which.

Leave `summary` out and the opening prose is used instead. Drafts and posts
dated in the future are visible with `npm run dev` and excluded from builds, so
you can queue posts ahead of time. A build strips their text, title and summary
from the bundle rather than only hiding them from the index; the filename
remains as a key in the module map.

Every published post needs a date, from its frontmatter or from its filename,
and the build stops on one it cannot read, naming the file:

```text
src/content/posts/undated.md has no date. Add `date: 2026-10-15` to its
frontmatter, or start the filename with the date: src/content/posts/2026-10-15-undated.md
```

A date is a day written `YYYY-MM-DD` that exists, so `2026-02-30`, `2026-3-2`
and `20260302` (which YAML reads as a number) are refused too, in `date`,
`updated` and a revision alike. The build never guesses one: a file's
modification time is the moment of the checkout on every CI build. A draft is
not checked until it is published.

A post that changes after publication can carry a `revisions` list, rendered at
the foot of the post newest first: the question a returning reader has is what
changed since they were last here, and the header's "updated" date links
straight to the block, so the entry that date names is the one at the top. The
note carries the information — a bare date says only that something changed —
so an entry without a date is dropped and one without a note shows the date
alone.
Leave `updated` out and it falls back to the newest revision, which is the date
the header, the Atom feed and the sitemap already use; set it and that wins.
There is still one `updated` in the data, so nothing downstream changes.

A post can also name one `category`, the coarse shelf above its tags. The set
is fixed in `src/site.config.ts` rather than taken from whatever posts happen
to say, so it stays small, the navigation has an order to follow, and a
misspelled name is caught by the build:

```ts
categories: [
  { slug: 'machine-learning', label: 'Machine Learning', description: 'Methods, …' },
  …
]
```

Write either the label or the slug — `Machine Learning` and `machine-learning`
are the same shelf. Each category gets `/categories/<slug>`, paginated, with its
own Atom feed, and they are listed at `/categories` with their descriptions and
counts; an empty one is left out. A category the config does not define is a
build warning, since the post would otherwise file itself nowhere. Categories
are a feature flag: set `categories: false` (or leave the list empty) and the
nav entry, the routes, the per-shelf feeds and the chips on every post all
disappear together, so a post that still names one is not left pointing at a
page that no longer exists.

Posts meant to be read in order share a `series` name. The parts are listed at
the top of each one with the current part marked, and previous/next links sit
above the newer/older pair at the foot — those mean different things, the
archive's order against the author's. Without `part` the parts fall into date
order; number some and not others and the numbered ones come first, so a
half-numbered series still reads sensibly. The `series` string is the whole of
the grouping — nothing is inferred from tags, titles or filenames, and the
match is exact — and a series with fewer than two published parts renders
nothing, so part 1 says nothing about a series until part 2 exists.

`featured: true` marks a post's card "Featured" in the lists, and
`featuredSection: true` beside it also shows the post in the Featured section
at the top of the blog index's first page; see Pagination. `featuredSection`
without `featured` does nothing, and the build says so. Nothing is
reordered: the list, the feed, the archive, the tag pages and the newer/older
links all keep date order, so a featured post is shown off without following
the reader around.

`unlisted: true` keeps a post's page and takes it out of everything that lists
posts: the blog index and its pages, the archive, tag, category and author
pages, search, related posts, the newer/older links, series navigation, the
feeds and the sitemap. Its page carries `<meta name="robots" content="noindex">`,
so search engines leave it out of theirs. It is for a post meant to be reached
by its link and nothing else — a page to send reviewers, or a companion to a
talk. It is not private: anyone with the address can read it, and a link to it
from another post works as any link does.

Every list is built from `posts` in `src/lib/posts.ts`, which leaves unlisted
posts out; `allPosts` holds every published post and is only for answering at
an address. A list added later hides unlisted posts without having to know they
exist. On an unlisted post, a tag or category chip is shown only if that tag or
category has a page, since those pages are built from listed posts. The prose of
an unlisted post is also kept out of the search index, not just the results.
The value has to be `true`: `unlisted: yes` is a string in YAML and leaves the
post listed, and the build says so, as it does for a post both `featured` and
`unlisted` (it stays unlisted).

### Share links

Every post ends with a Share section: links to LinkedIn, X, Bluesky and email,
built at render time so no share widget or script loads, then Copy link and
Print. `share: false` in a post's frontmatter leaves the whole section off that
post. It is on by default and only `false` turns it off: `share: no` is a
string in YAML, so the links stay and the build warns.

`cite: false` works the same way for the "Cite this post" block under it, the
post's citation as BibTeX, APA, IEEE and plain text: on by default, off only
for a written `false`, and the build warns about anything else.

### The butterfly at the end of a post

When a reader gets to the end of a post's text, the front page's butterfly
flies in from the right and settles just after the last word, at 30px. She
comes once a visit to the post, and stays; scrolling back does not call her
again. References and footnotes come after the end of the text, not before it.
Where the text ends in something with no last word, such as a code block, a
figure or a table, or its last line has no room left, she lands on the right
of the rule under the post instead. For a reader who asks for less motion she
is there already, and she is left out of print.

`butterfly: false` in a post's frontmatter keeps her away from that post, and
`postButterfly: false` in `src/site.config.ts` from all of them.

### Pagination

The index, and each tag and category page, shows `postsPerPage` posts a page.
Newer is at the left edge of the column and Older at the right, with the page
numbers between them; the arrows sit at the edges so that paging through with
one of them keeps it under the pointer. At either end the arrow with nowhere to
go is not drawn but keeps its column. The numbers are always the first, last and
current page and one either side, in seven slots once there are more pages than
that — an ellipsis never stands in for a single page, and the row keeps its
width from page to page. Below 30rem the numbers give way to "Page 4 of 11".
Past page one the page's lede says which page it is, the title reads
"Blog, page 4", and `/blog/page/1` redirects to `/blog`.

Above the list on the index's first page is a Featured section: the posts
marked `featured: true` and `featuredSection: true`, newest first, as many as
`featuredPosts` says. A post with `featured: true` alone has the mark on its
card and is not in the section.

```ts
postsPerPage: 4,
showFeatured: true, // false: no Featured section and no "Featured" marks
featuredPosts: 3, // 0 for no Featured section, the marks kept
```

They are one tinted panel with a row per post, its title alone (pointing at a
row, or focusing it, opens a popover beside it with the date, the reading time
and the post's summary), so two or three cost a few lines and the list
under them, which takes a "Latest" heading, starts on the first screen, on a
phone as well. They are shown in addition to the `postsPerPage` of the list,
not in place of some of them, and they keep their places in the list as well,
marked "Featured" there. So the first page always holds your newest posts,
however many are featured, every page of the list is the record in date order
with nothing missing from it, and a featured post that is also one of the newest
is on the first page twice, once in each part. Give more posts
`featuredSection` than `featuredPosts` allows and the newest of them are shown; `0` shows no section, and a
featured post is then a list card with its mark. `showFeatured: false` turns
both off, the section and the marks, and leaves `featured: true` in the posts
for when you turn it back on. `j` and `k` step through the
Featured cards and then the list.

The sample posts under `src/content/posts/` document each feature and render
one of everything. Replace them with your own — and replace
`src/content/authors.ts`, which ships with placeholder names and affiliations.

### Math

`$inline$` and `$$display$$`, rendered by KaTeX during the build. No KaTeX
JavaScript reaches the browser, only its stylesheet and fonts. Environments
like `aligned` and `cases` work. Errors render in red rather than blanking the
page.

Maths in a heading, `## The loss $\mathcal{L}(w)$`, is rendered in the contents
list, the rail and the contents sheet as it is in the heading, and so is a
reference to the section. The heading's address is made from the letters the
maths draws, `#the-loss-lw`, rather than from its TeX.

Every display equation is numbered, in order down the post, so a reader can
point at "(3)" in a comment the way they would in a paper. Give one a label to
refer to it yourself:

```latex
$$
p(\theta \mid y) = \frac{p(y \mid \theta)\, p(\theta)}{p(y)}
\label{bayes}
$$
```

`\eqref{bayes}` in the prose then becomes a link showing that equation's
number. Numbers are assigned in document order during the build, so inserting an
equation renumbers what follows and every reference with it. A reference whose
label does not exist renders as `(?)` and warns; two equations sharing a label
warn as well, and references point at the first. A `\eqref` inside code or
inline math is left alone. An unlabelled equation can still be linked to, at
`#equation-3` for the third.

`\notag` (or `\nonumber`) anywhere in an equation leaves it out of the count,
for a display that is an illustration rather than a step. A `\tag{A}` you write
yourself is shown as written, does not take a number, and is what `\eqref`
shows for that equation. An `aligned` block is one equation and takes one
number, after the environment, which is where KaTeX needs the `\tag`.

Related equations can share a number, as amsmath's `subequations` has them:

```latex
$$
\label{moments}
\begin{subequations}
\mu &= \frac{1}{n} \sum_i x_i \label{mean} \\
\sigma^2 &= \frac{1}{n} \sum_i (x_i - \mu)^2 \label{var}
\end{subequations}
$$
```

The rows are numbered (2a), (2b), each on its own line, aligned at `&` when
the rows have one and centred when they do not. `\eqref{mean}` reads "(2a)", a
label outside the environment names the whole, so `\eqref{moments}` reads
"(2)", and an empty link to `#eq-mean` or `#eq-moments` writes the same. A row
is split only at a `\\` of its own, not at one inside a matrix.

To number only labelled equations, set `math.numbering` to `'labelled'` in
`src/site.config.ts`.

Chemistry is KaTeX's mhchem extension, loaded for every post: `\ce{...}` for
formulas and equations and `\pu{...}` for quantities with units, both inside
math.

```markdown
$\ce{C6H12O6 + 6 O2 -> 6 CO2 + 6 H2O}$, with $\Delta H = \pu{-2870 kJ/mol}$
```

Charges, states, isotopes, equilibrium arrows and bonds are all written as in
LaTeX's mhchem package. A reaction can be a display equation, and then it is
numbered and can be labelled like any other.

#### Macros

`math.macros` in `src/site.config.ts` defines shorthands every post can use;
it comes with `\R`, `\N`, `\Z`, `\Q` (the number sets in blackboard bold),
`\E`, `\Var`, `\Cov`, `\argmin` and `\argmax`. A post adds its own, or
gives one of those a different meaning, in its frontmatter:

```yaml
macros:
  \loss: \mathcal{L}
  \KL: 'D_{\mathrm{KL}}\left(#1 \,\Vert\, #2\right)'
```

`#1` and `#2` are a macro's arguments, so `$\KL{p}{q}$` is the divergence of
`p` from `q`. Quote a definition that has a space before a `#` in it: in
YAML that space and `#` start a comment, and the rest of the line is dropped.
A name can be written with or without its backslash. A malformed one is
reported by the build and left out. Notebook cells get the site's macros but
not a post's.

KaTeX may break inline math after any relation, as TeX does, so a long formula
can wrap at its `=`. `\mid` is a relation too, but a line that ends "P(A |"
and starts "B)" splits one probability in two, so the site defines `\mid` as
the same bar with no break after it. Either macro list can redefine it.

A post heavy with symbols can list its notation as a Markdown table, a symbol
and a meaning per row, with math in the cells; the math post has one. A `|`
inside math would end the cell, so write `\mid` for a bar. Math in a table cell
does not wrap.

### Inline formatting and collapsible sections

`**bold**`, `*italic*`, `***both***` and `~~struck out~~` work as on GitHub, and
struck-out text is set in the muted colour. A single pair of tildes strikes too,
so write `\~5` for a literal tilde. Where Markdown has no syntax, HTML goes in
as it is: `<mark>` highlights in the search results' colour, `<kbd>Ctrl</kbd>`
draws a key, and `<sub>`, `<sup>`, `<abbr title="…">` and `<br>` do what they do
anywhere.

A colour written as inline code, `` `#c0573e` ``, `` `rgb(46 125 50)` `` or
`` `hsl(210, 60%, 45%)` ``, gets a swatch of itself before the value
(`plugins/color-swatches.ts`). HEX in all four lengths, and `rgb()`/`hsl()` with
commas or with spaces and a slash before the alpha, are read; a translucent
colour is drawn over a checkerboard. Only a code span holding the colour and
nothing else counts, so `` `color: #c0573e` `` and a colour in a code block are
left alone, and a value out of range, `rgb(300, 0, 0)`, gets no swatch.

#### Definition lists

A term on its own line and its definition on the next, after a colon and a
space, make a definition list (`plugins/definition-lists.ts`), as in Pandoc:

```markdown
Prior
: What is believed _before_ the data.

Posterior
: What is believed after it.
: Or, the prior updated by the likelihood.
```

A term may have more than one definition, and two terms in a row share the
one after them; both take inline Markdown. Entries in a run, with or without
a blank line between them, make one list. The term is set in bold; from 40rem
up the terms run down a 10rem column with each definition beside its term,
and on a phone the definition goes under it. Only a paragraph made entirely of
terms and definitions, starting with a term and ending with a definition,
becomes a list, so a sentence that happens to start a line with a colon stays
a sentence. `<dl>`, `<dt>` and `<dd>` written as HTML are set the same way.

#### Abbreviations

Define an abbreviation once, on a line of its own anywhere in the post, and
every use of it is marked (`plugins/abbreviations.ts`):

```markdown
*[MCMC]: Markov chain Monte Carlo
*[ELBO]: evidence lower bound
```

The definition lines are not shown. Each MCMC in the text, and MCMCs, becomes
`<abbr title="Markov chain Monte Carlo">MCMC</abbr>`, with a dotted underline.
Pointing at it opens a tooltip in the style of the site's popovers, MCMC over
"Markov chain Monte Carlo" (`src/lib/tooltips.ts`, which takes the `title` off
as the pointer arrives so the browser's own tooltip does not open as well),
and a tap does the same. Not every reader taps, so the first use in the text
is also spelled out where it stands, "Markov chain Monte Carlo (MCMC)", as a
paper does; if you have written it out yourself just before, it is not written
twice. A use in a heading is marked but is not the first use, since a heading
is also read on its own, in the contents. Code, maths and raw HTML are left
alone, and so is a word that only contains the letters: MCMC-based is marked,
NMCMC is not. The match is case-sensitive. An abbreviation defined but never
used is reported when the site builds.

A collapsible section is `<details>` with a `<summary>`. Leave a blank line after
the summary and another before `</details>`, and Markdown works inside. It is
drawn as a box, and a section inside another as a box inside the first, so the
nesting shows; `<details open>` starts it open.

### Quotes and dashes

Off on this site: prose keeps its quotes and hyphens as typed. Turned on, with
`typography.smartQuotes: true` in `src/site.config.ts` or `smartQuotes: true`
in one post's frontmatter, prose is set with a printer's quotes and dashes
from what a keyboard types,
the way TeX reads them: `"` and `'` become “ ” and ‘ ’, an apostrophe ’, `--`
an en dash for ranges, `---` an em dash, and `...` an ellipsis. Which way a
quote turns follows what is before it, so `"*so*"` and `'90s` come out right.
Code, maths, keyboard keys, diagrams and attributes keep every character as
typed, since a straight quote there is syntax: `` `print('x')` `` stays
pasteable. Titles and summaries are set the same way, wherever they appear.
Heading addresses are made from the text as typed, so turning it on or off
moves none of them.

With it on, a flag written in prose rather than in a code span, `--verbose`,
would turn into an en dash; put it in backticks. `smartQuotes: false` in a
post's frontmatter keeps one post straight while the rest of the site is not.

### Numbered sections

`numbered: true` in a post's frontmatter numbers its sections the way a paper
does: `##` headings 1, 2, 3, `###` under them 2.1, 2.2, and `####` 2.1.1. The
numbers are in the headings and in the contents list, and an empty link to a
heading, `[](#method)`, reads "Section 3" rather than the heading's words.
A heading's address stays what its words make it, so numbering a post, or
inserting a section, does not break a link someone saved. A `###` before any
`##` is numbered 0.1, which is what LaTeX prints and a sign the outline has a
hole in it.

Equations, figures, tables, listings, notebooks, algorithms and theorems are
counted straight through the post: (1), (2), (3), Figure 1, Figure 2. On a post
with `numbered: true`, `numberWithin: section` counts them afresh in each `##`
section and gives them its number, as LaTeX's `\numberwithin` does: the second
equation in section 3 is (3.2), its first figure Figure 3.1, its first theorem
Theorem 3.1. Each kind keeps its own count, as before. References, hover
previews and captions follow, and anything before the first section is counted
plainly. A reader sees from the number which section to look in, and adding an
equation renumbers only the rest of its section. It is for long posts; a short
one reads more easily counted straight through, which is what `post`, the
default, does. Without `numbered: true` there are no section numbers for it to
use, and the build says so and counts straight through.

### Footnotes

GitHub-flavoured footnotes: `Text.[^1]` with `[^1]: The note.` anywhere in the
file. They collect into a section at the foot of the post with a rule above it
and a back-link on each note. remark-gfm heads that section with a
screen-reader-only "Footnotes" landmark, which stays out of the contents list
and takes no heading anchor, so a post with two sections and a footnote does not
get a contents list claiming three.

On a screen at least 80rem wide, which has room beside the column, a note made
of plain paragraphs is also set in the margin as a sidenote, level with the
line that cites it, and its entry at the foot is hidden. Nothing in the
Markdown changes. A note holding a list, a fence, a table or a display
equation stays at the foot on every screen, since a 13rem margin is no place
for one. So does a note cited from inside a table, a caption, a blockquote, an
alert or a collapsible section, whose edges do not line up with the column's. Clicking the
number beside a sidenote focuses it and flashes it instead of jumping to the
foot of the page. The notes at the foot keep their numbers when some are
moved to the margin, so note 3 is still "3." when 1 and 2 are not shown there.

Each note is in the page twice, beside the text and at the foot, and CSS shows
one. A screen reader meets the one that is shown. The margin is on the right,
so on a post with sidenotes the "back to top" control moves to the left side. On paper the margin is gone and the notes print at
the foot.

### Quotations and epigraphs

A blockquote is a quotation. End it with a paragraph that starts with a dash
and that paragraph is its source (`plugins/quotes.ts`):

```markdown
> The purpose of computing is insight, not numbers.
>
> — Richard Hamming, _Numerical Methods for Scientists and Engineers_
```

The quotation and its source become a `<figure>` with the source in its
`<figcaption>`, outside the `<blockquote>`, since the source is not part of
what was said; a title in italics is marked as one, `<cite>`. The source is
set small under the quotation, with a dash the page draws; write an em dash,
`--` or `---`. A blockquote without such a line stays as it is.

A sourced quotation that opens the post, before any other text, is an
epigraph: no rule beside it, italic, in a narrower measure set against the
right, with its source under it, as a book sets one under a chapter title.

### Alerts

GitHub's alert syntax, all five of them:

```markdown
> [!NOTE]
> **Key Takeaway:** Self-supervised learning can reduce the need for labeled
> IMU data.
```

`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` and `[!CAUTION]`, matched
case-insensitively as GitHub's own parser does. The marker can sit on the first
line of the body, as above, or alone with a blank quoted line under it; both are
legal and both render the same. An alert holds whatever a blockquote holds —
several paragraphs, a list, a fence, a citation — and a blockquote with no
marker stays a blockquote, because a quotation is still a quotation.

A `-` after the marker makes a note that folds, closed until it is opened,
and a `+` one that starts open: Obsidian's syntax, which anywhere else is
still a quotation with its marker on top. The rest of the marker's line is
its title, shown in place of the type's name:

```markdown
> [!NOTE]- Details of the derivation
> The working, which most readers can skip.
```

It is drawn as the alert it is, with a chevron after the label that turns
when it opens, and it prints open.

The reason to borrow the syntax rather than invent one is that it degrades.
Anywhere that has never heard of it — a plain Markdown viewer, a diff, an editor
preview — the same source is still a blockquote with a legible label on its
first line. That is also why `plugins/alerts.ts` works on the tree rather than
the text: by the time the blockquote exists, the fallback has already been
proven.

Each type has a hue, defined once in `global.css` as a light and a dark value
beside the rest of the palette. The tint behind an alert is mixed from that hue
against the page's own background rather than being a sixth and seventh value
per type, so it follows the theme and never arrives as a colour the rest of the
page has not got. The label and icon carry the hue and the body is set in
`--text`, so only the label has a contrast bar to clear: the tightest is Tip, at
5.3:1 in light and 7.9:1 in dark. On paper the tints are dropped by the printer,
so the rule down the left side widens and does the whole job.

An alert is set at 0.95rem, a step down from the 17px of running prose, which is
what every other inset block here does — captions, tables, listings, the
contents list and footnotes are all smaller than the text around them. It stops
above all of them rather than joining them, because an alert is emphasis and not
an aside. Its padding is in `em`, so the box follows the type down instead of
keeping prose-sized margins around smaller text.

The icons are drawn in `alerts.ts` in the same hand as the permalink icon —
24 units, stroked in `currentColor`, nothing filled — rather than imported, so
an alert does not arrive looking like it came from somebody else's site.

### Theorems and proofs

The alert syntax, with a theorem's kind in place of the alert's:

```markdown
> [!THEOREM] Bayes' rule {#thm-bayes}
> For events $A$ and $B$ with $P(B) > 0$,
> $P(A \mid B) = P(B \mid A)\,P(A) / P(B)$.

> [!PROOF]
> By the definition of conditional probability.
```

The kinds are `THEOREM`, `LEMMA`, `PROPOSITION`, `COROLLARY`, `CONJECTURE`,
`DEFINITION`, `EXAMPLE`, `REMARK` and `PROOF`, in any case. The rest of the
marker's line is the title, shown in brackets after the number, and a
`{#name}` at its end names the block for links; without one it is `#thm-3`.
The body holds whatever a blockquote holds.

They are set as amsthm sets them, with a run-in heading, "Theorem 2 (Bayes'
rule).", and the statement after it on the same line. A theorem, lemma,
proposition, corollary or conjecture is a claim and is set in italic; a
definition, example or remark is upright, and a remark's label is italic as
well. All but the proof are numbered in one sequence, so there is one thing
called 2 in a post rather than a Theorem 2 and a Lemma 2. A rule down the left
marks where a statement ends. A proof has no number and no rule, starts with
an italic "Proof." (or its title, "Proof of Theorem 2." if the marker line says
`of [](#thm-bayes)`), and ends with a tombstone at the right of its last line.

An exercise is numbered with the rest. Its solution is closed until the
reader opens it, so a post can set a problem without the answer on the same
screen:

```markdown
> [!EXERCISE] {#ex-gradient}
> Show that the gradient of the loss is $X^\top (p - y) / n$.

> [!SOLUTION] to [](#ex-gradient)
> By the chain rule, …
```

The solution is a collapsible section headed "Solution to Exercise 3.", in
the style of a proof's heading, with no number of its own.

Each numbered block has a permalink, as a caption does, shown in the margin to
its left on hover.

### Emoji

GitHub's shortcodes: `:rocket:` for 🚀, `:+1:` for 👍, `:tada:` for 🎉. The
names are [gemoji](https://github.com/wooorm/gemoji)'s, which is the list GitHub
itself publishes — 1,913 of them, aliases included — and it is a devDependency,
so the 36KB table is read by the build and never shipped to a reader. What lands
in the HTML is the character.

Nobody remembers 1,913 names, so there is a lookup:

```bash
npm run emoji chart       # every name, tag and description matching "chart"
npm run emoji 🔬          # the other way: the shortcode for a character
npm run emoji             # what there is, by category
```

It searches tags as well as names, which is what finds the ones GitHub calls
something unexpected — `npm run emoji science` reaches `:microscope:`, and
`:pencil2:` is the pencil while `:pencil:` is a note. An exact name sorts first,
then names beginning with the term, then the rest. `scripts/emoji.mjs` reads the
same table `plugins/emoji.ts` reads when it compiles a post, so what it prints
and what the build renders cannot drift apart.

`plugins/emoji.ts` runs on the parsed tree rather than over the file, which is
what leaves a shortcode inside `code`, a fence, a math span or a link target
exactly as written: each of those is its own node type in markdown, so a post
explaining the syntax can print it without the build eating the example. It also
runs over the frontmatter's `title` and `summary`, which never reach the
pipeline and are the strings that end up in the tab, the card, the feed and the
`headline` in the structured data.

A pair of colons around a name nothing recognises is left alone, so `12:30:45`,
a `Note:` at the start of a line and a Windows path all survive. The very short
names are real ones, so `:x:` is ❌ — that is GitHub's behaviour, and a minimum
length invented here would surprise the first person to write `:ok:`.

News entries take shortcodes too, by a different route. `src/content/news.ts` is
TypeScript that the browser receives and React re-renders on hydration, so
whatever resolves a code has to exist on both sides of that line — and shipping
gemoji whole would be 36KB of names to draw four characters, on a site that
moved its search index out of the main bundle to save less.

So `plugins/emoji-content.ts` reads the content at build time, keeps the codes
it finds, and serves them as `virtual:emoji-map`. Four emoji in the file means
four entries in the bundle, about sixty bytes. The scan is deliberately loose —
any `:name:` in the file, filtered by whether gemoji knows it — because the
alternative is parsing TypeScript to decide which string is prose, and getting
that wrong would drop an emoji from the page without saying so. A name written
in a comment costs one entry.

`src/lib/news.ts` applies it once, where the entries are read, so a line says
the same thing to the front page, to `/news`, to a screen reader and to the
warning the build prints about it.

`slides.ts` is not scanned and takes the character directly.

### The site notice

One message set apart from the page — a call for students, a move, a deadline —
in the same box a `> [!IMPORTANT]` makes inside a post. It ships carrying an example that
says so in its own words; replace the text with yours, or empty it to turn the
notice off:

```ts
notice: {
  text:
    ':mortar_board: I am recruiting PhD students for 2027. [How to apply](/about), ' +
    '[email me](mailto:you@example.edu), or see the [call](https://example.org/phd).',
  kind: 'important',
  on: ['home', 'blog', 'post'],
  until: '2027-03-01',
},
```

The sentence takes the same markup a news entry does. `[words](target)` links
those words as often as the sentence needs, and the target decides what kind of
link it is without your saying: a page of the site navigates client-side, a file
under `public/` gets the deployment's base path, and a URL somewhere else opens
in its own tab with `noopener`. A `mailto:` or a `tel:` stays in this tab: the
browser hands it to another application, nothing navigates, and a new tab would
be opened only to sit there empty. Emoji shortcodes are read,
so `:mortar_board:` is 🎓 — `npm run emoji <term>` searches the names.

`place` says which end of each surface it stands at, per surface, because the
right answer differs by page:

```ts
place: { home: 'top', blog: 'bottom', post: 'bottom' },
```

`bottom` on the front page reads well on a desktop — it closes the page instead
of interrupting the greeting — but that page is built to fill the window, so
anything after the banner starts below the fold on a phone. Measured at 380×820,
a bottom notice there begins 40px past it. For something that has to be read,
`home: 'top'` is the safe answer; `blog` and `post` have no centred banner and
are fine either way. Both slots are in the layout and only one ever holds the
notice, so it is never in the document twice.

`kind` is one of the five alert types and decides the colour and the icon.
`important` is the one whose mark is a speech bubble, which the alerts plugin
describes as the author talking directly to the reader; that is what a call for
students is. `on` names the surfaces: `home`, `blog` (the index and its numbered
pages) and `post`. It asks the path which surface it is rather than matching
routes, so nothing breaks when the home feature is off and the blog moves to `/`.

`until` is the field worth setting. A call that closed in March is the kind of
decay nobody catches on their own site, because they are not the one arriving at
it — so the page drops the notice on that date and the build prints why, at the
moment its owner is looking. The same bargain `home.newsFreshMonths` makes for
the news block. The build also says so if `on` names no surface, or if a target
in the text is one the page cannot link.

No dismiss button. Dismissed state lives in `localStorage`, which the
prerendered HTML does not know about, so it buys either a flash of a banner that
then vanishes or a hydration mismatch — and a notice most visitors see once is a
poor way to reach anyone across several visits.

It renders as an `aside`, not `role="alert"`. That role is for something that
appears while a reader is already on the page and interrupts them to say so;
this is part of the page from the first paint and should be read in its turn.

### Citations

Write `[@key]` and it resolves against `src/content/references.bib` at build
time, appending a reference list to the post. Each post also carries a "cite
this post" block built from the frontmatter, in four forms — BibTeX, APA, IEEE
and a plain sentence — each with its own copy button, so whoever quotes you
gets your name and the URL right. Names are reshaped per style (APA takes the
surname first and given names as initials, IEEE the initials first), a DOI goes
into all four, and the date cited is the date of the version being read, so a
revised post is cited by its revision.

The style citations and the reference list are set in is `citations.style` in
`src/site.config.ts`:

```ts
citations: {
  style: 'apa', // 'harvard1', 'chicago', 'mla'; 'ieee' or 'vancouver' for [1]; or a .csl file
},
```

`apa`, the default, and `harvard1`, `chicago` and `mla` cite by author and year,
"(Knuth, 1984)", and list the references alphabetically. `ieee` and `vancouver`
cite by number, "[1]", and list them in the order they are first cited, which is
what most computer science and engineering venues ask for; the number stands to
the left of each entry in the list, and each number in a citation of several
works links to its own entry. Any other style the Citation Style Language has,
from https://github.com/citation-style-language/styles, works as a path to its
`.csl` file from the repository's root. IEEE's is kept in `plugins/csl/`, under
the CC BY-SA licence its header names.

### The work behind a post

A post that accompanies published work can carry a `publication` block:

```yaml
publication:
  title: A title for the paper
  status: Preprint # or Under review, Published, To appear
  venue: Journal of Statistical Software
  year: 2026
  doi: 10.5281/zenodo.123
  url: https://arxiv.org/abs/2601.01234
  pdf: /posts/my-post/paper.pdf
  code: https://github.com/you/replication
  data: https://doi.org/10.5281/zenodo.124
```

Every field is optional. It renders above the text — a reader who arrives from
a citation wants the paper, not the commentary — and the DOI moves out of the
header line so it is not printed twice. That DOI is the one the citation
formats use. A `pdf`, `code` or `data` path under `public/` gets the
deployment's base path; a full URL is left alone.

Work that was never going to be a paper uses the same block with
`kind: project`:

```yaml
publication:
  kind: project
  title: hazard-tools
  status: Maintained # or In progress, Archived
  url: https://hazard-tools.example.org
  code: https://github.com/you/hazard-tools
  data: https://doi.org/10.5281/zenodo.125
```

A project has a name where a paper has a venue and a year, so `title` is the
line that carries it, and the four links are labelled for where they lead:
Project, Documentation, Repository, Dataset, against Paper, PDF, Code, Data. A
DOI still works — Zenodo mints one for a release — and the citation formats use
it the same way.

One block rather than a `related:` list beside it, because a second field for
almost the same thing is how frontmatter rots: you end up with two ways to name
a repository and no rule for which one a post should use. `kind` is checked
against the two values it can take, so a mistyped `projekt` renders as a paper
instead of reaching the page as a label nothing knows how to draw.

### Diagrams

A fence tagged `mermaid` becomes a diagram. The build renders each one twice,
light and dark, and inlines both as SVG; CSS shows whichever matches the
reader's theme, so switching theme costs no request. Readers never download
Mermaid. In `npm run dev` diagrams render in the browser instead, which keeps
the edit loop fast, and that same path is the fallback if a diagram fails to
render at build time.

#### Diagram layout

Diagrams are laid out by elk, named in `DIAGRAM_LAYOUT` in
`scripts/diagram-source.mjs`. That is also mermaid 12's own default, and
pinning it rendered a byte-for-byte identical SVG, so it is written down
purely so it cannot move underneath the site again: mermaid 11 defaulted to
`dagre` and did not bundle elk, and the upgrade done for the theme work
changed the engine without anything being said — the flowchart on the diagrams
post went from 774x177 to 744x167.

An unknown layout name is taken without complaint and falls back to `dagre`,
in `DIAGRAM_LAYOUT` and in a diagram's own frontmatter alike, so a typo there
is a change of engine rather than an error.

A `layout:` in a diagram's frontmatter is kept rather than stripped, unlike
`theme:`. It has to be: one diagram wanting a different engine is a reasonable
thing to ask for and says nothing about the page's light and dark copies, which
is the only reason `theme:` cannot stay.

#### Diagram themes

The two renders use mermaid's `redux-color` and `redux-dark-color` themes, a
matched pair that gives each participant its own hue over light fills and dark
ones. They are named in `DIAGRAM_THEMES` in `scripts/diagram-source.mjs`. Changing the look of every
diagram on the site is changing those two words; they live there rather than in
`src/site.config.ts` because `npm run diagrams` runs before the build, so there
is no compiled config for a plain Node script to read yet.

A `theme:` in a diagram's own frontmatter is taken out before it is rendered,
and the build says so. It has to be: that setting outranks the one the renderer
passes, so both renders come out identical and a dark page shows a light
diagram. Measured on the sequence diagram that prompted this — the two SVGs
shared all four of their fills.

`MERMAID_THEMES`, which that warning names, is checked against the `theme`
union in `node_modules/mermaid/dist/config.type.d.ts` by
`src/test/diagram-source.test.ts`. A hand-kept copy went stale across an
upgrade and the build told an author that `neo`, a real theme, was not one.

```yaml
---
config:
  theme: neo # dropped, with a warning
  look: neo # kept
---
```

Only `theme` is taken. `look:` is a different setting — the hand-drawn and neo
styling, which works with any palette — and so is `layout:`, and both survive.
`neo` is a common thing to write as a theme by mistake, since it is a look;
mermaid accepts an unknown theme without complaint and draws the diagram with
no palette at all, which is what "the theme does not work" looks like from the
outside. The warning names the file and lists the five real themes.

The same stripping runs on the development path, where the browser draws the
diagram, so a diagram looks the same in `npm run dev` as it does in the build.

### The diagram viewer

A click on a diagram opens it full size, with zoom and drag. It is for the
diagrams that do not fit a text column — a mindmap held to 46rem is a page of
grey boxes — but every diagram gets it, since a small one opening large is
harmless and a rule about which ones qualify is a rule nobody can predict.

Zoom in and out step by 1.4, the wheel zooms about the pointer, a pinch zooms
about the point between the fingers, a double click zooms in on the point
clicked, and dragging moves the drawing. Fit goes back to the opening view. Escape closes it, as does the button and a click outside.
`dialog.showModal()` does the focus trap, the Escape key, the backdrop and the
stacking above the header and the contents rail, so none of that is this
component's to get wrong.

The arithmetic is in `src/lib/diagram-view.ts` rather than the component,
because the component cannot be tested — the test environment has no DOM — and
the edges are all in the numbers. Zooming is about a point, so what is under
the cursor stays under it; without that, zooming into the corner of a large
diagram walks the part you were looking at off the screen. Scale is held
between 0.5 and 8.

Opening fits the diagram to the window, enlarging it by up to a quarter. A
diagram in a post is held to the width of the text column, so its own size is
usually small, and answering "show me this bigger" with the same picture in a
larger window is no answer. Filling the window instead was too much the other
way: the flowchart on the diagrams post opened at 1.62x, and mermaid lays a
diagram out around 12-16px text, so past its own size nothing further is
revealed and the labels only look clumsy. The cap keeps 16px text under 20px.

On a phone, every pointer that is down is held in one map rather than each
installing listeners of its own: one is a drag and two are a pinch. The first
version did install them separately, so a second finger added a second drag
handler and a pinch sent the diagram skidding across the stage while the scale
never moved. The dialog is sized in `dvh` and `dvw`, since `vh` on a phone is
the height with the browser's bars hidden and a dialog sized in it overflows
the screen while they are showing — which is most of the time. The buttons are
44px on a coarse pointer, against 32x26 before, and the expand button in the
corner of a figure is always visible there: a touch screen never hovers, so
quiet-until-hovered left it permanently invisible on the one device where a
small diagram is hardest to read.

The wheel is listened for on the element with `{ passive: false }` rather than
through React's `onWheel`, which registers passively at the root — the
`preventDefault` inside one never runs, and it logged a warning on every notch.

Three things had to be got right for the copy to render at all, each of which
failed quietly:

The copy needs a namespace of its own or it puts a second element with every id
into the document. `reprefix` in `src/lib/svg-ids.ts` does that, and not
`uniqueIds`: an SVG styles itself through a selector on its own root id, so
renaming the root and leaving the `<style>` block behind gives a copy that
matches nothing, loses every fill Mermaid wrote, and renders as black shapes
with black text on them.

Mermaid writes `width="100%"` with a `max-width` of the drawing. Taking those
off and leaving `width: auto` is worse than leaving them: an SVG with a viewBox
and no size has no intrinsic size either, so it falls back to the 300x150 every
replaced element gets, and a 1579px drawing renders 300px wide. The copy is
given its viewBox's size in pixels instead.

The stage carries `min-block-size: 0` and `min-inline-size: 0`, because a flex
item's minimum size is its content and the drawing inside it is sized to its
own content. Without them the stage grew to the diagram's full size — a 1352 by
1227 stage inside a 900px window — and the zoom had nothing left to do.

Measured on the built site at 1440x900: the fitted drawing fills 92% of the
stage's height, which is the margin the fit leaves. Zoom, drag, Fit, Escape and
the keyboard route all behave, no id on the page is duplicated while a copy is
open, and axe reports no violations with the viewer open.

The button in the corner of each figure is what a keyboard reaches; the build
writes it into the static HTML, so it is there at first paint rather than
appearing on hydration. A click anywhere on the figure does the same thing,
except on a link — Mermaid can make a node into one, and following it is what
clicking it is for. With no JavaScript there is no button and no viewer, and
the diagram is the picture it always was. On paper the button is dropped.

### Charts

A fence tagged `vega-lite` holds a Vega-Lite spec as JSON:

````markdown
```vega-lite
{
  "description": "Validation loss against training step",
  "data": { "url": "/posts/my-post/loss.csv" },
  "mark": "line",
  "encoding": {
    "x": { "field": "step", "type": "quantitative", "title": "Training step" },
    "y": { "field": "loss", "type": "quantitative", "title": "Validation loss" },
    "color": { "field": "schedule", "type": "nominal" }
  }
}
```
````

`npm run diagrams` draws each chart in Chromium, in the light and dark palettes
and at three widths (696, 500 and 320px), and keeps the SVGs in
`.cache/charts.json`; the build inlines them. A container query shows the
drawing nearest the column's width, so axis labels are between 9 and 13px on
any screen from a 320px phone up, and Vega lays each width out on its own, so
a narrow chart gets fewer ticks and its legend above the plot rather than the
same chart shrunk. A spec that sets its own `width` is drawn once, at that
width.

The page needs no script to show a chart. Vega is loaded (about 265 kB
compressed) only when a reader points at, taps or tabs to one, and then it
redraws the same spec at the same width in the same theme, so the live chart
lands exactly on the drawing it replaces. A line chart gets a crosshair: the
pointer anywhere over the plot snaps to the nearest x, the points there show,
and one tooltip lists every series at that x. A chart with interaction of its
own in the spec keeps it as written. Switching theme redraws a live chart in
the other palette.

`data.url` is read from `public/` at build time and inlined into the spec, so
the page never fetches it. Under each chart is its data as a table, closed
until asked for, because a picture cannot be read aloud and three of the light
palette's colours are under 3:1 against the page. `description` becomes the
chart's accessible name.

The theme is `scripts/chart-theme.mjs`: the site's type, recessive axes, 2px
lines, rounded bar ends, and an eight-colour palette per theme, in a fixed
order chosen so that neighbouring series stay apart for the three common kinds
of colour blindness on this site's backgrounds. A ninth series does not get a
ninth colour; fold the rest into "Other" or split the chart. A test holds the
theme's colours to `global.css`. A chart the cache does not have, as in
`npm run dev`, is drawn in the browser straight away, and the build says how
many there were.

### TikZ

A fence tagged `tikz` is drawn by TeX at build time, with no TeX installed:
node-tikzjax runs it as WebAssembly.

````markdown
```tikz
% alt: A curve falling towards the x axis
\begin{tikzpicture}
  \draw[->] (0,0) -- (3,0) node[right] {$t$};
  \draw[thick, domain=0:3, smooth] plot (\x, {exp(-\x)});
\end{tikzpicture}
```
````

A fence that holds only a picture is put in a document for it, with the
`arrows.meta`, `calc`, `positioning`, `shapes.geometric` and
`decorations.pathreplacing` libraries loaded. One that has its own
`\begin{document}` is taken as written, so a preamble can load `tikz-cd`,
`pgfplots`, `circuitikz` or `chemfig`. A first line of `% alt: ...` is what a
screen reader is told the picture shows. A caption after the fence numbers it
as a figure.

Black in the picture is drawn in the page's text colour and white in its
background, so one drawing serves both themes; any other colour is kept as
the author chose it. Text is turned into outlines from the Computer Modern
fonts that come with node-tikzjax, so the picture needs no font and cannot
fall back to another. It is shown 15% larger than TeX's own size, which puts
10pt labels near the body text.

TeX takes about two seconds a picture, so each one is kept in
`.cache/tikz.json` against a hash of its source and drawn once. A picture
that does not compile is shown in the post as its source, under a note saying
so, and the build warns with TeX's message.

### Typst

A fence tagged `typst` is drawn at build time by Typst itself, which comes as an
npm package, so there is nothing to install:

````markdown
```typst
// alt: A square of maps between A, B, C and D
#import "@preview/fletcher:0.5.8": diagram, edge
#diagram($
  A edge(f, ->) edge("d", g, ->) & B edge("d", h, ->) \
  C edge(k, ->) & D
$)
```
````

The source is taken as written, so a figure from a paper can be pasted in. The
page is the size of the picture and the text is 10pt New Computer Modern, the
letters TikZ and KaTeX use; a `#set` of your own overrides either. A first line
of `// alt: ...`, the caption, the colours in the two themes, the size, the
cache (`.cache/typst.json`) and what happens to a picture that does not compile
are all as for TikZ. To show Typst code rather than draw it, tag the fence
`typ`; `plugins/typst-highlight.ts` colours it.

- Files: a picture reads from `public/` by the address the file has on the
  site, `csv("/posts/a-post/loss.csv")`, and the same for `image`, `json`,
  `read` and an `#import` of a `.typ` file. The path has to be written out as
  one string, since that is how the build knows which files a picture depends
  on and draws it again when one changes.
- Fonts: New Computer Modern, its Math companion, Libertinus Serif and DejaVu
  Sans Mono come with Typst. Put the `.ttf` or `.otf` of any other in
  `src/content/typst-fonts/`. One that is only installed on your computer works
  there and not on GitHub, and the build warns.
- Packages come from Typst's registry, at the version the `#import` names, the
  first time a machine draws a picture that uses one. GitHub keeps the ones it
  has fetched between builds. If it cannot fetch a new one after three tries
  the build stops, and the site stays as it was.

### Algorithms

A fence tagged `algorithm` holds LaTeX's `algorithm` and `algorithmic`
environments, in the algorithmicx syntax, and is set by pseudocode.js at build
time with KaTeX for the maths:

````markdown
```algorithm
\begin{algorithm}
\caption{Stochastic gradient descent}
\label{sgd}
\begin{algorithmic}
\REQUIRE step size $\eta$
\WHILE{not converged}
  \STATE $\theta \gets \theta - \eta \nabla L(\theta)$
\ENDWHILE
\RETURN $\theta$
\end{algorithmic}
\end{algorithm}
```
````

It is laid out as a paper lays one out: a heavy rule, "Algorithm 1" and the
caption, a light rule, numbered lines, a closing rule. Keywords are bold and
in the body face. `\label{sgd}` names it `#alg-sgd` for links; without one it
is `#alg-1`. Algorithms are numbered in their own sequence. `\FUNCTION`,
`\PROCEDURE`, `\IF`, `\FOR`, `\FORALL`, `\REPEAT`, `\COMMENT` and the rest
of pseudocode.js's commands work. A syntax error shows the message and the
source in the post, and the build warns.

### Code

highlight.js at build time, with token colours defined against the site's CSS
variables so light and dark stay consistent. Unknown languages are left
unhighlighted rather than guessed at. The language and the copy button sit in a
bar above the block, not over the first line. The bar names the language as
its users write it, "TypeScript" for `ts` and "C++" for `cpp`, in the same
case as the names on a set of tabs (`LANGUAGE_NAMES` in
`plugins/code-blocks.ts`); a fence tagged with an id not in that list shows
the id as typed.

Everything in a post's text is the width of its column: paragraphs, lists,
code blocks, tables and figures, the same width as the series box above them,
so the page has one right edge. The column is 43.5rem, about 80 characters of
the body face. The pages written in Markdown (About, Research, Contact,
Openings) follow the same rule.

Blocks of more than one line are numbered. Each line is wrapped in a span at
build time and the number itself comes from a CSS counter, so it is not part of
the text that is copied or selected, and the gutter stays put while a long line
scrolls under it.

The gutter is as wide as the widest number in that block and the numbers are
right-aligned in it, so line 9 and line 10 start their code at the same column.
The plugin counts the lines and writes `--code-digits` onto the `pre`; the rule
reads it. It also sets `box-sizing: content-box` against the sheet's default,
without which the padding consumes the whole of a `min-width` given in `ch` and
each number falls back to its natural width — which is how a two-digit number
came to sit a character further right than a one-digit one, and push its line of
code along with it.

Beside the copy button, a second button wraps long lines instead of scrolling
them. It reads "wrap", and "unwrap" while lines are wrapped, which is what a
press will do next. The choice is the reader's, not the block's: a press wraps
every block on the page and is remembered in their browser (`localStorage`,
`code-wrap`), so the next post they open is wrapped too. A script in
`index.html` sets it on the root as `data-code-wrap` before the first paint,
as it does the theme, and the stylesheet shows the matching word, so a
remembered choice never shows a flash of scrolling code or the wrong label.

Each line that is too long runs onto further rows and stays one line with one
number: the number is pinned to the line's first row, and the rows it runs
onto start under the line's own first character, two characters in, so a
wrapped call reads as the call carrying on rather than as a new line at the
same depth. The build measures each line's indent for that (`--indent` on the
line, a tab counting as four, which the stylesheet sets as the tab width).
What the copy button copies is the same either way.

Both buttons are always shown. They appeared only on hover once, and Safari,
which rechecks what the pointer is over only when it moves, faded them out
when a press changed "copy" to "copied" under a still pointer.

#### Marked lines and diffs

Line numbers in braces after the language mark those lines with a tint and a
bar down the left:

````markdown
```python {3}
def loss(model, batch):
    logits = model(batch.x)
    return cross_entropy(logits, batch.y)
```
````

`{2,4-6}` marks several. A one-line block is not numbered, unless a line in it
is marked.

A fence tagged `diff-` and a language shows a change: each line starts with
`+`, `-` or a space, and is highlighted as that language with the marker taken
off, so the highlighter sees Python and not a column of plus signs. Added lines
are tinted green and removed ones red, each with a `+` or `-` beside the line
number for a reader who cannot tell the two tints apart. The copy button
copies the code after the change, without the removed lines. A plain `diff`
fence is still highlighted as a diff.

#### Tabs

Fences that follow one another, each with `tab="..."` after its language,
become one block with a tab for each:

````markdown
```python tab="Python"
model = LogisticRegression().fit(X, y)
```

```r tab="R"
model <- glm(y ~ ., data = d, family = binomial)
```
````

The tabs sit in the code bar, where a single block shows its language, with
one wrap and one copy button for the set; copy takes the code of the tab that
is showing. Tabs that do not fit on one row run onto a second inside the bar,
with the buttons staying at the right of the first, so no tab is ever hidden
past the edge. The chosen tab is bold, with a rule under it, and each tab
holds the width of its bold name so choosing one does not move the rest.

The tabs are radio buttons, so they work with scripting off and with the
arrow keys. Picking a tab picks the tab of that name in every set on the page,
and the choice is remembered in the reader's browser (`localStorage`,
`code-tab`), so a reader who wants R sees R first in the next post. A caption
after the last fence numbers the set as one listing. A set has two to twelve
tabs; a longer run of tabbed fences is left as the separate blocks it was
written as. On paper every tab is printed, one after another, each as a block of
its own with the tab's name in its bar where a single block's language goes.

#### Code from a file

A fence can read its code from a file under `public/`, so the listing in the
post is the file a reader can download, and the one that ran:

````markdown
```python file=/posts/my-post/fit.py lines=16-23 {19-21}

```
````

`lines=` takes part of the file, with the indent its lines share removed, and
numbers it as the file numbers it, so the block starts at 16 and `{19-21}`
marks the file's lines 19 to 21. Without `lines=` it is the whole file. A
fence that names no language takes one from the file's extension. The bar
names the file and links to it. A missing file, or a range outside it, leaves
the fence as written and the build says why. It works with tabs and captions
as any fence does.

The file can also be somewhere else, named by an `https` address:

````markdown
```python file=https://github.com/you/repo/blob/3f2c1a9b…/src/fit.py lines=16-23

```
````

A link to a file on GitHub or GitLab, its page or its raw text, is read from
the raw text, and the bar links to the page at the lines quoted. Any other
`https` address is read and linked as it is. Name a commit, not a branch: a
branch moves, and the post would change without anyone editing it. A GitHub or
GitLab link to a branch or a tag is reported by the build.

Every file read this way is kept, with its SHA-256 and the day it was
fetched, in `src/content/remote-code.lock.json`, and the build reads it from
there. Commit that file with the post. Then a build needs no network for a
file it has read once, and a repository that is later deleted or made private
costs the post nothing. Even a branch link keeps showing the text it first
had; delete its entry from the lock to fetch it again. A file that cannot be
fetched leaves the fence as written, and the build says why. Files over a
megabyte, and files that are not text, are refused. Behind a proxy, run the
build with `NODE_USE_ENV_PROXY=1` so Node's `fetch` uses it.

#### Callouts

A marker at the end of a line, in that language's comment syntax, becomes a
numbered circle, and the numbered list straight after the block (or after its
caption) says what each number means:

````markdown
```python
model = LogisticRegression(step=0.5)  # <1>
model.fit(X_train, y_train)  # <2>
```

1. A larger step than the default.
2. Five hundred steps of gradient descent.
````

`# <1>`, `// <1>`, `-- <1>`, `% <1>`, `; <1>` and `<!-- <1> -->` all work. A
comment that held only the marker goes; one that says something keeps its
words and loses the marker. The circle is a link to its note, which shows the
note in a card on hover, and its number is drawn by the stylesheet, so the
copy button and a selection leave it out. A one-line block with a callout is
numbered, so the circle has a line to sit on.

### Figures

An image alone in a paragraph becomes a `figure`, and the quoted title after
the path becomes its caption:

```markdown
![Alt text](/figures/plot.svg 'What the plot shows.')
```

Put images under `public/` and reference them from the root; the deployment's
base path is added at build time. Files belonging to one post go in
`public/posts/<slug>/`, a folder named after the post's slug:

```
public/
  posts/
    writing-a-post/
      diagram.svg
      diagram.dark.svg
      example.pdf
  figures/            # shared across posts
```

Everything under `public/` is served at the same path, so
`public/posts/writing-a-post/diagram.svg` is at
`/posts/writing-a-post/diagram.svg`, whether the post itself is at `/blog/` or
`/posts/`. Deleting a post is deleting one folder, and two
posts can each have a `plot.png` without colliding. The cost is that renaming a
post's slug means renaming its folder; put anything shared between posts in
`public/figures/` instead.

An image whose file is wider than the text column is wrapped in a link to
itself. A click opens it in the viewer the diagrams use, at full size, to zoom
and move about in without leaving the post; Escape closes it. The threshold is
intrinsic width — 800px by default, against a column of about 700 — so a
picture the page can already show in full gets no link and no cursor change,
and an SVG never gets one, since the page scales vectors losslessly on its own.
With a `.dark` sibling each variant links to itself, so whichever one the reader
can see is the one that opens, and an `#invert` picture opens inverted on the
dark theme. The link is still a link to the file: middle-click, a modified
click and right-click-save do what they always did, and with no JavaScript a
click opens the file in its own tab.

Figures have no border, since a plot or a diagram on a transparent background
is meant to sit on the page. A screenshot or a photo whose own edge runs into
the page, a white window on the light theme above all, can ask for one with
`#frame` on the end of its path:

```markdown
![The archive page](/posts/writing-a-post/screenshot.png#frame 'Caption here.')
```

That draws the same hairline in the rule colour that an embedded page gets, on
the 3px corners every figure has. The build drops the fragment, so the file is
still measured, still finds its `.dark` sibling, and still links to itself when
it is wide. Only the exact `#frame` counts: a remote image whose URL carries a
fragment of its own keeps it.

#### Sub-figures

Images in one paragraph, one per line, are set side by side as the parts of
one figure, each lettered (a), (b), (c) with its title under it, and the
`Caption:` after them captions the whole:

```markdown
![Loss falling slowly](/posts/my-post/small.svg 'Too small')
![Loss falling quickly](/posts/my-post/good.svg 'About right')
![Loss climbing](/posts/my-post/large.svg 'Too large')

Caption: Training loss for three step sizes. {#fig-lr}
```

Each part has an address of its own, `#fig-lr-b`, and an empty link to it
reads "Figure 1b". Up to three go in a row; on a phone three stack, and two
stay side by side, since two pictures at half a phone's width can still be
compared. An image inside a sentence is left in the sentence.

#### Before and after

Two images flagged `#compare` are a before/after pair:

```markdown
![A noisy photograph](/posts/my-post/noisy.jpg#compare 'Noisy')
![The same photograph, denoised](/posts/my-post/clean.jpg#compare 'Denoised')
```

The page lays one over the other with a divider between them, which the
reader drags, or moves with the arrow keys once it has focus; each half is
labelled with its title. With no JavaScript, and on paper, they are the two
sub-figures above, side by side, which shows the same thing more slowly. A
screen reader gets the two pictures, their alt text and their captions, and a
slider it can use. The two should be the same size; the second sets the
shape. Three or more images flagged `#compare` are shown side by side, and the
build says why. `#compare` and `#frame` can go together, in either order.

Always write the path from the root, starting with `/`. Only then can the build
measure the image, find a `.dark` sibling and add the base path — and links in
prose, such as a PDF, get the base path the same way. `npm run links` fails the
build on a site-absolute link that is missing it. The build reads each file to set `width` and
`height`, so pages do not reflow as figures load, and adds `loading="lazy"`. If
a `plot.dark.svg` sibling exists it is used on the dark theme, which saves
white-background plots from glaring out of a dark page.

A picture with no dark version, a black-on-white diagram or a scanned page,
can ask to be inverted on the dark theme with `#invert` on its path:
`![The circuit](/posts/my-post/circuit.png#invert)`. Light and dark trade
places, white paper taking the page's own dark rather than pure black, and
the hues are turned back, so a red line stays red. It suits line
art and text, not photographs, which is why it is asked for and not done to
every image. A `.dark` sibling, when there is one, is used instead.

#### Wide figures and margin figures

A figure the column would shrink, a plot with fine detail or a long row of
sub-figures, can be set wider than the text with `#wide` on its path: `![Loss
curves for all runs](/posts/my-post/runs.svg#wide)`. On a phone it stays in the
column; from 48rem it grows into both sides, up to 60rem or the window less its
gutters; and from 80rem, where the contents rail stands on one side, it grows
into the other, the side the sidenotes use, and starts below any note already
there. The picture is stretched to the figure's width, so give it at least 1,100
pixels across, or make it an SVG. In a row of sub-figures, `#wide` on any one
sets the row wide.

A small picture that belongs beside a paragraph rather than across the page
takes `#margin`: `![A sketch of the idea](/posts/my-post/sketch.png#margin)`.
From 80rem it stands in the margin where the sidenotes do, 13rem wide, with
its caption set small, and nothing in the column moves for it; below that it
is a small figure in the column, at most 20rem wide. Put it just before the
paragraph it belongs to. Either is numbered and captioned as any figure is,
and on paper both are ordinary figures.

`#invert`, `#frame`, `#compare`, `#wide` and `#margin` go together in any order;
`#wide` wins over `#margin`, and the build says so.

#### Tables from data

A fence tagged `table` is a table, read from a file under `public/` or from a
pinned URL, the way a code fence's `file=` is, or from rows written in the
fence:

````markdown
```table file=/posts/my-post/results.csv

```

Caption: Test accuracy of three models. {#tbl-accuracy}
````

The first row is the header. Cells are separated by commas, or by tabs in a
`.tsv` file or in rows with no comma, and a cell in double quotes can hold
commas, line breaks and `""` for a quote, which is what a spreadsheet writes.
It is set as any Markdown table is, and a `Caption:` numbers it as a table. A
column whose cells are all numbers (`0.86`, `1,234`, `3e-4`, `87%`) is
right-aligned. A fence that also says `wide`, ` ```table wide file=… `,
sets the table wider than the text, as `#wide` does a figure. A table of more
than 20 rows scrolls in a box of its own with
its header kept in view. A row with more or fewer cells than the header is cut
or filled to fit, and the build says so. A `csv` fence is still code, for
showing a file as it is written.

### Captions

Any block can carry a numbered caption: a paragraph beginning `Caption:`
directly after it.

```markdown
| Stage | What it does          |
| ----- | --------------------- |
| build | compiles the markdown |

Caption: The stages of `npm run build`.
```

That works after a table, a code fence, a `mermaid` fence, a notebook, a
`<video>` or an image; an image can use its Markdown title instead, which comes
to the same thing. Each kind is numbered in its own sequence per post — Figure
1, Figure 2, Table 1, Listing 1, Notebook 1 — at build time, so the numbers are
right with scripting off. A caption can hold markup,
links and math. A caption goes below a block the reader takes in at a glance,
so an image or a diagram, and above one they read from the top down: a table, a
listing or a notebook.

### Linking to a figure

A block that is numbered can be linked to. Every captioned block gets an id and
a permalink in its caption, the way headings do: `#fig-2`, `#tbl-1`, `#lst-3`,
`#nb-1`, counted per post per kind. The prefixes are short so they cannot
collide with a heading — `rehype-slug` names headings from their own text, so a
section called "Figure 2" already owns `#figure-2`.

Name a block yourself and the link survives editing:

```markdown
![The system](/architecture.svg 'How the parts fit. {#fig-architecture}')

Caption: The runs that made it. {#tbl-runs}
```

The `{#name}` is taken off the end of the caption and does not appear in it. It
is worth writing on anything you refer to, because inserting a figure above this
one moves every number below it, and a link someone saved to `#fig-3` then lands
on the wrong picture. A name that is not a usable id is left in the caption as
written, where you will see it; two blocks claiming the same name means the
first keeps it and the second falls back to its number, so ids stay unique.

Then a cross-reference is an ordinary link — `[Figure 2](#fig-architecture)` —
and `npm run links` checks it, so renaming a figure fails the build rather than
leaving a link that goes nowhere.

A link with no text writes its own: `[](#fig-architecture)` becomes "Figure
2", and keeps up when the figures above it move. It works for anything the post
numbers or names: figures, tables, listings, notebooks, theorems and their
kin ("Theorem 3"), algorithms ("Algorithm 1"), equations ("(4)") and headings
(the heading's text). A link with words of its own is left as written. A name
the post does not have reads "??", as LaTeX shows it, and the build warns with
the file and the name.

A link with no text to another post writes that post's title:
`[](/blog/writing-like-a-paper)` reads "Writing like a paper", and keeps up if
the title changes. A section of it can be named, `[](/blog/some-post#method)`,
and the link still reads as the post's title. One that points at no post, or
at a draft or a post dated in the future, reads "??" and the build says which.

Resting the pointer on a reference shows what it points at in a card beside
the link: the equation, the figure (or the one part of it, for "Figure 2b"),
the theorem, the algorithm, the table, the reference a citation names, a
footnote's text, a code callout's note, or the opening of a section. Reaching
the link with the keyboard shows it too, and Escape puts it away. The card is
a copy of what the page already draws, so it needs nothing from the build; it
is hidden from screen readers, which can follow the link to the real thing,
and it takes no pointer events, so it never covers what the pointer is
pointing at. On a touch screen a tap follows the link, as it always did. A
footnote whose note is already beside it in the margin gets no card.

The caption's chain icon copies the whole URL rather than only setting the hash,
which is the same handler the heading permalinks use. Landing on one of these
links from outside is handled in `ScrollToTop`: the browser tries the fragment
before React has mounted the route, so without that the scroll was undone and
every permalink on the site landed at the top of the post.

The block and its caption are centred in the column; the caption is set in the
sans face at a smaller size, with its label in the text colour.

Video is written the way an image is, and a YouTube link works too; see
Banners and video. Raw `<video>` HTML on its own line still works if you want
the attributes, and its `src` picks up the deployment's base path the way image
and link paths do.

### Notebooks

A fence tagged `notebook`, whose body is the path to an `.ipynb` under
`public/`, is rendered into the post at build time:

````markdown
```notebook
/posts/my-post/sampling.ipynb
```
````

Markdown cells go through the same pipeline as the rest of the post, so GFM and
math work inside them. Code cells keep their execution counts and are
highlighted like any other code block. Outputs come through as they are in the
file: stdout and stderr streams, tracebacks with the terminal colour codes
stripped, `text/html` tables, and PNG, JPEG or SVG images inlined from the
notebook itself. Cells with no source are skipped, and nothing executes — at
build time or in the browser.

Because the `.ipynb` stays a real file under `public/`, it is also served, so a
link to the same path gives readers the notebook to download. A caption after
the fence numbers it as Notebook 1, 2, 3 and sits above it, since a notebook is
read from the top down. A missing file or malformed JSON warns and
leaves the fence as it was rather than failing the build.

A notebook's images are inside the file, so unlike a figure they cannot have a
`.dark` sibling for the dark theme. Put `#invert` after the path,
`/posts/my-post/sampling.ipynb#invert`, and its pictures have their light and
dark swapped on the dark theme, as `#invert` does for a figure: matplotlib's
white paper turns the page's dark and its black ink light, with the hues kept.

### Publications

`/publications` is generated from `src/content/publications.bib`, grouped by
year, each entry linking to its DOI or arXiv page with its BibTeX behind a
disclosure. It ships with two well-known papers as samples — replace them.

An entry can carry a teaser: a picture, a GIF or a short video beside it, in
a column to the right of the words on a wide screen and under them on a phone.
Fields of the site's own, on the entry in the `.bib` file:

```bibtex
@inproceedings{you2026thing,
  title        = {The thing},
  ...
  teaser       = {/publications/you2026thing.gif},
  teaseralt    = {The interface, mid-gesture},
  teaserposter = {/publications/you2026thing.jpg},
  badge        = {🏆 Best paper award},
  selected     = {true},
}
```

`teaser` is a path under `public/` or a URL, and one of `.png`, `.jpg`,
`.webp`, `.avif`, `.gif`, `.svg`, `.mp4`, `.webm` or `.mov`. `teaseralt`
describes it; leave it out when the picture only decorates the title beside
it. `teaserposter` is the still a video shows before it starts. `badge` is a
short note shown as a pill under the venue (an award, a talk, "to appear"),
with any emoji you type into it. `selected = {true}` puts the entry among the
cards on the front page (Selected work, below). None of these appears in the
BibTeX the page offers to copy.

A teaser sits on the page unboxed. When its own edge would run into the page,
such as a light screenshot on the light theme or a dark figure on the dark
one, put `#frame` on the end of the path, as on a figure in a post:
`teaser = {/publications/you2026thing.png#frame}`. It gets the page's hairline
border and a fill that holds its space while it loads.

For a video, MP4 (H.264) plays everywhere, including older iPhones; WebM is
smaller but Safari on iOS only plays it from 17.4. The sample's `adam.webm` is
WebM because that is what this build machine could record.

The build measures a local image so the page holds its space while it loads,
and a picture links to the paper, as the title does. The whole picture always
shows: 16:10 fills the space exactly, and anything taller is fitted inside it
rather than cropped, so a figure keeps its labels. A video plays muted and
on a loop, like a GIF, and only while it is on screen; a reader whose system
asks for less motion gets the still and the controls and starts it
themselves. A GIF cannot be paused that way, so a video file is the kinder
choice for anything that moves a lot. The build warns about a teaser it cannot
show, a path not written from the root, and a local image that is not there.

Switch the page off in `src/site.config.ts` if you do not want it. See
[Optional pages](#optional-pages) below.

## What the build produces

Every route is a directory with an `index.html`: the post list and its
pages, each post, the tag index and each tag, each author, search, about, and a
`404.html` for everything else. Each file carries its own title, description,
canonical link and Open Graph and Twitter tags, so links unfurl correctly in
clients that do not run JavaScript, and deep links return 200 rather than a 404
that happens to contain the right page.

`404.html` is the one page the browser does not hydrate. The host serves that
file for every address it has no page for, so its markup is the not-found page
whatever was asked for, and a missing post ("No such post") or a tag page would
never match it. Its root carries `data-fallback`, and `main.tsx` renders the
page the address asks for in its place.

Alongside them: `feed.xml` (Atom, full text, linked from every page's head), a
per-tag feed at `/tags/<tag>/feed.xml` advertised on that tag's page,
`sitemap.xml`, `robots.txt`, `llms.txt` (below), and a 1200x630 social card
per post under `/og/` referenced by `og:image`. With `pwa.enabled` on, also `site.webmanifest` and
`sw.js`; see Install to home screen.

The cards are the image a chat app or a social site shows under a shared
link, set in the site's Source Serif 4. A post's card carries its title, its
authors and its date. With the `home` feature on, the front page gets its own,
`/og/home.png`: the site's title, `home.tagline` and the portrait from
`home.avatar` in an accent ring, or the logo if the portrait is not a file under
`public/`. Every other page shares `/og/site.png`, with the site's `tagline`.
Apps keep a preview for a long time once they have fetched it; Telegram's
@WebpageBot fetches a link again when sent it.

Each listed post is also written as Markdown beside its page,
`/blog/a-post/index.md`, linked from the post's share row as "Markdown" and
from `llms.txt`: the text for a reader's tool, or for anyone quoting a passage,
without the page around it. It is the source as written, frontmatter, maths,
code and diagram sources as you typed them, with what only this site's build
understands made plain. An empty reference, `[](#fig-loss)`, gets the words the
page shows and a link to that place on the page; an empty link to a post gets
its title; `{#name}` labels are taken out; a `file=` fence gets the code it
shows and a CSV table its rows; a notebook fence becomes a link to the notebook;
abbreviations move to a list at the end; and addresses from the site's root
become full ones. Everything else keeps your formatting
(`plugins/post-markdown.ts`). An unlisted post gets none, since its page is the
only place it is published.

### llms.txt

`/llms.txt` describes the site for a language model, in the format
[llmstxt.org](https://llmstxt.org) proposes: your name, the front page's
description as a one-line summary, your record from `authors.ts` (role,
affiliation, tagline, bio and interests), then lists of links: your profiles,
the pages that are switched on, your selected work, every publication with its
authors, venue and year, and every listed post with its date and summary, linked to its Markdown copy
(see What the build produces), which the proposal asks for where there is one. A
tool asked about you that reads it describes your work from your words rather
than from guesses. Unlisted posts and drafts are never in it, and your email
address is left out.

```ts
llms: {
  enabled: true, // false writes no file
  note: '',      // a paragraph of your own: how to cite you, what you work on now
},
```

The file is rebuilt with the site, so it is never out of date with it.

## Themes

Light, dark, or follow the system, cycled from the header. The choice is stored
per reader and applied by an inline script before first paint. `system` leaves
`data-theme` off the root element so the stylesheet's `prefers-color-scheme`
rules apply; the other two set it. Diagrams, syntax highlighting and the
comment iframe all follow.

## Authors

`src/content/authors.ts` holds the author records: name, role, affiliation,
short bio, research interests, email and profile links. Posts reference authors by id, and each
author gets a page at `/authors/<id>` listing their posts. An id with no record
still renders a byline, so a typo degrades rather than disappears.

In lists — the index, tag, category, author and search pages, related posts —
a post whose only author is `siteConfig.owner` shows no byline. On a personal
blog that is almost every card, and the same name on each said nothing the
header does not. A post with any other author names all of them, the owner
included. The post's own page keeps its author cards either way.

Everything but `name` is optional, and a field that is missing is left out of
the page rather than replaced with anything. That is why the record ships with
those fields commented rather than filled with a description of themselves: an
unedited `role: 'Your role'` is published under every post you write, while no
`role` at all is simply a card with one less line on it.

`interests` is optional and takes a list of short phrases, rendered as one
muted line under the bio on every post the author has written and on their own
page:

```ts
interests: ['Machine learning for clinical data', 'Causal inference'],
```

The bio says what someone works on in prose; this is the keyword form a reader
scans, so it wants three or four entries rather than a paragraph's worth. Blank
entries are dropped, so a trailing comma in the list costs nothing. An author
with no bio but with interests gets them as the meta description on their page,
which reads better in a search result than "Posts by X."

An author's CV comes first in that row, from `cv:` on the record — a path
under `public/` such as `/cv.pdf`, or a URL if it is hosted elsewhere. After it
come the profiles: ORCID, Google Scholar, Semantic Scholar, arXiv, GitHub, GitLab,
LinkedIn, Mastodon, Bluesky and a website, in that order — identity first, then
the indexes, then code and social — with the email last. Each value
is either the bare id the service uses or a full URL:

```ts
links: {
  orcid: '0000-0002-1825-0097',        // or https://orcid.org/0000-0002-1825-0097
  scholar: 'AbCdEfGhIjK',              // the `user=` value on your profile
  semanticScholar: '1741101',
  github: 'KiarashS',
  gitlab: 'Kiarash',                   // or 'https://git.example.edu/you'
  linkedin: 'kiarash-soleimanzadeh',   // or 'company/name'
  mastodon: '@you@mathstodon.xyz',
  bluesky: 'you.bsky.social',
  website: 'https://kiarashs.ir',
}
```

`website` also takes a list, for someone with more than one site. Each entry is
an address, or an address with the name to show for it; the name is the icon's
tooltip and what a screen reader says:

```ts
website: [
  { label: 'Lab page', url: 'https://lab.example.edu/ada' },
  'https://ada.example.org',
],
```

A single site with no name is called "Website"; several without names are
called by their host, `ada.example.org`, so three globes are not all read out
as the same word. A row narrowed with `profileLinkKeys` keeps every site when it
names `'website'`.

They render as labelled chips under the author's bio, on every post and on the
author's own page. Text rather than logos: eight service marks is a lot of
colour for a page whose subject is the writing, and several of these services
have no mark a reader would recognise.

## Footer credit

> **Please leave the credit as it is.** If you fork or reuse this site, keep
> the `credit` block in `src/site.config.ts` exactly as shipped: the text, the
> name, the photo URL and the link. Don't edit, remove or restyle the footer
> line it produces. It credits the person who built the template.

The last line of every page's footer reads "Built with 💙 by", then a small
photo and the name Kiarash, linked to https://kiarashs.ir. It comes from this
block:

```ts
credit: {
  text: 'Built with 💙 by',
  name: 'Kiarash',
  photo: 'https://blog.kiarashs.ir/credit.webp',
  href: 'https://kiarashs.ir',
},
```

The photo is loaded from a fixed URL, `https://blog.kiarashs.ir/credit.webp`
(a 64px copy kept as `public/credit.webp` on the original site), so a fork
shows the same picture whatever it does with its own avatars and front page.
Your own name and portrait belong in `src/content/authors.ts` and `home`;
none of those settings touch the credit.

## Licence

The footer of every page says what readers may do with the posts:

```ts
license: {
  content: 'CC BY 4.0', // text and figures
  code: 'MIT',          // code in posts; '' leaves code under `content`
},
```

CC BY 4.0 lets anyone copy, translate or adapt a post, commercially too, as
long as they credit you; arXiv offers it for papers and many open-access
journals publish under it. Code gets a licence of its own because Creative
Commons advises against its licences for software, and a reader pasting a
snippet into a project should not have to work out how to attribute it.

Each value is a licence's name or `{ name, url }`. The Creative Commons
licences, CC0 1.0, MIT, Apache 2.0 and BSD 3-Clause are known by name, written
the usual way or as their SPDX ids (`CC-BY-SA-4.0`), and link to their deeds;
`All rights reserved` is known too, with no link. Any other name is shown as
written, without one.

The footer reads "Text and figures: CC BY 4.0; code: MIT; except where a post
or a caption says otherwise", with the content licence's link marked
`rel="license"`. Each post's structured data carries its licence as
`license`, and the feeds carry the site's in `<rights>`.

A post under different terms says so in its frontmatter,
`license: CC BY-NC 4.0` or `license: { name: …, url: … }`. It then shows
"This post's text and figures:" and the licence under its body, that line
takes `rel="license"` from the footer's, and its structured data and its feed
entry name it; the build warns about a value it cannot read. Code in the post
keeps the site's code licence. A figure you reproduce from someone else's
paper is not yours to license, so say whose it is and under what terms in its
caption.

The repository says the same for its files: `LICENSE` is MIT for the code, and
`LICENSE-CONTENT.md` puts the writing and figures under CC BY 4.0 and lists
what neither covers (papers' images in `public/publications/`, the portrait
and the logos, the fonts).

## CV

`cv` in `src/site.config.ts` puts a CV link in the site's navigation, beside
Posts and Archive:

```ts
cv: '/cv.pdf',            // a file in public/, or a URL
```

A path is resolved against the deployment's base path, so `/cv.pdf` means
`public/cv.pdf`; a full URL is used as it is. It opens in its own tab, since a
PDF that replaces the page someone was reading is a small rudeness. Leave it
empty and no link is rendered.

That is the site owner's CV. Each author record can carry its own `cv` as well,
which appears first in the row of profile links under their bio — on every post
they wrote and on their author page.

## Comments

Comments are giscus threads backed by GitHub Discussions, one per post, titled
with the address GitHub Pages serves the post at, less the leading slash
(`blog/writing-a-post/`). The term is fixed per post rather than read from the
address bar, because a post is reached both with and without a trailing
slash, and giscus's own `pathname` mapping would give each spelling a thread
of its own. To switch them on:

1. Enable Discussions on the repository and create a category for comments.
2. Run <https://giscus.app> against the repository to get the ids.
3. Paste `repoId` and `categoryId` into the `giscus` block in
   `src/site.config.ts`.

Until then, each post shows a note where the thread would be. The thread is
embedded with `@giscus/react`, giscus's own component, rather than its
`client.js`: the script builds a frame and a listener every time it runs and
never removes either, so running it again on a change of theme or of page left
stale frames behind, and a closed thread could fail to show until a reload.
The component keeps one frame per post and passes a change of theme to the
frame without rebuilding it. It is created when the comments come within about
a screen of view, by an `IntersectionObserver` of the page's own, and then
loads at once: left to the frame's `loading="lazy"`, Safari could leave it
empty on a first visit until a reload.

giscus creates a post's discussion when someone posts the first comment. Until
then its search for the thread answers 404, twice, in the browser's console:
that is giscus working as designed, not an error on the page, and the site
leaves it. Opening every post's discussion in advance would quiet it, at the
cost of an empty, bot-written thread in the repository's Discussions tab for
each post and a notification to anyone watching the repository whenever a post
is published.

The deploy workflow runs `scripts/lock-discussions.mjs` after the checks. It
locks the discussion of each `readonly` post that has one, which is what
actually closes it on GitHub, and unlocks it again once the post is set back to
`on`. `comments: false` leaves the thread as it is. It never creates a
discussion.

It locks with the reason "Resolved", and only ever unlocks a thread locked as
resolved or with no reason given. To keep a thread locked by hand whatever the
post says, lock it on GitHub as spam, off-topic or too heated: the deploy leaves
those alone and says so in its log. It uses the workflow's
`GITHUB_TOKEN`, which the workflow grants `discussions: write`; without a
token, as in a local build, it does nothing, and a failure is a warning on the
run rather than a failed deploy.

## Comments on a post

`comments:` in a post's frontmatter decides whether it takes them:

```yaml
comments: false # no thread at all
comments: readonly # the thread stays, the box goes
comments: true # the same as leaving it out
```

Unset follows `giscus.comments` in `src/site.config.ts`, which ships as `on`.
Set that to `off` and the few posts that should take comments say so
themselves — the override works in both directions.

`false` renders nothing: no heading, no frame, and no request to giscus. A post
that does not take comments does not load a third party to say so.

`readonly` keeps the thread, puts a line above it saying the comments are
closed, hides the box, and takes the reactions away: giscus's row of reactions
under the post is switched off, the stylesheet hides the button that adds a
reaction to a comment, and the counts a comment already has stay but no
longer respond to a click. As with the box, that is presentation: a keyboard can
still reach those counts. The lock is what refuses the reaction, since GitHub
turns reactions and votes off on a locked discussion unless whoever locked it
ticked "Allow reactions", which the deploy's lock does not. The last part is presentation and not enforcement,
and the difference matters. giscus has no read-only mode and its frame is
another origin, so the only way in from outside is the stylesheet giscus loads
for itself: `data-theme` takes a URL as well as a built-in name.
`public/giscus/readonly-light.css` and its dark twin import the built-in theme
and hide `.gsc-comment-box`, `.gsc-reply-box` and `.gsc-reactions-menu`. The discussion on GitHub
would still accept posts, so the deploy locks it (see above). The line above the
thread is the part that is true whatever happens to the stylesheet, which is
why it is written in the page rather than left to CSS.

Two consequences of giscus doing the fetching rather than the reader's browser.
The URL has to be absolute and publicly reachable, so it is built with
`canonicalUrl` and points at the deployed site; and a site that has never been
deployed cannot preview a read-only thread, because there is nothing at that
address yet. The closed line still shows.

A `comments:` value that is none of those three leaves the post on the site
default, which is usually `on` — a post meant to be closed quietly staying
open, with nothing on the page looking wrong. The build says so instead.

## Feed

`feed.xml` is an Atom feed carrying the full text of every post, and each tag
has its own at `/tags/<tag>/feed.xml`. Both are linked from the head of every
page for readers that look, and both are also said out loud: an icon in the
header, a "Atom feed" link in the footer, and a per-tag link under the heading
of a tag page. Browsers dropped the address-bar feed button years ago, so
discovery alone reaches nobody who is not already looking.

## Keyboard shortcuts

`/` search, `j` and `k` through a list of posts, `[` and `]` for previous and
next, `b` back to the blog index, `c` for a post's contents, `t` to cycle the
theme, `?` for the list itself.

`c` opens the contents in whichever form the post is showing them: the sheet
from the floating button on a narrow screen once the list at the top has
scrolled away, the rail on a wide one, with the focus on the section being read
so Tab and Enter take it from there, or else the list at the top, opened.

`j` and `k` move focus down and up a list, and from a page that has no list —
the front page, a post — they go to the blog index and land on its first or
last entry. `[` and `]` follow whatever the page calls previous and next: a page
of the index, the newer or older post at the foot of a post, or the neighbouring
part when the post belongs to a series, which wins because it is the more
deliberate ordering. They work by following `rel="prev"` and `rel="next"` in the
markup rather than by knowing what page they are on, so a new kind of
previous/next link is picked up by saying so in its HTML. `b` goes to the blog
index from anywhere, and from page four of it to page one.

The post `j` and `k` land on is marked with a `post-cursor` class, and that is
what draws the ring around it rather than the site's `:focus-visible` rule.
`:focus-visible` is not a state but a guess, made independently by each browser,
about whether the reader is navigating by keyboard, and browsers disagree about
programmatic focus in particular — Safari generally decides it does not count,
so there the cursor moved with nothing to show for it. The ring is the same
ring; a reader tabbing through the list still gets it from `:focus-visible` as
before, and the class only guarantees it for the keys that move focus without
being asked to. It is cleared by the element that carries it, on blur, so focus
leaving by any route takes the mark with it.

Escape leaves the search box for the results. The search page focuses its box
on arrival, which is what a reader who came to type wants, but it also meant
`j` and `k` typed letters and Tab was the only way out; now the keyboard route
runs end to end — `/`, the query, Escape, then `j`, `k` and Enter. An empty box
has nothing to move to, so Escape there is left to the browser.

The list is also a button in the footer, so nobody has to know
a shortcut to find the shortcuts; it closes on Escape, on Close, or on a click
outside it. Keys are ignored while typing in a field, and
any Ctrl, Cmd or Alt combination is left to the browser. Everything they do is
something the page already offers to a mouse. `src/lib/shortcuts.ts` holds the
table; the dialog is generated from it, so the documentation cannot drift from
the behaviour.

## Related posts

The foot of a post first lists the posts that link to it, under "Mentioned in",
newest first, so a reader can follow a note back to the ones that build on it.
A link counts with or without words of its own, `[](/blog/a-post)` or
`[as I wrote](/blog/a-post#method)`; a link from an unlisted post does not. The
build records each post's links as it compiles it, and the page works the list
out from those, so it costs no request.

Then it lists up to four others, ranked by what they share: the
same category counts for as much as three shared tags, being the coarser and
more deliberate signal, and ties go to the newer post. A post sharing neither a
tag nor the category is not shown — adjacent is not related. The ranking is a
pure function, `rankRelated` in `src/lib/post-builder.ts`.

## Search

Client-side, over titles, tags, author names, summaries and full post text,
using Fuse.js. The text of the archive is a separate chunk fetched the first
time someone searches, so it is not part of what every other reader downloads.

Tokens shorter than six characters must match literally; longer ones are
matched fuzzily. So `notaton` still finds "Notation" while `seed` does not match
every post containing the word "see". The query is mirrored into `?q=`.

## What a reader gets on a post

Beyond the text: a rule across the top of the window showing how far through
the article they are, measured against the reading matter rather than the whole
page, so it fills as the prose ends rather than after the comments. It is
`aria-hidden` — it repeats what the scrollbar says — and it renders at zero
width with no JavaScript, which is the same as not being there.

Each heading from `h2` down carries a link icon. Clicking it copies that
section's full URL to the clipboard and sets the hash, which is what someone
wants when citing or sending one part of a long post. It stays a real link, so
a middle click still opens it in a tab.

The foot of the post has share links for LinkedIn, X, Bluesky and email, and a
button that copies the canonical URL. They are ordinary links built when the
page is rendered: no share widget, no third-party script, and nothing that
counts who clicked. Deleting `<ShareLinks post={post} />` from
`src/pages/PostPage.tsx` removes them.

## Print and PDF

The share row carries a Print button, which opens the same dialog as a
browser's Save as PDF. Before it opens, every collapsed `details` is expanded —
a contents list or a citation folded shut prints as a blank line — and closed
again afterwards. The listeners are on `window`, so Ctrl-P gets the same
treatment as the button.

What paper gets: no navigation, comments, share row or progress bar; the light
palette whatever the reader chose or their system asks for; the target of every
external link printed after it, while in-page links are left alone; the post's
own URL under the title, since a printout has no address bar; and figures,
tables, code blocks, the citation and the revision list kept from breaking
across a page, with orphans and widows held at two lines.

## Typography

The body face is Source Serif 4, vendored under `src/styles/fonts/` rather than
loaded from a CDN, so no reader is announced to a third party. Two variable
files, roman and italic, cover every weight the site uses in basic Latin —
about 100 kB together, against the ~300 kB of KaTeX faces the math already
needs. Latin Extended (Ł, ő, č) and Greek are separate files that a page
fetches only when its text uses them, and the prerenderer preloads them on
those pages; maths symbols and arrows are in none of them, so they belong
inside `$…$`.

The basic Latin roman, which is nearly all of every page, loads with
`font-display: optional` and is preloaded. A page it has not reached within
about 100ms of the first render stays in the system stack (Iowan, Georgia) and
the next one has the file from the cache; with `swap` the text changed width
under a reader who had already started, which rewrapped lines and moved
everything below them. The italic and the two extra subsets `swap`: they are
fetched when a page first needs them, and Chrome never uses an `optional` face
that arrives after the page has rendered.

Source Sans 3 is vendored beside it, roman only, ~29 kB, and is used by nothing
but prerendered diagrams — the site's sans is still the system stack. Mermaid
cuts each label's box to the face it measured at build time, so the renderer
and the reader have to agree on one or the labels are clipped; see
`src/styles/fonts/README.md`. Only routes that actually contain a diagram
preload it, which the prerenderer decides from the rendered HTML.

Code is set in JetBrains Mono, vendored too, about 40 kB for the roman a page
with code fetches. Before it, code was in the reader's own monospace face
(SF Mono, Menlo, Consolas, or whatever Android and Linux had), so a listing's
width and whether `0` and `O` or `l` and `1` could be told apart depended on
the machine. It is scaled to the x-height of the faces it replaced, so code
keeps its size against the serif, and ligatures are off for code, so `!=` is
two characters on screen as it is in the copy.

Prose runs the width of the column, about 80 characters on a laptop. It is
hyphenated, since on a phone the column collapses to about 340px, where
unhyphenated technical vocabulary leaves large holes.

Numbers that are data rather than prose — dates, tables, the archive column —
are set with `lining-nums tabular-nums`, because Georgia and its kin default to
old-style figures that do not align in a column.

Tables follow booktabs, the convention journals use: a heavy rule above the
header, a light one below it, a heavy one at the foot, and nothing between rows
or columns. Add `class="numeric"` to a cell to right-align a column of figures.

Inline math is set slightly larger than the surrounding text, because KaTeX
only ships Computer Modern and its x-height runs small against a text serif.
The shapes still differ; that is true of most printed papers too.
A comma or full stop written straight after inline math, `$x_i$,`, stays on
the formula's line; browsers would otherwise start a line with it.

Printing is styled rather than left to chance: the chrome goes, the palette is
forced light whatever the reader chose, external links print their target after
the text, and figures, tables and code blocks are not allowed to break across a
page.

### Another face for a passage

Two more faces are vendored for setting part of a post apart: EB Garamond, a
revival of Claude Garamond's sixteenth-century roman, and Libertinus Serif,
the maintained fork of Linux Libertine, which ACM's paper template is set in.
`font=` on any HTML element in Markdown picks one by name, block or inline:

```markdown
<div font="garamond">

A passage in EB Garamond. Markdown works inside, given a blank line after the
opening tag and another before the closing one.

</div>

A few words <span font="libertinus">in Libertinus</span>.
```

`font: garamond` in a post's frontmatter sets the whole post, title included.
`data-font` works the same as `font`, and the names are not case-sensitive. A
name the site does not have leaves the text in Source Serif, and the build
warns with the names it does have.

Only the serif changes: code stays monospace, maths stays KaTeX, and anything
set in the sans stays there. Each face is scaled with `size-adjust` in
`src/styles/fonts.css` to sit at the size of the text around it (Garamond
112%, Libertinus 108%; the reasoning is in that file), so a passage changes its
letters and not its size. A page downloads a face only when it has text set in
it, and the prerenderer preloads the basic Latin roman on those pages so the
passage does not reflow when the file arrives. Basic Latin and Latin Extended
are vendored for both, roman and italic; a character outside them comes from
Source Serif.

KaTeX's own Computer Modern is not offered for prose. Its files have no
kerning and no ligatures, which is fine for maths and shows in a paragraph:
"AV" and "To" sit apart.

To add a face: its `.woff2` files in `src/styles/fonts/` with their licence,
`@font-face` rules in `src/styles/fonts.css`, an entry in `SECTION_FONTS` in
`src/lib/fonts.ts`, and a `.font-<name>` rule in `src/styles/prose.css` that
sets `--serif`. A test checks the last three agree.

## Leaving a post

Two ways out appear in the corner once the header has scrolled away: back to
the top of the post, and back to the index. The header is not sticky, so
scrolling takes the site's name, its nav and the link back to the blog off the
screen together — while any of it is showing, the pair repeats what is already
there, and the moment it goes there is no way back that is not a scroll.
Measured on the built site, that is 130px in on a desktop and 155px on a phone,
about 2% of a long post.

Past the header they stay for the rest of the page, whichever way the reader
is going.

They followed the direction of travel for one revision — gone while scrolling
down, back on the way up — to keep them off the prose on a narrow screen. That
was the wrong trade twice over: scrolling down is reading, which is nearly the
whole visit, so the pair was missing exactly when it was wanted, which is the
thing moving it earlier was meant to fix.

What gives instead is the width of the pair. Below 80rem there is no margin
beside the column for a fixed control to live in, so it sits over the text
whichever corner it takes; what it can do is take up less of it. There the
labels are hidden and the two icons stand alone in 44px circles, 94px across
the pair — about a quarter of a 390px line, where the labelled version covered
well over half. From 80rem, the same width the contents rail appears at and for
the same reason, the margin is 272px and the labels are free.

`exitShown` in `src/lib/progress.ts` holds the decision in a 24px band either
side of the header's edge, so a reader parked on the boundary does not flip the
pair on and off — it animates as it arrives, and each flip would be a movement
at the edge of the eye.

They stay in the corner rather than hanging off the bottom of the contents
rail. The rail only exists above 80rem and only when it is switched on, so a
phone would need the corner anyway; its height follows the number of headings,
so buttons pinned beneath it would sit at a different place on every post and
halfway up the screen on a short one; and it scrolls inside itself when it is
long, which would carry them out of reach.

They stand in the corner opposite the contents rail, which is the one other
fixed thing on a wide screen they could reach. Top scrolls and moves focus to
`main`, which already carries `tabindex="-1"` for the skip link: scrolling
alone would leave a keyboard at the bottom of the document looking at the top
of it. The scroll is smooth unless the reader has asked for less motion, and
the pair is hidden on a window shorter than 26rem, where it would sit on the
words. On paper it is dropped.

## The contents of a post

Every post gets a contents list built from its `##` and `###` headings. Where
it stands is `contents` in `src/site.config.ts`:

```ts
contents: {
  wide: 'rail',   // 'inline' | 'rail' | 'both'
  side: 'left',   // which margin the rail stands in
},
```

`inline` is the collapsed list at the top of the post and nothing else, which
is how the site worked before this setting existed. `rail` moves it into the
margin beside the column and takes the collapsed one away. `both` keeps the
collapsed list where it is and puts the rail beside it: two navigations of the
same headings, which is offered because on a long post the one at the top is a
map and the one in the margin is a position.

The setting only applies from 80rem up, because that is where there is a margin
to stand in. The column is fixed at 46rem, so the space beside it is whatever
the window has spare: measured against the built site, 1280px leaves 272px each
side, 1194px leaves 229px, and 1024px leaves 144px. A 13rem rail and a 1.5rem
gap need the first of those. Below 80rem the collapsed list is the whole of the
contents whatever `wide` says, and the rail is hidden in CSS — which is also
why the collapsed list stays in the document in every mode. It is what a narrow
window shows, and what a reader with no JavaScript gets.

Below 80rem, a reader who has scrolled past the collapsed list still has the
contents within reach: a round button in the bottom corner on the rail's side
(opposite the Top and All posts buttons) opens the list from the bottom of the
window, with the section they are reading marked, and following a heading
closes it. The button arrives once the collapsed list has gone up out of view
and leaves if the reader scrolls back to it, so the two are never on screen
together. From 80rem up the rail does this job and the button is not shown,
except with `inline`, where there is no rail and the button stays at every
width. A post with fewer than three headings has no contents list and no
button.

`side` defaults to `left`. The rail is a map of the page and a page is read
from the left, so the margin the eye returns to is the left one; on the right
it reads as a sidebar of extras, which is what it is not. The rail's position
is measured from the centre of the window rather than from an edge, so it keeps
its distance from the text at any width instead of drifting towards it as the
window narrows.

### Marking the reader's place

The rail marks the section the reader is in, measured once per animation frame
on scroll and resize, the way the reading progress bar is. `currentHeading` in
`src/lib/contents.ts` does the arithmetic, which is where the two edges are.

Nothing is marked while the reader is above the first heading. A post that runs
six hundred pixels of prose before its first `##` is not in that section, and
lighting it there tells a reader they have missed something.

The last heading is the case every scroll-spy gets wrong. A heading near the
end of a document can never reach the marker — there is not enough page left
below it to scroll it that far — so it stays unlit however far the reader
reads. Reaching the bottom of the document counts as being in the last section,
whatever the arithmetic says.

A post with no headings renders no rail. On paper there is no margin to float
in, so the rail is dropped and the collapsed list prints as it always did.

## Logo

Four files in `src/content/`, all from `scripts/draw-logo.mjs`:

```
node scripts/draw-logo.mjs
node scripts/render-icons.mjs
```

`logo.svg` is the mark: a K on a frosted pane. `logo-icon.svg` is the same
drawing with the glass taken off, two flat colours. `logo-mark.svg` is the
letter alone in `currentColor`, cropped to the ink. `logo-maskable.svg` drops
the tile and runs the colour to the edges, for Android launchers that crop.

They sit in `src/content/` rather than `public/` because nothing links to them:
every place they are used inlines them. The social card takes `logo.svg` at
104px, which is one of the few surfaces here with room for the glass to be seen.

`headerLogo` in `src/site.config.ts` puts `logo-mark.svg` beside the site's name
in the header. It is off by default. The name is already set there in type, and
the mark beside it was one K too many on a site whose front page opens with a
signature — a geometric monogram and a script capital, close enough to invite a
comparison neither won. It also costs a slot: the header row fits about seven
entries, and with the mark in it the nav wraps a breakpoint sooner.

Turn it on and the mark is inlined in `currentColor`, so it takes the ink of the
title beside it and follows a manual light or dark choice, which an `img` could
not. It is sized in `em` against the name, so the two keep their relationship
when the type scales.

The letter is one path of three subpaths under `nonzero`, not three shapes.
Three overlapping shapes each at 80% stack to nearly opaque where they meet and
leave two seams across the junction; one path unions them into a single pane of
one thickness. It is written as a skeleton — a stem, a join, two arm tips — and
given width afterwards, so the proportions are five numbers rather than twelve
polygon corners, and the size and centring are measured off the result rather
than typed twice.

Two things in there were each a mistake first. Both arms used to leave the
stem's centre, where they spend half their width buried and what shows at the
junction is a lump as wide as both arms at once; they leave the right edge now.
And an upright cut across a sloping bar is longer than the bar is wide, so arms
that ended on the cap line put half that cut past it — eleven units of spike at
the top and the bottom, which is most of why the first draft read as a spider.
`armEnd` solves for where the skeleton has to stop for the finished arm to land
on the line.

The glass went through two wrong versions before this one, both of which came
out as a gel button. The lighting was not the problem: a solid tile with a shine
on it is plastic however the shine is drawn. What reads as glass is seeing
something through it, so there is something behind — a few saturated blobs —
blurred hard, with a white wash over them, and what survives is colour diffusing
through frost rather than a gradient painted on. The blur is done in the file
rather than left to `backdrop-filter` because a logo has to be one drawing that
is the same on a page, in a favicon, in a README and on somebody else's slide.

`scripts/render-icons.mjs` writes `public/favicons/` and picks a drawing per
size, which is the point of it: frost is a blur and a blur at sixteen pixels is
a smudge, so 16, 32 and 76 take the flat version and 180 upward take the glass.
An icon set is meant to be redrawn per size and this is the cheap way of doing
it. Each PNG is rasterised at its own pixel size rather than resampled down from
a big one, which is what left the old set soft.

`favicon.ico` is built in the same pass. It is a container rather than a format,
and modern readers accept whole PNGs inside it, so the 16, 32 and 48 renders go
in as they are. Neither script runs during `npm run build`: the output is
committed, and making it needs a browser.

## Favicon

`public/favicons/` holds the icon set, taken byte-for-byte from
<https://kiarashs.ir> so both sites present the same mark: a 16x16 and a 32x32
PNG, a 76x76 apple-touch-icon, and a multi-resolution `.ico` (16, 32 and 48).
They are declared in `index.html`, which the prerenderer leaves alone apart
from the title, so every page carries them. Vite adds the deployment's base
path.

## Banners and video

A post can open with a picture or a video. `banner:` in its frontmatter is the
whole of it for most posts:

```yaml
banner: /figures/rig.jpg
```

The crop is fixed rather than taken from the file, so a run of posts opens the
same way whatever shape their artwork is. A picture is cropped to 3:1 and a
video is shown at 16:9. The difference is measured rather than chosen: the
column is fixed at `--wide: 46rem`, so a banner's height follows the column and
not the window, and on a 1280x800 screen a 16:9 banner puts the opening
sentence at 911px — past the fold, along with the series box and the contents.
At 3:1 it lands at 751px and stays on screen. Cropping a picture to get there
costs nothing; cropping a video costs the picture, so a video keeps its shape
and its cost.

The longer form sets the rest:

```yaml
banner:
  src: https://youtu.be/dQw4w9WgXcQ
  alt: Ten seconds of the sampler running
  title: Recorded in the lab, March 2026
  poster: /figures/rig-still.jpg
  autoplay: false
  ratio: 21 / 9
```

`src` is an image, a video file, or a YouTube link — a watch link, a share
link, an embed or a short, with a `?t=` kept if the link was copied at a
particular moment. `alt` is what a reader who cannot see it is told; left out,
the banner is decoration and a screen reader skips it. `title` is the tooltip a
pointer gets on hover, on all three kinds, and it is deliberately not filled in
from `alt`: a tooltip cannot be reached by keyboard, never appears on a touch
screen, and is read on top of the name the element already has by some screen
readers. It is the place for an aside — a credit, a date, where the picture was
taken — and not for anything the reader needs. `autoplay` applies to video
only, plays muted and looping, and is held back from anyone whose system
asks for less motion, who gets the first frame and the controls instead.
`ratio` overrides the crop.

The banner renders above `.post-reading` rather than inside it, so scrolling
past a photograph does not count as progress on the reading bar. A `src` that
is not a picture, a video file or a YouTube link is dropped and the build says
so, as are `autoplay` and `poster` written on a picture.

### Video in a post

An image whose path is a video is a player, numbered and captioned like any
other figure:

```markdown
![A run of the sampler](/posts/my-post/clip.mp4)

Caption: Ten seconds at the start, sped up.
```

A YouTube link works the same way:

```markdown
![The talk](https://youtu.be/dQw4w9WgXcQ)
```

Markdown has no syntax of its own for video, and a bare link on its own line
cannot tell one you want embedded from one you want to link to. An image
pointing at an `.mp4` used to produce a broken `<img>`, so nothing that worked
before means something else now. An image inside a sentence is left alone, and
raw `<video>` HTML on its own line still works if you want the attributes.

### Audio in a post

A sound is written the same way, and plays in the browser's own player,
named by the alt text and numbered by a caption like any figure:

```markdown
![An interview with the author](/posts/my-post/interview.mp3)

Caption: Ten minutes on how the data was collected.
```

`.mp3`, `.m4a`, `.aac`, `.ogg`, `.oga`, `.opus`, `.wav` and `.flac` are read
as sound. A browser that cannot play the file shows a link to download it.

### A map in a post

A place is written as an image too, with a `geo:` address or an
OpenStreetMap link copied from the address bar:

```markdown
![Azadi Tower, Tehran](geo:35.6997,51.3380?z=15)

![The field site](https://www.openstreetmap.org/#map=13/35.70/51.39)
```

`z` is the zoom, 15 if it is left out. The page shows a card with the place's
name and coordinates, which asks nothing of OpenStreetMap; pressing it loads
the map in its place, with a marker on the spot. With no JavaScript the card
is a link to the place on OpenStreetMap, and on paper it is the name and the
coordinates. A caption numbers it as a figure.

### What YouTube is told

Nothing, until the reader clicks. The build draws the video's own still with a
play badge over it; `PostBody` answers the click by swapping in the player, and
that is the first request the page makes to Google. With JavaScript off the
still is a link to the video on YouTube. The embed goes to
`youtube-nocookie.com`, which holds off on the advertising cookie until the
video plays, and `rel=0` keeps the suggestions at the end to the same channel.

The still itself is the exception: it comes from `i.ytimg.com`, so a page with
a YouTube video on it makes that one request before anyone clicks. A `poster:`
of your own avoids it. It also covers the other gap — `maxresdefault` is the
only size worth putting across a text column and the one YouTube does not
always have, since a video uploaded below 720p has none.

`autoplay: true` on a YouTube banner is the other exception: it loads the
player on arrival, which means the request happens whether or not the reader
wanted the video. It is muted, because every current browser blocks an unmuted
autoplay outright.

### Embedding another page

An `<iframe>` written on its own line in a post fills the column and keeps the
shape its `width` and `height` give it:

```html
<iframe
  src="https://www.openstreetmap.org/export/embed.html?bbox=…"
  width="800"
  height="400"
  title="The study area"
></iframe>
```

That one is 612×306 on a desktop and 350×175 on a phone. The build reads the
two attributes into an `--embed-ratio` on the element, since a stylesheet
cannot read an attribute as a number, and `.embed-frame` in prose.css sizes it
from that; with no numeric size it is 16:9. A `height` in the iframe's own
`style` is kept, for a page that needs a fixed one. The build also makes it
`loading="lazy"` unless the post says otherwise, and print leaves it out.

A frame has a hairline border in the rule colour, so a page whose background is
close to this one's does not run into the post. For one meant to read as part of
the post, a chart or a demo drawn on the same paper, write `frameless` on the
iframe, `<iframe frameless src="…" title="…">`, and it has no border and no
placeholder colour while it loads. The attribute is read by the build and taken
off.

Give every iframe a `title`: it is what a screen reader announces. For
YouTube use the video syntax above instead, which asks nothing of Google until
the reader clicks.

### The social card

A post with a picture for a banner gets it as a band across the top of its
1200x630 card, with the title below on the site's own background; posts without
one keep the drawn card unchanged. The banner is read from `public/` and
inlined, so the card renderer needs no network — a banner hosted elsewhere, or
a YouTube still, is skipped rather than fetched.

It went behind the type first, under a black scrim. That cannot promise
contrast it does not know the artwork of: measured against a white pixel of the
banner, white title text reaches 3.7:1 even at 72% black, and the byline 3.0:1,
both below what the plain card gets by simply not sitting on top of a picture.
The band keeps the artwork and keeps the type at 10.7:1.

On paper the banner is dropped and a player prints as its still, if it has one,
with the caption kept so a post that says "see Figure 3" still has one.

## Install to home screen

The build emits a `site.webmanifest` and a service worker, which together let a
browser offer to install the site. On Android and desktop Chrome that means an
install button; on iOS, Share → Add to Home Screen. The manifest is generated
from `src/site.config.ts` with relative `id`, `start_url`, `scope` and icon
paths, so a subdirectory deployment needs no edit.

```ts
pwa: {
  enabled: true,        // off writes no manifest and no worker, and retires
                        // the one a returning reader already has
  display: 'minimal-ui',// or 'standalone', which drops the back button
  theme: 'light',       // which theme the installed window is dressed in
  shortcuts: [],        // empty takes the first three header links
},
```

`display` decides what the installed window looks like. `standalone` is its own
window with no browser chrome; `minimal-ui`, the default here, keeps back,
forward and reload, which on a site made mostly of links to its own pages is
the more useful of the two. A manifest's third value, `browser`, is not offered
because it tells the browser not to bother installing anything.

`theme` is one value rather than two because a manifest has no media query. A
browser reads `theme_color` and `background_color` when the app is installed
and dresses the window in them from then on, whatever the reader's system is
set to; the pages inside still follow it. The two hex values live in
`THEME_COLORS` in `src/site.config.ts`, alongside the `theme-color` tags in
`index.html` that do the same job for a tab.

`shortcuts` is the menu a long press on the installed icon opens. Left empty it
takes the first three links of the header nav, which costs nothing to maintain
and cannot name a page that is switched off. A written list replaces them, in
the order given:

```ts
shortcuts: ['/blog', '/news', '/about'],
```

Each has to be a page the site renders. One that is not gets a warning at the
end of the build, because a shortcut is only ever seen after the site is
installed and its author is the least likely person to find it broken.

Icons live in `public/favicons/`: 192 and 512 for launchers, a 512 maskable
version on a black ground for Android's adaptive shapes, and a 180 apple-touch
icon. The largest artwork available upstream was 150px, so the big sizes are
resampled from it — a vector or a larger original would be crisper.

`scripts/prerender.mjs` writes the worker, naming its cache after a hash of the
built asset filenames, so a deploy that changes anything invalidates the old
cache and one that changes nothing does not. Navigations go to the network
first: a reader who is online never sees a stale page. Everything else is
cache-first, which is safe because the build gives assets hashed names.

### Offline

Measured against a real build with the network cut, a page the reader has
already visited comes back complete and styled. A page they have not visited
gets the cached front page as its shell, and the router draws the rest on the
spot — which works as far as the route's own chunk, since the build splits
every page and every post body into one. `/blog` renders that way; a post
nobody has opened cannot, and gets the site's own "This page could not be
loaded" under the right URL rather than a blank screen.

Getting that far took a fix worth knowing about if you touch either half. A
chunk that will not load because there is no network is indistinguishable from
one a deploy replaced, and the cure for the second — unregister the worker,
empty the cache, reload — is the worst possible answer to the first: it throws
away the only copy of the site the reader still has and leaves them on the
browser's own error page. `canRecover` in `src/lib/recover.ts` holds it back
while `navigator.onLine` is false, and `RouteBoundary` hides its Try again
button until the connection is back.

The worker is registered only in a build; in development it would serve
yesterday's bundle back to you.

### Turning it off

Set `pwa.enabled` to `false`. The build then writes no manifest and no worker,
and leaves the install tags out of every page.

That alone would not retire an installed copy, which is why there is more to
it. A worker that is already running keeps running: it checks for an update
about once a day, and an update that answers 404 leaves the old worker in
place rather than removing it. So the page says so itself. `syncServiceWorker`
in `src/lib/pwa-client.ts` runs on every load, and with the feature off it
unregisters every worker and deletes every cache named with the worker's
prefix. One visit is enough; the visit after that has nothing left to do.

## Optional pages

`features` in `src/site.config.ts` turns whole sections on and off:

```ts
features: {
  home: false,           // a front page for the site; moves the blog to /blog
  blog: true,            // the posts and every page made of them; off needs home
  about: true,           // /about, from about.md plus the author cards
  publications: false,   // /publications, generated from publications.bib
  archive: true,         // /archive, every post grouped by year
  categories: true,      // /categories and the shelves in siteConfig.categories
  projects: false,       // the Projects group in nav; see above
  research: false,       // /research, what you work on and where it is going
  slides: false,         // /slides, talks and their materials
  contact: false,        // /contact, from contact.md plus your profile links
  news: false,           // /news, every entry in news.ts grouped by year
  people: false,         // /people, the group by role, then its alumni
  openings: false,       // /openings, open positions and how to apply
},
```

These are pages, so this is where pages are switched. Installing the site is
not a page and has a switch of its own, `pwa.enabled`; so do comments, the
notice and analytics.

A feature that is off has no nav entry, no route and no prerendered page, and
does not appear in the sitemap. The page is absent from the built site rather
than hidden with CSS. Nav visibility, routing and the prerendered route list all
read the same flag, so they cannot fall out of step.

Categories reach further than the rest, marking up individual posts: with the
flag off the chip above each title goes as well, the per-category feeds are not
written, and related posts fall back to ranking on shared tags alone.

### Where a nav entry appears

Separately from whether a page exists, `place` on a nav entry says where its
link is shown — `'header'`, `'footer'` or `'both'`, and the header if unset:

```ts
{ label: 'Archive', to: '/archive', feature: 'archive', place: 'footer' },
{ label: 'Tags', to: '/tags', place: 'both' },
```

The two questions are worth keeping apart. `feature` decides whether the page,
its route, its feed and its place in the sitemap exist at all; `place` only
moves the link, so an entry sent to the footer keeps everything else it had.
Archive ships there by default: it is a page worth being able to reach and not
one worth a slot in the top row, which by then had eight entries in it. About
ships as `'both'` — the page answers "who is this", which is worth a slot up top
and worth repeating at the foot of a page somebody has read to the end of.

Both places read the same list. Tags, Search and About were previously written
out once in the nav and again by hand in the footer, which is the kind of
duplication that survives until someone edits one of them; they are now
`place: 'both'` and the footer renders whatever the config says.

A group cannot go in the footer. It is a label with a popover under it, and a
line of footer links has nowhere to open one, so `navFor('footer')` drops groups
rather than flattening them — flattened, the label that explained the links is
the one thing that goes missing.

Prose is written once and the flags move under it, so a link in a post or on the
front page that points at a page a flag has taken away is unwrapped by
`plugins/feature-links.ts` — the anchor goes, the words stay. Turn `about` off
and `home.md`'s "More [about me](/about), or on my profile" renders as "More
about me, or on my profile", with the sentence intact and no link to a 404.

One wrinkle: the page component still ends up in the bundle as an unreferenced
chunk that no reader ever fetches. The flag is read at runtime, so the bundler
cannot prove the import is dead.

## A site without a blog

`blog: false` takes the posts away and every page made of them: the index and
its numbered pages, each post, tags, categories, the archive and search. Their
routes are not built and not in the sitemap, `feed.xml` and the tag and
category feeds are not written, the feed link leaves the header, the footer and
each page's `<head>`, and no social card is drawn for a post. The Markdown in
`src/content/posts/` stays where it is, and a build ships none of its text:
every post is stubbed the way a draft is, so turning the blog back on is the
one change needed to bring it all back.

It needs `home: true`. Without a home page the blog is the front page, and
there would be nothing at `/`; with both off the blog stays on and the build
says why.

Everything else adjusts rather than disappears:

- Nav entries that point into the blog go, whatever feature they name: the Blog
  entry, Tags, Search, Archive, Categories, and any link to a post, inside a
  Projects group too.
- Author pages stay, since the People page and the research areas link to
  them. They show the bio and profile links without a post list.
- The research page leaves each area's tags off, since they link to tag pages,
  and the build says so once per area.
- The keyboard shortcuts about posts go (`/`, `j`, `k`, `[`, `]`, `b`),
  leaving `t` and `?`.
- The not-found page points at the front page instead of the post list.
- Discussions are left as they are: `lock-discussions.mjs` skips, so a thread
  keeps the lock it had.

Links into the blog from your own content are yours to change. The build names
each news entry and a notice that links to a blog path, and warns about a notice
whose `on` names only `blog` and `post`. For Markdown pages such as
`home.md` and `about.md`, the link check in the deploy workflow fails on a link
to a page that is no longer built, and names the page it was found on.

## Why the prerender renders synchronously

Every route component is `lazy` in `src/App.tsx`, which is right for a reader:
KaTeX, highlight.js and the search index belong on the routes that use them, not
in the first request. It was wrong for the build. React's streaming prerender
writes the shell as it goes, and a Suspense boundary it cannot finish before the
shell is flushed gets its fallback written there instead, with the real markup
appended afterwards in a hidden block and a script to swap the two over.

That page is whole only for a reader running JavaScript. With scripts off, the
front page and every post rendered as the word "Loading…" and nothing else — the
name, the signature, the portrait and the entire article were all in the file,
in a `hidden` div nothing was going to reveal. It took the front page's inlined
signature to tip `/` over the threshold: comment the `Signature` out and the same
page prerendered complete.

Three changes, and the point of all three is that nothing suspends during a
build:

`src/lib/page-registry.ts` holds the route components the server already has.
`entry-server.tsx` imports the pages for real and registers them; `App` asks for
the registered one and falls back to the lazy one. The map stays empty in the
browser, so the reader's bundle still splits.

`src/lib/resource.ts` is the same idea for content. `use(promise)` is what a
reader needs and the opposite of what the build needs, so a resource keeps the
value beside the promise: warm it once and `useResource` reads it without
suspending. `entry-server.tsx` warms `home.md`, `about.md`, `contact.md` and
every post body before it renders anything.

With nothing left to suspend, `render` uses `renderToString` rather than
`prerenderToNodeStream`. The streaming renderer has no work to do on a tree that
never waits, and the synchronous one cannot defer a boundary it has no reason to
defer, so the file it writes is the whole page.

The check that matters is `grep -rl 'class="empty">Loading' dist --include=index.html`,
which should find nothing. A page that starts suspending again will show up
there, and in `div hidden id="S:`.

## Dates after a deploy

A few things on the site are shown until or from a date: the notice (`until`),
the front page's news (`home.newsFreshMonths`), open positions (`deadline`) and
the year in the footer. The prerendered HTML is written on the day of the build,
and a reader may arrive weeks later. Each of these is worked out twice, by the
build and then in the reader's browser, so a notice that expired since the last
deploy is gone for the reader without waiting for the next one.

The browser's first render uses the build's date, because hydration has to
match the HTML or React throws error #418, discards the markup and draws the
page again. The reader's own date takes over immediately after
(`src/lib/today.ts`). Until the script runs the reader sees the build's answer,
so an expired notice can show for a moment on a slow connection, and with
JavaScript off it stays until the next deploy.

Posts are the exception. Which posts exist is fixed at build: one dated ahead
ships as an empty stub, so no reader's clock can publish it early, and every
list uses the build's date. A queued post appears with the first deploy on or
after its date.

The deploy workflow runs on every push and also once a day, at 00:07 UTC, so a
post queued for Tuesday goes live early on Tuesday without a push, and an
expired notice or closed position leaves the HTML itself, which is what a
reader without JavaScript and a search engine see. GitHub switches off a public
repository's scheduled workflows after 60 days with no activity on it; a push
or re-enabling the workflow under Actions turns it back on.

The Markdown plugin and the two Vite builds each take the date when they start.
Both workflows set `BUILD_DATE` once, as `YYYY-MM-DD` in UTC, so a build that
runs across midnight agrees with itself. Set it locally to build as of a given
day.

## When a deploy lands under an open tab

Every chunk is hashed, so a deploy replaces all of them. A tab that was open
across one then asks for files that are gone, and GitHub Pages answers a missing
asset with `404.html` — an HTML body where the browser expected a module. It
refuses it, the route fails to render, and the reader gets "This page could not
be loaded".

`src/lib/recover.ts` catches that. Vite reports the chunks it preloads as
`vite:preloadError`; a plain `import()` the preload helper did not wrap arrives
instead as an unhandled rejection, and anything that gets as far as a render is
caught by `RouteBoundary`. All three route to the same recovery, which
unregisters the service worker and empties its caches before reloading. The
clearing is the part that matters: the worker may still be serving the build
that asked for those chunks, so a plain reload can fail exactly the same way.

One attempt, then a minute's silence, so a chunk that is missing for some other
reason cannot put the page in a reload loop. After that the message stands, and
its button forces another attempt.

## A blog, or a site with a blog in it

`home` decides which of the two this is. `blog` decides whether there is a blog
at all; see [A site without a blog](#a-site-without-a-blog).

Off, the blog is the site. Its index is the front page at `/`, numbered pages
are `/page/2`, and posts are `/posts/<slug>`. That is the default, and nothing
about it has changed.

On, the site gets a front page of its own and the blog moves aside whole: the
index to `/blog`, its pages to `/blog/page/2`, and posts to `/blog/<slug>`. The
list and its items stay in one branch of the URL tree rather than two. Nothing
in the code writes either shape by hand — `postPath`, `blogIndexPath` and
`blogPagePath` in `src/lib/routes.ts` are the only places that know, and links,
canonical URLs, the feed, the sitemap, the prerendered route list and the giscus
comment key all read them.

The front page is one screen: a greeting and your name at display size, the
tagline, and the two or three sentences in `src/content/home.md` that point at
everything else. No list of posts under it — the blog has its own index and the
nav is one click away.

The footer sits below the fold rather than at the bottom of that screen. Ending
the window on the copyright rule read as the bottom of the site to a reader who
had not scrolled at all. `--banner-overhang` on `.page--banner` is how far past
the window the column runs, and it has to be larger than the footer is tall —
at 11rem the rule lands 36px below the fold on a 390×844 phone and 58px below
on a desktop. The banner itself does not move: `.site-main` is `flex: 1`, so its
box grows by the whole overhang while its bottom padding grows by the same
amount, which leaves the content box it centres in exactly where it was. Change
one of the two and the name drifts down the screen. The height is `100svh`, not
`100vh` — on a phone `vh` is the window with the address bar retracted, which is
not what a reader is looking at on arrival, and the footer would show through
until they scrolled.

The header goes bare on that page, dropping its own copy of the name and the
tagline and leaving the nav, since the name is already the largest thing on the
screen.

`home` in the config carries what the banner says:

```ts
home: {
  greeting: 'Hi, I am',   // runs into your name; empty for no lead-in
  tagline: '',            // the line under the name; empty uses the site's
  description: '',        // what a link to `/` previews as; empty uses the site's
  profileLinks: true,     // ORCID, Scholar and the rest, under the lines
  nameStyle: 'signature', // 'signature' writes the name; 'text' sets it as type
  nameStyleRandom: true,  // text or signature by chance each visit; nameStyle without scripts
  butterfly: true,        // a butterfly that lands on the name's last letter
  butterflyNote: { title: 'Why a butterfly?', text: '…' }, // its popover; empty text for none
  nameText: '',           // the words for 'text'; empty uses the site's title
  signatureFile: 'signature-damion.svg', // which drawing 'signature' writes, in src/content
  signatureTilt: -3,      // degrees, the way a signed page is never square
  avatar: '/avatar.jpg',  // a portrait beside the text; empty for words alone
  news: 3,                // dated one-liners under the lines; 0 for none, /news unaffected
  newsRows: 3,            // entries the block stands at before it scrolls; 0 to grow
  newsFreshMonths: 12,    // months of silence before the block retires itself
  latestPosts: {          // the list behind {{latest_posts}} in home.md
    enabled: true,
    count: 3,             // posts, newest first
    title: 'Latest posts',
    dates: true,
    summaries: false,
    allPostsLabel: 'All posts', // the link to the blog index; empty for none
  },
  selectedWork: {         // cards for a few papers, under the introduction
    enabled: true,
    title: 'Selected work',
    count: 4,             // cards at most
    keys: [],             // BibTeX keys in order; empty uses selected = {true}, newest first
    allLabel: 'All publications', // the link to /publications; empty for none
    linkTo: 'publications', // or 'paper': the DOI, arXiv page or url, in a new tab
  },
},
```

`home.nameStyle` is how the name after the greeting is written, and one word
switches it. `'signature'` draws the file `signatureFile` names and writes it
out as if by pen (below), and a click writes it again. `'text'` sets the name as type, which a visitor reads
at a glance: on the same line as "Hi, I am" and at the same size, set apart by
a heavier weight and a stroke of the accent drawn under its lower half the way
a highlighter runs under a name. A one-word name keeps the heading at full size.
A longer one sets it a step smaller, so the greeting and a two-word name fit on
one line from a tablet up; a phone breaks after the first name. The stroke draws itself in once the page has settled, and is
simply there for a reader who asks for less motion. `nameText` is the words,
the site's `title` when empty. Either way the heading's text is your full name,
for a screen reader and a search engine.

Behind the name and the portrait sits a soft light that fades to the plain
page before the edges: a dawn of peach and rose on the light theme, the same
in embers on the dark one. The page opens without it, and it
opens out from the butterfly as she lands, once a visit, and stays; with
`home.butterfly` off it is there from the start. Only the front page has it; its
colours and strength are in `scripts/dawn.mjs`; run `node scripts/draw-dawn.mjs`
after changing them, which writes the gradient in global.css from them. `src/lib/dawn.ts`
draws it pixel by pixel, on the graphics card while it opens, since a gradient
this faint shows rings; the `grain` in the same file is what keeps them away on
screens that show fewer shades. `display: none` on `.banner::before` takes the
light away.

`home.nameStyleRandom`, on by default, picks one of the two by chance on each
visit, an even split. Both headings are written into the page, and a script in
the head of every page sets `data-name-style` on the root before anything is
painted, so the stylesheet shows the picked one and neither flashes up first.
The pick holds until the reader loads a page afresh. With scripts off,
`nameStyle` is the one that shows. Off, `nameStyle` is always the one.

`home.butterfly`, also on by default, sends a butterfly in once the name is
written: a golden monarch, black-veined, with a black border dotted in white,
drawn in `src/components/ButterflyDrawing.tsx`. It crosses the page from the
left at about the name's height, fluttering, drops onto the top of the name's
last letter (the "h" of Kiarash) and rests there, beating its wings twice
every few seconds. As it touches down, three thin rings of the accent spread
from it one after another, each fainter, as on water, a hint that it is there
to be pointed at; once per landing, never on a return to the front page. It is 0.8 of the name's size and never
under 37px, so on a phone, where the name is smaller, it keeps the size that
shows its pattern. On the dark theme it has a soft, steady gold glow, as if it gave
off light; black edges on the near-black page would otherwise lose its outline. The light theme keeps a
plain shadow under it.

- With the name as type, it sets off as the stroke under the name starts, and
  lands on the letter's ascender, found from the font's own measurements.
- With the signature, it lands a moment after the last ink is down, on the
  highest point of the last letter's outline: the last glyph that rises above
  the baseline, so Damion's smile under the name is not taken for it. A click
  that writes the name again sends it off, and it comes back when the new ink
  is down.

Once it has landed, it beats its wings at its flying speed for as long as a
mouse rests on it, and a click, a tap or the keyboard's focus gives it a short
burst of the same beats; it stays in place either way, and none of it plays
for a reader who asks for less motion. Pointing at it, focusing it or tapping
it also opens `home.butterflyNote` in a popover above it: a title and a few lines
saying why it is there. A tap elsewhere or Escape closes it. The resting
butterfly is a button named by the note's title, with the note as its
description; flying, it takes no pointer and no focus. With an empty `text`
it is decoration instead, hidden from screen readers.

`src/components/Butterfly.tsx` flies it along the path `flightPath` in
`src/lib/butterfly.ts` works out. A reader who asks for less motion, or who
comes back to the front page from another, finds it already resting with its
wings still. With scripts off there is no butterfly.

`{{latest_posts}}` in `src/content/home.md` puts a small chevron button where
it stands, and behind it a list of the newest posts: title, date, and a link to
the blog index. The front page ships with it after "my blog". The chevron turns
over while the list is open, and a space before the placeholder is kept as a
no-break space, so the button never starts a line on its own. Hovering the button opens
the list, and so does focusing it from the keyboard, with Tab moving into the
links and Escape closing it; on a phone a tap opens it and a second tap, or one
anywhere else, closes it. It is built into the page's HTML, so it works before
any script runs. Take the placeholder out of `home.md`, or set
`latestPosts.enabled` to `false`, and nothing shows; written inside backticks it
is left as text. Unlisted posts and drafts are never in it, and with the blog
switched off it is empty and the placeholder goes.

Selected work is a row of cards between the introduction and the news, one per
paper: its teaser at the top, then the title, venue and year, the whole card a
link to the paper's entry on the Publications page. The card turns into the
entry on the way there: its teaser and title fly to where the entry's are
while the rest of the page cross-fades, with the View Transitions API, in a
browser that has it (Chrome, Edge and Safari 18 do), and the page scrolls to
the entry. Elsewhere, and for a reader who asked for less motion, the link
simply goes there. `linkTo: 'paper'` sends a card to the paper itself instead
(the DOI, the arXiv page or `url`, in a new tab), with no transition; a card
whose entry has no link goes to the Publications page either way. Mark an entry in
`src/content/publications.bib` with `selected = {true}` and it is a card; the
newest come first. To choose the order yourself, list the keys in
`selectedWork.keys` instead, and those are the cards whether marked or not.
An entry without a teaser shows its year in the picture's place. A video
teaser shows its poster and plays while the card is under the pointer or has
focus, so the front page is still until someone reaches for a card. On a
phone the cards are one row that swipes, with the next card showing at the
edge. The build warns about a key that is not in the file, and about a row
that is on with nothing in it.

`home.tagline` is the front page's own line. `siteConfig.tagline` describes the
writing and sits under the site title in the header on every other page, and on
the social card for the site's root; the front page usually wants to say
something about you instead. Leave it empty and the two stay the same string.

`home.description` is the same split one layer down, in the head rather than on
the page: `siteConfig.description` is what the blog is, and a link to `/` shared
anywhere previews a page about a person. Empty falls back to the site's.

`home.profileLinks` puts a row of links under those sentences — ORCID, Google
Scholar, GitHub, a CV, an email address, whatever the owner's record in
`src/content/authors.ts` fills in. They come from the same record the contact
page and every author card read, so an ORCID that changes changes once. Plain
links rather than the bordered chips the author cards use: those sit under a
post as one more block of furniture, and this row sits under two lines of light
type at display size.

One record, four rows, and `profileLinkKeys` says what each row shows:

```ts
profileLinkKeys: {
  home: ['github', 'orcid', 'email'],
  contact: [],
  authorCard: ['orcid', 'scholar'],
  people: ['scholar', 'github', 'email'],   // each card on /people
},
```

An empty list is every link the record holds, in the order `profileLinks` gives
them, which is what an unconfigured site gets. Name keys and those are the row,
read in the order you wrote — choosing what appears and choosing what comes
first are the same decision. The keys are the services in `authors.ts` plus `cv`
and `email`, which come from fields of their own, and a key an author has no
value for is skipped, so one `authorCard` list covers a co-author who has half
your profiles.

It is a display setting and stops there. The `sameAs` array in each page's
JSON-LD still names every profile in the record, because that array is what
tells a search engine your ORCID, your Scholar page and your GitHub account are
one person. A front page kept to two marks should not quietly cost you that, so
`structured-data.ts` reads the record directly and never goes through the
filter.

Each carries a small mark beside its name. A service with a logo of its own gets
that logo, from [simple-icons](https://simpleicons.org) (CC0-1.0, a
devDependency): ORCID's ring and GitHub's cat are what a reader recognises
without reading, and a hand-drawn approximation would be both worse and wronger.
The rest — a CV, a website, an email address, and LinkedIn, whose mark simple-
icons removed at LinkedIn's own request — get a stroked glyph on the same
24-unit grid as the feed link and the heading anchors.

The marks are checked into `src/lib/profile-icons.ts`, so the package is needed
only to regenerate them:

```bash
npm run icons     # rewrites src/lib/profile-icons.ts
```

`home.profileLinkStyle` decides what each link is made of:

```ts
profileLinkStyle: 'both',   // the mark beside the name (the default)
profileLinkStyle: 'icon',   // the mark alone, the name kept as a tooltip
profileLinkStyle: 'label',  // the name alone, as the row was before the marks
```

`icon` is the quieter row — eleven marks fit on one line where eleven marks and
their names take three — and it is the right answer for a short set of marks
everyone knows: GitHub, ORCID, LinkedIn, an envelope. It stops being the right
answer further down the record. Semantic Scholar's mark is not one a reader can
place, arXiv's is a stylised X, a globe standing for "website" could be a
language switcher, and LinkedIn's stand-in is a contact card rather than their
own mark. A reader hunting for one of those has to hover each one to read its
tooltip, which is slower than the word would have been.

Under `icon` the name stays in the markup for screen readers and becomes the
link's tooltip, and each mark sits in a chip: `--surface` behind it, a 1px
`--rule-strong` border at 4px, warming to `--link-rule` on hover. The edge is
what carries it — `--surface` is 1.06:1 against the page in light where the
border is 1.64:1, so the fill is nearly inert there and does its work in dark,
on a ground where a lift shows. That is the
author cards' chip, so the site keeps one answer for "a link that looks like a
control" rather than two. A mark alone has no edge and no weight, and on a page
this quiet it reads as a picture that happens to be there; the chip also takes
the target from 28×27 to 33×33, where 24×24 is the minimum a finger wants.

No chip under `both` or `label`. Beside a word the underline already says it is
a link, and a box around both would be the furniture this row exists to avoid.

The front page carries structured data: a schema.org `Person` with `sameAs`
pointing at those same profiles, which is what connects a name in a search
result to an ORCID iD. It is built in `src/lib/structured-data.ts` from the
owner's record, so a field the record does not fill in is left out rather than
published empty.

Each post carries a `BlogPosting` of its own — headline, summary,
`datePublished`, `dateModified`, its social card, its tags as `keywords`, its
category as `articleSection`, and the blog it belongs to. `dateModified` falls
back to the publication date, so a post that has never been revised says so
rather than leaving the question open.

The bylines are the join between the two. Every author is written as an `@id`
built from their author page, and the front page's `Person` carries the same
one, so a consumer merges them: the Kiarash who wrote a post and the Kiarash
with six profiles are one person rather than two who share a name. A co-author
with a page but no profiles resolves the same way.

Nothing else gets a block. An index of posts is a list, and a `Person` on every
route would claim each of them is one. A post's `doi` stays out too: it
identifies the paper the post accompanies, not the post, so `identifier` would
name the wrong thing.

`avatar` takes a path under `public/` or a URL. Put the file in `public/` and
name it here, and it is cropped to a circle beside the words, with one bright
arc travelling around the rim every six seconds. It takes the room the text
leaves, between 7rem and 13rem, and below 46rem it moves above the text, which
is the order a profile reads in. Reduced motion keeps the rim and stops the
highlight. Leave it empty and the front page is words alone.

The build writes a 416px WebP copy beside a file under `public/`
(`/avatar.jpg` becomes `/avatar-416.webp`) and the page shows that, since the
picture is never drawn wider than 208px. The original is left as it is, and
is still what the structured data points search engines at. The dev server
shows the original. A URL is used as given.

The front page also uses a wider column than the rest of the site, 56rem
against `--wide`'s 46rem, because it is not prose and the portrait would
otherwise take its width out of the words: at 46rem they were left about 45
characters, narrower than anything else here. The whole page widens together,
header and footer included, so the nav still ends on the line the portrait
does. Everything else keeps the reading measure.

The signature writes itself, at the pace of the "hello" Apple shows when a Mac
or an iPhone is first switched on. It is "Kiarash" set in Damion, a script by
Vernon Adams under the SIL Open Font License, revealed along the line a pen
takes through it: the K's stem from the top, then its arms, "iara" in one
movement, the s, the h, the dot, and last a smile underneath, thick where the
pen lands and thin where it lifts. It takes 6.6 seconds.

The pen does not move at one speed. It slows into every turn and runs along the
straights, which is the two-thirds power law from the motor-control literature
(Lacquaniti, Terzuolo and Viviani, 1983): a hand drawing a curve moves at a
speed proportional to the cube root of the curve's radius. Each stroke starts
and ends at rest, and travel back over ink already down goes three times as
fast, since nothing new appears. `scripts/pace-signature.mjs` works that out
from the pen path and writes it onto every run as `data-at`, `data-ms` and
`data-pace` (the share of the run drawn at each of 32 equal moments), and
`Signature.tsx` plays a drawing that carries them frame by frame, because a CSS
transition has one easing per element and cannot follow it.

A drawing without that timetable is written at one rate, and the rate was worked
out for `signature-typeset.svg`, the previous default: 5.5s, with the pen never
picked up and put down anywhere except between letters. Those durations are a
hand's, not a designer's. At this size the drawing is
close to life size on a desktop screen — 176px is about 4.7cm — and the pen
lays down 2347 user units of ink, 693px or 18.3cm of it, because script doubles
back on itself and the width is not the distance. Handwriting runs at a few
centimetres a second and a signature someone is taking care over is at the slow
end of that, so 3.9cm/s is 4.7s of writing. On top of that the pen covers 1181
units going back over strokes already down to reach parts of a letter it has not
written yet, at three times the speed, which is another 0.8s. Hence 5.5s, of
which 14% is the hand travelling rather than writing.

**The font is not in this repo, and must not be.** `src/content/signature-typeset.svg`
is the name set in Amsterdam Handwriting by Mayofont, whose free release says
"This demo font is for PERSONAL USE ONLY". Serving a font from a public site
distributes it to everyone who visits, which that licence does not cover. What
ships here is the output — the outlines of seven letters, which is a drawing,
not the typeface — and every letterform is baked into the SVG, so no font file
is fetched at any point. Thanks to Mayofont for the face; the full version and a
commercial licence are theirs to sell.

`scripts/set-signature.mjs` is what made it, and it needs your own copy of
whatever font you want the name written in:

```
node scripts/set-signature.mjs "~/fonts/Amsterdam Handwriting.ttf"
node scripts/trace-signature.mjs src/content/signature-typeset.svg 19
```

The Damion and Sacramento drawings are made the same way, from the fonts'
releases on Google Fonts, and then paced:

```
node scripts/set-signature.mjs Damion-Regular.ttf Kiarash src/content/signature-damion.svg
node scripts/trace-signature.mjs src/content/signature-damion.svg 22
node scripts/pace-signature.mjs src/content/signature-damion.svg

node scripts/set-signature.mjs Sacramento-Regular.ttf Kiarash src/content/signature-sacramento.svg 3
node scripts/trace-signature.mjs src/content/signature-sacramento.svg 12
node scripts/pace-signature.mjs src/content/signature-sacramento.svg
```

The OFL allows this, and as with the typeset one only the outlines ship. The
trailing 3 is an outline weight: a stroke drawn round every letter, which takes
Sacramento's hairline up to an even line.

The pacing step needs a plan, written per drawing in `pace-signature.mjs`,
because the tracer walks each glyph from wherever its walk happens to start:
Damion's K came out foot first and Sacramento's h from its exit stroke
backwards. A plan lists the pieces of the tracer's runs in writing order, which
run, from which point to which, and whether the pen is only going back over its
own ink. It names the runs by position, so it holds only for the trace it was
written against. Set and trace again before pacing; the script refuses a file it
has already paced.

It emits one `.ks-glyph` path per glyph rather than one for the word, which is
what makes the name arrive a letter at a time; a single path would be one shape
and would arrive all at once. Ligatures and kerning are on, because a script
face uses ligatures to make its joins meet. Its baseline is y=0, where the
font puts it, which is what `plugins/signature.ts` assumes when it works out
how far the box hangs below the line of type.

The drawing is fixed at 560 units wide rather than at a type size, because a
type size means nothing across fonts: an em is 2048 units in one face and 1000
in the next, and the same setting came out 584 units wide in one and 933 in
another. That matters twice. The mask width below is in user units, so it would
mean something different per font; and the tracer rasterises at six pixels per
unit, so a drawing half again as wide costs more than twice as much to thin.

Coordinates are rounded to a tenth of a unit, which at that width is three
hundredths of a pixel and saves a sixth of the file. Worth having, because the
file is inlined into the front page rather than fetched. How much there is to
inline is the face's doing and not the pipeline's: this one is 21KB and the
front page 31KB, where an ornate capital tried earlier was 65KB of outline on
its own.

The second command is the necessary half. A font gives filled outlines, and a
filled outline cannot be drawn stroke-wise: a dash animation on one traces
around the letter's contour rather than through it. `scripts/trace-signature.mjs`
derives a centreline and writes it into the file as `<mask id="ks-write">`,
which is what the letters are revealed through. It rasterises each glyph, thins
it to a one-pixel skeleton, and walks every branch of it, emitting one
`<path class="ks-pen">` per run — 21 for this name, of which 15 are writing and
6 are the pen going back over its own work. Run it whenever the artwork changes; nothing in `npm run build`
calls it, since the result is committed and deriving it needs a browser.

The trailing number is the mask width, and it belongs to the artwork rather than
to the script: the right value is the narrowest that leaves no ink behind, and a
face with thicker strokes needs more. 19 leaves 0 of 282,025 ink pixels
uncovered here; 18 leaves 42.

### Why the walk is one unbroken journey

A skeleton is a shape, and a shape does not know the order it was written in.
Everything below is about getting an order out of it that a hand would
recognise.

The walk never jumps. It used to: it covered every branch of a letter and simply
dropped the backtracks between them, on the reasoning that a pen going back over
finished work uncovers nothing and so reads as a stall. What it actually read as
was worse. The capital here has four limbs meeting at one junction, and dropping
the backtracks made it four separate pieces that landed in four different places
— the letter assembled rather than being written. The backtracks are kept now
and marked `data-retrace`, and `Signature.tsx` spends a third of the time on
them that it spends on writing. That is both the fix and the truth about
handwriting: a hand does move faster over a line it has already laid down.

At a junction the walk carries straight on rather than turning. Where a letter
crosses itself, the two strokes through the crossing are separate motions of the
hand and a pen does not turn the corner there. Straightness is judged five user
units out rather than from the step itself, because a step to one of eight
neighbours can only point eight ways — far too coarse to tell two branches of a
crossing apart.

Four more things in there were each a bug first. An eight-connected skeleton
makes every diagonal run a chain of little triangles, and the walk read each one
as a junction: one letter came out as 561 strokes until the redundant diagonals
were dropped, after which the K is 7. Taking only the longest path through the
skeleton left a capital's descender and upper swash untraced, which for a mask
means those parts are never revealed at all — so the walk covers every branch.
An SVG dash pattern restarts at every subpath, so twenty-one subpaths in one
path uncover the whole name at once; twenty-one elements, each waiting for the
ink before it, do not.

And a depth-first walk ends by unwinding its stack all the way home, which is a
long retrace over finished work: left in, every letter spent its last moments
walking back to where it began, and the word as a whole finished writing with a
second still to run. Trailing retraces are dropped — the pen stops where it
stopped writing. That is only safe because every retraced edge is guaranteed to
appear in some earlier writing run, which in turn is only true if no written
edge is ever folded into a run labelled a retrace. Getting that backwards took
3,201 pixels of the name out of the mask and stopped them being revealed at
all.

The walk carries its own stack rather than the engine's. Written as a recursive
function it goes one frame deep per skeleton pixel, and this capital's swash is
a single connected component of ten thousand of them in one face tried here: it
overflowed the stack outright. The iterative walk produces the same strokes — re-tracing the traced
signature after the rewrite gave back a byte-identical file — and does not care
how long a flourish is.

And a mask needs its region spelled out. Left to default it gets
-10%,-10%,120%,120%, and under `userSpaceOnUse` those percentages are of the
viewport but measured from user space's own origin, not from the viewBox's. A
name set from a font has its baseline at y=0 and all its letters above it, so
the default region cut two thirds of it away. The viewBox is the region that is
always right.

The repo carries five signatures, and `Signature.tsx` animates `.ks-pen` and
`.ks-stroke` alike, so any of them is one line of config:

```ts
signatureFile: 'signature-damion.svg',     // the default: Damion, paced, with a smile
signatureFile: 'signature-sacramento.svg', // Sacramento, paced, with a smile
signatureFile: 'signature-typeset.svg',    // set from a personal-use font
signatureFile: 'signature-script.svg',     // drawn as pen strokes
signatureFile: 'signature.svg',            // traced from a real signature
```

Only the chosen file is built into the page. `plugins/signature.ts` reads it
and works out the two proportions `.banner__signature` sizes the box with: the
aspect ratio, from the viewBox, and the share of the drawing that hangs below
the letters' baseline. The baseline is y=0 unless the root `<svg>` says
otherwise with `data-baseline` (both files below carry `data-baseline="150"`),
so a drawing of your own needs that attribute if its letters do not sit on
y=0, and a filename in `src/content`. A name that is not there stops the build
and lists the signatures that are. A drawing without a timetable takes 5.5
seconds, whatever it is.

`src/content/signature-script.svg` is the name written as pen strokes to begin
with — four of them, plus a swash — so the letters _are_ the path and no mask is
involved at all. `scripts/draw-signature.mjs` is its editable form: a letter
there is a short list of positions the pen passes through, joined by a
centripetal Catmull-Rom spline, which goes through every point, meets itself
smoothly at each one, and does not overshoot where the points bunch up at a hard
turn. Heights are multiples of the x-height, so an arch that should match a bowl
is written as the same number, and the forward lean is one shear over the
finished drawing. "iarash" is one point list rather than six, so the U where two
letters meet is what the spline does between one downstroke and the next
upstroke. It is invented lettering, not anyone's handwriting, and it is 2KB.

`src/content/signature.svg` is a traced signature — closed shapes taken from
real handwriting, 30KB of them, and the original reason `trace-signature.mjs`
exists.

A consequence of the mask worth knowing: stroked wide enough to cover the
letters, it also uncovers a neighbouring stroke passing within half of that
width, so where a letter doubles back on itself the ink arrives slightly early.
Nothing like it applies to the drawn signature, where the stroke is the letter.

However it is made, it plays when the drawing scrolls into view and again on a click, and
a reader who asks for reduced motion gets it finished instead. The markup ships
complete and is hidden only once the effect runs, so a reader without JavaScript
sees the name rather than an empty box.

The file is inlined rather than loaded as an image, so `.ks-stroke`, `.ks-glyph`
and `.ks-flourish` inside it take their ink from the page's own colour token. An
`img` would keep whatever colour the file was drawn in, and a reader who picks
dark mode on a light system would get dark ink on a dark page. Replace the file
with your own drawing, or set `nameStyle: 'text'` and the name is set as type. It
is sized in pixels per breakpoint, not in `em`: the drawing has to keep its
proportions rather than wobble against the type beside it.

The link lines are `src/content/home.md`, so they are yours to write, and they
survive a feature being switched off. A link to `/contact`, `/slides`,
`/archive`, `/publications` or `/categories` whose flag is off has its anchor
dropped at build time and its words kept, so the sentence still reads and the
build stays green; the build warns which link it dropped. A link to a page no
flag explains is a mistake, and `npm run links` still fails on it.

Below 40rem the header's nav collapses into a menu button and a panel, since the
nav gains an entry every time a feature is switched on and eight of them are two
wrapped rows on a phone. It is a `dialog`, so Escape, the backdrop and focus
containment come with it.

Two things to know before switching it on. Post URLs change, so do it before
anything external cites one; a URL in a citation is not something you get to
take back. And the deployment needs redirects from the old paths, which GitHub
Pages cannot do on its own: on Cloudflare a redirect rule from `/posts/*` to
`/blog/*` covers it.

One name is reserved. With the blog at `/blog`, a post slugged `page` would
shadow `/blog/page/2`, so `RESERVED_SLUGS` in `src/lib/routes.ts` lists it and
the build warns rather than letting a reader find out. Keeping tags, categories
and the archive at the top level is what keeps that list to one word.

Post assets stay under `public/posts/<slug>/` whichever shape is in use.
Markdown references them by path, so they do not follow the page.

## Projects

Work that is not a post and not a paper: a demo with its own scripts, a rendered
notebook, a D3 visualisation, a report exported from somewhere else. Each one is
a folder of plain files under `public/projects/`, served at the path it sits at:

```
public/projects/example/index.html   →   /projects/example/
```

Nothing in there goes through the build. No Markdown, no React, no bundling —
whatever is in the folder is what a reader gets, which is the point. A project
that needs its own copy of D3, or that was generated by a tool you do not
control, works unchanged.

Put whatever the project needs beside its page: more HTML, its own CSS and
JavaScript, JSON, images, subfolders. Vite copies `public/` verbatim, so the
files in `dist` are byte-for-byte the ones you wrote, and relative links between
them work as they read — `./assets/style.css` from `index.html` resolves to
`/projects/<name>/assets/style.css`. Prefer relative paths to site-absolute
ones: a site-absolute `/assets/style.css` is wrong the moment the site is served
from a subdirectory, and nothing rewrites paths inside these files.

`public/projects` is ignored by ESLint and Prettier, because a project's scripts
are frequently not yours and linting a vendored bundle against this project's
rules fails the build over code nobody is going to change. `npm run links` does
read the pages, though, so a relative link inside a project that points at
nothing fails the build like any other broken link.

They reach the site through a group in `nav`, which is a label with a list under
it rather than a link of its own:

```ts
{
  label: 'Projects',
  feature: 'projects',
  items: [
    { label: 'An example project', to: '/projects/example/' },
    { label: 'Something hosted elsewhere', to: 'https://example.org/a-project' },
  ],
},
```

A group is a `details` element at both sizes, closed until it is asked for. The
browser opens and closes one with no script at all, which is why it is used here
rather than a button and a class: written that way the popover stayed
`visibility: hidden` until JavaScript added the class, so its links sat in the
page unreachable.

On a wide screen it is a popover, and a disclosure rather than a hover menu — a
menu that needs a pointer held over it cannot be used on a touch screen and is
awkward with a keyboard. It answers to a click, to Enter, to Escape, which
closes it and puts focus back on the label, and to a click anywhere outside. The
last two are all the script adds; `details` does the rest.

On a narrow screen it is the same disclosure, with the entries stepped in under
the label rather than floating over the page, and closing the sheet folds it
back up so the menu opens the same way every time. The sheet itself needs
JavaScript to slide in, so the no-script guarantee above covers the wide-screen
popover only.

A group's entries are ordinary anchors, never router links. They go to a page
React does not render, and routing one would hand it to React Router, which has
no route for it and would answer with the 404 page. An entry with a scheme opens
in a new tab; one that is a path on this site does not. `npm run links` still
checks the internal ones against `dist`, so a folder you have not added yet
fails the build rather than shipping a dead nav entry.

A group is gated like anything else, and gating reaches inside it: entries whose
own feature is off are dropped, and a group left with nothing to label is
dropped with them.

The `projects` flag ships off, because the two entries above are examples.
Replace them and turn it on.

## News

`src/content/news.ts` is a list of dated one-liners — a paper accepted, a talk
given, a move, a release. An entry is a sentence, so it has no slug, no route
and no body of its own:

```ts
{
  date: '2026-03-12',
  text: 'Paper accepted at MICCAI 2026',
  href: 'https://doi.org/10.0000/example',   // optional
}
```

There are two ways to link, and they compose. `[words](where)` inside `text`
links those words, as many times as the sentence needs:

```ts
{ date: '2026-02-02', text: 'Talk at the [Zurich ML meetup](https://example.org/)' },
{ date: '2026-01-14', text: 'Wrote up [why it is calibrated](/blog/a-post) and [the data](/data.csv)' },
```

`href` points the entry as a whole somewhere, and always reads as `more →`
after the sentence — whether the text has links of its own or not. The sentence
is never turned into a link itself: a reader gets one thing to aim at per
entry, in the same place every time, rather than a line whose own words are the
affordance.

A word rather than a bare arrow, because an arrow alone is about ten pixels of
tappable link. Its accessible name opens with the visible word and then the
sentence — "more: Wrote up why it is calibrated" — so it is neither one of a
list of links all called the same thing nor a name voice control cannot act
on.

Either form takes an app route, a file under `public/`, a URL or a `mailto:`.
A target that is none of those — `doi.org/10.0000/x`, with the scheme left off
— is not made into a link, and the build says which entry it is in:

```
news: “doi.org/10.0000/x” in the entry dated 2026-03-12 is not a link the page
will make. Give it a scheme (https://, mailto:) or write it as a path (/blog/…).
```

`[words]` with no `(target)` after it is left alone, so a bracketed aside in a
sentence stays a bracketed aside. Nothing else in markdown is understood: an
entry is a sentence, and a sentence with a heading in it is a post.

Order does not matter; entries are sorted by date, and one dated ahead sorts to
the top, where an announcement belongs.

The newest `home.news` entries appear last on the front page, under the profile
links and in the same small muted sans: a date column and a sentence under a
`News` label. Everything above them is the person and they are the only part
that changes, which is also why the portrait centres against the introduction
alone rather than against the whole column. The whole list lives at `/news`, grouped by year like the
archive, when the `news` feature is on; the front page links to it only when
there is more to see than it is showing.

`home.newsRows` is what keeps the front page the same page in a busy month as
in a quiet one. Past that many entries the list holds its height and scrolls
instead of growing, so `home.news: 10` costs the page nothing. Set it to 0 and
the block grows to fit, as it did before.

Those entries are shown whole, wrapped sentences included, which means the
height has to be measured: an entry is one line or three depending on what it
says and how wide the column is, and a stylesheet can only count lines. The
component measures where the first entry past the window begins, once the page
is on a screen, and writes that height to the element. Until then — and for a
reader with JavaScript off — the stylesheet's fallback stands, which is that
many single-line rows: exact while nothing wraps, a little short when something
does.

A windowed list is focusable, so it can be scrolled from the keyboard, and it
shows the `All news →` link whether or not there are entries beyond the ones it
holds — a reader who would rather read than scroll has somewhere to go.

`features.news` is news as a whole. Off, there is no `/news`, no nav entry,
and no block on the front page, whatever `home.news` says, and the build keeps
its news warnings to itself, since nothing is shown. On, `home.news` decides
the front page: `home.news: 0` keeps the page, the nav entry and the sitemap
and leaves the front page as words alone, which is what you want if the front
page is a greeting and the news belongs a click away.

News is deliberately not in `feed.xml`. People subscribed to that for the
writing, and a one-line "gave a talk" arriving beside the essays is how a feed
loses its readers.

`home.newsFreshMonths` is the part worth keeping. When the newest entry is
older than that many months the front page stops showing the block, and the
build prints why:

```
news: the newest entry is 2026-03-12, more than 12 months old, so the front page
is leaving the list off. Add an entry, or set `home.newsFreshMonths` to 0 to
show it however old it is.
```

A news list that stopped two years ago tells a visitor something worse than no
news list does, and it is the kind of decay nobody catches on their own site,
because they are not the one arriving at it. Set it to 0 to switch the rule off.

## Research

`/research` is the page for what you work on, as opposed to what you have
published. It is off by default; turn on `features.research` once the two
files below say something of yours.

`src/content/research.md` is the overview — plain Markdown with frontmatter,
the same as any post, so math, diagrams, code and citations all work. If your
work is one thing rather than three, that file on its own is a reasonable way
to run the page.

`src/content/research.ts` holds the areas beneath it:

```ts
export const researchAreas: ResearchArea[] = [
  {
    title: 'Segmentation under domain shift',
    summary: 'What happens to a model when the scanner changes.',
    questions: [
      'How much of the drop is the scanner and how much is the population?',
      'Can a held-out site stand in for a site you have never seen?',
    ],
    tags: ['segmentation', 'robustness'],
    people: ['you', 'coauthor'],
    links: [
      { label: 'Paper', href: 'https://doi.org/10.0000/example' },
      { label: 'Code', href: 'https://github.com/example/repo' },
    ],
    status: 'current',
  },
];
```

Only `title` and `summary` are required. An area you started last month has no
papers to link and no posts tagged yet, and is still worth saying you work on.

`questions` is the part a publication list cannot carry, and the part a
prospective student is actually reading the page for. `tags` name tags your
posts already use and render as links to those tag pages, which is the thing
this page can do that a CV cannot — it points at the writing. `people` are ids
from `src/content/authors.ts`. `links` take a URL or a path under `public/`
such as `/papers/segmentation.pdf`.

`status: 'past'` moves an area below the current ones under an Earlier work
heading rather than deleting it: old work is how a line of work is explained,
and it is what a reader trying to place a four-year-old paper is looking for.
Current is the default.

The build says so when an area has no summary, when `tags` names a tag no
published post carries, when `people` names someone who is not in
`authors.ts`, and when a link is neither a URL nor a path from the root.

## Slides and contact

`slides` renders `src/content/slides.ts` at `/slides`, newest first. A talk needs
a title and a date; `event`, `summary`, and links to `slides`, `video`, `code`
and `paper` are each optional, and each takes a URL or a path under `public/`:

```ts
{
  title: 'AI in Medicine',
  date: '2026-04-12',
  event: 'The seminar it was given at',
  summary: 'One sentence on what it covered.',
  slides: '/slides/ai-in-medicine.pdf',
}
```

`contact` renders `src/content/contact.md` at `/contact`, followed by the same
profile row the author cards use, so an address changes in one place.

## People and openings

Two pages for a research group, each behind its own flag and both off by
default.

### People

`people` renders `src/content/people.ts` at `/people`: a section per role in
the order principal investigator, management team, researchers, postdocs, PhD,
Master's and Bachelor's students, then the alumni. A role with nobody in it is
left out, and the heading counts who is in it. Within a role the file's order
is the page's order.

```ts
{
  name: 'A. Student',
  role: 'phd',                 // pi, management, researcher, postdoc, phd, masters, bachelors
  title: 'PhD student',        // optional; the role's name if left out
  photo: '/people/a-student.jpg',
  pronouns: 'she/her',
  affiliation: 'Co-supervised with another university',
  bio: 'One or two sentences.',
  interests: ['Subject', 'Another'],
  email: 'a.student@example.org',
  cv: '/people/a-student-cv.pdf',
  links: { scholar: 'id', github: 'handle', orcid: '0000-0000-0000-0000' },
  joined: '2024',
}
```

Only `name` and `role` are required. A `left` year makes someone alumni once
that year arrives, whatever their role was. A year still ahead is a planned
end: a PhD student with `left: '2027'` stays with the PhD students, shown as
"Since 2023, until 2027", and moves to the alumni on 1 January 2027 without a
deploy. Alumni come last, newest first, with a smaller card that shows where
they went instead of a bio:

```ts
{
  name: 'A. Graduate',
  role: 'phd',
  joined: '2019',
  left: '2024',
  now: 'Postdoc at another university',
  nowUrl: 'https://example.org/',                 // optional
  thesis: { title: 'The thesis', url: '/theses/graduate.pdf' },
}
```

`author` joins a member to a record in `src/content/authors.ts`. The name then
links to their author page, and any of photo, bio, interests, email, CV and
links the member leaves out comes from that record, so someone who writes posts
is written down once. A field set on the member wins.

A photo is a path under `public/` (put them in `public/people/`) or a URL. For
each local photo the build writes a 256px WebP beside it, `a-student-256.webp`,
the same way it sizes the front page's portrait, and the page shows that copy.
The development server shows the original. Without a photo the card shows the
person's initials. The profile marks under each card follow
`profileLinkKeys.people`; empty shows every link the person has.

The build warns about a member with no name, a role that is not one of the
seven, an `author` id that is not in `authors.ts`, a `now` on someone with no
`left` year, a year that is not four digits, a `left` before `joined`, a thesis
with no title, and a photo path that does not start with `/`.

A card with no photo shows initials: the first letters of the first and last
words of the name, skipping a title written with a full stop, so "Dr. Ada
Lovelace" is AL. Initials in Persian or Arabic script are kept as two separate
letters, where set side by side they would join into a word.

### Openings

`openings` renders `src/content/openings.md` at `/openings`, then each position
in `src/content/openings.ts`:

```ts
{
  title: 'PhD position in the thing',
  kind: 'phd',                 // phd, postdoc, masters, bachelors, researcher, engineer, intern, other
  summary: 'Two or three sentences on the project.',
  work: ['What they will do'],
  requirements: ['What they need'],
  offer: ['What they get'],
  start: 'September 2027',
  duration: '4 years',
  funding: 'Fully funded',
  location: 'The city',
  deadline: '2027-01-31',      // YYYY-MM-DD; leave out for open until filled
  apply: {
    url: 'https://jobs.example.org/123',   // a portal, or
    email: 'lab@example.org',              // a mail, or both
    subject: 'PhD application',
    note: 'A CV, a transcript and a one-page statement.',
  },
  details: '/openings/phd-2027.pdf',        // the full advertisement, optional
}
```

`title`, `kind`, `summary` and one of `apply.url` or `apply.email` are needed.
With a URL the button goes there; with only an email it opens a mail with the
subject filled in; with both, a second button, "Ask a question", opens the mail.
`apply.url` and `details` take a URL or a path under `public/`, such as
`/openings/phd-2027.pdf`.

A deadline has to be a day that exists, written `2027-01-31`. One the build
cannot read, `31 January` or `2027-02-30`, is shown as written, the position
never closes, and the build says so. A `kind` outside the list gets the badge
"Position" and a warning.

A position is listed through its deadline day and dropped the day after, judged
in UTC, at build time and again in the reader's browser (see
[Dates after a deploy](#dates-after-a-deploy)). The build warns when one has closed so it can be removed from the
file, and also about a missing title, summary or way to apply, a deadline that
is not a date, and a `details` path that does not start with `/`. With nothing
open the page says so in its first line, and `openings.md` is the place to say
whether to write anyway.

With both pages on and any position open, the People page's opening line links
to the openings.

## Working without the assets

`public/` holds every figure, diagram variant, notebook and attachment, so it
grows with the archive while the code stays small. To work on the code or the prose
without downloading it, take a blobless, sparse clone:

```bash
git clone --filter=blob:none --no-checkout https://github.com/KiarashS/personal-academic-blog.git
cd personal-academic-blog
git sparse-checkout init --no-cone
git sparse-checkout set '/*' '!/public/'
git checkout main
```

`--filter=blob:none` is what saves the bandwidth: file contents are fetched on
demand rather than up front. The sparse pattern then keeps `public/` out of the
working tree. Cone mode cannot express an exclusion, hence `--no-cone`.

On a clone you already have, the last two lines are enough:

```bash
git sparse-checkout set --no-cone '/*' '!/public/'
```

To bring it back:

```bash
git sparse-checkout disable
```

What you give up: `npm run build` still completes, but the figure pipeline
cannot measure images it cannot open, notebooks warn and stay as fences, and
`npm run links` then fails on the missing files — three broken links with the sample content. A checkout without
`public/` is for editing code and prose, not for producing a deployable build.

## Checks

`npm run lint` covers ESLint (with type-aware rules and the React hooks
plugin), stylelint and Prettier. Beyond that, two checks run against the built
output rather than the source, because that is what readers get:

- `npm run links` resolves every internal link and `#fragment` in `dist` and
  fails on a miss. External links are reported with `--external` but never fail
  a build; they rot for reasons outside this repository.
- `npm run audit:a11y` runs axe-core over one page of each kind at WCAG 2.2 AA,
  at 390px and at 1280px.

  Both of those were widened after a sweep of the built site found what the
  narrower settings could not. It ran at Playwright's default 1280x720 alone,
  so nothing that only goes wrong on a phone was ever checked: a code block
  that fits the column on a desktop scrolls on a 390px screen, and with nothing
  focusable inside it the part past the edge could only be reached with a
  finger. And the tag list stopped at WCAG 2.1, which meant `target-size` — the
  rule that catches a control too small to hit — had never run at all; it found
  the footer's links, 15px tall and, once the row wraps at 390px, too close
  together to earn the spacing exemption.

Both run in CI. `.github/workflows/checks.yml` runs the whole set on pull
requests and on any branch that is not `main`; the deploy workflow runs them
again before publishing.

Dependabot's patch and minor updates merge themselves: when the checks pass on
one of its pull requests, the same workflow squash-merges it and starts the
deploy. Major updates arrive as pull requests of their own and wait for a
person, as does any update whose checks fail. Dependabot groups only patch and
minor updates (`.github/dependabot.yml`), so a major never holds back the rest
of its family.

## Configuration

`src/site.config.ts` holds the title, tagline, description, navigation, posts
per page, and the giscus settings. `url` matters more than the rest: canonical
links, Open Graph tags, the feed and the BibTeX entries are all built from it.

## Analytics

Off by default: with no token the script tag is absent from the built HTML, and
the site talks to no one but its own host.

How you turn it on depends on how the domain is served, and the two ways do not
mix.

A domain proxied through Cloudflare, which is what `blog.kiarashs.ir` is, takes
the automatic setup: enable Web Analytics for the zone at
<https://dash.cloudflare.com> and the edge injects the beacon into every HTML
response it proxies. `analytics.cloudflareToken` stays empty. The beacon then
posts to `/cdn-cgi/rum` on the site's own origin, which the edge terminates, so
nothing crosses an origin boundary.

A domain that is not behind Cloudflare takes the manual snippet: add the site
under Analytics & Logs → Web Analytics, and paste the token from the JS snippet
it hands you into `analytics.cloudflareToken`. The prerenderer then writes one
deferred script from `static.cloudflareinsights.com` into each page's head.

Setting a token on a proxied domain is the combination to avoid. `beacon.min.js`
picks its endpoint from whether the `data-cf-beacon` JSON carries a `version`
field: the manual form has none, so it posts to the absolute
`https://cloudflareinsights.com/cdn-cgi/rum` instead of the relative path. That
URL answers 404 with no `Access-Control-Allow-Origin` header, and a browser
reports a response like that as an access-control failure rather than as a 404,
so the console fills with CORS errors on every page load while nothing is
collected.
Cloudflare Web Analytics sets no cookies and builds no cross-site identifier, so
it needs no consent banner; it reports page views, referrers and countries,
which covers popular posts and where readers come from. The site works
identically without it, and the service worker leaves the request alone, being
cross-origin.

Any other tag-based analytics would go in the same place in
`scripts/prerender.mjs`.

## Deploying

The included workflow (`.github/workflows/deploy.yml`) publishes to GitHub
Pages on every push to `main`. It calls `actions/configure-pages`, whose
`base_path` output feeds `BASE_PATH`, so project sites, user sites and custom
domains work without editing anything. Building by hand:

```bash
BASE_PATH=/personal-academic-blog/ npm run build
```

Drop `BASE_PATH` for a user site, a custom domain, Netlify, or Vercel.

### A custom domain behind Cloudflare

Proxying the domain through Cloudflare (the orange cloud) puts Cloudflare's
cache and Web Analytics in front of GitHub Pages. Some networks interfere with
traffic to Cloudflare's addresses: on one, small files arrived and the two
largest, the app script and the body font, failed with "The network connection
was lost", in Safari and in a private window alike, and turning off HTTP/3 did
not help. With the record set to "DNS only" (grey) the same network loaded the
site, because readers then reach GitHub Pages directly. GitHub Pages has its
own CDN and issues and renews the domain's certificate itself, so the proxy is
a choice, not a requirement; `blog.kiarashs.ir` is proxied, which leaves
readers on such networks without the page's script.

Either way, keep the domain set in the repository's Settings → Pages with
"Enforce HTTPS" on, and Cloudflare's SSL/TLS mode on Full or Full (strict),
never Flexible: under Flexible Cloudflare asks GitHub over plain HTTP, GitHub
redirects to HTTPS, and every page loops. Switching to grey also means
analytics needs a token, as described under Analytics.

## Layout

```
plugins/          the build-time Markdown and BibTeX pipeline (Vite plugins)
scripts/          diagrams, social cards, prerendering, link check, a11y audit
src/
  components/     layout, post body, comments, theme, citations
  content/
    authors.ts    author records referenced by post frontmatter
    posts/*.md    one file per post
    references.bib      cited from posts with [@key]
    publications.bib    rendered at /publications
    about.md
  lib/            frontmatter, post index, search, pagination, routes
  pages/          one component per route
  styles/         global.css (chrome) and prose.css (article body)
  site.config.ts
```

Post metadata is eager, so list pages are cheap. Post bodies, the About page,
the search route and the search index are separate chunks, fetched when needed.

## Notes

The libraries that set TikZ and Typst pictures and algorithms run only at build
time and none of their code reaches the page: node-tikzjax (LPPL 1.3c), Typst
and typst-ts-node-compiler (Apache-2.0), and pseudocode.js (MIT). The outlines in a TikZ picture come from the BaKoMa Computer Modern
fonts that ship with node-tikzjax, whose licence allows embedding them in SVG
without notice. Vega, Vega-Lite and vega-embed, which the page loads for a
live chart, are BSD-3-Clause.

Markdown is rendered with `rehype-raw`, so raw HTML in a post is passed
through. That is fine for content you write yourself; remove that plugin from
`plugins/markdown.ts` before pointing the content directory at Markdown from
somewhere you do not control.
