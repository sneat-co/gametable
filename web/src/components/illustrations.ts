// The illustration language for GameTable.space.
//
// The public pages ran on 50 stock photographs that frequently contradicted
// their own captions: a board game store illustrated with a laptop, a
// wargaming table with a gaming keyboard, a tabletop tournament engine with an
// esports racing rig, a game night with a crowd on a pier. Beyond looking
// generic, that steadily argued we were a video-gaming product — the adjacent
// market we are not selling to.
//
// These are drawn instead, in the product's own visual vocabulary: the
// top-down floorplan. A table renders at its real proportions with its real
// seats and its real status, so the picture states a fact rather than
// decorating around one. Everything inherits the theme, and nothing costs a
// network request.

export type TableShape = 'standard_4x4' | 'wargame_6x4' | 'rpg_round' | 'booth_6top';
export type TableStatus = 'available' | 'reserved' | 'in_play' | 'maintenance';

const STATUS_TOKEN: Record<TableStatus, string> = {
  available: 'var(--accent-green)',
  in_play: 'var(--accent-cyan)',
  reserved: 'var(--accent-amber)',
  maintenance: 'var(--accent-rose)',
};

interface TableDiagramInput {
  type: TableShape;
  capacity: number;
  status: TableStatus;
  /** Seats currently occupied; filled seats are drawn solid. */
  playersSeated?: number;
  /** Accessible description. Omit to render the diagram as decorative. */
  title?: string;
}

interface Point {
  x: number;
  y: number;
}

const VIEW_W = 160;
const VIEW_H = 120;
const SEAT_R = 6.5;

/** Seat positions evenly spaced around a circular table. */
function seatsAroundCircle(cx: number, cy: number, radius: number, count: number): Point[] {
  const seats: Point[] = [];
  for (let i = 0; i < count; i += 1) {
    // Start at the top and work clockwise.
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    seats.push({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  }
  return seats;
}

/** Evenly spaced offsets along a side, inset from the corners. */
function spread(start: number, end: number, count: number): number[] {
  if (count <= 0) return [];
  const step = (end - start) / (count + 1);
  return Array.from({ length: count }, (_, i) => start + step * (i + 1));
}

/**
 * Seat positions around a rectangular table.
 *
 * A squarish table seats one player per side, the way a four-player board game
 * is actually laid out. A long table (a 6x4 wargaming board) seats players
 * facing each other down the long sides first, and only overflows onto the
 * ends when the capacity demands it.
 */
function seatsAroundRect(x: number, y: number, w: number, h: number, count: number): Point[] {
  const gap = SEAT_R + 5;
  const squarish = Math.max(w, h) / Math.min(w, h) < 1.25;

  let top: number;
  let bottom: number;
  let left: number;
  let right: number;

  if (squarish && count >= 4) {
    top = Math.ceil(count / 4);
    right = Math.ceil((count - top) / 3);
    bottom = Math.ceil((count - top - right) / 2);
    left = count - top - right - bottom;
  } else {
    top = Math.ceil(count / 2);
    bottom = count - top;
    left = 0;
    right = 0;
    const maxPerLongSide = Math.floor(w / (SEAT_R * 3));
    if (top > maxPerLongSide) {
      const overflow = (top - maxPerLongSide) + (bottom - Math.min(bottom, maxPerLongSide));
      top = Math.min(top, maxPerLongSide);
      bottom = Math.min(bottom, maxPerLongSide);
      right = Math.ceil(overflow / 2);
      left = overflow - right;
    }
  }

  return [
    ...spread(x, x + w, top).map((sx) => ({ x: sx, y: y - gap })),
    ...spread(y, y + h, right).map((sy) => ({ x: x + w + gap, y: sy })),
    ...spread(x, x + w, bottom).reverse().map((sx) => ({ x: sx, y: y + h + gap })),
    ...spread(y, y + h, left).reverse().map((sy) => ({ x: x - gap, y: sy })),
  ];
}

/**
 * A single table seen from above, at its real proportions, with its real
 * seats and status. Replaces the stock photograph that used to sit here.
 */
export function tableDiagram(input: TableDiagramInput): string {
  const accent = STATUS_TOKEN[input.status] ?? STATUS_TOKEN.available;
  const seated = Math.max(0, Math.min(input.playersSeated ?? 0, input.capacity));
  const cx = VIEW_W / 2;
  const cy = VIEW_H / 2;

  let surface: string;
  let seats: Point[];

  if (input.type === 'rpg_round') {
    const r = 32;
    surface = `<circle cx="${cx}" cy="${cy}" r="${r}" class="gt-ill-surface"/>`;
    seats = seatsAroundCircle(cx, cy, r + SEAT_R + 5, input.capacity);
  } else {
    // 4x4 square, 6x4 wargaming board, and the long booth, to scale.
    const ratio = input.type === 'wargame_6x4' ? 6 / 4 : input.type === 'booth_6top' ? 6 / 3.5 : 1;
    const h = input.type === 'standard_4x4' ? 60 : 52;
    const w = Math.min(h * ratio, 104);
    const x = cx - w / 2;
    const y = cy - h / 2;
    surface = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" class="gt-ill-surface"/>`;
    if (input.type === 'booth_6top') {
      // Benches down the long sides rather than loose chairs.
      surface += `<rect x="${x}" y="${y - 11}" width="${w}" height="6" rx="3" class="gt-ill-bench"/>`;
      surface += `<rect x="${x}" y="${y + h + 5}" width="${w}" height="6" rx="3" class="gt-ill-bench"/>`;
    }
    seats = seatsAroundRect(x, y, w, h, input.capacity);
  }

  const seatMarks = input.type === 'booth_6top'
    ? '' // the benches already carry the seating
    : seats
        .map((s, i) => {
          const filled = i < seated;
          return `<circle cx="${round(s.x)}" cy="${round(s.y)}" r="${SEAT_R}" class="gt-ill-seat${filled ? ' is-taken' : ''}"/>`;
        })
        .join('');

  const a11y = input.title
    ? `role="img" aria-label="${escapeAttribute(input.title)}"`
    : 'aria-hidden="true" focusable="false"';

  return `
    <svg class="gt-illustration gt-table-diagram" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid meet" style="--gt-ill-accent: ${accent};" ${a11y}>
      ${gridBackdrop()}
      ${surface}
      ${seatMarks}
    </svg>
  `;
}

/** The faint plan-drawing grid every illustration sits on. */
function gridBackdrop(): string {
  const lines: string[] = [];
  for (let x = 16; x < VIEW_W; x += 16) lines.push(`M${x} 0V${VIEW_H}`);
  for (let y = 16; y < VIEW_H; y += 16) lines.push(`M0 ${y}H${VIEW_W}`);
  return `<path d="${lines.join('')}" class="gt-ill-grid"/>`;
}

export type VenueArchetype = 'cafe' | 'wargaming' | 'tcg' | 'rpg';

/**
 * A room laid out the way each kind of venue actually lays one out. These
 * carry the same information the old captions claimed and the old photographs
 * contradicted.
 */
export function venueArchetypeScene(kind: VenueArchetype): string {
  const scenes: Record<VenueArchetype, string> = {
    // Small square tables packed close, with a counter along one wall.
    cafe: `
      <rect x="8" y="8" width="144" height="14" rx="4" class="gt-ill-bench"/>
      ${squareTable(38, 48)}${squareTable(90, 48)}${squareTable(64, 92)}
      <circle cx="20" cy="15" r="4" class="gt-ill-seat"/>
      <circle cx="34" cy="15" r="4" class="gt-ill-seat"/>
      <circle cx="48" cy="15" r="4" class="gt-ill-seat"/>`,
    // Two 6x4 boards with terrain scattered across them.
    wargaming: `
      <rect x="14" y="20" width="60" height="40" rx="3" class="gt-ill-surface"/>
      <rect x="86" y="20" width="60" height="40" rx="3" class="gt-ill-surface"/>
      <rect x="14" y="72" width="132" height="34" rx="3" class="gt-ill-surface"/>
      <path d="M26 46l7-11 7 11Z" class="gt-ill-terrain"/>
      <path d="M52 40l6-9 6 9Z" class="gt-ill-terrain"/>
      <path d="M98 44l7-11 7 11Z" class="gt-ill-terrain"/>
      <rect x="120" y="34" width="14" height="12" rx="2" class="gt-ill-terrain"/>
      <rect x="34" y="82" width="16" height="14" rx="2" class="gt-ill-terrain"/>
      <path d="M74 84l7-10 7 10Z" class="gt-ill-terrain"/>`,
    // Paired duelling tables in rows, the way organised play is seated.
    tcg: `
      ${duelTable(12, 16)}${duelTable(86, 16)}
      ${duelTable(12, 62)}${duelTable(86, 62)}`,
    // One big round table in a private room, GM screen at the head.
    rpg: `
      <rect x="10" y="10" width="140" height="100" rx="8" class="gt-ill-room"/>
      <circle cx="80" cy="64" r="30" class="gt-ill-surface"/>
      <rect x="62" y="24" width="36" height="8" rx="3" class="gt-ill-bench"/>
      ${seatsAroundCircle(80, 64, 41, 6).map((s) => `<circle cx="${round(s.x)}" cy="${round(s.y)}" r="6" class="gt-ill-seat"/>`).join('')}`,
  };

  return `
    <svg class="gt-illustration gt-archetype" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      ${gridBackdrop()}
      ${scenes[kind]}
    </svg>
  `;
}

/**
 * A row of boxes standing on one shelf, filling it left to right. One box per
 * row leans against its neighbour, which is what a real game shelf looks like.
 */
function shelfRow(baseline: number, widths: number[], accentIndex: number): string {
  const gap = 2.5;
  const leanIndex = accentIndex + 2;
  let x = 12;
  return widths
    .map((w, i) => {
      const h = 34 + ((i * 7) % 11);
      const left = x;
      x += w + gap;
      const cls = `gt-ill-box${i === accentIndex ? ' is-accent' : ''}`;
      if (i === leanIndex) {
        return `<rect x="${left}" y="${baseline - h}" width="${w}" height="${h}" rx="1.5" class="${cls}" transform="rotate(9 ${left} ${baseline})"/>`;
      }
      return `<rect x="${left}" y="${baseline - h}" width="${w}" height="${h}" rx="1.5" class="${cls}"/>`;
    })
    .join('');
}

function squareTable(x: number, y: number): string {
  return `<rect x="${x}" y="${y}" width="32" height="26" rx="3" class="gt-ill-surface"/>
    <circle cx="${x + 16}" cy="${y - 7}" r="5" class="gt-ill-seat"/>
    <circle cx="${x + 16}" cy="${y + 33}" r="5" class="gt-ill-seat"/>`;
}

function duelTable(x: number, y: number): string {
  return `<rect x="${x}" y="${y}" width="62" height="24" rx="3" class="gt-ill-surface"/>
    <path d="M${x + 31} ${y}v24" class="gt-ill-divider"/>
    <circle cx="${x + 31}" cy="${y - 8}" r="5" class="gt-ill-seat"/>
    <circle cx="${x + 31}" cy="${y + 32}" r="5" class="gt-ill-seat"/>`;
}

export type ModuleScene = 'tables' | 'library' | 'events' | 'tournaments' | 'dispatch';

/** Small schematic scenes for the capability sections. */
export function moduleScene(kind: ModuleScene): string {
  const scenes: Record<ModuleScene, string> = {
    tables: `${squareTable(16, 30)}${squareTable(66, 30)}<rect x="112" y="26" width="34" height="34" rx="3" class="gt-ill-surface"/>
      <circle cx="129" cy="19" r="5" class="gt-ill-seat is-taken"/><circle cx="129" cy="67" r="5" class="gt-ill-seat"/>
      <rect x="16" y="84" width="130" height="20" rx="3" class="gt-ill-room"/>`,
    // A bookcase of game boxes, spines out, one leaning the way they do.
    library: `<path d="M6 10v100M154 10v100M6 110h148M6 58h148M6 10h148" class="gt-ill-shelf"/>
      ${shelfRow(56, [14, 9, 11, 20, 9, 13, 10, 16, 11], 2)}
      ${shelfRow(108, [11, 17, 9, 12, 9, 22, 10, 13, 12], 5)}`,
    // A week strip with the recurring nights blocked out.
    events: `${[0, 1, 2, 3, 4, 5, 6].map((d) => `<rect x="${8 + d * 21}" y="20" width="17" height="80" rx="3" class="gt-ill-room"/>`).join('')}
      <rect x="8" y="36" width="17" height="26" rx="3" class="gt-ill-block is-accent"/>
      <rect x="71" y="52" width="17" height="34" rx="3" class="gt-ill-block"/>
      <rect x="134" y="30" width="17" height="42" rx="3" class="gt-ill-block is-accent"/>`,
    // A knockout bracket collapsing to one winner.
    tournaments: `<path d="M14 24h26v22h26M14 68h26V46M14 90h26v22h26M14 134h26v-22" class="gt-ill-line"/>
      <path d="M66 46h26v22h26M66 112h26V68" class="gt-ill-line"/>
      <path d="M118 68h26" class="gt-ill-line is-accent"/>
      ${[[8, 20], [8, 64], [8, 86], [60, 42], [60, 108], [112, 64]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="${i === 5 ? 32 : 26}" height="9" rx="3" class="gt-ill-block${i === 5 ? ' is-accent' : ''}"/>`).join('')}`,
    // One link card fanning out into chat threads.
    dispatch: `<rect x="52" y="14" width="56" height="34" rx="5" class="gt-ill-surface"/>
      <path d="M60 26h34M60 34h22" class="gt-ill-line"/>
      <path d="M80 48v14M80 62H30v12M80 62h50v12" class="gt-ill-line"/>
      ${[10, 60, 110].map((x) => `<rect x="${x}" y="76" width="40" height="30" rx="6" class="gt-ill-block"/><path d="M${x + 8} 88h24M${x + 8} 96h14" class="gt-ill-line"/>`).join('')}`,
  };

  return `
    <svg class="gt-illustration gt-module-scene" viewBox="0 0 ${VIEW_W} ${kind === 'tournaments' ? 150 : VIEW_H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      ${kind === 'tournaments' ? '' : gridBackdrop()}
      ${scenes[kind]}
    </svg>
  `;
}

/**
 * A deterministic floorplan banner for a venue card. Seeded by the venue slug
 * so a given venue always draws the same room, and no two venues in a list
 * look alike.
 */
export function venueFloorplanBanner(seed: string, archetype: VenueArchetype = 'cafe'): string {
  const rand = seededRandom(seed);
  const tables: string[] = [];
  const cols = 4;
  const rows = 3;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (rand() < 0.22) continue; // leave gangways between the tables
      const w = rand() < 0.25 ? 30 : 20;
      const x = 12 + c * 36 + (36 - w) / 2;
      const y = 16 + r * 34;
      const taken = rand() < 0.4;
      tables.push(`<rect x="${round(x)}" y="${y}" width="${w}" height="18" rx="3" class="gt-ill-surface${taken ? ' is-taken' : ''}"/>`);
    }
  }
  return `
    <svg class="gt-illustration gt-venue-banner gt-archetype-${archetype}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      ${gridBackdrop()}
      ${tables.join('')}
    </svg>
  `;
}

/** Small deterministic PRNG so a venue's floorplan is stable across renders. */
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
