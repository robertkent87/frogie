import Phaser from 'phaser';
import { ALL_ANIM_KEYS, IDLE_BREATHE, ORIGINS, atlasOf } from '../anims';
import { GAME_WIDTH, SceneKeys, TILE_SIZE } from '../config';
import { Breathe } from '../fx/Breathe';
import { TEXTURE_BYTES } from '../generated/assets';

const FONT = 'system-ui, sans-serif';
const STAGE = { x: 24, y: 360, w: GAME_WIDTH - 48, h: 470 };
const BUTTONS_Y = 1000;
const STAGE_CX = STAGE.x + STAGE.w / 2;
const STAGE_CY = STAGE.y + STAGE.h / 2;
const LIST_Y = 92;
const ROW_H = 32;
/** The animation list is laid out in two columns so it fits above the stage. */
const LIST_ROWS = Math.ceil(ALL_ANIM_KEYS.length / 2);
const LIST_COL_W = (GAME_WIDTH - 48) / 2;

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/**
 * Debug scene for checking every animation: play/pause, step frames, tune the
 * frame rate and origin, and preview flipX / 180° rotation. Open with `?anims`
 * in the URL, or the button on the placeholder game screen.
 *
 * Keys: ↑/↓ choose anim · Space play/pause · ←/→ step · -/+ fps · F flip ·
 * R rotate · Z zoom · O loop · B background · IJKL nudge origin (Shift = ×5) ·
 * [ / ] breathe amount · N breathe on/off · Backspace reset · Esc back to game.
 */
export class AnimViewerScene extends Phaser.Scene {
  private sprite!: Phaser.GameObjects.Sprite;
  private breathe!: Breathe;
  private overlay!: Phaser.GameObjects.Graphics;
  private stageBg!: Phaser.GameObjects.Graphics;
  private info!: Phaser.GameObjects.Text;
  private rows: Phaser.GameObjects.Text[] = [];

  private index = 0;
  private zoom = 1;
  private loop = true;
  private darkBg = false;
  /** Per-anim frame rate overrides set in the viewer. */
  private fps = new Map<string, number>();
  /** Working copy of the origins so nudges can be compared with the defaults. */
  private origins = structuredClone(ORIGINS);

  constructor() {
    super(SceneKeys.AnimViewer);
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#22313f');

    this.add.text(24, 20, 'Anim Viewer', { fontFamily: FONT, fontSize: '36px', fontStyle: 'bold' });
    this.add.text(24, 62, this.memoryLine(), {
      fontFamily: FONT,
      fontSize: '18px',
      color: '#9fb3c8',
    });

    ALL_ANIM_KEYS.forEach((key, i) => {
      const row = this.add
        .text(24 + Math.floor(i / LIST_ROWS) * LIST_COL_W, LIST_Y + (i % LIST_ROWS) * ROW_H, key, {
          fontFamily: 'monospace',
          fontSize: '22px',
        })
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.select(i));
      this.rows.push(row);
    });

    this.stageBg = this.add.graphics();
    this.sprite = this.add.sprite(STAGE_CX, STAGE_CY, 'frog');
    this.breathe = new Breathe(this.sprite, IDLE_BREATHE);
    this.overlay = this.add.graphics();
    this.info = this.add.text(24, STAGE.y + STAGE.h + 12, '', {
      fontFamily: 'monospace',
      fontSize: '19px',
      lineSpacing: 3,
    });

    this.createButtons();
    this.bindKeys();
    this.drawStage();
    // `?anims=frog-hop-side` opens a specific animation.
    const wanted = new URLSearchParams(window.location.search).get('anims') ?? '';
    this.select(Math.max(0, ALL_ANIM_KEYS.indexOf(wanted as (typeof ALL_ANIM_KEYS)[number])));
  }

  override update(): void {
    this.drawOverlay();
    this.info.setText(this.infoLines());
  }

  // --- actions ---------------------------------------------------------------

  private get key(): string {
    return ALL_ANIM_KEYS[this.index];
  }

  private select(i: number): void {
    this.index = Phaser.Math.Wrap(i, 0, ALL_ANIM_KEYS.length);
    this.rows.forEach((r, j) => r.setColor(j === this.index ? '#ffd54f' : '#ffffff'));
    this.sprite.setFlipX(false).setAngle(0);
    this.restart(true);
  }

  private get anim(): Phaser.Animations.Animation {
    const anim = this.anims.get(this.key);
    if (!anim) throw new Error(`Animation not registered: ${this.key}`);
    return anim;
  }

  /** (Re)start the current anim with the viewer's fps and loop settings. */
  private restart(fromStart = false): void {
    const anim = this.anim;
    const wasPaused = this.sprite.anims.isPaused;
    const frameIndex = this.sprite.anims.currentFrame?.index ?? 1;
    const origin = this.origins[atlasOf(this.key)];

    this.sprite.play({
      key: this.key,
      frameRate: this.fps.get(this.key) ?? anim.frameRate,
      // One-shot anims loop with a short gap so they can be watched repeatedly.
      repeat: this.loop ? -1 : anim.repeat,
      repeatDelay: anim.repeat === 0 && this.loop ? 300 : 0,
    });
    this.sprite.setOrigin(origin.x, origin.y);
    this.breathe.baseScale = this.zoom;

    if (!fromStart && wasPaused) {
      this.sprite.anims.pause(anim.frames[Math.min(frameIndex, anim.frames.length) - 1]);
    }
  }

  private togglePlay(): void {
    if (this.sprite.anims.isPaused) this.sprite.anims.resume();
    else if (this.sprite.anims.isPlaying) this.sprite.anims.pause();
    else this.restart(true);
  }

  private step(dir: 1 | -1): void {
    if (!this.sprite.anims.isPaused) this.sprite.anims.pause();
    if (dir > 0) this.sprite.anims.nextFrame();
    else this.sprite.anims.previousFrame();
  }

  private changeFps(delta: number): void {
    const current = this.fps.get(this.key) ?? this.anim.frameRate;
    this.fps.set(this.key, Phaser.Math.Clamp(current + delta, 1, 120));
    this.restart();
  }

  private nudgeOrigin(dx: number, dy: number): void {
    // Steps are in source-box pixels so they map to what you see.
    const o = this.origins[atlasOf(this.key)];
    const f = this.sprite.frame;
    o.x = Phaser.Math.Clamp(o.x + dx / f.realWidth, 0, 1);
    o.y = Phaser.Math.Clamp(o.y + dy / f.realHeight, 0, 1);
    this.sprite.setOrigin(o.x, o.y);
  }

  private toggleFlip(): void {
    this.sprite.setFlipX(!this.sprite.flipX);
  }

  private toggleRotate(): void {
    this.sprite.setAngle(this.sprite.angle === 0 ? 180 : 0);
  }

  private cycleZoom(): void {
    this.zoom = this.zoom >= 3 ? 1 : this.zoom + 1;
    this.breathe.baseScale = this.zoom; // Breathe owns the sprite's scale
    this.drawStage();
  }

  private changeBreathe(delta: number): void {
    this.breathe.amount = Phaser.Math.Clamp(
      Math.round((this.breathe.amount + delta) * 100) / 100,
      0,
      0.2,
    );
  }

  private toggleBreathe(): void {
    this.breathe.enabled = !this.breathe.enabled;
  }

  /** Put fps, origin and breathe settings for the current anim back to their defaults. */
  private reset(): void {
    this.fps.delete(this.key);
    const atlas = atlasOf(this.key);
    this.origins[atlas] = { ...ORIGINS[atlas] };
    this.breathe.amount = IDLE_BREATHE.amount;
    this.breathe.enabled = true;
    this.restart();
  }

  private toggleLoop(): void {
    this.loop = !this.loop;
    this.restart(true);
  }

  private toggleBg(): void {
    this.darkBg = !this.darkBg;
    this.drawStage();
  }

  private back(): void {
    this.scene.start(SceneKeys.Game);
  }

  // --- drawing ---------------------------------------------------------------

  /** Stage background plus a TILE_SIZE grid centred on the sprite's position. */
  private drawStage(): void {
    const g = this.stageBg.clear();
    if (this.darkBg) {
      // Checkerboard shows semi-transparent edges and shadows clearly.
      const s = 20;
      for (let y = 0; y < STAGE.h; y += s) {
        for (let x = 0; x < STAGE.w; x += s) {
          g.fillStyle((x / s + y / s) % 2 ? 0x555555 : 0x444444, 1);
          g.fillRect(STAGE.x + x, STAGE.y + y, Math.min(s, STAGE.w - x), Math.min(s, STAGE.h - y));
        }
      }
    } else {
      g.fillStyle(0x4caf50, 1).fillRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h);
    }

    // Grid of tiles at the current zoom, with one tile centred on the sprite.
    const t = TILE_SIZE * this.zoom;
    g.lineStyle(1, 0xffffff, 0.25);
    for (let x = STAGE_CX - t / 2; x > STAGE.x; x -= t)
      g.lineBetween(x, STAGE.y, x, STAGE.y + STAGE.h);
    for (let x = STAGE_CX + t / 2; x < STAGE.x + STAGE.w; x += t)
      g.lineBetween(x, STAGE.y, x, STAGE.y + STAGE.h);
    for (let y = STAGE_CY - t / 2; y > STAGE.y; y -= t)
      g.lineBetween(STAGE.x, y, STAGE.x + STAGE.w, y);
    for (let y = STAGE_CY + t / 2; y < STAGE.y + STAGE.h; y += t)
      g.lineBetween(STAGE.x, y, STAGE.x + STAGE.w, y);
    g.lineStyle(2, 0xffd54f, 0.8).strokeRect(STAGE_CX - t / 2, STAGE_CY - t / 2, t, t);
  }

  /** Sprite bounds (cyan) and origin crosshair (magenta). */
  private drawOverlay(): void {
    const g = this.overlay.clear();
    const b = this.sprite.getBounds();
    g.lineStyle(2, 0x00e5ff, 0.9).strokeRect(b.x, b.y, b.width, b.height);
    g.lineStyle(2, 0xff4081, 1);
    g.lineBetween(STAGE_CX - 14, STAGE_CY, STAGE_CX + 14, STAGE_CY);
    g.lineBetween(STAGE_CX, STAGE_CY - 14, STAGE_CX, STAGE_CY + 14);
  }

  private infoLines(): string {
    const s = this.sprite;
    const anim = s.anims.currentAnim;
    const frame = s.anims.currentFrame;
    const atlas = atlasOf(this.key);
    const o = this.origins[atlas];
    const d = ORIGINS[atlas];
    const changed = o.x !== d.x || o.y !== d.y ? '  (edited)' : '';
    const state = s.anims.isPaused ? 'paused' : s.anims.isPlaying ? 'playing' : 'stopped';
    return [
      `${this.key}  [${state}]  loop:${this.loop ? 'on' : 'off'}`,
      `frame ${frame?.index ?? 0}/${anim?.frames.length ?? 0}  ${s.frame.name}  ` +
        `(${s.frame.width}×${s.frame.height} of ${s.frame.realWidth}×${s.frame.realHeight})`,
      `fps ${s.anims.frameRate}  (${anim ? Math.round(anim.frames.length * (1000 / s.anims.frameRate)) : 0} ms per cycle)`,
      `origin ${atlas}: { x: ${o.x.toFixed(3)}, y: ${o.y.toFixed(3)} }` +
        `  = ${Math.round(o.x * s.frame.realWidth)},${Math.round(o.y * s.frame.realHeight)} px${changed}`,
      `zoom ×${this.zoom}  flipX:${s.flipX ? 'on' : 'off'}  angle:${s.angle}°  tile ${TILE_SIZE}px`,
      this.breatheLine(),
    ].join('\n');
  }

  private breatheLine(): string {
    const b = this.breathe;
    if (!IDLE_BREATHE.anims.has(this.key)) return 'breathe: not used by this anim';
    const edited = b.amount !== IDLE_BREATHE.amount ? '  (edited)' : '';
    return (
      `breathe ${b.enabled ? 'on' : 'off'}  amount: ${b.amount.toFixed(2)}${edited}  ` +
      `now +${(b.stretch * 100).toFixed(1)}%`
    );
  }

  private memoryLine(): string {
    let bytes = 0;
    for (const key of this.textures.getTextureKeys()) {
      for (const src of this.textures.get(key).source) bytes += src.width * src.height * 4;
    }
    return (
      `GPU textures loaded: ${mb(bytes)}  ·  raw art would be ${mb(TEXTURE_BYTES.raw)}  ·  ` +
      `${Math.round((1 - bytes / TEXTURE_BYTES.raw) * 100)}% saved`
    );
  }

  // --- input -----------------------------------------------------------------

  private createButtons(): void {
    const rows: ([string, () => void] | null)[][] = [
      [
        ['◀ step', () => this.step(-1)],
        ['play ⏯', () => this.togglePlay()],
        ['step ▶', () => this.step(1)],
        ['fps −', () => this.changeFps(-2)],
        ['fps +', () => this.changeFps(2)],
      ],
      [
        ['flip X', () => this.toggleFlip()],
        ['rot 180', () => this.toggleRotate()],
        ['zoom', () => this.cycleZoom()],
        ['loop', () => this.toggleLoop()],
        ['bg', () => this.toggleBg()],
      ],
      [
        ['o ←', () => this.nudgeOrigin(-2, 0)],
        ['o ↑', () => this.nudgeOrigin(0, -2)],
        ['o ↓', () => this.nudgeOrigin(0, 2)],
        ['o →', () => this.nudgeOrigin(2, 0)],
        ['reset', () => this.reset()],
      ],
      [
        ['breath −', () => this.changeBreathe(-0.01)],
        ['breath +', () => this.changeBreathe(0.01)],
        ['breath ⏻', () => this.toggleBreathe()],
        null,
        ['back', () => this.back()],
      ],
    ];
    const w = 128;
    const h = 52;
    const gap = 6;
    const x0 = (GAME_WIDTH - (w * 5 + gap * 4)) / 2;
    rows.forEach((row, r) =>
      row.forEach((button, c) => {
        if (!button) return;
        const [label, action] = button;
        const x = x0 + c * (w + gap);
        const y = BUTTONS_Y + r * (h + gap);
        const bg = this.add
          .rectangle(x, y, w, h, 0x37474f)
          .setOrigin(0)
          .setStrokeStyle(2, 0x90a4ae)
          .setInteractive({ useHandCursor: true });
        this.add
          .text(x + w / 2, y + h / 2, label, { fontFamily: FONT, fontSize: '22px' })
          .setOrigin(0.5);
        bg.on('pointerdown', () => {
          bg.setFillStyle(0x546e7a);
          action();
        });
        bg.on('pointerup', () => bg.setFillStyle(0x37474f));
        bg.on('pointerout', () => bg.setFillStyle(0x37474f));
      }),
    );
  }

  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const nudge = (dx: number, dy: number) => (e: KeyboardEvent) =>
      this.nudgeOrigin(dx * (e.shiftKey ? 5 : 1), dy * (e.shiftKey ? 5 : 1));

    kb.on('keydown-UP', () => this.select(this.index - 1));
    kb.on('keydown-DOWN', () => this.select(this.index + 1));
    kb.on('keydown-SPACE', () => this.togglePlay());
    kb.on('keydown-LEFT', () => this.step(-1));
    kb.on('keydown-RIGHT', () => this.step(1));
    kb.on('keydown-MINUS', () => this.changeFps(-1));
    kb.on('keydown-NUMPAD_SUBTRACT', () => this.changeFps(-1));
    kb.on('keydown-PLUS', () => this.changeFps(1));
    kb.on('keydown-NUMPAD_ADD', () => this.changeFps(1));
    kb.on('keydown-F', () => this.toggleFlip());
    kb.on('keydown-R', () => this.toggleRotate());
    kb.on('keydown-Z', () => this.cycleZoom());
    kb.on('keydown-O', () => this.toggleLoop());
    kb.on('keydown-B', () => this.toggleBg());
    kb.on('keydown-J', nudge(-1, 0));
    kb.on('keydown-L', nudge(1, 0));
    kb.on('keydown-I', nudge(0, -1));
    kb.on('keydown-K', nudge(0, 1));
    kb.on('keydown-OPEN_BRACKET', () => this.changeBreathe(-0.01));
    kb.on('keydown-CLOSED_BRACKET', () => this.changeBreathe(0.01));
    kb.on('keydown-N', () => this.toggleBreathe());
    kb.on('keydown-BACKSPACE', () => this.reset());
    kb.on('keydown-ESC', () => this.back());
  }
}
