import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { flushSync } from 'react-dom';
import type { ReactNode } from 'react';

/** What the reader picked. `system` follows the operating system. */
export type ThemeChoice = 'system' | 'light' | 'dark';
/** What that resolves to right now. */
export type Theme = 'light' | 'dark';

const ORDER: ThemeChoice[] = ['system', 'light', 'dark'];
const STORAGE_KEY = 'theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

interface ThemeContextValue {
  choice: ThemeChoice;
  theme: Theme;
  /**
   * Steps through system → light → dark → system. `from` is the control that
   * asked, which the new theme spreads out from; without one, the header's
   * toggle.
   */
  cycle: (from?: Element) => void;
  setChoice: (choice: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  choice: 'system',
  theme: 'light',
  cycle: () => {},
  setChoice: () => {},
});

/*
 * The reader's choice and the OS preference are both external state, so they
 * are read with useSyncExternalStore rather than copied into React state in an
 * effect. That also gives the prerendered markup a deterministic value to
 * hydrate against: `system` and `light`, matching what the server rendered.
 */

const listeners = new Set<() => void>();
let cachedChoice: ThemeChoice | null = null;

function readChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    // Private browsing modes throw on access; fall through to the default.
  }
  return 'system';
}

function subscribeChoice(onChange: () => void): () => void {
  const invalidate = () => {
    cachedChoice = null;
    onChange();
  };
  listeners.add(invalidate);
  window.addEventListener('storage', invalidate);
  return () => {
    listeners.delete(invalidate);
    window.removeEventListener('storage', invalidate);
  };
}

function getChoice(): ThemeChoice {
  cachedChoice ??= readChoice();
  return cachedChoice;
}

function writeChoice(next: ThemeChoice): void {
  cachedChoice = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // The choice still applies for this page view.
  }
  for (const listener of [...listeners]) listener();
}

/** `system` leaves the attribute off, which lets the stylesheet's prefers-color-scheme rules apply. */
function applyChoice(next: ThemeChoice): void {
  if (next === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = next;
}

/**
 * Where the new theme spreads out from: the middle of the control that asked,
 * or of the header's toggle when it was the keyboard, or the top right corner
 * when no toggle is on screen.
 */
function originOf(from?: Element): { x: number; y: number } {
  const control =
    from ??
    [...document.querySelectorAll('.theme-toggle')].find(
      (toggle) => toggle.getClientRects().length,
    );
  const box = control?.getBoundingClientRect();
  return box
    ? { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    : { x: window.innerWidth, y: 0 };
}

/**
 * A change of theme the reader made: the new theme spreads out over the old
 * in a circle from the toggle, over 0.55s, instead of every colour on the
 * screen flipping in one frame. The View Transitions API takes a picture of
 * the page, applies the change and takes a second; the second is uncovered
 * by a circle growing from the toggle until it reaches the farthest corner
 * (`[data-theme-fade]` in global.css switches the usual cross-fade off).
 * Inside the API's callback the page has to be in its new state already, so
 * the attribute is set there and React's render of the toggle is flushed
 * with it. Where the API is missing, or the reader asks for less motion, the
 * change is instant, as before; a change from another tab or from the
 * operating system is not a click on this page, so it is instant too.
 */
function changeTo(next: ThemeChoice, from?: Element): void {
  const root = document.documentElement;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || typeof document.startViewTransition !== 'function') {
    writeChoice(next);
    return;
  }
  const { x, y } = originOf(from);
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.dataset.themeFade = '';
  const transition = document.startViewTransition(() => {
    applyChoice(next);
    flushSync(() => writeChoice(next));
  });
  void transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        {
          duration: 550,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => undefined);
  void transition.finished.finally(() => delete root.dataset.themeFade);
}

function subscribeSystem(onChange: () => void): () => void {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function getSystem(): Theme {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

// The server snapshots are what the prerendered markup was built from, so they
// are what the client must hydrate against. Typed rather than asserted.
const serverChoice = (): ThemeChoice => 'system';
const serverSystem = (): Theme => 'light';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const choice = useSyncExternalStore(subscribeChoice, getChoice, serverChoice);
  const systemPreference = useSyncExternalStore(subscribeSystem, getSystem, serverSystem);

  useEffect(() => {
    // `system` leaves the attribute off entirely, which is what lets the
    // stylesheet's prefers-color-scheme rules apply — to the page and to the
    // toggle's own icon.
    applyChoice(choice);
  }, [choice]);

  const setChoice = useCallback((next: ThemeChoice) => changeTo(next), []);
  const cycle = useCallback(
    (from?: Element) => changeTo(ORDER[(ORDER.indexOf(getChoice()) + 1) % ORDER.length], from),
    [],
  );

  const theme: Theme = choice === 'system' ? systemPreference : choice;
  const value = useMemo(
    () => ({ choice, theme, cycle, setChoice }),
    [choice, theme, cycle, setChoice],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
