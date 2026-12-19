/**
 * The place a link lands on says so for a moment: a section, a figure, a
 * theorem, an equation, a footnote or an entry in the references is tinted
 * when a link takes the reader to it, and the tint fades over about a second
 * and a half. With several figures or equations on screen, the number alone
 * does not tell which one the link meant.
 *
 * Marked with `data-arrived` rather than left to `:target`: `:target` only
 * changes when the fragment does, so following the same link a second time
 * showed nothing, and its tint stayed on until some other fragment replaced
 * it. The stylesheet fades `[data-arrived]` out, and the attribute comes off
 * when the fade ends; for a reader who asks for less motion the tint holds
 * still instead, as `:target`'s did, until the next arrival.
 */

/** Only what a post or a page writes: not the header, the dialogs or the form fields. */
const SCOPE = '.prose';

/**
 * The element whose box says where the reader is. A row of a numbered group of
 * equations is an empty anchor at the head of the group, so the group is what
 * gets the tint.
 */
function boxFor(target: Element): Element {
  return target.closest('.equation') ?? target;
}

export function markArrival(target: Element | null): void {
  if (!target || !target.closest(SCOPE)) return;
  const box = boxFor(target);
  for (const old of document.querySelectorAll('[data-arrived]')) {
    if (old !== box) old.removeAttribute('data-arrived');
  }
  // Off and on again in the same frame starts the fade from the top, for a
  // second click on the same link.
  box.removeAttribute('data-arrived');
  void (box as HTMLElement).offsetWidth;
  box.setAttribute('data-arrived', '');
}

const byHash = (hash: string) => {
  if (!hash || hash === '#') return null;
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
};

/** The element a location's fragment names, if it is in the document. */
export function arrivalFor(hash: string): Element | null {
  return byHash(hash);
}

/**
 * The cases the router does not see: a link to the fragment the address
 * already has, which changes nothing the router watches, and the end of each
 * fade. Arrivals that change the address are marked where the page scrolls to
 * them, in `ScrollToTop` (Layout.tsx). Returns its own cleanup.
 */
export function watchArrivals(): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || link.hash !== window.location.hash) return;
    markArrival(byHash(link.hash));
  };
  const onEnd = (event: AnimationEvent) => {
    if (event.animationName !== 'arrive') return;
    if (event.target instanceof Element) event.target.removeAttribute('data-arrived');
  };
  document.addEventListener('click', onClick);
  document.addEventListener('animationend', onEnd);
  return () => {
    document.removeEventListener('click', onClick);
    document.removeEventListener('animationend', onEnd);
  };
}
