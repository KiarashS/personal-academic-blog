import { ThemeIcon } from './ThemeIcon';
import { useTheme } from './ThemeProvider';

/** What each state says: its name, and what a click does. */
const STATES = [
  {
    state: 'auto',
    label: 'Theme follows your system. Switch to light.',
    title: 'Theme: system',
    text: 'Follows your device. Click for light.',
  },
  {
    state: 'light',
    label: 'Theme is light. Switch to dark.',
    title: 'Theme: light',
    text: 'Click for dark.',
  },
  {
    state: 'dark',
    label: 'Theme is dark. Follow your system instead.',
    title: 'Theme: dark',
    text: 'Click to follow your device.',
  },
] as const;

/**
 * Three states, cycled in order. Which icon and label show is decided by CSS
 * from the `data-theme` attribute, not by React: the markup is then identical
 * on the server and on first render, and already correct before hydration.
 * Only the visible span is announced, since the others are `display: none`.
 *
 * No box around it. It sits in a row of words, where a border would make it
 * the loudest thing in the line; what it needed was not an edge but a mark
 * worth looking at and a target worth aiming at, and it has both now.
 *
 * Each state carries its own tooltip, drawn like the front page's popovers
 * (`.theme-toggle__tip`), because which state shows is a CSS decision and one
 * tooltip on the button could not follow it. It replaced the browser's own
 * `title` tooltip, which cannot be styled. It is shown for a pointer that
 * rests on the button and for keyboard focus, and hidden from screen readers,
 * which read the state's label instead: the two say the same thing.
 */
export function ThemeToggle() {
  const { cycle } = useTheme();

  return (
    <button
      type="button"
      className="header-icon theme-toggle"
      onClick={(event) => cycle(event.currentTarget)}
    >
      {STATES.map(({ state, label, title, text }) => (
        <span className={`theme-toggle__${state}`} key={state}>
          <ThemeIcon of={state} />
          <span className="visually-hidden">{label}</span>
          <span aria-hidden="true" className="theme-toggle__tip">
            <span className="theme-toggle__tip-title">{title}</span>
            <span className="theme-toggle__tip-text">{text}</span>
          </span>
        </span>
      ))}
    </button>
  );
}
