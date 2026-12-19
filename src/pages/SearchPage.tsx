import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PostMeta } from '../components/PostMeta';
import { TagList } from '../components/TagList';
import { search } from '../lib/search';
import type { SearchHit } from '../lib/search';
import { posts } from '../lib/posts';
import { postPath } from '../lib/routes';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const initial = params.get('q') ?? '';
  const [query, setQuery] = useState(initial);
  const deferred = useDeferredValue(query);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Mirror the box into the URL so a search can be linked to or bookmarked.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setParams(query ? { q: query } : {}, { replace: true });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, setParams]);

  const [hits, setHits] = useState<SearchHit[]>([]);
  const typed = deferred.trim().length >= 2;

  // The index is a separate chunk; the first search pulls it in.
  useEffect(() => {
    if (!typed) return;

    let current = true;
    void search(deferred).then((results) => {
      if (current) setHits(results);
    });
    return () => {
      current = false;
    };
  }, [deferred, typed]);

  // Derived rather than stored, so clearing the box needs no state update.
  const shown = typed ? hits : [];

  /**
   * Escape leaves the box for the results. The page focuses the box on arrival,
   * which is right — a reader who came here came to type — but it also means
   * `j` and `k` type letters instead of walking the list, and Tab was the only
   * way out. Now the keyboard route is whole: `/`, the query, Escape, then the
   * same j/k/Enter that work on every other list on the site.
   *
   * An empty box has no results to move to, so Escape there does what a search
   * field normally does and clears nothing, leaving the key to the browser.
   */
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape') return;
    const first = document.querySelector<HTMLAnchorElement>('.post-list .post-card__title a');
    if (!first) return;
    event.preventDefault();
    first.focus();
  };

  return (
    <>
      <h1>Search</h1>
      <form className="search-form" role="search" onSubmit={(event) => event.preventDefault()}>
        <label className="visually-hidden" htmlFor="search-input">
          Search posts
        </label>
        <input
          id="search-input"
          ref={inputRef}
          className="search-field"
          type="search"
          value={query}
          placeholder={`Search ${posts.length} posts — title, tag, author, full text`}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </form>

      <p className="lede" aria-live="polite">
        {typed
          ? `${shown.length} result${shown.length === 1 ? '' : 's'} for “${deferred.trim()}”`
          : 'Type at least two characters.'}
      </p>

      {shown.length > 0 ? (
        <ul className="post-list">
          {shown.map(({ post, snippet }) => (
            <li key={post.slug}>
              <article>
                <h2 className="post-card__title">
                  <Link data-post-link="" to={postPath(post.slug)}>
                    {post.title}
                  </Link>
                </h2>
                <PostMeta post={post} showReadingTime={false} />
                {/* Drawn like the site's popovers: the words that matched, or
                    the summary where the match was in the title or tags. */}
                <div className="search-snippet">
                  <span className="search-snippet__label">{snippet ? 'Match' : 'Summary'}</span>
                  <p>{snippet ? highlight(snippet, deferred) : post.summary}</p>
                </div>
                <TagList tags={post.tags} />
              </article>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
} /**
 * The query's words marked in a snippet, so a reader sees where it matched:
 * each word of two letters or more, wherever it appears, whatever its case.
 * The search itself is fuzzy and may have matched a near spelling; then
 * nothing is marked, rather than the wrong thing.
 */
function highlight(text: string, query: string) {
  const words = query
    .trim()
    .split(/\s+/)
    .filter((word) => word.length >= 2)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) return text;
  const parts = text.split(new RegExp(`(${words.join('|')})`, 'gi'));
  return parts.map((part, index) => (index % 2 === 1 ? <mark key={index}>{part}</mark> : part));
}
