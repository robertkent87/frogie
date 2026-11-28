/**
 * Level data. A level is GRID_ROWS lanes, listed top to bottom; each lane is
 * one grid row.
 *
 * - `grass`: safe ground, drawn with the grass texture and random decals.
 * - `path`:  safe ground, drawn with the sandy Floor strip (pavements, medians).
 * - `road`:  traffic lane (cars arrive in M3). Adjacent road lanes form one road.
 * - `water`: river lane (logs and drowning arrive in M4).
 * - `goal`:  the finish row. Landing on it completes the level.
 */
export type LaneType = 'grass' | 'path' | 'road' | 'water' | 'goal';

/** Static scenery items, from the `env` atlas. */
export type PropKind = 'Tree' | 'Bush' | 'Fence' | 'Wall';

export interface PropDef {
  kind: PropKind;
  /** Leftmost column the prop occupies. */
  col: number;
  /** Whether the frog can't enter the prop's cells. Defaults per kind (see objects/props.ts). */
  blocking?: boolean;
}

export interface LaneDef {
  type: LaneType;
  props?: PropDef[];
  /** Extra decals on grass lanes, 0–1. Defaults to 0.35. */
  decalDensity?: number;
}

export interface LevelDef {
  name: string;
  /** Exactly GRID_ROWS lanes, top to bottom. */
  lanes: LaneDef[];
  /** Start cell. Defaults to the middle column of the bottom row. */
  start?: { col: number; row: number };
  /** Seed for decal scattering, so a level always looks the same. */
  seed?: string;
}
