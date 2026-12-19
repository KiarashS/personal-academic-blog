/*
 * A post's title in a list becoming the heading of the post it opens.
 *
 * The same View Transitions API as a selected-work card's flight
 * (`card-transition.ts`): the title clicked and the post's heading share a
 * `view-transition-name`, one in the picture before and one in the picture
 * after, so the browser moves and scales the one into the other while the
 * rest of the page cross-fades. It says that the page now open is the one the
 * reader picked.
 *
 * Links opt in with `data-post-link` (the blog's lists, the Featured rows,
 * related posts, the archive, search results and the front page's latest
 * posts). One listener on the document, in the capture phase, hears the click
 * before React Router's `Link` does; by preventing its default it stops the
 * `Link` navigating, and navigates itself inside the transition. Where the API
 * is missing, for a reader who asks for less motion, and for a middle or a
 * modified click, it does nothing and the link works as any link does. Back
 * is not animated.
 */
import { routerPath, shouldRoute } from './internal-links';

const NAME = 'post-title';

const canTransition = (): boolean =>
  typeof document !== 'undefined' && typeof document.startViewTransition === 'function';

/**
 * The element that flies. A name may only go on a box that is in one piece,
 * and a link that wraps onto a second line is in two, so a wrapped title
 * flies as its heading instead; a title wrapped outside any heading is left
 * to the cross-fade.
 */
function flyer(link: HTMLAnchorElement): HTMLElement | null {
  if (link.getClientRects().length === 1) return link;
  return link.closest<HTMLElement>('h2, h3, h4');
}

/** Named, and drawn only as wide as its words, so the flight scales the words and not a column of space. */
function name(element: HTMLElement, on: boolean): void {
  if (on) {
    element.style.viewTransitionName = NAME;
    if (getComputedStyle(element).display === 'block') element.style.width = 'fit-content';
  } else {
    element.style.removeProperty('view-transition-name');
    element.style.removeProperty('width');
  }
}

/** Polled on a timer: while a transition's update runs, animation frames do not fire (see card-transition.ts). */
function waitFor(find: () => HTMLElement | null, timeout: number): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const started = performance.now();
    const check = () => {
      const found = find();
      if (found || performance.now() - started > timeout) resolve(found);
      else window.setTimeout(check, 16);
    };
    check();
  });
}

const heading = () => document.querySelector<HTMLElement>('.post-header h1');

/** Listens for clicks on post links; returns its own cleanup. `go` is the router's navigate. */
export function postTransitions(go: (to: string) => void): () => void {
  const onClick = (event: MouseEvent) => {
    if (!canTransition() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>('a[data-post-link]');
    if (!link || !shouldRoute(link, event)) return;
    const from = flyer(link);
    if (!from) return;

    event.preventDefault();
    const to = routerPath(link);
    // The heading to land on is the one that says what the link said. Not
    // simply a new heading: from one post to another React keeps the same
    // `h1` and changes its words, so the old post's heading would match at
    // once, before the new post was drawn.
    const title = link.textContent?.trim() ?? '';
    name(from, true);

    const transition = document.startViewTransition(async () => {
      // The first picture has been taken: the name has done its work there.
      name(from, false);
      go(to);
      const target = await waitFor(() => {
        const found = heading();
        return found && found.textContent?.trim() === title ? found : null;
      }, 2500);
      if (target) name(target, true);
    });
    void transition.finished.finally(() => {
      name(from, false);
      const target = heading();
      if (target) name(target, false);
    });
  };
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
