/** What follows the text of a post without being its end. */
const BACK_MATTER = '.references, .footnotes';
/** A paragraph that holds one of these ends in it, not in a word. */
const NOT_WORDS = 'img, picture, video, iframe, .katex-display';

/** The paragraph or list item the text ends in, or null if it ends in something else. */
export function lastWords(text: Element): HTMLElement | null {
  let last = [...text.children]
    .reverse()
    .find((child) => !child.matches(BACK_MATTER) && child.getClientRects().length > 0);
  // Into a list, its last item, and what that item ends in.
  while (last?.matches('ul, ol')) {
    const item: Element | null = last.lastElementChild;
    last = item?.lastElementChild?.matches('p, ul, ol')
      ? item.lastElementChild
      : (item ?? undefined);
  }
  if (!(last instanceof HTMLElement) || !last.matches('p, li')) return null;
  return last.querySelector(NOT_WORDS) ? null : last;
}

/**
 * The box of the last character of the text, or null where it does not end in
 * a word. A mark is put after it for as long as it takes to measure, since the
 * last node in the page need not be the last on the line: a margin note is
 * written after the word it belongs to, and maths carries a hidden copy.
 */
export function endOfText(text: Element): DOMRect | null {
  const last = lastWords(text);
  if (!last) return null;
  const mark = document.createElement('span');
  // A word joiner: no width, and it cannot start a line by itself.
  mark.textContent = '\u2060';
  last.append(mark);
  const box = mark.getBoundingClientRect();
  mark.remove();
  return box;
}
