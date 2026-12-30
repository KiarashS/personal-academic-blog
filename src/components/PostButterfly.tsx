import { useEffect, useRef } from 'react';
import { ButterflyDrawing } from './ButterflyDrawing';
import { flightPath, REST_TILT, type FlightStep, type Point } from '../lib/butterfly';
import { endOfText } from '../lib/end-of-text';

const FLIGHT_MS = 3000;
/** Where the foot of the body is, as shares of the drawing's box. */
const FEET = { x: 0.5, y: 0.66 };

/**
 * The front page's butterfly at the end of a post: when a reader gets to the
 * end of the text it flies in from the right and settles after the last word,
 * where a magazine puts its end mark. Once for each visit to the post.
 *
 * It goes straight after the post's body, in a box with no height of its own
 * that only gives it something to be placed from. Until it comes it is already
 * where it will land, unseen, and that place coming into view is what calls
 * it. Decoration, so nothing announces it and it takes no pointer.
 */
export function PostButterfly() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const butterfly = ref.current;
    const container = butterfly?.parentElement;
    const text = container?.previousElementSibling;
    if (!butterfly || !container || !(text instanceof HTMLElement)) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let flight: Animation | null = null;
    let gone = false;

    /** Where its feet go, from the container's corner. */
    const target = (): Point => {
      const origin = container.getBoundingClientRect();
      const width = butterfly.offsetWidth;
      const height = butterfly.offsetHeight;
      const column = text.getBoundingClientRect();
      const end = endOfText(text);
      const x = end ? end.right + width * 0.74 : 0;
      if (end && x + width * 0.5 <= column.right + 2) {
        // Its body at the height of the letters, its feet near the baseline.
        return { x: x - origin.left, y: end.top + end.height * 0.8 - origin.top };
      }
      // On the rule over whatever comes under the post.
      const under = container.parentElement?.nextElementSibling?.getBoundingClientRect();
      return {
        x: column.right - width * 0.9 - origin.left,
        y: (under?.height ? under.top : column.bottom) - height * 0.1 - origin.top,
      };
    };

    const transform = ({ x, y, rotate }: FlightStep) =>
      `translate(${x - butterfly.offsetWidth * FEET.x}px, ${y - butterfly.offsetHeight * FEET.y}px) rotate(${rotate}deg)`;

    const place = () => {
      butterfly.style.transform = transform({ ...target(), rotate: REST_TILT });
    };

    const land = () => {
      if (gone) return;
      const to = target();
      const edge = document.documentElement.clientWidth - container.getBoundingClientRect().left;
      const steps = flightPath({ x: edge + butterfly.offsetWidth, y: to.y - 150 }, to);
      butterfly.dataset.state = 'flying';
      flight = butterfly.animate(
        steps.map((step) => ({ transform: transform(step) })),
        { duration: FLIGHT_MS, easing: 'linear', fill: 'forwards' },
      );
      flight.finished.then(
        () => {
          // Where the end is now, if a picture above has loaded meanwhile.
          place();
          flight?.cancel();
          flight = null;
          butterfly.dataset.state = 'resting';
        },
        () => {},
      );
    };

    // Well inside the window, so that it lands where the reader is reading and
    // not at the bottom edge. Half of it, never all: placed at a fraction of a
    // pixel, it can be wholly in view and still count as a hair less than 1.
    const arrival = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        arrival.disconnect();
        land();
      },
      { rootMargin: '0px 0px -15% 0px', threshold: 0.5 },
    );
    // Pictures, fonts, folds and the window's width all move the end.
    const size = new ResizeObserver(place);

    // Measured once the fonts are in, since they decide where the line ends.
    void document.fonts.ready.then(() => {
      if (gone) return;
      place();
      size.observe(text);
      if (reduced) butterfly.dataset.state = 'resting';
      else arrival.observe(butterfly);
    });

    return () => {
      gone = true;
      arrival.disconnect();
      size.disconnect();
      flight?.cancel();
    };
  }, []);

  return (
    <div aria-hidden="true" className="post-butterfly">
      <span className="butterfly" data-state="hidden" ref={ref}>
        <ButterflyDrawing />
      </span>
    </div>
  );
}
