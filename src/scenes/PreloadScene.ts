import Phaser from 'phaser';
import { registerAnimations } from '../anims';
import { GAME_HEIGHT, GAME_WIDTH, SceneKeys } from '../config';
import { ATLASES, IMAGES } from '../generated/assets';

const BAR_W = 480;
const BAR_H = 28;

/** Loads all packed atlases and images with a progress bar, then registers animations. */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Preload);
  }

  preload(): void {
    this.drawProgressBar();

    this.load.setPath(`${import.meta.env.BASE_URL}packed/`);
    for (const [key, json] of Object.entries(ATLASES)) {
      this.load.multiatlas(key, json);
    }
    for (const [key, png] of Object.entries(IMAGES)) {
      this.load.image(key, png);
    }
  }

  create(): void {
    registerAnimations(this.anims);

    const next = new URLSearchParams(window.location.search).has('anims')
      ? SceneKeys.AnimViewer
      : SceneKeys.Game;
    this.scene.start(next);
  }

  private drawProgressBar(): void {
    const x = (GAME_WIDTH - BAR_W) / 2;
    const y = GAME_HEIGHT / 2;

    const frame = this.add.graphics();
    frame.lineStyle(4, 0xffffff, 1);
    frame.strokeRoundedRect(x - 6, y - 6, BAR_W + 12, BAR_H + 12, 10);

    const fill = this.add.graphics();
    const label = this.add
      .text(GAME_WIDTH / 2, y - 40, 'Loading… 0%', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.load.on(Phaser.Loader.Events.PROGRESS, (p: number) => {
      fill.clear();
      fill.fillStyle(0xffffff, 1);
      fill.fillRoundedRect(x, y, Math.max(BAR_H, BAR_W * p), BAR_H, 6);
      label.setText(`Loading… ${Math.round(p * 100)}%`);
    });
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      label.setText(`Failed to load ${file.key}`).setColor('#ffdddd');
    });
  }
}
