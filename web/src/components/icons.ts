// One inline-SVG icon language for GameTable.space.
//
// The public pages previously used emoji as UI icons. Emoji render as a
// different typeface on every OS, ignore currentColor, sit on the text
// baseline instead of optical centre, and cannot take a stroke weight — which
// is why labels kept coming out as "📍13 Thomas St" with no gap. These are
// drawn on one grid instead: 24x24, stroke-based, inheriting colour and
// sizing from their container.
//
// Country flags in the registration form stay as emoji on purpose: a flag is
// a picture of a flag, and every platform already draws it well.

export type IconName =
  // wayfinding
  | 'pin' | 'clock' | 'phone' | 'mail' | 'globe' | 'link' | 'external'
  | 'arrow-right' | 'arrow-left' | 'search' | 'check' | 'star' | 'chevron-down'
  // the product's own nouns
  | 'table' | 'room' | 'game-box' | 'calendar' | 'trophy' | 'players' | 'player'
  | 'qr' | 'printer' | 'clipboard' | 'settings' | 'tag' | 'card' | 'timer'
  | 'building' | 'bolt' | 'megaphone' | 'sparkle' | 'alert'
  | 'mobile' | 'shield'
  // venue archetypes
  | 'coffee' | 'swords' | 'tcg' | 'dice'
  // chat platforms
  | 'whatsapp' | 'telegram' | 'discord';

interface IconOptions {
  /** Pixel size; icons are square. Defaults to 1em so they scale with text. */
  size?: number | string;
  /** Extra class names on the <svg>. */
  className?: string;
  /**
   * Accessible label. Omit for decorative icons sitting beside a text label —
   * those are marked aria-hidden so screen readers do not read them twice.
   */
  title?: string;
}

/** Stroke-drawn glyph bodies. */
const STROKE_PATHS: Record<string, string> = {
  pin: '<path d="M12 21.5s7-5.9 7-11.1a7 7 0 1 0-14 0C5 15.6 12 21.5 12 21.5Z"/><circle cx="12" cy="10.2" r="2.6"/>',
  clock: '<circle cx="12" cy="12" r="8.75"/><path d="M12 6.8V12l3.4 2"/>',
  phone: '<path d="M8.1 3.5h-2A2.6 2.6 0 0 0 3.5 6.4c0 7.8 6.3 14.1 14.1 14.1a2.6 2.6 0 0 0 2.9-2.6v-2a1.4 1.4 0 0 0-1.1-1.4l-3-.6a1.4 1.4 0 0 0-1.4.6l-.9 1.3a11.6 11.6 0 0 1-5.9-5.9l1.3-.9a1.4 1.4 0 0 0 .6-1.4l-.6-3a1.4 1.4 0 0 0-1.4-1.1Z"/>',
  mail: '<rect x="3" y="5.2" width="18" height="13.6" rx="2.2"/><path d="m3.6 6.6 7.3 5.2a2 2 0 0 0 2.2 0l7.3-5.2"/>',
  globe: '<circle cx="12" cy="12" r="8.75"/><path d="M3.3 12h17.4"/><path d="M12 3.25c2.2 2.4 3.4 5.5 3.4 8.75S14.2 18.35 12 20.75c-2.2-2.4-3.4-5.5-3.4-8.75S9.8 5.65 12 3.25Z"/>',
  link: '<path d="M10 13.8a3.9 3.9 0 0 0 5.9.4l2.4-2.4a3.9 3.9 0 0 0-5.5-5.5l-1.4 1.3"/><path d="M14 10.2a3.9 3.9 0 0 0-5.9-.4l-2.4 2.4a3.9 3.9 0 0 0 5.5 5.5l1.4-1.3"/>',
  external: '<path d="M13.5 4.5H19v5.5"/><path d="m18.6 4.9-7.4 7.4"/><path d="M18 14v4.2a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2V7.8A1.8 1.8 0 0 1 5.8 6H10"/>',
  'arrow-right': '<path d="M4.5 12h15"/><path d="m13.5 6 6 6-6 6"/>',
  'arrow-left': '<path d="M19.5 12h-15"/><path d="m10.5 18-6-6 6-6"/>',
  'chevron-down': '<path d="m6 9.5 6 6 6-6"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m15.8 15.8 4.2 4.2"/>',
  check: '<path d="m4.8 12.6 4.6 4.6L19.2 7.4"/>',
  star: '<path d="m12 3.6 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.8l5.9-.8Z"/>',

  // A table seen from above with seats on each side — the product's core atom.
  table: '<rect x="6.4" y="8.4" width="11.2" height="7.2" rx="1.4"/><path d="M9 8.4V6.2M15 8.4V6.2M9 15.6v2.2M15 15.6v2.2M6.4 12H4.2M19.8 12h-2.2"/>',
  // A room outline with a table inside it.
  room: '<rect x="3.2" y="4.6" width="17.6" height="14.8" rx="2"/><rect x="7.6" y="9.4" width="8.8" height="5.2" rx="1"/>',
  // A boxed game, lid and all.
  'game-box': '<path d="M3.4 7.6 12 3.8l8.6 3.8v8.8L12 20.2l-8.6-3.8Z"/><path d="M3.4 7.6 12 11.4l8.6-3.8"/><path d="M12 11.4v8.8"/>',
  calendar: '<rect x="3.4" y="5.4" width="17.2" height="15.2" rx="2"/><path d="M3.4 10h17.2M8.4 3.4v4M15.6 3.4v4"/>',
  trophy: '<path d="M8 4.4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 5.8H5.4a2.6 2.6 0 0 0 2.6 3.4M16 5.8h2.6a2.6 2.6 0 0 1-2.6 3.4"/><path d="M12 13.4v3.2M8.8 19.6h6.4l-.7-3H9.5Z"/>',
  players: '<circle cx="9" cy="8.6" r="3.1"/><path d="M3.6 19.4a5.6 5.6 0 0 1 10.8 0"/><path d="M16.2 6a3.1 3.1 0 0 1 0 5.9"/><path d="M17.4 14.4a5.6 5.6 0 0 1 3 5"/>',
  player: '<circle cx="12" cy="8.2" r="3.6"/><path d="M5.4 19.8a6.6 6.6 0 0 1 13.2 0"/>',
  qr: '<rect x="3.6" y="3.6" width="6.4" height="6.4" rx="1.2"/><rect x="14" y="3.6" width="6.4" height="6.4" rx="1.2"/><rect x="3.6" y="14" width="6.4" height="6.4" rx="1.2"/><path d="M14 14h3.2v3.2H14ZM20.4 14v6.4M14 20.4h3.2"/>',
  printer: '<path d="M7 8.6V3.8h10v4.8"/><rect x="3.4" y="8.6" width="17.2" height="7.6" rx="2"/><path d="M7 14.2h10v6H7Z"/>',
  clipboard: '<rect x="5" y="4.8" width="14" height="15.4" rx="2"/><path d="M9 4.8V3.6h6v1.2"/><path d="M8.6 11h6.8M8.6 15h4.4"/>',
  settings: '<circle cx="12" cy="12" r="3.1"/><path d="M19.6 14.4a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.3a1.9 1.9 0 1 1-3.8 0v-.2a1.6 1.6 0 0 0-2.8-1.1l-.1.1A1.9 1.9 0 1 1 5.1 16l.1-.1a1.6 1.6 0 0 0-1.1-2.7h-.3a1.9 1.9 0 1 1 0-3.8h.2a1.6 1.6 0 0 0 1.1-2.8l-.1-.1A1.9 1.9 0 1 1 7.7 3.8l.1.1a1.6 1.6 0 0 0 1.8.3H9.7a1.6 1.6 0 0 0 1-1.5v-.3a1.9 1.9 0 1 1 3.8 0v.2a1.6 1.6 0 0 0 2.7 1.1l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.3a1.9 1.9 0 1 1 0 3.8h-.2a1.6 1.6 0 0 0-1.5 1Z"/>',
  tag: '<path d="M11.3 3.6H5.4A1.8 1.8 0 0 0 3.6 5.4v5.9a1.8 1.8 0 0 0 .5 1.3l7.4 7.4a1.8 1.8 0 0 0 2.6 0l5.9-5.9a1.8 1.8 0 0 0 0-2.6l-7.4-7.4a1.8 1.8 0 0 0-1.3-.5Z"/><circle cx="8.2" cy="8.2" r="1.3"/>',
  card: '<rect x="2.8" y="5.4" width="18.4" height="13.2" rx="2.2"/><path d="M2.8 10h18.4M6.6 14.6h3.2"/>',
  timer: '<circle cx="12" cy="13.4" r="7.4"/><path d="M12 9.8v3.6l2.4 1.4M9.4 2.6h5.2M18.4 6.6l1.6-1.6"/>',
  building: '<path d="M4.4 20.4V5a1.6 1.6 0 0 1 1.6-1.6h7.2A1.6 1.6 0 0 1 14.8 5v15.4"/><path d="M14.8 10h3.6a1.6 1.6 0 0 1 1.6 1.6v8.8"/><path d="M3 20.4h18M7.8 7.4h3.6M7.8 11.4h3.6M7.8 15.4h3.6"/>',
  bolt: '<path d="M13.4 2.6 4.6 13.4h6.2l-1.2 8 8.8-10.8h-6.2Z"/>',
  megaphone: '<path d="M3.4 10.4v3.2a1.8 1.8 0 0 0 1.8 1.8h1.6l9.8 4.4V4.2L6.8 8.6H5.2a1.8 1.8 0 0 0-1.8 1.8Z"/><path d="M19.4 9.2a3.2 3.2 0 0 1 0 5.6M7 15.4v4.2"/>',
  sparkle: '<path d="m12 3.4 1.9 4.7 4.7 1.9-4.7 1.9L12 16.6l-1.9-4.7-4.7-1.9 4.7-1.9Z"/><path d="M18.6 15.4l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z"/>',
  alert: '<path d="M12 3.8 21 19.4H3Z"/><path d="M12 9.6v4.2M12 16.8v.1"/>',
  mobile: '<rect x="6.6" y="2.8" width="10.8" height="18.4" rx="2.4"/><path d="M10.6 18.4h2.8"/>',
  shield: '<path d="M12 3.2 5 6v5.4c0 4.2 2.9 8.1 7 9.4 4.1-1.3 7-5.2 7-9.4V6Z"/><path d="m9.2 11.8 2 2 3.6-3.6"/>',

  // Venue archetypes.
  coffee: '<path d="M4.4 8.4h12v6a4.6 4.6 0 0 1-4.6 4.6H9a4.6 4.6 0 0 1-4.6-4.6Z"/><path d="M16.4 9.8h1.4a2.6 2.6 0 0 1 0 5.2h-1.4"/><path d="M7.2 5.4V3.6M11 5.4V3.6M14.8 5.4V3.6"/>',
  swords: '<path d="M18.2 3.4h2.4v2.4L10.3 16.1 7.9 13.7Z"/><path d="m8.5 14.3-4.1 4.1 3.2 3.2 4.1-4.1"/><path d="M5.8 3.4H3.4v2.4l10.3 10.3 2.4-2.4Z"/><path d="m15.5 14.3 4.1 4.1-3.2 3.2-4.1-4.1"/>',
  // Three fanned cards — the TCG shelf.
  tcg: '<rect x="8.4" y="3.8" width="8.4" height="12.2" rx="1.4" transform="rotate(16 12.6 9.9)"/><rect x="6.4" y="6.6" width="8.4" height="12.2" rx="1.4"/>',
  // A d20 in silhouette: the RPG room, and the site mark.
  dice: '<path d="M12 2.8 20.2 7.4v9.2L12 21.2 3.8 16.6V7.4Z"/><path d="m12 6.6 4.6 8H7.4Z"/><path d="M12 6.6 3.9 7.3M12 6.6l8.1.7M7.4 14.6l-3.5 2M16.6 14.6l3.5 2M7.4 14.6 12 21.1l4.6-6.5"/>',
};

/** Brand marks, drawn as fills so they stay recognisable at small sizes. */
const FILL_PATHS: Record<string, string> = {
  whatsapp: '<path d="M12.04 2.4A9.5 9.5 0 0 0 3.9 16.79L2.6 21.6l4.94-1.29A9.5 9.5 0 1 0 12.04 2.4Zm0 1.72a7.78 7.78 0 1 1-3.96 14.47l-.28-.17-2.93.77.78-2.86-.18-.29a7.78 7.78 0 0 1 6.57-11.92Zm-3.2 3.9c-.16 0-.42.06-.64.3-.22.24-.85.83-.85 2.02 0 1.2.87 2.35.99 2.51.12.16 1.69 2.7 4.2 3.68 2.08.82 2.5.66 2.95.62.45-.04 1.46-.6 1.66-1.17.21-.58.21-1.07.15-1.17-.06-.1-.22-.16-.46-.28-.24-.12-1.46-.72-1.68-.8-.22-.08-.39-.12-.55.12-.16.24-.63.8-.77.96-.14.16-.28.18-.52.06-.24-.12-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.7-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.34-.76-1.83-.19-.44-.38-.38-.53-.39h-.45Z"/>',
  telegram: '<path d="M21.3 4.3 2.9 11.4c-1.06.4-1.05 1.9.02 2.28l4.5 1.6 1.74 5.4c.22.68 1.1.86 1.57.32l2.5-2.86 4.6 3.38c.63.46 1.53.12 1.7-.65l3.2-14.9c.18-.83-.63-1.53-1.43-1.22ZM8.8 14.1l9.05-5.6c.17-.1.35.13.2.27l-7.5 6.9c-.24.22-.4.53-.44.86l-.26 1.9-1.05-4.33Z"/>',
  discord: '<path d="M19.3 5.6a16.2 16.2 0 0 0-4-1.24l-.2.4a12.2 12.2 0 0 1 3.55 1.15 17.4 17.4 0 0 0-13.3 0A12.2 12.2 0 0 1 8.9 4.76l-.2-.4A16.2 16.2 0 0 0 4.7 5.6C2.2 9.32 1.52 12.95 1.86 16.53a16.4 16.4 0 0 0 4.98 2.5l.85-1.28a10.6 10.6 0 0 1-1.6-.77l.32-.24a11.7 11.7 0 0 0 11.18 0l.32.24a10.6 10.6 0 0 1-1.6.77l.85 1.28a16.4 16.4 0 0 0 4.98-2.5c.4-4.15-.68-7.75-2.84-10.93ZM8.55 14.35c-.98 0-1.78-.9-1.78-2s.79-2 1.78-2 1.8.9 1.78 2c0 1.1-.79 2-1.78 2Zm6.9 0c-.98 0-1.78-.9-1.78-2s.79-2 1.78-2 1.79.9 1.77 2c0 1.1-.78 2-1.77 2Z"/>',
};

const DEFAULT_SIZE = '1em';

/**
 * Render an icon as an inline SVG string.
 *
 * Decorative by default: pass `title` only when the icon carries meaning no
 * adjacent text already conveys.
 */
export function icon(name: IconName, options: IconOptions = {}): string {
  const size = options.size ?? DEFAULT_SIZE;
  const dimension = typeof size === 'number' ? `${size}` : size;
  const cls = ['gt-icon', options.className].filter(Boolean).join(' ');
  const labelled = Boolean(options.title);
  const a11y = labelled
    ? `role="img" aria-label="${escapeAttribute(options.title as string)}"`
    : 'aria-hidden="true" focusable="false"';

  const filled = FILL_PATHS[name];
  if (filled) {
    return `<svg class="${cls}" width="${dimension}" height="${dimension}" viewBox="0 0 24 24" fill="currentColor" ${a11y}>${filled}</svg>`;
  }

  const stroked = STROKE_PATHS[name];
  if (!stroked) {
    // An unknown name should be visible in review, not silently blank.
    throw new Error(`icon(): unknown icon name "${name}"`);
  }
  return `<svg class="${cls}" width="${dimension}" height="${dimension}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${stroked}</svg>`;
}

/**
 * An icon paired with its label, in a flex row.
 *
 * This is the fix for the "📍13 Thomas St" problem: the gap is owned by the
 * layout instead of by a space character someone has to remember to type.
 */
export function iconLabel(name: IconName, label: string, options: IconOptions = {}): string {
  return `<span class="gt-icon-label">${icon(name, options)}<span>${label}</span></span>`;
}

/** Every icon this module can draw — used by the tests to catch dead names. */
export function allIconNames(): IconName[] {
  return [...Object.keys(STROKE_PATHS), ...Object.keys(FILL_PATHS)] as IconName[];
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
