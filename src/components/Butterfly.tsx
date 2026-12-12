import { useEffect, useRef } from 'react';
import {
  flightPath,
  REST_TILT,
  SIGNATURE_PLAY,
  type FlightStep,
  type Point,
  type SignaturePlay,
} from '../lib/butterfly';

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
 * the browser agree; everything it does is in here. It is decoration, hidden
 * from screen readers and from the pointer. A reader who asks for less motion,
 * or who comes back to the front page from another, finds it already there.
 */
export function Butterfly() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const butterfly = ref.current;
    const container = butterfly?.parentElement;
    if (!butterfly || !container) return;

    const still =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.hasAttribute('data-navigated');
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

    const rest = () => {
      const at = target();
      if (!at) return;
      butterfly.style.transform = transform({ ...at, rotate: REST_TILT });
      butterfly.dataset.state = 'resting';
      resting = true;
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
      butterfly.dataset.state = 'flying';
      resting = false;
      flight = butterfly.animate(
        steps.map((step) => ({ transform: transform(step) })),
        { duration: FLIGHT_MS, easing: 'linear', fill: 'forwards' },
      );
      flight.finished.then(
        () => {
          flight?.cancel();
          flight = null;
          rest();
        },
        () => {},
      );
    };

    /** Up and away to the top left, before the name is written again. */
    const leave = () => {
      if (!resting && !flight) return;
      const from = target();
      flight?.cancel();
      resting = false;
      if (!from) return;
      const away = offstage({ x: from.x, y: from.y - 120 });
      butterfly.dataset.state = 'flying';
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

    // A resting butterfly follows its letter when the page reflows.
    const observer = new ResizeObserver(() => {
      if (resting) rest();
    });
    observer.observe(container);

    return () => {
      gone = true;
      window.clearTimeout(timer);
      window.removeEventListener(SIGNATURE_PLAY, onSignature);
      observer.disconnect();
      flight?.cancel();
    };
  }, []);

  return (
    <span aria-hidden="true" className="butterfly" data-state="hidden" ref={ref}>
      <svg focusable="false" viewBox="-50 -50 100 100">
        <defs>
          <linearGradient id="bf-fore" x1="0" x2="1" y1="1" y2="0">
            <stop offset="0" stopColor="#5b21b6" />
            <stop offset="0.45" stopColor="#2563eb" />
            <stop offset="0.8" stopColor="#06b6d4" />
            <stop offset="1" stopColor="#5eead4" />
          </linearGradient>
          <linearGradient id="bf-hind" x1="0" x2="0.6" y1="0" y2="1">
            <stop offset="0" stopColor="#db2777" />
            <stop offset="0.55" stopColor="#f97316" />
            <stop offset="1" stopColor="#facc15" />
          </linearGradient>
        </defs>
        {/* Drawn from above, head up. Each side is one group that folds about
            the body, the right one the left mirrored. */}
        {(['left', 'right'] as const).map((side) => (
          <g className={`butterfly__wing butterfly__wing--${side}`} key={side}>
            <g transform={side === 'right' ? 'scale(-1 1)' : undefined}>
              <path
                className="butterfly__hind"
                d="M-2 1C-14 0-30 8-33 20c-3 11 3 19 11 18 8-1 15-11 18-21 1-5 2-11 2-16Z"
                fill="url(#bf-hind)"
              />
              <path
                className="butterfly__fore"
                d="M-2-4C-10-17-26-34-41-34c-8 0-10 7-8 15 3 12 18 19 32 20 7 0 12-2 15-5Z"
                fill="url(#bf-fore)"
              />
              <path className="butterfly__veins" d="M-3-3-38-28M-3-3-44-15M-3 2-28 28M-3 2-14 33" />
              <circle className="butterfly__spot" cx="-40" cy="-26" r="2.6" />
              <circle className="butterfly__spot" cx="-34" cy="-30" r="1.7" />
              <circle className="butterfly__spot" cx="-45" cy="-19" r="1.6" />
              <circle className="butterfly__spot butterfly__spot--eye" cx="-23" cy="27" r="3.2" />
            </g>
          </g>
        ))}
        <path className="butterfly__antenna" d="M-1-11C-4-20-8-26-12-29M1-11C4-20 8-26 12-29" />
        <circle className="butterfly__tip" cx="-12" cy="-29" r="1.6" />
        <circle className="butterfly__tip" cx="12" cy="-29" r="1.6" />
        <ellipse className="butterfly__body" cx="0" cy="3" rx="2.6" ry="14" />
        <circle className="butterfly__body" cx="0" cy="-11" r="3" />
      </svg>
    </span>
  );
}
