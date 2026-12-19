import { Link } from 'react-router-dom';
import { formatDate } from '../lib/format';
import { postPath } from '../lib/routes';
import type { Post } from '../lib/types';

/**
 * The posts an author marked `featured: true`, in a section of their own
 * above the blog index's list, on its first page (`featuredPosts` in the
 * site config says how many). One tinted panel with a row per post and its
 * title alone, nothing of the list's cards, so the section is a short line of
 * recommendations and the list under it starts on the first screen, on a
 * phone as well. Each row is one link, and its tooltip says when the post was
 * written, how long it takes to read and what it is about; the post is also
 * in the list below, with all three, for a reader with no pointer to rest.
 *
 * The tooltip is drawn like the site's other popovers (`.featured-row__tip`)
 * and is the link's description for a screen reader. It replaced the
 * browser's own `title` tooltip, which cannot be styled. Its anchor sits
 * right after the title's last word, so on a wide screen it opens in the
 * empty space beside the title and not over the row below. It is outside the
 * heading, which runs inline for the purpose, so the heading's text is the
 * title alone for anything that reads headings.
 */
export function FeaturedPosts({ posts }: { posts: Post[] }) {
  if (posts.length === 0) return null;

  return (
    <section aria-labelledby="featured-heading" className="featured-posts">
      <h2 className="section-heading" id="featured-heading">
        Featured
      </h2>
      <ul className="featured-posts__list">
        {posts.map((post) => (
          <li className="featured-row" key={post.slug}>
            <h3 className="featured-row__title">
              <Link
                aria-describedby={`featured-tip-${post.slug}`}
                data-post-link=""
                to={postPath(post.slug)}
              >
                {post.title}
              </Link>
            </h3>
            <span className="featured-row__anchor">
              <span className="featured-row__tip" id={`featured-tip-${post.slug}`}>
                <span className="featured-row__tip-title">
                  {formatDate(post.date, 'short')} · {post.readingMinutes} min read
                </span>
                {post.summary ? (
                  <span className="featured-row__tip-text">{post.summary}</span>
                ) : null}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
