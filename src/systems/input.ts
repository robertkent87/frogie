import Phaser from 'phaser';
import { SWIPE_MIN_DISTANCE } from '../config';
import type { Dir } from './grid';

const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

/** Direction of the dominant axis of a vector. Ties go vertical (up/down feels more common). */
export function dirFromVector(dx: number, dy: number): Dir {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

/**
 * Turns keyboard, swipe and tap input into hop directions.
 *
 * - Keys: arrows or WASD (by physical key, so it works on any layout). Held
 *   keys don't auto-repeat: one press, one hop.
 * - Swipe: fires as soon as the drag passes SWIPE_MIN_DISTANCE, without waiting
 *   for the finger to lift, so swipes feel instant.
 * - Tap: a short touch hops toward the tap, relative to the frog.
 */
export class HopInput {
  private gesture?: { id: number; x: number; y: number; fired: boolean };

  constructor(
    private readonly scene: Phaser.Scene,
    /** Where the frog is, for taps. */
    private readonly frogPosition: () => { x: number; y: number },
    private readonly onDir: (dir: Dir) => void,
  ) {
    const kb = scene.input.keyboard;
    kb?.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');
    kb?.on('keydown', this.onKey, this);

    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private onKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    const dir = KEY_DIRS[event.code];
    if (dir) this.onDir(dir);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.gesture) return; // ignore extra fingers
    this.gesture = { id: p.id, x: p.worldX, y: p.worldY, fired: false };
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const g = this.gesture;
    if (!g || g.id !== p.id || g.fired || !p.isDown) return;
    const dx = p.worldX - g.x;
    const dy = p.worldY - g.y;
    if (Math.hypot(dx, dy) >= SWIPE_MIN_DISTANCE) {
      g.fired = true;
      this.onDir(dirFromVector(dx, dy));
    }
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const g = this.gesture;
    if (!g || g.id !== p.id) return;
    this.gesture = undefined;
    if (g.fired) return;

    const moved = Math.hypot(p.worldX - g.x, p.worldY - g.y);
    if (moved >= SWIPE_MIN_DISTANCE) {
      this.onDir(dirFromVector(p.worldX - g.x, p.worldY - g.y));
      return;
    }
    // Tap: hop toward the tap point. A tap right on the frog means "forward".
    const frog = this.frogPosition();
    const dx = p.worldX - frog.x;
    const dy = p.worldY - frog.y;
    this.onDir(Math.hypot(dx, dy) < 8 ? 'up' : dirFromVector(dx, dy));
  }

  destroy(): void {
    this.scene.input.keyboard?.off('keydown', this.onKey, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
  }
}
