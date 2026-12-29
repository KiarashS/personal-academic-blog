import { useEffect, useMemo } from 'react';
import { Avatar } from '../components/Avatar';
import { SelectedWork } from '../components/SelectedWork';
import { HomeNews } from '../components/HomeNews';
import { ProfileIcon } from '../components/ProfileIcon';
import { RoutedHtml } from '../components/RoutedHtml';
import { resource, useResource } from '../lib/resource';
import { Signature } from '../components/Signature';
import { Butterfly } from '../components/Butterfly';
import { Dawn } from '../components/Dawn';
import { profileLinksFor, siteOwner } from '../lib/profiles';
import { fillLatestPosts } from '../lib/latest-posts';
import { posts } from '../lib/posts';
import { siteConfig, type NameStyle } from '../site.config';

export const homeBody = resource(() => import('../content/home.md') as Promise<{ html: string }>);

/** Its text, loaded before a prerendered copy of the page is hydrated (`main.tsx`). */
export const preload = () => homeBody.warm();

/** Space kept between the list and the window's edge, in pixels. */
const EDGE = 12;

/**
 * The lines from `home.md`, with `{{latest_posts}}` filled in (see
 * `src/lib/latest-posts.ts`).
 *
 * The list opens on hover and focus by CSS alone. What this adds is what CSS
 * cannot do: a tap that opens it and a second tap that closes it, for a phone,
 * which has no hover; Escape, which closes it and hands focus back to the
 * button; a click anywhere else, which closes it; `aria-expanded`, kept true
 * while the list shows; and a nudge left when the list would run past the
 * right edge of the window, which it does when the button ends a long line.
 */
function HomeBody() {
  const source = useResource(homeBody).html;
  const html = useMemo(() => fillLatestPosts(source, posts, siteConfig.home.latestPosts), [source]);
  useEffect(() => {
    const boxes = [...document.querySelectorAll<HTMLElement>('.banner__lines [data-latest-posts]')];
    if (boxes.length === 0) return;

    const parts = (box: HTMLElement) => ({
      button: box.querySelector<HTMLButtonElement>('.latest-posts__toggle'),
      panel: box.querySelector<HTMLElement>('.latest-posts__panel'),
    });
    // From layout, not from the panel's own box: that one carries the
    // transform being animated, so measured mid-transition it reports where
    // the panel is passing through rather than where it will rest.
    const place = (box: HTMLElement) => {
      const { button, panel } = parts(box);
      if (!panel) return;
      const left = box.getBoundingClientRect().left + panel.offsetLeft;
      const over = left + panel.offsetWidth - (document.documentElement.clientWidth - EDGE);
      const shift = over > 0 ? -Math.min(over, left - EDGE) : 0;
      panel.style.setProperty('--latest-shift', `${Math.round(shift)}px`);
      // The arrow on the panel's top edge points at the chevron, wherever the
      // shift has moved the panel to.
      if (button) {
        const chevron = button.getBoundingClientRect();
        const arrow = chevron.left + chevron.width / 2 - (left + shift);
        panel.style.setProperty('--latest-arrow', `${Math.round(arrow)}px`);
      }
    };
    // `data-closed` is a close the reader asked for, with Escape or a click,
    // while the pointer or the focus is still on it: it outranks the CSS that
    // opens the list on hover and focus until both have moved away.
    const sync = (box: HTMLElement) => {
      const shown =
        !box.hasAttribute('data-closed') &&
        (box.hasAttribute('data-open') || box.matches(':hover, :focus-within'));
      parts(box).button?.setAttribute('aria-expanded', String(shown));
      if (shown) place(box);
    };
    const close = (box: HTMLElement, held = false) => {
      box.removeAttribute('data-open');
      box.toggleAttribute('data-closed', held);
      sync(box);
    };
    const isShown = (box: HTMLElement) =>
      parts(box).button?.getAttribute('aria-expanded') === 'true';
    // Placed before it is first seen, so it opens where it will stay.
    boxes.forEach(place);

    const cleanups = boxes.map((box) => {
      const { button } = parts(box);
      // A click or a tap pins the list open, and the next one closes it. It
      // goes by the pin and not by whether the list shows: a tap is also a
      // hover and a focus, so by the time it lands the CSS has opened the list,
      // and judging by that would make every first tap a close.
      const onToggle = () => {
        if (box.hasAttribute('data-open')) {
          close(box, true);
        } else {
          box.removeAttribute('data-closed');
          box.setAttribute('data-open', '');
          sync(box);
        }
      };
      const onEnter = () => sync(box);
      // Once both pointer and focus are gone, a held close has done its job.
      const onLeave = () =>
        requestAnimationFrame(() => {
          if (!box.matches(':hover, :focus-within')) box.removeAttribute('data-closed');
          sync(box);
        });
      button?.addEventListener('click', onToggle);
      box.addEventListener('pointerenter', onEnter);
      box.addEventListener('pointerleave', onLeave);
      box.addEventListener('focusin', onEnter);
      box.addEventListener('focusout', onLeave);
      return () => {
        button?.removeEventListener('click', onToggle);
        box.removeEventListener('pointerenter', onEnter);
        box.removeEventListener('pointerleave', onLeave);
        box.removeEventListener('focusin', onEnter);
        box.removeEventListener('focusout', onLeave);
      };
    });

    const onOutside = (event: PointerEvent) => {
      for (const box of boxes) if (!box.contains(event.target as Node)) close(box);
    };
    // Escape closes an open list whether it was opened by focus, by a tap or
    // by the pointer resting on it. Listened for on the document because a
    // hover does not move the focus, so the key does not reach the box. The
    // close is held until pointer and focus have both moved off; a list the
    // focus was in hands it back to its button.
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      for (const box of boxes) {
        if (!isShown(box)) continue;
        const focused = box.contains(document.activeElement);
        close(box, true);
        if (focused) parts(box).button?.focus();
      }
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      cleanups.forEach((cleanup) => cleanup());
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [html]);

  return <RoutedHtml className="banner__lines" html={html} />;
}

/**
 * The name as type, for `nameStyle: 'text'`: the heading's serif at a heavier
 * weight than the greeting, with a stroke of the accent drawn under its lower
 * half, the way you would run a highlighter under a name on a page. The stroke
 * is a background, so it follows the name onto a second line on a phone.
 */
function TypesetName({ text }: { text: string }) {
  return <span className="banner__typeset">{text}</span>;
}

/**
 * The front page: a greeting, a name, a line about yourself, and the two or
 * three sentences in `home.md` that point at everything else. It fills the
 * window and stops there. The blog has its own index and the nav is one click
 * away; the newest posts are behind a chevron in `home.md`, not listed here.
 *
 * The exception is the news block, which is three dated lines rather than a
 * list of writing: what a visitor wants from a page like this is to know
 * whether anything is happening, and that is not a question the nav answers.
 * It comes last, after the links, because everything above it is the person
 * and it is the only part that changes.
 *
 * The three blocks are grid items rather than a column beside a picture. The
 * stylesheet puts the portrait beside the introduction and the news on a row
 * of its own under it, which is why the news is a sibling here and not inside
 * `banner__text`.
 */
export function HomePage() {
  const {
    greeting,
    nameStyle,
    nameStyleRandom,
    nameText,
    avatar,
    profileLinkStyle: style,
  } = siteConfig.home;
  // The same record the contact page and every author card read, so an ORCID
  // that changes changes in one place; `profileLinkKeys.home` is which of them
  // this row shows, and in what order.
  const links = siteConfig.home.profileLinks ? profileLinksFor('home', siteOwner()) : [];
  // The front page speaks for the person; the header's tagline speaks for the
  // writing. They are the same line until this one is filled in.
  const tagline = siteConfig.home.tagline || siteConfig.tagline;
  const name = nameText.trim() || siteConfig.title;
  // A name of more than one word is what needs the smaller heading to share a
  // line with the greeting; one word fits at full size.
  const heading = (as: NameStyle, variant: boolean) => (
    <h1
      className={
        as === 'signature'
          ? 'banner__name'
          : `banner__name banner__name--text${/\s/.test(name) ? ' banner__name--words' : ''}`
      }
      key={as}
      // Picked by chance: both are in the page, and the stylesheet keeps the
      // one the head's script chose, or `nameStyle` without scripts.
      {...(variant ? { 'data-variant': as } : {})}
      {...(variant && as === nameStyle ? { 'data-fallback': '' } : {})}
    >
      {greeting ? <span className="banner__greeting">{greeting} </span> : null}
      {as === 'signature' ? <Signature /> : <TypesetName text={name} />}
    </h1>
  );

  // The head's script makes the pick in a built page. The dev server serves
  // the bare template, which has no such script, so it is made here instead.
  useEffect(() => {
    if (!nameStyleRandom || document.documentElement.dataset.nameStyle) return;
    document.documentElement.dataset.nameStyle = Math.random() < 0.5 ? 'text' : 'signature';
  }, [nameStyleRandom]);

  return (
    <>
      <Dawn />
      <div className="banner">
        <div className="banner__text">
          {nameStyleRandom
            ? (['text', 'signature'] as const).map((as) => heading(as, true))
            : heading(nameStyle, false)}
          {siteConfig.home.butterfly ? (
            <Butterfly
              note={
                siteConfig.home.butterflyNote.text.trim()
                  ? siteConfig.home.butterflyNote
                  : undefined
              }
            />
          ) : null}
          <p className="banner__tagline">{tagline}</p>
          <HomeBody />
          {links.length > 0 ? (
            <ul
              className={`banner__links banner__links--${style}`}
              aria-label={`${siteConfig.title}: profiles and contact`}
            >
              {links.map((link) => (
                <li key={`${link.key}:${link.href}`}>
                  <a
                    className={style === 'icon' ? 'icon-chip' : undefined}
                    href={link.href}
                    {...(link.key === 'email'
                      ? {}
                      : { rel: 'me noopener noreferrer', target: '_blank' })}
                    {...(style === 'icon' ? { 'data-tip': link.label } : {})}
                  >
                    {style === 'label' ? null : <ProfileIcon of={link.key} />}
                    {/* Kept in the markup when the mark stands alone: the name is
                      what a screen reader reads out, and what a tooltip shows
                      a reader who cannot place the mark. */}
                    <span className={style === 'icon' ? 'visually-hidden' : undefined}>
                      {link.label}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {avatar ? <Avatar src={avatar} /> : null}
        <SelectedWork />
        <HomeNews />
      </div>
    </>
  );
}
