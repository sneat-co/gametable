// Shape presets — the four outlines the form offers before anyone reaches for
// custom drawing. Deliberately furniture-neutral: a `rectangle` is a 6x4
// wargaming table here, a meeting room in CommunityCentrum and a rack in
// Assetus. The host names them; this module only knows their geometry.

import type { SeatKind, ShapeSpec } from './model.ts';

export type PresetId = 'square' | 'rectangle' | 'round' | 'booth';

export interface PresetParams {
  /** Used by `square` (side), `rectangle` (long side) and `booth`. */
  width?: number;
  /** Used by `rectangle` and `booth`. */
  height?: number;
  /** Used by `round`. */
  diameter?: number;
}

export interface PresetDescriptor {
  id: PresetId;
  /** Neutral label. Hosts are free to relabel in their own vocabulary. */
  label: string;
  /** Which of the params this preset reads, so a form can show only those. */
  params: Array<'width' | 'height' | 'diameter'>;
  defaults: Required<PresetParams>;
  /** The seating this preset starts with when an item is first created. */
  defaultSeatCount: number;
  defaultSeatKind: SeatKind;
}

export const PRESETS: readonly PresetDescriptor[] = [
  {
    id: 'square',
    label: 'Square',
    params: ['width'],
    defaults: { width: 120, height: 120, diameter: 120 },
    defaultSeatCount: 4,
    defaultSeatKind: 'chair',
  },
  {
    id: 'rectangle',
    label: 'Rectangle (W x H)',
    params: ['width', 'height'],
    defaults: { width: 180, height: 120, diameter: 120 },
    defaultSeatCount: 6,
    defaultSeatKind: 'chair',
  },
  {
    id: 'round',
    label: 'Round (diameter)',
    params: ['diameter'],
    defaults: { width: 130, height: 130, diameter: 130 },
    defaultSeatCount: 6,
    defaultSeatKind: 'chair',
  },
  {
    id: 'booth',
    label: 'Booth (benches along the long sides)',
    params: ['width', 'height'],
    defaults: { width: 180, height: 100, diameter: 130 },
    defaultSeatCount: 2,
    defaultSeatKind: 'bench',
  },
];

export function presetById(id: PresetId): PresetDescriptor | undefined {
  return PRESETS.find((p) => p.id === id);
}

/** Builds the outline spec for a preset, filling any omitted param from its defaults. */
export function shapeFromPreset(id: PresetId, params: PresetParams = {}): ShapeSpec {
  const preset = presetById(id) ?? PRESETS[0];
  const width = positiveOr(params.width, preset.defaults.width);
  const height = positiveOr(params.height, preset.defaults.height);
  const diameter = positiveOr(params.diameter, preset.defaults.diameter);

  switch (preset.id) {
    case 'square':
      return { kind: 'rect', width, height: width };
    case 'round':
      return { kind: 'circle', diameter };
    case 'rectangle':
    case 'booth':
      return { kind: 'rect', width, height };
  }
}

/**
 * Best-effort reverse mapping, so re-opening a saved item lands the form on the
 * preset that produced it. A custom outline has no preset and returns null.
 */
export function presetForShape(shape: ShapeSpec, seatKind?: SeatKind): PresetId | null {
  switch (shape.kind) {
    case 'circle':
      return 'round';
    case 'rect':
      if (seatKind === 'bench') return 'booth';
      return shape.width === shape.height ? 'square' : 'rectangle';
    case 'polygon':
      return null;
  }
}

function positiveOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}
