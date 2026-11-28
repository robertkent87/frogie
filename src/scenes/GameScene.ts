import Phaser from 'phaser';
import { AnimKeys, IDLE_BREATHE, ORIGINS } from '../anims';
import { Breathe } from '../fx/Breathe';
import {
  DEBUG,
  GAME_HEIGHT,
  GAME_WIDTH,
  GRID_COLS,
  GRID_ROWS,
  SceneKeys,
  TILE_SIZE,
} from '../config';

/**
 * Placeholder game scene for M0: a green field with a faint tile grid and a
 * label, so it's easy to check scaling and letterboxing on any screen.
 */
export class GameScene extends Phaser.Scene {
  private fpsText?: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKeys.Game);
  }

  create(): void {
    this.drawGrid();

    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 200, 'Frogie\n720 × 1280', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '64px',
        fontStyle: 'bold',
        color: '#ffffff',
        align: 'center',
        stroke: '#1d3b1a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    // Proof that the packed atlases and animations load.
    const { x, y } = ORIGINS.frog;
    const frog = this.add
      .sprite(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 40, 'frog')
      .setOrigin(x, y)
      .play(AnimKeys.FrogIdleUp);
    new Breathe(frog, IDLE_BREATHE);

    if (DEBUG) {
      this.fpsText = this.add
        .text(12, 12, '', { fontFamily: 'monospace', fontSize: '24px', color: '#ffffff' })
        .setDepth(1000);

      this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT - 140, '[ Anim Viewer ]', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '36px',
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: '#1d3b1a',
          padding: { x: 20, y: 12 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.scene.start(SceneKeys.AnimViewer));
      this.input.keyboard?.once('keydown-V', () => this.scene.start(SceneKeys.AnimViewer));
    }
  }

  override update(): void {
    if (this.fpsText) {
      const { width, height } = this.scale.displaySize;
      this.fpsText.setText(
        `${this.game.loop.actualFps.toFixed(0)} fps\n${Math.round(width)}×${Math.round(height)} css px`,
      );
    }
  }

  /** Faint tile grid plus a border that marks the exact edges of the design area. */
  private drawGrid(): void {
    const g = this.add.graphics();
    g.lineStyle(1, 0xffffff, 0.15);
    for (let c = 1; c <= GRID_COLS; c++) {
      g.lineBetween(c * TILE_SIZE, 0, c * TILE_SIZE, GAME_HEIGHT);
    }
    for (let r = 1; r <= GRID_ROWS; r++) {
      g.lineBetween(0, r * TILE_SIZE, GAME_WIDTH, r * TILE_SIZE);
    }
    g.lineStyle(6, 0xffffff, 0.6);
    g.strokeRect(3, 3, GAME_WIDTH - 6, GAME_HEIGHT - 6);
  }
}
