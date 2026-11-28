import Phaser from 'phaser';
import { SceneKeys } from '../config';

/**
 * First scene to run. The Preload progress bar is drawn with graphics, so
 * nothing needs loading here yet; it's the place for any assets the loading
 * screen itself needs (e.g. a logo) later.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Boot);
  }

  create(): void {
    this.scene.start(SceneKeys.Preload);
  }
}
