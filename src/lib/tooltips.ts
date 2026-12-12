import { placeFrame } from './previews';

/**
 * Tooltips drawn like the site's popovers, in place of the browser's own,
 * which cannot be styled: the same frame, arrow and fade as the reference
 * previews (`.ref-preview-frame`), placed the same way (`placeFrame`).
 *
 * Two kinds of thing get one:
 *
 * - anything marked `data-tip`, an icon that stands for a word: the feed mark
 *   in the header, the profile marks on the front page and the People page.
 *   The tip is the word, small, uppercase and in the accent. Each already
 *   carries that word for a screen reader, so the tip is for the eye only.
 * - an abbreviation in a post, `<abbr title>`: the abbreviation as the tip's
 *   title, the words it stands for under it. Its `title` is taken off when a
 *   pointer first reaches it, so the browser's tooltip does not open as well,
 *   and kept as `data-tip`; a screen reader that reads `title` has it until
 *   then, and a reader who cannot point has the words spelled out at the
 *   abbreviation's first use. A tap shows it too, since tapping an
 *   abbreviation does nothing else.
 *
 * It opens after the same short wait as a preview, at once for keyboard focus,
 * and closes when the pointer leaves, on a scroll, a click or Escape.
 */

const SELECTOR = '[data-tip], abbr[title]';
const SHOW_AFTER = 350;

function contentFor(element: HTMLElement): { title: string; text?: string } | undefined {
  if (element.tagName === 'ABBR') {
    const title = element.getAttribute('title');
    if (title !== null) {
      element.dataset.tip = title;
      element.removeAttribute('title');
    }
    const words = element.dataset.tip?.trim();
    const short = element.textContent?.trim();
    return words && short ? { title: short, text: words } : undefined;
  }
  const label = element.dataset.tip?.trim();
  return label ? { title: label } : undefined;
}

export function tooltips(root: Document = document): () => void {
  let frame: HTMLDivElement | undefined;
  let showing: HTMLElement | undefined;
  let timer = 0;

  const hide = () => {
    window.clearTimeout(timer);
    showing = undefined;
    frame?.remove();
    frame = undefined;
  };

  const show = (element: HTMLElement) => {
    const content = contentFor(element);
    if (!content || !element.isConnected) return;
    hide();
    showing = element;
    frame = document.createElement('div');
    frame.className = 'ref-preview-frame tip';
    frame.inert = true;
    frame.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.className = 'tip__title';
    title.textContent = content.title;
    frame.append(title);
    if (content.text) {
      const text = document.createElement('span');
      text.className = 'tip__text';
      text.textContent = content.text;
      frame.append(text);
    }
    document.body.append(frame);
    placeFrame(frame, element.getBoundingClientRect());
    // Measured above, then shown, so the fade runs.
    frame.dataset.open = '';
  };

  const elementOf = (event: Event): HTMLElement | null => {
    const target = event.target;
    return target instanceof Element ? target.closest<HTMLElement>(SELECTOR) : null;
  };

  const onOver = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const element = elementOf(event);
    if (!element || element === showing) return;
    // Off with the `title` now, before the browser's own tooltip can open.
    if (element.tagName === 'ABBR') contentFor(element);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => show(element), SHOW_AFTER);
  };

  const onOut = (event: PointerEvent) => {
    // A finger lifting is a pointer leaving, just before the tap's click: it
    // closed the tip that the click was about to close, and the click then
    // opened it again. A touch has no hover to end; the click decides.
    if (event.pointerType === 'touch') return;
    const element = elementOf(event);
    if (!element) return;
    const into = event.relatedTarget;
    if (into instanceof Node && element.contains(into)) return;
    hide();
  };

  const onFocus = (event: FocusEvent) => {
    const element = elementOf(event);
    if (element?.matches(':focus-visible')) show(element);
  };

  // A tap on an abbreviation shows its words, and a second one hides them.
  const onClick = (event: MouseEvent) => {
    const element = elementOf(event);
    if (element?.tagName === 'ABBR' && element !== showing) {
      show(element);
      return;
    }
    hide();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && frame) hide();
  };

  root.addEventListener('pointerover', onOver);
  root.addEventListener('pointerout', onOut);
  root.addEventListener('focusin', onFocus);
  root.addEventListener('focusout', hide);
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  window.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('resize', hide);

  return () => {
    hide();
    root.removeEventListener('pointerover', onOver);
    root.removeEventListener('pointerout', onOut);
    root.removeEventListener('focusin', onFocus);
    root.removeEventListener('focusout', hide);
    root.removeEventListener('click', onClick);
    root.removeEventListener('keydown', onKey);
    window.removeEventListener('scroll', hide);
    window.removeEventListener('resize', hide);
  };
}
