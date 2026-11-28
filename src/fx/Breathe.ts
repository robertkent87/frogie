import Phaser from 'phaser';

export interface BreatheOptions {
  /** Peak vertical stretch, e.g. 0.04 = +4% height (width shrinks by half that). */
  amount: number;
  /** Animation keys the effect applies to. Other anims play unscaled. */
  anims: ReadonlySet<string>;
}

/**
 * Squash-and-stretch layered on top of a breathing idle loop.
 *
 * The stretch is driven by the animation's own playhead (frame index plus the
 * time into the current frame), so it stays in sync at any frame rate, and
 * also follows along when the anim is paused or stepped. It peaks halfway
 * through the loop, matching the idle art, which swells up to its middle frame
 * and plays back down.
 *
 * Scaling is pinned at the frog's feet (the bottom of the anim's first frame),
 * so the frog grows upward rather than sinking into the ground. The pin
 * follows the sprite's rotation, so it also works for the 180° down-facing
 * pose.
 *
 * The sprite's scale is owned by this effect while it's attached: set
 * `baseScale` instead of calling `setScale` directly.
 */
export class Breathe {
  amount: number;
  enabled = true;
  baseScale: number;
  /** Current stretch factor (0 = rest), exposed for debug readouts. */
  stretch = 0;

  private readonly anims: ReadonlySet<string>;
  /** Position offset (world space) currently applied to the sprite. */
  private applied = { x: 0, y: 0 };

  constructor(
    private readonly sprite: Phaser.GameObjects.Sprite,
    options: BreatheOptions,
  ) {
    this.amount = options.amount;
    this.anims = options.anims;
    this.baseScale = sprite.scaleX;
    sprite.scene.events.on(Phaser.Scenes.Events.UPDATE, this.update, this);
    sprite.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
  }

  private update(): void {
    const s = this.sprite;
    const state = s.anims;
    const anim = state.currentAnim;
    const active =
      this.enabled && anim !== null && this.anims.has(anim.key) && state.currentFrame !== null;

    let stretch = 0;
    let feetFromOrigin = 0;
    if (active) {
      const frames = anim.frames.length;
      const index = state.currentFrame!.index - 1;
      const within = state.isPaused
        ? 0
        : Phaser.Math.Clamp(state.accumulator / state.msPerFrame, 0, 1);
      const phase = (index + within) / frames;
      stretch = this.amount * Math.sin(Math.PI * phase);
      feetFromOrigin = this.feetFromOrigin(anim);
    }
    this.stretch = stretch;

    const sy = 1 + stretch;
    const sx = 1 - stretch / 2; // roughly keeps the volume constant
    s.setScale(this.baseScale * sx, this.baseScale * sy);

    // Keep the feet in place: when the sprite stretches by `stretch`, the feet
    // move down by feetFromOrigin * stretch, so move the sprite up by that.
    // The offset is along the sprite's local Y axis, rotated into world space.
    // Tracked in world space so changing rotation never leaves drift behind.
    const offset = -feetFromOrigin * this.baseScale * stretch;
    const ox = -Math.sin(s.rotation) * offset;
    const oy = Math.cos(s.rotation) * offset;
    s.x += ox - this.applied.x;
    s.y += oy - this.applied.y;
    this.applied = { x: ox, y: oy };
  }

  /** Distance in unscaled pixels from the origin down to the feet (bottom of the first frame's art). */
  private feetFromOrigin(anim: Phaser.Animations.Animation): number {
    const frame = anim.frames[0].frame;
    // frame.y is the trim offset within the source box; frame.height the trimmed height.
    const feetY = frame.y + frame.height;
    return feetY - this.sprite.originY * frame.realHeight;
  }

  destroy(): void {
    this.sprite.scene?.events.off(Phaser.Scenes.Events.UPDATE, this.update, this);
  }
}
