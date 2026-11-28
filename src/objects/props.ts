import type { PropKind } from '../levels/types';

export interface PropSpec {
  /** Frame in the `env` atlas. */
  frame: string;
  /** Display scale relative to the packed frame. */
  scale: number;
  /** Columns the prop covers, starting at its `col`. */
  span: number;
  /** Whether it blocks the frog unless the level overrides it. */
  blocking: boolean;
  /** Origin, chosen so the prop's base sits at `baseInset` px above the row's bottom edge. */
  originY: number;
  baseInset: number;
}

/**
 * How each scenery item fits the 80 px grid. Tall items (trees) overhang the
 * row above, as in a 3/4 view; depth sorting by y keeps the overlap correct.
 */
export const PROPS: Record<PropKind, PropSpec> = {
  // 147×193 → 88×116: canopy overhangs the row above, trunk sits in its cell.
  Tree: { frame: 'Tree', scale: 0.6, span: 1, blocking: true, originY: 0.93, baseInset: 6 },
  // 81×77 → 69×65
  Bush: { frame: 'Bush', scale: 0.85, span: 1, blocking: true, originY: 0.9, baseInset: 8 },
  // 200×57 → 160×46: exactly two columns
  Fence: { frame: 'Fence', scale: 0.8, span: 2, blocking: true, originY: 0.9, baseInset: 12 },
  // 198×62 → 160×50
  Wall: { frame: 'Wall', scale: 0.81, span: 2, blocking: true, originY: 0.9, baseInset: 12 },
};

/** Small decorative decals scattered on grass, never blocking. */
export const DECALS: { frame: string; weight: number; scale: number }[] = [
  { frame: 'accs02', weight: 5, scale: 1 }, // grass tuft
  { frame: 'accs04', weight: 3, scale: 1 }, // flower
  { frame: 'accs03', weight: 2, scale: 1 }, // pebble
  { frame: 'accs01', weight: 1, scale: 0.45 }, // light patch
];
