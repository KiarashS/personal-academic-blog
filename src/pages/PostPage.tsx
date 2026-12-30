import { useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AuthorCard } from '../components/AuthorCard';
import { CiteBlock } from '../components/CiteBlock';
import { LicenseName } from '../components/LicenseName';
import { Comments } from '../components/Comments';
import { commentTerm, commentsShown } from '../lib/comments';
import { PostBody } from '../components/PostBody';
import { PostButterfly } from '../components/PostButterfly';
import { PublicationNote } from '../components/PublicationNote';
import { ContentsButton } from '../components/ContentsButton';
import { ContentsRail } from '../components/ContentsRail';
import { PostBanner } from '../components/PostBanner';
import { PostFooterLinks } from '../components/PostFooterLinks';
import { ReadingProgress } from '../components/ReadingProgress';
import { railShown } from '../lib/contents';
import { Revisions } from '../components/Revisions';
import { SeriesHeader, SeriesLinks } from '../components/SeriesNav';
import { ShareLinks } from '../components/ShareLinks';
import { TableOfContents } from '../components/TableOfContents';
import { RelatedPosts } from '../components/RelatedPosts';
import { TagList } from '../components/TagList';
import { getCategory, postsInCategory } from '../lib/categories';
import { formatDate, isoDate } from '../lib/format';
import {
  displayTag,
  getPost,
  mentionedIn,
  neighbours,
  relatedPosts,
  seriesFor,
} from '../lib/posts';
import { tableOfContents } from '../lib/post-builder';
import { canonicalUrl } from '../lib/urls';
import { NotFoundPage } from './NotFoundPage';
import { postPath } from '../lib/routes';
import { fontClass } from '../lib/fonts';
import { siteConfig } from '../site.config';

export function PostPage() {
  const { slug } = useParams();
  const article = useRef<HTMLDivElement>(null);
  const post = getPost(slug);
  if (!post) return <NotFoundPage what="post" />;

  const { previous, next } = neighbours(post.slug);
  const contents = tableOfContents(post.headings);
  const series = seriesFor(post.slug);
  const mentioned = mentionedIn(post.slug);
  // A tag or category page is built from listed posts, so one that only an
  // unlisted post uses has no page, and its chip would be a link to nothing.
  // A listed post always has the pages its own chips point to.
  const filed = getCategory(post.category);
  const category =
    filed && (!post.unlisted || postsInCategory(filed.slug).length > 0) ? filed : undefined;
  const tags = post.unlisted ? post.tags.filter((tag) => displayTag(tag)) : post.tags;

  return (
    <article>
      <ReadingProgress target={article} />
      {/* Fixed in the margin, so it sits outside the measured block for the
          same reason the banner does: it is not reading matter. */}
      {railShown() ? <ContentsRail headings={post.headings} /> : null}
      <PostFooterLinks />
      <ContentsButton headings={contents} />
      {/* Above the reading matter on purpose. A banner is looked at, not read,
          and inside the measured block it would make the progress bar count
          scrolling past a photograph as progress through the post. */}
      {post.banner ? <PostBanner banner={post.banner} /> : null}
      {/* The reading matter, which is what the progress bar measures: the tags,
          share row, citation, comments and related posts below are not reading. */}
      <div
        className={post.font ? `post-reading ${fontClass(post.font)}` : 'post-reading'}
        ref={article}
      >
        <header className="post-header">
          <h1>{post.title}</h1>
          <p className="meta">
            {category ? (
              <>
                <Link className="category-chip" to={`/categories/${category.slug}`}>
                  {category.label}
                </Link>
                <span className="meta__sep">·</span>
              </>
            ) : null}
            <time dateTime={isoDate(post.date)}>{formatDate(post.date)}</time>
            <span className="meta__sep">·</span>
            <span>{post.readingMinutes} min read</span>
            {post.updated ? (
              <>
                <span className="meta__sep">·</span>
                <span>
                  updated{' '}
                  {post.revisions.length > 0 ? (
                    <a href="#revisions">
                      <time dateTime={isoDate(post.updated)}>{formatDate(post.updated)}</time>
                    </a>
                  ) : (
                    <time dateTime={isoDate(post.updated)}>{formatDate(post.updated)}</time>
                  )}
                </span>
              </>
            ) : null}
            {post.doi && !post.publication ? (
              <>
                <span className="meta__sep">·</span>
                <a href={`https://doi.org/${post.doi}`}>doi:{post.doi}</a>
              </>
            ) : null}
          </p>

          {post.authors.length > 0 ? (
            <div className="byline">
              {post.authors.map((author) => (
                <div className="byline__author" key={author.id}>
                  <Link to={`/authors/${author.id}`}>{author.name}</Link>
                  {author.affiliation ? (
                    <span className="byline__affil">{author.affiliation}</span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </header>

        {/* Printed pages leave the address bar behind, so the URL goes on the
            page itself, where a reader can type it back in. */}
        <p className="print-only print-source">{canonicalUrl(postPath(post.slug))}</p>

        {post.publication ? (
          <PublicationNote publication={{ doi: post.doi, ...post.publication }} />
        ) : null}

        {series ? <SeriesHeader series={series} /> : null}

        <TableOfContents headings={contents} />

        {/* No boundary of its own: it suspends to the one around the outlet,
            which keeps the page the reader came from until this one has its
            text, rather than showing the heading over "Loading…". */}
        <PostBody slug={post.slug} />
        {siteConfig.postButterfly && post.butterfly ? <PostButterfly key={post.slug} /> : null}
      </div>

      {tags.length > 0 ? (
        <section className="post-tags" aria-labelledby="tags-heading">
          <h2 className="section-heading post-tags__heading" id="tags-heading">
            Tags
          </h2>
          <TagList tags={tags} />
        </section>
      ) : null}

      <Revisions revisions={post.revisions} />

      {/* Only where the post differs from the footer, which covers the rest. */}
      {post.license ? (
        <p className="post-license">
          This post's text and figures: <LicenseName license={post.license} main />.
        </p>
      ) : null}

      {post.share ? <ShareLinks post={post} /> : null}

      {post.cite ? <CiteBlock post={post} /> : null}

      {post.authors.map((author) => (
        <AuthorCard key={author.id} author={author} />
      ))}

      {series ? <SeriesLinks series={series} /> : null}

      {previous || next ? (
        <nav className="post-nav" aria-label="Adjacent posts">
          <div>
            {next ? (
              <Link to={postPath(next.slug)} rel="prev">
                <span className="post-nav__label">Newer post</span>
                {next.title}
              </Link>
            ) : null}
          </div>
          <div className="post-nav__end">
            {previous ? (
              <Link to={postPath(previous.slug)} rel="next">
                <span className="post-nav__label">Older post</span>
                {previous.title}
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}

      {/* The posts that link here, then the ones like it that do not. */}
      <RelatedPosts posts={mentioned} title="Mentioned in" />
      <RelatedPosts
        posts={relatedPosts(post.slug, 4 + mentioned.length)
          .filter((related) => !mentioned.includes(related))
          .slice(0, 4)}
      />

      {/* Off is absent rather than hidden: no heading, no frame, and nothing
          asked of giscus for a post that does not take comments. */}
      {commentsShown(post.comments) ? (
        <Comments state={post.comments} term={commentTerm(post.slug)} />
      ) : null}
    </article>
  );
}
