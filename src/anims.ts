import Phaser from 'phaser';
import { SEQUENCES } from './generated/assets';

type Atlas = keyof typeof SEQUENCES;
type SequenceOf<A extends Atlas> = keyof (typeof SEQUENCES)[A] & string;

/** Frame names for one packed sequence, e.g. `Idle/00` … `Idle/19`. */
function seq<A extends Atlas>(
  atlas: A,
  name: SequenceOf<A>,
): Phaser.Types.Animations.AnimationFrame[] {
  const count = (SEQUENCES[atlas] as Record<string, number>)[name];
  return Array.from({ length: count }, (_, i) => ({
    key: atlas,
    frame: `${name}/${String(i).padStart(2, '0')}`,
  }));
}

export const AnimKeys = {
  FrogIdleUp: 'frog-idle-up',
  FrogHopUp: 'frog-hop-up',
  FrogIdleSide: 'frog-idle-side',
  FrogHopSide: 'frog-hop-side',
  // The hop split in two for gameplay: take-off plays during the move tween,
  // landing plays after it and can be cut short by the next hop.
  FrogTakeoffUp: 'frog-takeoff-up',
  FrogLandUp: 'frog-land-up',
  FrogTakeoffSide: 'frog-takeoff-side',
  FrogLandSide: 'frog-land-side',
  FrogPreview: 'frog-preview',
  Car1Drive: 'car1-drive',
  Car2Drive: 'car2-drive',
  Car3Drive: 'car3-drive',
} as const;
export type AnimKey = (typeof AnimKeys)[keyof typeof AnimKeys];

/**
 * Sprite origin per atlas, as a fraction of the frame's (shared) source box.
 * Every frame in an atlas group shares one box, so one origin fits all anims.
 * Tune these in the Anim Viewer (`?anims`).
 */
export const ORIGINS: Record<Atlas, { x: number; y: number }> = {
  // The frog's body centre (idle art spans y 31–106 of the 121 px box), so the
  // frog sits centred in its tile and stays in place when rotated 180°.
  frog: { x: 0.5, y: 0.56 },
  cars: { x: 0.5, y: 0.5 },
};

/**
 * Squash-and-stretch layered on the idle loops (see fx/Breathe.ts). The idle
 * art only moves ~2 px at game size, so this makes the breathing readable.
 * Tune `amount` in the Anim Viewer.
 */
export const IDLE_BREATHE = {
  amount: 0.04,
  anims: new Set<string>([AnimKeys.FrogIdleUp, AnimKeys.FrogIdleSide]),
};

/**
 * All animation definitions. Frog side-view art faces LEFT; use flipX for right.
 * Back-view art faces UP; rotate 180° for down hops (per PLAN.md).
 */
const DEFS: Phaser.Types.Animations.Animation[] = [
  {
    key: AnimKeys.FrogIdleUp,
    frames: seq('frog', 'Idle'),
    frameRate: 12, // ~1.7 s per breath
    repeat: -1,
  },
  {
    key: AnimKeys.FrogHopUp,
    frames: [...seq('frog', 'IdleToJump'), ...seq('frog', 'Jump'), ...seq('frog', 'JumpToIdle')],
    frameRate: 48,
    repeat: 0,
  },
  {
    key: AnimKeys.FrogIdleSide,
    frames: seq('frog', 'SV_Idle'),
    frameRate: 12, // ~1.7 s per breath
    repeat: -1,
  },
  {
    key: AnimKeys.FrogHopSide,
    frames: [
      ...seq('frog', 'SV_IdleToJump'),
      ...seq('frog', 'SV_Jump'),
      ...seq('frog', 'SV_JumpToIdle'),
    ],
    frameRate: 48,
    repeat: 0,
  },
  // Frame rates below are for the viewer; the Frog plays these with a fixed
  // `duration` (HOP_MS / LAND_MS in config.ts) so they always match the movement.
  {
    key: AnimKeys.FrogTakeoffUp,
    frames: [...seq('frog', 'IdleToJump'), ...seq('frog', 'Jump')],
    frameRate: 48,
    repeat: 0,
  },
  { key: AnimKeys.FrogLandUp, frames: seq('frog', 'JumpToIdle'), frameRate: 48, repeat: 0 },
  {
    key: AnimKeys.FrogTakeoffSide,
    frames: [...seq('frog', 'SV_IdleToJump'), ...seq('frog', 'SV_Jump')],
    frameRate: 48,
    repeat: 0,
  },
  { key: AnimKeys.FrogLandSide, frames: seq('frog', 'SV_JumpToIdle'), frameRate: 48, repeat: 0 },
  {
    key: AnimKeys.FrogPreview,
    frames: seq('frog', 'Moving_Preview'),
    frameRate: 30,
    repeat: -1,
  },
  { key: AnimKeys.Car1Drive, frames: seq('cars', 'Car01'), frameRate: 24, repeat: -1 },
  { key: AnimKeys.Car2Drive, frames: seq('cars', 'Car02'), frameRate: 24, repeat: -1 },
  { key: AnimKeys.Car3Drive, frames: seq('cars', 'Car03'), frameRate: 24, repeat: -1 },
];

/** Register every animation once, globally. Safe to call more than once. */
export function registerAnimations(anims: Phaser.Animations.AnimationManager): void {
  for (const def of DEFS) {
    if (!anims.exists(def.key!)) anims.create(def);
  }
}

/** The atlas an animation draws from (used to pick its origin). */
export function atlasOf(key: string): Atlas {
  return key.startsWith('car') ? 'cars' : 'frog';
}

export const ALL_ANIM_KEYS: readonly AnimKey[] = Object.values(AnimKeys);
