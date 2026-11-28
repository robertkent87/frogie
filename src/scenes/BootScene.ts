import Phaser from 'phaser';
import { SceneKeys } from '../config';

/**
 * First scene to run. Will load the tiny assets needed by the Preload
 * scene's progress bar (M1); for now it hands straight over to the game.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Boot);
  }

  create(): void {
    this.scene.start(SceneKeys.Game);
  }
}
