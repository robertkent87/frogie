import Phaser from 'phaser';
import { AnimKeys, IDLE_BREATHE, ORIGINS } from '../anims';
import { BUMP_MS, FROG_SCALE, HOP_MS, INPUT_BUFFER_MS, LAND_MS, TILE_SIZE } from '../config';
import { Breathe } from '../fx/Breathe';
import { DIR_VECTORS, cellCenter, type Dir } from '../systems/grid';
import { sortedDepth, type Level } from './Level';

export type FrogState = 'idle' | 'hopping' | 'landing' | 'bumping';

export const FrogEvents = {
  /** (col, row) — fired when a hop lands on a new cell. */
  Landed: 'landed',
  /** (dir) — fired when a hop starts. */
  Hop: 'hop',
  /** (dir) — fired when a hop is refused by an edge or blocking scenery. */
  Bump: 'bump',
} as const;

interface ViewAnims {
  idle: string;
  takeoff: string;
  land: string;
}

const UP: ViewAnims = {
  idle: AnimKeys.FrogIdleUp,
  takeoff: AnimKeys.FrogTakeoffUp,
  land: AnimKeys.FrogLandUp,
};
const DOWN: ViewAnims = {
  idle: AnimKeys.FrogIdleDown,
  takeoff: AnimKeys.FrogTakeoffDown,
  land: AnimKeys.FrogLandDown,
};
const SIDE: ViewAnims = {
  idle: AnimKeys.FrogIdleSide,
  takeoff: AnimKeys.FrogTakeoffSide,
  land: AnimKeys.FrogLandSide,
};
const VIEW_ANIMS: Record<Dir, ViewAnims> = { up: UP, down: DOWN, left: SIDE, right: SIDE };

/** Feet sit about this far below the frog's centre; used for depth sorting against props. */
const FEET_OFFSET = TILE_SIZE * 0.45;
/** How far a blocked hop nudges toward the obstacle before springing back. */
const BUMP_DISTANCE = 10;

/**
 * Frogie. A Container positioned at the centre of the current cell, holding the
 * animated sprite. Hops tween the container; the sprite inside only handles
 * facing and animation, so cosmetic effects never fight the movement tween.
 *
 * State machine:  idle → hopping → landing → idle
 *                    ↘ bumping ↗   (blocked hop)
 * Input during `hopping`/`bumping` is buffered for INPUT_BUFFER_MS and replayed
 * on landing. Input during `landing` starts the next hop immediately, cutting
 * the landing anim short.
 */
export class Frog extends Phaser.GameObjects.Container {
  col: number;
  row: number;
  facing: Dir = 'up';
  /** When true, input is ignored (e.g. during a level-complete celebration). */
  locked = false;

  private frogState: FrogState = 'idle';
  private readonly sprite: Phaser.GameObjects.Sprite;
  private buffered?: { dir: Dir; at: number };

  constructor(
    scene: Phaser.Scene,
    private readonly level: Level,
    col: number,
    row: number,
  ) {
    const { x, y } = cellCenter(col, row);
    super(scene, x, y);
    this.col = col;
    this.row = row;

    this.sprite = scene.add.sprite(0, 0, 'frog').setOrigin(ORIGINS.frog.x, ORIGINS.frog.y);
    this.add(this.sprite);
    const breathe = new Breathe(this.sprite, IDLE_BREATHE);
    breathe.baseScale = FROG_SCALE;

    scene.add.existing(this);
    this.updateDepth();
    this.playIdle();
  }

  get hopState(): FrogState {
    return this.frogState;
  }

  /** Ask for a hop. Starts now if possible, otherwise it's buffered briefly. */
  requestHop(dir: Dir): void {
    if (this.locked) return;
    if (this.frogState === 'idle' || this.frogState === 'landing') {
      this.startHop(dir);
    } else {
      this.buffered = { dir, at: this.scene.time.now };
    }
  }

  /** Snap to a cell with no animation (spawn, respawn). */
  teleport(col: number, row: number, facing: Dir = 'up'): void {
    this.scene.tweens.killTweensOf(this);
    this.col = col;
    this.row = row;
    const { x, y } = cellCenter(col, row);
    this.setPosition(x, y);
    this.buffered = undefined;
    this.face(facing);
    this.updateDepth();
    this.playIdle();
  }

  // --- states ----------------------------------------------------------------

  private startHop(dir: Dir): void {
    this.buffered = undefined;
    this.face(dir);

    const { dc, dr } = DIR_VECTORS[dir];
    const col = this.col + dc;
    const row = this.row + dr;
    if (!this.level.isWalkable(col, row)) {
      this.bump(dir);
      return;
    }

    this.frogState = 'hopping';
    this.sprite.play({ key: this.viewAnims.takeoff, duration: HOP_MS });
    this.emit(FrogEvents.Hop, dir);

    const target = cellCenter(col, row);
    this.scene.tweens.add({
      targets: this,
      x: target.x,
      y: target.y,
      duration: HOP_MS,
      ease: 'Sine.easeInOut',
      onUpdate: () => this.updateDepth(),
      onComplete: () => this.land(col, row),
    });
  }

  private land(col: number, row: number): void {
    this.col = col;
    this.row = row;
    this.frogState = 'landing';
    this.updateDepth();
    this.emit(FrogEvents.Landed, col, row);

    // A listener may have moved the frog (e.g. teleport); if so, it's in charge now.
    if (this.frogState !== 'landing') return;
    // consumeBuffer() refuses while locked, so a locked frog still lands properly.
    if (this.consumeBuffer()) return;

    this.sprite.play({ key: this.viewAnims.land, duration: LAND_MS });
    this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (this.frogState === 'landing') this.playIdle();
    });
  }

  private bump(dir: Dir): void {
    this.frogState = 'bumping';
    this.emit(FrogEvents.Bump, dir);
    const { dc, dr } = DIR_VECTORS[dir];
    const home = cellCenter(this.col, this.row);
    this.scene.tweens.add({
      targets: this,
      x: home.x + dc * BUMP_DISTANCE,
      y: home.y + dr * BUMP_DISTANCE,
      duration: BUMP_MS / 2,
      ease: 'Quad.easeOut',
      yoyo: true,
      onComplete: () => {
        this.setPosition(home.x, home.y);
        this.frogState = 'idle';
        if (!this.consumeBuffer()) this.playIdle();
      },
    });
    // Keep breathing/idling during the nudge, facing the new way.
    this.playIdle(false);
  }

  /** Start a buffered hop if there's a fresh one. Returns true if it did. */
  private consumeBuffer(): boolean {
    const b = this.buffered;
    this.buffered = undefined;
    if (!b || this.locked || this.scene.time.now - b.at > INPUT_BUFFER_MS) return false;
    this.startHop(b.dir);
    return true;
  }

  // --- presentation ----------------------------------------------------------

  /** Animations for the direction the frog is facing. */
  private get viewAnims(): ViewAnims {
    return VIEW_ANIMS[this.facing];
  }

  /**
   * Point the sprite. Up and down have their own frames (down is generated by
   * the packer with the shadow kept underneath); side-view art faces left and
   * is flipped for right.
   */
  private face(dir: Dir): void {
    this.facing = dir;
    this.sprite.setFlipX(dir === 'right');
  }

  private playIdle(setState = true): void {
    if (setState) this.frogState = 'idle';
    const key = this.viewAnims.idle;
    // Don't restart the breathing loop if it's already playing the right view.
    if (this.sprite.anims.currentAnim?.key !== key || !this.sprite.anims.isPlaying) {
      this.sprite.play(key);
    }
  }

  private updateDepth(): void {
    this.setDepth(sortedDepth(this.y + FEET_OFFSET));
  }
}
