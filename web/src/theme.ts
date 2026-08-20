// Per-surface theming for GameTable.space.
//
// The site is a tool in some places and an experience in others, so it runs
// two themes rather than one compromise:
//
//   light — the pages you WORK in. Marketing and pricing copy an operator
//           evaluates on a laptop, the registration form, and the operator
//           console itself: long sessions over dense schedules, table grids,
//           and inventory. Warm paper and ink also keeps us in the tabletop
//           category rather than reading as an esports product.
//
//   dark  — the pages you PLAY in. Everything under /venue: the public venue
//           portal and the on-table QR companion are read in the room, in the
//           evening, at a glance, and should feel like the venue rather than
//           like admin software.
//
// The printable table cards are the exception — they are ink on paper.
//
// A visitor's explicit choice always wins over the route default.

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'gametable.theme';

/** Venue-facing surfaces read in the room: the public portal and table QR. */
function isVenueSurface(path: string): boolean {
  return /^\/(?:venue|v)\/[a-zA-Z0-9_-]+(?:\/|$)/.test(path);
}

/** The print sheet of table tent cards — ink on paper, never dark. */
function isPrintSurface(path: string): boolean {
  return /^\/(?:venue|v)\/[a-zA-Z0-9_-]+\/print-tables\/?$/.test(path);
}

/** The theme a given route uses when the visitor has not chosen one. */
export function themeForPath(path: string): Theme {
  if (isPrintSurface(path)) return 'light';
  return isVenueSurface(path) ? 'dark' : 'light';
}

/** An explicit visitor choice, or null when they have not made one. */
/** The current route, or '/' when rendering outside a browser (tests, SSR). */
export function currentPath(): string {
  if (typeof window === 'undefined' || !window.location) return '/';
  return window.location.pathname;
}

export function getThemeOverride(): Theme | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

export function setThemeOverride(theme: Theme | null): void {
  try {
    if (theme === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Private browsing with storage disabled: fall back to route defaults.
  }
}

/** The theme actually in effect: the visitor's choice, else the route default. */
export function resolveTheme(path: string): Theme {
  return getThemeOverride() ?? themeForPath(path);
}

/** Stamp the resolved theme onto <html> so the CSS token blocks apply. */
export function applyThemeForPath(path: string): Theme {
  const theme = resolveTheme(path);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  return theme;
}

/** Flip the current surface's theme and remember the choice. */
export function toggleTheme(path: string): Theme {
  const next: Theme = resolveTheme(path) === 'dark' ? 'light' : 'dark';
  setThemeOverride(next);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', next);
  }
  return next;
}
