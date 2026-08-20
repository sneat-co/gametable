// Per-route document title and description.
//
// The router swapped views without touching <title>, so every page in the app
// shared the home page's title — in a browser tab, in a bookmark, in a shared
// link preview, and to a crawler. Each route now says what it is.

const SITE = 'GameTable.space';

interface PageMeta {
  title: string;
  description: string;
}

const DEFAULT_META: PageMeta = {
  title: `${SITE} — run your game nights from one place`,
  description:
    'Tables, game library, weekly nights, and tournament brackets for game stores, board game cafés, tabletop clubs, and TCG shops. Nothing for your community to install.',
};

/** Title and description for a route. Venue pages get the venue's own name. */
export function metaForPath(path: string, venueName?: string): PageMeta {
  if (path === '/pricing' || path === '/pricing/') {
    return {
      title: `Pricing — ${SITE}`,
      description:
        'One price, whichever capabilities you switch on. Free forever for student and non-profit clubs. No cut of your door money and no contract.',
    };
  }

  if (path === '/venues' || path.startsWith('/venues')) {
    return {
      title: `Find a table near you — ${SITE}`,
      description:
        'Browse friendly local game stores, board game cafés, wargaming clubs, and tabletop communities, and see what is on this week.',
    };
  }

  if (/^\/(register|register-venue)\/?$/.test(path)) {
    return {
      title: `Set up your venue — ${SITE}`,
      description: 'List your game store, board game café, or club, and share your first game night.',
    };
  }

  const tableMatch = path.match(/^\/(?:venue|v)\/[a-zA-Z0-9_-]+\/t\/([a-zA-Z0-9_-]+)\/?$/);
  if (tableMatch) {
    const where = venueName ? ` at ${venueName}` : '';
    return {
      title: `Table companion${where} — ${SITE}`,
      description: 'What is on this table, what is on the shelf, and what is on tonight.',
    };
  }

  if (/^\/(?:venue|v)\/[a-zA-Z0-9_-]+/.test(path)) {
    const name = venueName || 'Venue';
    return {
      title: `${name} — what's on this week`,
      description: `Tonight's schedule, the game library, and free tables at ${name}.`,
    };
  }

  if (path === '/manage' || path.startsWith('/manage/') || /^\/(operator|app|dashboard)(\/|$)/.test(path)) {
    const where = venueName ? `${venueName} — ` : '';
    return {
      title: `${where}Venue console — ${SITE}`,
      description: 'Tonight\'s schedule, table status, and the game library for your venue.',
    };
  }

  return DEFAULT_META;
}

/** Write the route's title and description into the document head. */
export function applyPageMeta(path: string, venueName?: string): void {
  if (typeof document === 'undefined') return;
  const meta = metaForPath(path, venueName);
  document.title = meta.title;
  setMetaContent('name', 'description', meta.description);
  setMetaContent('property', 'og:title', meta.title);
  setMetaContent('property', 'og:description', meta.description);
  setMetaContent('property', 'og:url', `https://gametable.space${path}`);
}

function setMetaContent(attribute: 'name' | 'property', key: string, value: string): void {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', value);
}
