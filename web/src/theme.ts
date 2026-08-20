// Per-surface theming for GameTable.space.
//
// The site serves two audiences in two lighting conditions, so it runs two
// themes rather than one compromise:
//
//   light — the marketing and public surfaces. An operator evaluating the
//           product is on a laptop at a counter in daylight, reading dense
//           feature and pricing copy; a player opening a shared venue link
//           from WhatsApp is usually outdoors or on the move. Warm paper and
//           ink also keeps us in the tabletop category rather than reading as
//           an esports product.
//
//   dark  — the in-venue surfaces. The operator console lives on a tournament
//           desk and the table QR companion is opened at the table itself,
//           both typically in a dim room in the evening.
//
// A visitor's explicit choice always wins over the route default.

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'gametable.theme';

/** Surfaces used inside the venue, where a dark UI is easier on the eyes. */
function isInVenueSurface(path: string): boolean {
  // Operator console and its sub-pages (/manage/venue/...).
  if (path === '/manage' || path.startsWith('/manage/')) return true;
  // Legacy operator shortcuts that redirect into the console.
  if (/^\/(operator|app|dashboard)(\/|$)/.test(path)) return true;
  // The on-table QR companion: /venue/:slug/t/:tableId (and legacy /v/...).
  if (/^\/(?:venue|v)\/[a-zA-Z0-9_-]+\/t\/[a-zA-Z0-9_-]+\/?$/.test(path)) return true;
  return false;
}

/** The theme a given route uses when the visitor has not chosen one. */
export function themeForPath(path: string): Theme {
  return isInVenueSurface(path) ? 'dark' : 'light';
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
