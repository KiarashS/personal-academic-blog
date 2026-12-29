import { useEffect, useRef } from 'react';
import { ButterflyDrawing } from './ButterflyDrawing';
import {
  flightPath,
  REST_TILT,
  SIGNATURE_PLAY,
  type FlightStep,
  type Point,
  type SignaturePlay,
} from '../lib/butterfly';

/**
 * The rings as it lands: when each starts, how strong it starts and how far
 * it spreads, in the butterfly's widths. Each gap longer than the last, so
 * the ripple slows as the landing settles; evenly spaced, they ticked like a
 * metronome. Each fainter than the last, but every one spreads as far: a last
 * ring that stopped short of the others looked cut off.
 */
const RIPPLES = [
  { delay: 0, opacity: 0.6, scale: 2.2 },
  { delay: 340, opacity: 0.4, scale: 2.2 },
  { delay: 820, opacity: 0.25, scale: 2.2 },
];

/** How long the flight in takes, and the one away when the name is written again. */
const FLIGHT_MS = 3600;
const LEAVE_MS = 900;
/** With the name as type: after the highlighter stroke under it has started. */
const TEXT_DELAY_MS = 900;
/** With the signature: if the signature never says it is writing, land anyway. */
const SIGNATURE_FALLBACK_MS = 8000;
/**
 * Where its feet are, as shares of the drawing's box: the foot of the body,
 * which is the point set on the letter.
 */
const FEET = { x: 0.5, y: 0.66 };

/** The name's heading the reader can see: with names picked by chance, both are in the page. */
function visibleName(container: Element): HTMLElement | null {
  const names = [...container.querySelectorAll<HTMLElement>('.banner__name')];
  return names.find((name) => name.getClientRects().length > 0) ?? null;
}

/**
 * The top of the name's last letter, in the page: the ascender of the "h" in
 * "Kiarash". For type, the letter's box from a range over it, and the ink's
 * top from the font's own measurements; the stem sits in the first part of an
 * "h", so the feet go there and not over the arch.
 */
function typeTarget(type: HTMLElement): Point | null {
  const walker = document.createTreeWalker(type, NodeFilter.SHOW_TEXT);
  let last: Text | null = null;
  while (walker.nextNode()) last = walker.currentNode as Text;
  const text = last?.data.replace(/\s+$/, '') ?? '';
  if (!last || !text) return null;
  const range = document.createRange();
  range.setStart(last, text.length - 1);
  range.setEnd(last, text.length);
  const box = range.getBoundingClientRect();
  if (!box.width) return null;

  const style = getComputedStyle(type);
  const context = document.createElement('canvas').getContext('2d');
  let inkTop = box.top + box.height * 0.18;
  if (context) {
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const metrics = context.measureText(text.slice(-1));
    const content = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
    if (content > 0) {
      const scale = box.height / content;
      inkTop = box.top + (metrics.fontBoundingBoxAscent - metrics.actualBoundingBoxAscent) * scale;
    }
  }
  return { x: box.left + box.width * 0.24, y: inkTop };
}

/**
 * The top of the signature's last letter, and on it the highest point of its
 * outline, read off the path itself, mapped through the drawing's tilt into
 * the page.
 *
 * The last letter is the glyph that starts furthest right among those that
 * rise above the baseline (`data-baseline` on the drawing, or y=0). Not the
 * one that reaches furthest right: Damion's smile runs under the whole name
 * and ends past the "h", and was taken for it.
 */
function signatureTarget(svg: SVGSVGElement): Point | null {
  const baseline = Number(svg.getAttribute('data-baseline') ?? 0) || 0;
  const glyphs = [...svg.querySelectorAll<SVGGeometryElement>('.ks-glyph, .ks-stroke')];
  const letters = glyphs.filter((glyph) => glyph.getBBox().y < baseline);
  const pool = letters.length > 0 ? letters : glyphs;
  if (pool.length === 0) return null;
  const last = pool.reduce((right, glyph) =>
    glyph.getBBox().x > right.getBBox().x ? glyph : right,
  );
  const length = last.getTotalLength();
  let top = last.getPointAtLength(0);
  for (let i = 1; i <= 400; i++) {
    const point = last.getPointAtLength((length * i) / 400);
    if (point.y < top.y) top = point;
  }
  const matrix = last.getScreenCTM();
  if (!matrix) return null;
  const point = new DOMPoint(top.x, top.y).matrixTransform(matrix);
  return { x: point.x, y: point.y };
}

/**
 * A butterfly that flies in and settles on the name.
 *
 * It waits for the name: with the name as type, until the stroke under it is
 * on its way; with the signature, until the last ink is down, and when a click
 * writes the name again it flies off and comes back once the new ink is dry.
 * It lands on the top of the last letter, and while it rests it opens and
 * closes its wings now and then, as a butterfly basking does.
 *
 * Its drawing is in the page from the start, out of sight, so the server and
 * the browser agree; everything it does is in here. A reader who asks for
 * less motion, or who comes back to the front page from another, finds it
 * already there.
 *
 * With a `note`, the resting butterfly is a button: pointing at it, focusing
 * it or tapping it shows the note in a popover above it, which says why it is
 * there. Flying, it takes no pointer and no focus. Without a note it is
 * decoration, hidden from screen readers and from the pointer.
 *
 * While a mouse rests on it, it beats its wings at the speed it flies with,
 * without stopping, as links.kiarashs.ir's butterfly does; that is the
 * stylesheet's `:hover`. A click, a tap or the keyboard's focus gives it a
 * burst of the same beats (`.is-stirred`), since a finger or a focus ring
 * does not rest on it the way a pointer does. In place, never taking off, so
 * the note that opens with it stays where it is; and not at all for a reader
 * who asks for less motion.
 */
export function Butterfly({ note }: { note?: { title: string; text: string } }) {
  const ref = useRef<HTMLButtonElement & HTMLSpanElement>(null);
  const noteRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const butterfly = ref.current;
    const popover = noteRef.current;
    const container = butterfly?.parentElement;
    if (!butterfly || !container) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Back on the front page after leaving it (`data-front-seen`, Layout.tsx),
    // it is where it was: resting on the name.
    const still = reduced || document.documentElement.hasAttribute('data-front-seen');
    let flight: Animation | null = null;
    let timer = 0;
    let resting = false;
    let gone = false;

    /** Where its feet go, in the container's own coordinates. */
    const target = (): Point | null => {
      const name = visibleName(container);
      if (!name) return null;
      const svg = name.querySelector<SVGSVGElement>('.banner__signature svg');
      const type = name.querySelector<HTMLElement>('.banner__typeset');
      const page = svg ? signatureTarget(svg) : type ? typeTarget(type) : null;
      if (!page) return null;
      const origin = container.getBoundingClientRect();
      return { x: page.x - origin.x, y: page.y - origin.y };
    };

    /** A place for its feet, as the transform that puts them there. */
    const transform = ({ x, y, rotate }: FlightStep) => {
      const box = butterfly.getBoundingClientRect();
      const width = butterfly.offsetWidth || box.width;
      const height = butterfly.offsetHeight || box.height;
      return `translate(${x - width * FEET.x}px, ${y - height * FEET.y}px) rotate(${rotate}deg)`;
    };

    /**
     * The note above the resting butterfly, centred on it and kept inside the
     * frame's width; its little arrow stays pointing at the butterfly.
     */
    const placeNote = (at: Point) => {
      if (!popover) return;
      const width = popover.offsetWidth;
      const room = container.clientWidth;
      const left = Math.max(0, Math.min(at.x - width / 2, room - width));
      const top = at.y - butterfly.offsetHeight * FEET.y - popover.offsetHeight - 10;
      popover.style.left = `${left}px`;
      popover.style.top = `${top}px`;
      popover.style.setProperty('--arrow-x', `${at.x - left}px`);
    };

    const setOpen = (open: boolean) => {
      if (!popover) return;
      if (open) popover.dataset.open = '';
      else delete popover.dataset.open;
      butterfly.setAttribute('aria-expanded', String(open));
    };

    const rest = () => {
      const at = target();
      if (!at) return;
      butterfly.style.transform = transform({ ...at, rotate: REST_TILT });
      butterfly.dataset.state = 'resting';
      resting = true;
      if (popover) {
        butterfly.tabIndex = 0;
        placeNote(at);
      }
    };

    /** Taking off: no pointer, no focus, no note. */
    const takeOff = () => {
      butterfly.dataset.state = 'flying';
      resting = false;
      if (popover) {
        butterfly.tabIndex = -1;
        setOpen(false);
      }
    };

    /**
     * Off the window's left edge, at about the height of the name, so the
     * whole flight crosses what the reader can see.
     */
    const offstage = (near: Point): Point => {
      const origin = container.getBoundingClientRect();
      return { x: -origin.left - 70, y: near.y - 40 + 110 * Math.random() };
    };

    const land = () => {
      const to = target();
      if (!to || gone) return;
      const steps = flightPath(offstage(to), to);
      flight?.cancel();
      takeOff();
      flight = butterfly.animate(
        steps.map((step) => ({ transform: transform(step) })),
        { duration: FLIGHT_MS, easing: 'linear', fill: 'forwards' },
      );
      flight.finished.then(
        () => {
          flight?.cancel();
          flight = null;
          rest();
          ripple(to);
          light(to);
        },
        () => {},
      );
    };

    /**
     * One ring spreading from where it touched down (`.butterfly-ripple`):
     * after a flight only, so never on a return, where it is already resting.
     * Centred on its body, which sits above its feet.
     */
    const ripple = (at: Point) => {
      if (reduced || gone) return;
      const size = butterfly.offsetWidth;
      const y = at.y - butterfly.offsetHeight * (FEET.y - 0.5);
      // Three, as on water: each a moment after the last and fainter, the
      // whole over in about 1.7 seconds.
      RIPPLES.forEach(({ delay, opacity, scale }) => {
        const ring = document.createElement('span');
        ring.className = 'butterfly-ripple';
        ring.setAttribute('aria-hidden', 'true');
        ring.style.setProperty('--ripple-size', `${size}px`);
        ring.style.setProperty('--ripple-x', `${at.x}px`);
        ring.style.setProperty('--ripple-y', `${y}px`);
        ring.style.setProperty('--ripple-opacity', String(opacity));
        ring.style.setProperty('--ripple-scale', String(scale));
        ring.style.animationDelay = `${delay}ms`;
        ring.addEventListener('animationend', () => ring.remove(), { once: true });
        container.append(ring);
      });
    };

    /**
     * The light behind the name opens from its body as it touches down
     * (`.banner::before`), the first time it lands: the signature can be
     * written again, but the page is lit once. Not if the light has already
     * come up without it.
     */
    const light = (at: Point) => {
      const banner = container.closest<HTMLElement>('.banner');
      if (!banner || gone || 'lit' in banner.dataset) return;
      const glow = getComputedStyle(banner, '::before');
      if (Number(glow.opacity) > 0.05) return;
      const frame = container.getBoundingClientRect();
      const box = banner.getBoundingClientRect();
      const x = frame.left + at.x - box.left - parseFloat(glow.left);
      const y = frame.top + at.y - butterfly.offsetHeight * (FEET.y - 0.5) - box.top;
      banner.style.setProperty('--lit-x', `${x}px`);
      banner.style.setProperty('--lit-y', `${y - parseFloat(glow.top)}px`);
      banner.dataset.lit = '';
    };

    /** Up and away to the top left, before the name is written again. */
    const leave = () => {
      if (!resting && !flight) return;
      const from = target();
      flight?.cancel();
      takeOff();
      if (!from) return;
      const away = offstage({ x: from.x, y: from.y - 120 });
      flight = butterfly.animate(
        [
          { transform: transform({ ...from, rotate: REST_TILT }) },
          { transform: transform({ x: from.x - 30, y: from.y - 70, rotate: -30 }), offset: 0.3 },
          { transform: transform({ ...away, rotate: -50 }) },
        ],
        { duration: LEAVE_MS, easing: 'ease-in', fill: 'forwards' },
      );
      flight.finished.then(
        () => {
          butterfly.dataset.state = 'away';
        },
        () => {},
      );
    };

    const onSignature = (event: Event) => {
      const { finished } = (event as CustomEvent<SignaturePlay>).detail;
      window.clearTimeout(timer);
      leave();
      // Land a moment after the last ink is down.
      timer = window.setTimeout(land, Math.max(LEAVE_MS, finished + 300 - FLIGHT_MS));
    };

    const start = () => {
      if (gone) return;
      const name = visibleName(container);
      if (!name) return;
      if (still) {
        rest();
        return;
      }
      if (name.querySelector('.banner__signature')) {
        timer = window.setTimeout(land, SIGNATURE_FALLBACK_MS);
      } else {
        timer = window.setTimeout(land, TEXT_DELAY_MS);
      }
    };

    // Listening from the start: the signature begins writing when it comes
    // into view, which can be before the fonts below have settled.
    window.addEventListener(SIGNATURE_PLAY, onSignature);
    // The letter's position depends on the name's font, so it is measured once
    // the fonts are in.
    void document.fonts.ready.then(start);

    // A tap or a click opens the note and a second one closes it: on a phone
    // there is no pointing, and a reader who clicked may want it kept open.
    // A tap anywhere else, or Escape, closes it.
    const toggle = () => {
      if (resting) setOpen(!popover?.hasAttribute('data-open'));
    };
    const outside = (event: PointerEvent) => {
      if (!butterfly.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    if (popover) {
      butterfly.addEventListener('click', toggle);
      document.addEventListener('pointerdown', outside);
      document.addEventListener('keydown', escape);
    }

    /**
     * A burst of wing beats, 900ms of the flight's own, for a click, a tap or
     * the keyboard's focus; a resting mouse has `:hover` for as long as it
     * stays. The class is what the stylesheet watches. A click during a burst
     * starts it again rather than stacking a second timer, so a run of clicks
     * reads as one long flutter.
     */
    let stirred = 0;
    const stir = () => {
      if (!resting || reduced) return;
      window.clearTimeout(stirred);
      butterfly.classList.add('is-stirred');
      stirred = window.setTimeout(() => butterfly.classList.remove('is-stirred'), 900);
    };
    const onFocus = () => {
      if (butterfly.matches(':focus-visible')) stir();
    };
    // A click or a tap stirs it, the note opening with it.
    butterfly.addEventListener('click', stir);
    butterfly.addEventListener('focus', onFocus);

    // A resting butterfly follows its letter when the page reflows.
    const observer = new ResizeObserver(() => {
      if (resting) rest();
    });
    observer.observe(container);

    return () => {
      gone = true;
      window.clearTimeout(timer);
      window.removeEventListener(SIGNATURE_PLAY, onSignature);
      butterfly.removeEventListener('click', toggle);
      butterfly.removeEventListener('click', stir);
      butterfly.removeEventListener('focus', onFocus);
      window.clearTimeout(stirred);
      butterfly.classList.remove('is-stirred');
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      observer.disconnect();
      flight?.cancel();
    };
  }, []);

  if (!note) {
    return (
      <span aria-hidden="true" className="butterfly" data-state="hidden" ref={ref}>
        <ButterflyDrawing />
      </span>
    );
  }

  return (
    <>
      <button
        aria-describedby="butterfly-note"
        aria-expanded="false"
        aria-label={note.title}
        className="butterfly"
        data-state="hidden"
        ref={ref}
        tabIndex={-1}
        type="button"
      >
        <ButterflyDrawing />
      </button>
      <span className="butterfly-note" id="butterfly-note" ref={noteRef} role="tooltip">
        <strong className="butterfly-note__title">{note.title}</strong>
        <span className="butterfly-note__text">{note.text}</span>
      </span>
    </>
  );
}
