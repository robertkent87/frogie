import { GRID_COLS, GRID_ROWS } from '../config';
import { level01 } from './level01';
import type { LevelDef } from './types';

export const LEVELS: readonly LevelDef[] = [level01];

/** Throws a descriptive error if a level is malformed (caught at load, not mid-game). */
export function validateLevel(level: LevelDef): void {
  if (level.lanes.length !== GRID_ROWS) {
    throw new Error(
      `Level "${level.name}" has ${level.lanes.length} lanes; expected ${GRID_ROWS}.`,
    );
  }
  const start = startCell(level);
  if (start.col < 0 || start.col >= GRID_COLS || start.row < 0 || start.row >= GRID_ROWS) {
    throw new Error(`Level "${level.name}" start cell is outside the grid.`);
  }
  if (!level.lanes.some((l) => l.type === 'goal')) {
    throw new Error(`Level "${level.name}" has no goal lane.`);
  }
}

export function startCell(level: LevelDef): { col: number; row: number } {
  return level.start ?? { col: Math.floor(GRID_COLS / 2), row: GRID_ROWS - 1 };
}
