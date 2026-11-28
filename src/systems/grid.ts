import { GRID_COLS, GRID_ROWS, TILE_SIZE } from '../config';

export type Dir = 'up' | 'down' | 'left' | 'right';

export const DIR_VECTORS: Record<Dir, { dc: number; dr: number }> = {
  up: { dc: 0, dr: -1 },
  down: { dc: 0, dr: 1 },
  left: { dc: -1, dr: 0 },
  right: { dc: 1, dr: 0 },
};

export interface Cell {
  col: number;
  row: number;
}

/** World position of a cell's centre. */
export function cellCenter(col: number, row: number): { x: number; y: number } {
  return { x: (col + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE };
}

/** Top edge (world y) of a row. */
export function rowTop(row: number): number {
  return row * TILE_SIZE;
}

export function inGrid(col: number, row: number): boolean {
  return col >= 0 && col < GRID_COLS && row >= 0 && row < GRID_ROWS;
}

export const cellKey = (col: number, row: number) => `${col},${row}`;
