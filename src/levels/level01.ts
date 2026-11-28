import type { LevelDef } from './types';

/**
 * Test level for M2: every lane type, odd and even road groups, a 3-row river,
 * and blocking scenery. No traffic or logs yet; those arrive in M3 and M4.
 */
export const level01: LevelDef = {
  name: 'Meadow Crossing',
  seed: 'level01',
  lanes: [
    /*  0 */ {
      type: 'goal',
      props: [
        { kind: 'Fence', col: 1 },
        { kind: 'Wall', col: 6 },
      ],
    },
    /*  1 */ {
      type: 'grass',
      props: [
        { kind: 'Tree', col: 0 },
        { kind: 'Bush', col: 4 },
        { kind: 'Tree', col: 8 },
      ],
    },
    /*  2 */ { type: 'water' },
    /*  3 */ { type: 'water' },
    /*  4 */ { type: 'water' },
    /*  5 */ {
      type: 'grass',
      props: [
        { kind: 'Bush', col: 2 },
        { kind: 'Bush', col: 6 },
      ],
    },
    /*  6 */ { type: 'road' },
    /*  7 */ { type: 'road' },
    /*  8 */ { type: 'path' },
    /*  9 */ { type: 'road' },
    /* 10 */ { type: 'road' },
    /* 11 */ { type: 'road' },
    /* 12 */ {
      type: 'grass',
      props: [
        { kind: 'Tree', col: 1 },
        { kind: 'Tree', col: 7 },
      ],
    },
    /* 13 */ { type: 'grass', decalDensity: 0.6 },
    /* 14 */ { type: 'path' },
    /* 15 */ {
      type: 'grass',
      props: [
        { kind: 'Bush', col: 0 },
        { kind: 'Bush', col: 8 },
      ],
    },
  ],
};
