/**
 * Previews of what a reference points at. Resting the pointer on "(3)",
 * "Figure 2", "Theorem 1", a citation, a footnote's number or a code callout,
 * or reaching one with the keyboard, shows that equation, figure, statement,
 * reference or note in a card beside the link, so a reader can check it
 * without losing their place. The link still goes there when followed.
 *
 * The card is a copy of the target as the page already draws it, so it is
 * the same picture in the same theme and needs nothing from the build. It is
 * for the eye only: `inert` and hidden from assistive technology, which can
 * follow the link and read the real thing, and it takes no pointer events, so
 * it never stands between the pointer and the text under it. A touch is a
 * tap on the link, which jumps as it always did.
 *
 * It is drawn like the site's popovers: a frame (`.ref-preview-frame`) with
 * the same border, corners and shadow, a short fade towards the link as it
 * opens, and an arrow on the edge facing the link, pointing at it. The copy
 * is inside, in `.ref-preview`, which clips what runs long; the frame is
 * apart from it so the clipping does not cut off the arrow.
 */

const LINKS = [
  'a.xref',
  'a.eqref',
  'a[href^="#bib-"]',
  'a[data-footnote-ref]',
  'a.code-callout',
].join(', ');

/**
 * Furniture that means nothing in a copy: permalinks, buttons, back-links, and
 * a paragraph's margin notes, which in a card have no margin to stand in and
 * spilled past its edge; their numbers stay in the text.
 */
const STRIP = [
  '.sidenote',
  '.caption-anchor',
  '.heading-anchor',
  '.theorem__anchor',
  '.data-footnote-backref',
  '.mermaid-figure__expand',
  '.chart__spec',
  '.chart__data',
  '.chart__live',
  'button',
  'script',
].join(', ');

const SHOW_AFTER = 350;
/**
 * A card is as wide as what it shows, between these: a one-line footnote or
 * a short equation gets a small card rather than a wide, mostly empty one,
 * and prose wraps at the widest. A chart, a diagram or images side by side
 * have no width of their own to fit (they take their container's), so their
 * cards are the widest.
 */
const WIDTH = { min: 16 * 16, max: 28 * 16 };
const FULL_WIDTH = '.chart, .mermaid-figure, .subfigures, .compare';
const GAP = 8;
/** Between the link and the card: room for the arrow. */
const OFFSET = 12;
/** The arrow keeps this far from the card's corners. */
const ARROW_INSET = 16;

/** The part of the page a reference's card shows, or nothing worth showing. */
function contentOf(target: HTMLElement): HTMLElement | undefined {
  // A row of a sub-numbered equation is reached by an empty anchor in it;
  // the card shows the whole equation, which is what the row is read in.
  if (target.classList.contains('equation__anchor')) {
    const equation = target.closest<HTMLElement>('.equation');
    return equation ? (equation.cloneNode(true) as HTMLElement) : undefined;
  }
  // A heading is shown with the first paragraph of its section, which says
  // more than the heading's words, already in the link. The paragraph may be
  // under a sub-heading; the section ends at the next heading of its rank.
  const rank = /^H([2-6])$/.exec(target.tagName)?.[1];
  if (rank) {
    const box = document.createElement('div');
    box.append(target.cloneNode(true));
    for (let next = target.nextElementSibling; next; next = next.nextElementSibling) {
      const level = /^H([2-6])$/.exec(next.tagName)?.[1];
      if (level && level <= rank) break;
      if (next.tagName === 'P') {
        box.append(next.cloneNode(true));
        break;
      }
    }
    return box;
  }
  if (target.matches('details')) return undefined;
  return target.cloneNode(true) as HTMLElement;
}

/** Where a figure or table stands on the page, which means nothing in a card. */
const PLACED = ['figure--wide', 'figure--margin', 'table-wrap--wide'];

function clean(node: HTMLElement): HTMLElement {
  for (const part of node.querySelectorAll(STRIP)) part.remove();
  for (const part of [node, ...node.querySelectorAll<HTMLElement>('[id], [tabindex]')]) {
    part.removeAttribute('id');
    part.removeAttribute('tabindex');
  }
  // A live chart's copy shows the drawing the page arrived with.
  for (const chart of node.querySelectorAll('.chart--live')) chart.classList.remove('chart--live');
  // A figure or table set wider than the column, or out in its margin, is laid
  // out in the card as an ordinary one: the card has no margin to reach into,
  // and a wide figure's copy ran past the card's edge and lost its last
  // picture and the end of its caption.
  for (const part of [node, ...node.querySelectorAll<HTMLElement>(`.${PLACED.join(', .')}`)]) {
    part.classList.remove(...PLACED);
  }
  return node;
}

/**
 * What scrolls sideways on the page, a display equation or a table wider than
 * the column, cannot be scrolled in a card, which takes no pointer events; it
 * lost its right-hand end, an equation its number. Here it is scaled down to
 * the card's width instead. Code is not: it wraps in a card (prose.css).
 */
function fitSideways(card: HTMLElement): void {
  for (const box of card.querySelectorAll<HTMLElement>('*')) {
    if (box.tagName === 'PRE' || !/auto|scroll/.test(getComputedStyle(box).overflowX)) continue;
    const scale = box.clientWidth / box.scrollWidth;
    if (scale >= 0.99) continue;
    for (const child of box.children) (child as HTMLElement).style.zoom = String(scale);
  }
}

/**
 * Puts a popover's frame beside what it is about, `box` in the window: under
 * it when there is room, above it when not, centred on it and kept inside the
 * window, with the arrow (`--arrow-x`) over its middle and `data-side`
 * saying which edge faces it. The tooltips (tooltips.ts) are placed the same
 * way.
 */
export function placeFrame(frame: HTMLElement, box: DOMRect): void {
  const frameWidth = frame.offsetWidth;
  const height = frame.offsetHeight;
  const below = window.innerHeight - box.bottom - OFFSET >= height || box.top < height + OFFSET;
  const top = below ? box.bottom + OFFSET : box.top - height - OFFSET;
  const middle = box.left + box.width / 2;
  const left = Math.min(
    Math.max(GAP, middle - frameWidth / 2),
    window.innerWidth - frameWidth - GAP,
  );
  frame.style.top = `${Math.max(GAP, top)}px`;
  frame.style.left = `${left}px`;
  // The arrow over the middle of what it is about, wherever the frame was
  // moved to keep it in the window, and never in a rounded corner.
  const arrow = Math.min(Math.max(ARROW_INSET, middle - left), frameWidth - ARROW_INSET);
  frame.style.setProperty('--arrow-x', `${Math.round(arrow)}px`);
  frame.dataset.side = below ? 'below' : 'above';
}

export function referencePreviews(container: HTMLElement): () => void {
  let frame: HTMLDivElement | undefined;
  let showing: HTMLAnchorElement | undefined;
  let timer = 0;

  const hide = () => {
    window.clearTimeout(timer);
    showing = undefined;
    frame?.remove();
    frame = undefined;
  };

  const show = (link: HTMLAnchorElement) => {
    const id = decodeURIComponent(link.getAttribute('href')?.slice(1) ?? '');
    const target = id ? document.getElementById(id) : null;
    if (!target || target.contains(link)) return;

    // A footnote whose note stands in the margin beside the link is already
    // in view; a card would only cover it.
    const note = link.closest('sup')?.nextElementSibling;
    if (note instanceof HTMLElement && note.classList.contains('sidenote') && note.offsetParent) {
      return;
    }

    const content = contentOf(target);
    if (!content) return;

    hide();
    showing = link;
    frame = document.createElement('div');
    frame.className = 'ref-preview-frame';
    frame.inert = true;
    frame.setAttribute('aria-hidden', 'true');
    const card = document.createElement('div');
    card.className = 'prose ref-preview';
    card.append(clean(content));
    frame.append(card);
    document.body.append(frame);

    const widest = Math.min(WIDTH.max, window.innerWidth - 2 * GAP);
    if (card.querySelector(FULL_WIDTH)) {
      card.style.width = `${widest}px`;
    } else {
      card.style.width = 'max-content';
      card.style.minWidth = `${Math.min(WIDTH.min, widest)}px`;
      card.style.maxWidth = `${widest}px`;
    }
    // Fixed at what it measured, rounded up so no line wraps again, so the
    // card does not reflow as it is placed.
    const width = Math.ceil(card.getBoundingClientRect().width);
    card.style.width = `${width}px`;
    fitSideways(card);
    placeFrame(frame, link.getBoundingClientRect());
    if (card.scrollHeight > card.clientHeight + 1) card.dataset.clipped = '';
    // Measured above, then shown.
    frame.dataset.open = '';
  };

  const linkOf = (event: Event): HTMLAnchorElement | null => {
    const target = event.target;
    return target instanceof Element ? target.closest<HTMLAnchorElement>(LINKS) : null;
  };

  const onOver = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const link = linkOf(event);
    if (!link || link === showing) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => show(link), SHOW_AFTER);
  };

  const onOut = (event: PointerEvent) => {
    const link = linkOf(event);
    if (!link) return;
    const into = event.relatedTarget;
    if (into instanceof Node && link.contains(into)) return;
    hide();
  };

  const onFocus = (event: FocusEvent) => {
    const link = linkOf(event);
    if (link?.matches(':focus-visible')) show(link);
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && frame) hide();
  };

  container.addEventListener('pointerover', onOver);
  container.addEventListener('pointerout', onOut);
  container.addEventListener('focusin', onFocus);
  container.addEventListener('focusout', hide);
  // Following the link, or the page moving under the card, ends it.
  container.addEventListener('click', hide);
  document.addEventListener('keydown', onKey);
  window.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('resize', hide);

  return () => {
    hide();
    container.removeEventListener('pointerover', onOver);
    container.removeEventListener('pointerout', onOut);
    container.removeEventListener('focusin', onFocus);
    container.removeEventListener('focusout', hide);
    container.removeEventListener('click', hide);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('scroll', hide);
    window.removeEventListener('resize', hide);
  };
}
