import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Fragment, Suspense, useEffect, useRef } from 'react';
import { siteConfig } from '../site.config';
import { useToday } from '../lib/today';
import { avatarCopyPath, CREDIT_WIDTH, isUrl } from '../lib/avatar';
import { footerCredit } from '../lib/credit';
import { withBase } from '../lib/urls';
import { blogEnabled, isEnabled, isExternal, isNavGroup, navFor } from '../lib/features';
import { SiteMark } from './SiteMark';
import { LicenseName } from './LicenseName';
import { codeLicense, contentLicense } from '../lib/license';
import { getPost } from '../lib/posts';
import { postSlugFromPath } from '../lib/routes';
import { CvLink } from './CvLink';
import { FeedLink } from './FeedLink';
import { KeyboardShortcuts } from './KeyboardShortcuts';
import { MobileNav } from './MobileNav';
import { NavigationProgress } from './NavigationProgress';
import { NoticeBanner } from './NoticeBanner';
import { NavGroup } from './NavGroup';
import { PageMeta } from './PageMeta';
import { tooltips } from '../lib/tooltips';
import { arrivalFor, markArrival, watchArrivals } from '../lib/arrival';
import { postTransitions } from '../lib/post-transition';
import { RouteBoundary } from './RouteBoundary';
import { ThemeToggle } from './ThemeToggle';

/**
 * A new page starts at the top — unless the link named a place on it.
 *
 * The browser does try the fragment itself, but it tries before React has
 * mounted the route, and this effect then scrolled over the result: every
 * permalink on the site, headings included, landed at the top of the post
 * rather than at the thing it pointed to. So the hash is handled here, once
 * the block it names is actually in the document.
 */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const target = arrivalFor(hash);
    if (target) {
      target.scrollIntoView();
      // The place says so for a moment (src/lib/arrival.ts).
      markArrival(target);
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

/**
 * "Built with 💙 by", the owner's portrait, and their name: `credit` in the
 * config. The portrait is the 64px copy `scripts/render-avatar.mjs` writes in
 * a build, the original on the dev server, as the front page's is. Its `alt`
 * is empty because the name follows it, and a screen reader would say the
 * name twice.
 *
 * A linked credit has a tooltip drawn like the site's other popovers
 * (`.site-credit__tip`): the name, and where the link goes. Outside the link,
 * so the link's name stays the credit's, and its description for a screen
 * reader.
 */
function creditDestination(href: string, name: string): string {
  if (isExternal(href)) {
    try {
      return `Visit ${new URL(href).host.replace(/^www\./, '')}`;
    } catch {
      return `Visit ${href}`;
    }
  }
  return href.replace(/\/+$/, '') === '/about' ? `More about ${name}` : `Open ${href}`;
}

function FooterCredit() {
  const credit = footerCredit();
  if (!credit) return null;
  const photo = credit.photo
    ? isUrl(credit.photo)
      ? credit.photo
      : withBase(import.meta.env.PROD ? avatarCopyPath(credit.photo, CREDIT_WIDTH) : credit.photo)
    : undefined;
  const who = (
    <>
      {photo ? (
        <img
          className="site-credit__photo"
          src={photo}
          alt=""
          width={28}
          height={28}
          loading="lazy"
          decoding="async"
        />
      ) : null}
      <span className="site-credit__name">{credit.name}</span>
    </>
  );

  return (
    <p className="site-credit">
      <span>{credit.text}</span>{' '}
      {credit.href ? (
        <span className="site-credit__anchor">
          {isExternal(credit.href) ? (
            <a aria-describedby="site-credit-tip" className="site-credit__who" href={credit.href}>
              {who}
            </a>
          ) : (
            <Link aria-describedby="site-credit-tip" className="site-credit__who" to={credit.href}>
              {who}
            </Link>
          )}
          <span className="site-credit__tip" id="site-credit-tip">
            <span className="site-credit__tip-title">{credit.name}</span>
            <span className="site-credit__tip-text">
              {creditDestination(credit.href, credit.name)}
            </span>
          </span>
        </span>
      ) : (
        <span className="site-credit__who">{who}</span>
      )}
    </p>
  );
}

export function Layout() {
  // Tooltips in the popovers' style for the icons marked `data-tip` and the
  // abbreviations in posts (src/lib/tooltips.ts): one listener for the page.
  useEffect(() => tooltips(), []);
  // Arrivals the router does not see: a second click on the same fragment.
  useEffect(() => watchArrivals(), []);
  // A post's title in a list turning into the post's heading
  // (src/lib/post-transition.ts).
  const navigate = useNavigate();
  useEffect(() => postTransitions((to) => void navigate(to)), [navigate]);
  // Through `useToday`, like the openings: read straight off the clock, the
  // year in the prerendered footer disagreed with the browser's from 1 January
  // until the next deploy, and React redrew every page to settle it.
  const year = useToday().slice(0, 4);
  // The front page carries the name at display size, so the header drops its
  // own copy of it and the tagline and leaves the nav on its own.
  const { pathname } = useLocation();
  const onHome = pathname.replace(/\/+$/, '') === '';
  // A post under a licence of its own says so on the page, and its line
  // carries `rel="license"` in place of the footer's.
  const ownLicense = getPost(postSlugFromPath(pathname.replace(/\/+$/, '') || '/'))?.license;
  const code = codeLicense();
  const bare = isEnabled('home') && onHome;

  // Once the reader has been on the front page and moved on, the root says so
  // for the rest of the visit: coming back, the signature is already written,
  // the butterfly already resting, the portrait's ring already drawn and the
  // stroke under the name already there, rather than all of it again. Set on
  // the way out of the front page, not on the way in, so the first time it is
  // shown it plays, however the reader got there. From the route and not from
  // the front page's components, which development's StrictMode mounts twice.
  const left = useRef(pathname);
  useEffect(() => {
    if (left.current === pathname) return;
    if (isEnabled('home') && left.current.replace(/\/+$/, '') === '') {
      document.documentElement.dataset.frontSeen = '';
    }
    left.current = pathname;
  }, [pathname]);

  return (
    <div className={`page${bare ? ' page--banner' : ''}`}>
      <PageMeta />
      <ScrollToTop />
      <NavigationProgress />
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      {/* The header and the page's content fill at least the screen between
          them, so the footer starts below the fold on every page; see
          `.page__screen`. */}
      <div className="page__screen">
        <header className={`site-header${bare ? ' site-header--bare' : ''}`}>
          <div className="shell">
            <div className="site-header__inner">
              {bare ? null : (
                <Link className="site-title" to="/">
                  {siteConfig.headerLogo ? <SiteMark /> : null}
                  {siteConfig.title}
                </Link>
              )}
              <nav className="site-nav" aria-label="Main">
                {navFor('header').map((item) =>
                  isNavGroup(item) ? (
                    <NavGroup item={item} key={item.label} />
                  ) : (
                    <NavLink end={item.to === '/'} key={item.to} to={item.to ?? '/'}>
                      {item.label}
                    </NavLink>
                  ),
                )}
                <CvLink />
                {/* The feed is the posts', so it goes with them. */}
                {blogEnabled() ? <FeedLink icon /> : null}
              </nav>
              <div className="site-header__controls">
                <ThemeToggle />
                <MobileNav />
              </div>
            </div>
            {bare ? null : <p className="site-tagline">{siteConfig.tagline}</p>}
          </div>
        </header>

        <main className={`site-main${bare ? ' site-main--banner' : ''}`} id="main" tabIndex={-1}>
          <div className="shell">
            {/* Inside `main`, so it is read in its turn rather than announced
              over whatever the reader is doing. Both slots are rendered and
              `notice.place` decides which one has it, per surface; the other
              returns nothing, so the document only ever holds one. */}
            <NoticeBanner slot="top" />
            <RouteBoundary>
              {/* The one boundary for every page, and it stays mounted. The router
                navigates in a transition, and a transition only holds back a
                boundary that is already on screen: when each page brought its
                own, every first visit to one showed "Loading…" in place of the
                page, then the heading over a second "Loading…" for its text,
                then the page. Now the page a reader is on stays until the next
                is ready, and `NavigationProgress` says that it is coming. */}
              <Suspense fallback={<p className="empty">Loading…</p>}>
                <Outlet />
              </Suspense>
            </RouteBoundary>
            <NoticeBanner slot="bottom" />
          </div>
        </main>
      </div>

      <footer className="site-footer">
        <div className="shell">
          <p className="site-footer__license">
            © {year} {siteConfig.title}. Text and figures:{' '}
            <LicenseName license={contentLicense()} main={!ownLicense} />
            {code ? (
              <>
                ; code: <LicenseName license={code} />
              </>
            ) : null}
            ; except where a post or a caption says otherwise.
          </p>
          {/* Not a `p`: the shortcuts dialog is a block element, and a `p`
              closes before one, which puts the browser's DOM at odds with
              React's and fails hydration on every page. */}
          <div className="site-footer__links">
            {/* From the same list the header reads, rather than a second copy
                of it kept by hand: Tags, Search and About were written out
                twice, and Archive would have made four. */}
            {navFor('footer').map((item) => (
              <Fragment key={item.to}>
                {/* Each link is held to the separator after it, so a row that
                    wraps on a phone ends a line with one rather than opening
                    the next line with it. The break goes in the space between. */}
                <span className="site-footer__item">
                  {isExternal(item.to ?? '') ? (
                    <a href={item.to}>{item.label}</a>
                  ) : (
                    <Link to={item.to ?? '/'}>{item.label}</Link>
                  )}
                  {' ·'}
                </span>{' '}
              </Fragment>
            ))}
            {blogEnabled() ? (
              <>
                <span className="site-footer__item">
                  <FeedLink />
                  {' ·'}
                </span>{' '}
              </>
            ) : null}
            <KeyboardShortcuts />
          </div>
          <FooterCredit />
        </div>
      </footer>
    </div>
  );
}
