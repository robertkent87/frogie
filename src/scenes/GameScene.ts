import Phaser from 'phaser';
import { DEBUG, GAME_HEIGHT, GAME_WIDTH, SceneKeys } from '../config';
import { LEVELS } from '../levels';
import { Frog, FrogEvents } from '../objects/Frog';
import { Depth, Level } from '../objects/Level';
import { HopInput } from '../systems/input';

/**
 * Plays one level: draws it, spawns Frogie at the start cell and routes input
 * to hops. Cars (M3), logs (M4) and scoring/progression (M5) build on this.
 *
 * Debug keys (dev builds or `?debug`): G grid overlay · V Anim Viewer.
 */
export class GameScene extends Phaser.Scene {
  private level!: Level;
  private frog!: Frog;
  private debugText?: Phaser.GameObjects.Text;
  private showGrid = false;

  constructor() {
    super(SceneKeys.Game);
  }

  create(): void {
    this.level = new Level(this, LEVELS[0]);
    this.frog = new Frog(this, this.level, this.level.start.col, this.level.start.row);
    new HopInput(
      this,
      () => this.frog,
      (dir) => this.frog.requestHop(dir),
    );

    this.frog.on(FrogEvents.Landed, (_col: number, row: number) => {
      if (this.level.isGoal(row)) this.reachGoal();
    });

    if (DEBUG) this.setupDebug();
  }

  override update(): void {
    if (this.debugText) {
      const f = this.frog;
      this.debugText.setText(
        `${this.game.loop.actualFps.toFixed(0)} fps  cell ${f.col},${f.row}  ${f.hopState}  ` +
          `facing ${f.facing}\nG grid · V anim viewer`,
      );
    }
  }

  /** Placeholder until M5's Level Complete flow: celebrate briefly, then respawn. */
  private reachGoal(): void {
    this.frog.locked = true;
    const text = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'Goal!', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '96px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1d3b1a',
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setDepth(Depth.Debug)
      .setScale(0.4);
    this.tweens.add({ targets: text, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.time.delayedCall(1000, () => {
      text.destroy();
      this.frog.teleport(this.level.start.col, this.level.start.row);
      this.frog.locked = false;
    });
  }

  private setupDebug(): void {
    this.debugText = this.add
      .text(GAME_WIDTH - 4, 4, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#00000066',
        padding: { x: 4, y: 2 },
        align: 'right',
      })
      .setOrigin(1, 0)
      .setDepth(Depth.Debug + 1);

    const kb = this.input.keyboard;
    kb?.on('keydown-G', () => {
      this.showGrid = !this.showGrid;
      this.level.setDebugVisible(this.showGrid);
    });
    kb?.once('keydown-V', () => this.scene.start(SceneKeys.AnimViewer));
    if (new URLSearchParams(window.location.search).has('grid')) {
      this.showGrid = true;
      this.level.setDebugVisible(true);
    }
  }
}
