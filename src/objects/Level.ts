import Phaser from 'phaser';
import { GAME_WIDTH, GRID_COLS, GRID_ROWS, TILE_SIZE } from '../config';
import { startCell, validateLevel } from '../levels';
import type { LaneDef, LaneType, LevelDef } from '../levels/types';
import { cellKey, inGrid, rowTop } from '../systems/grid';
import { DECALS, PROPS } from './props';

/** Depth bands. Objects that overlap (props, frog, later cars) sort by y within SORTED. */
export const Depth = {
  Ground: 0,
  Bank: 1,
  Decal: 2,
  Sorted: 100,
  Debug: 10_000,
} as const;

/** Depth for an object whose base (feet, trunk, wheels) sits at world y. */
export const sortedDepth = (y: number) => Depth.Sorted + y;

// Source strip sizes at packed scale. Street holds 2 lanes, Water about 3 rows.
const STREET_H = 300;
const WATER_H = 235;
const FLOOR_H = 77;
const KERB_COLOR = 0x555555;
const KERB_H = 7;

/** Builds and owns a level's visuals, and answers grid questions about it. */
export class Level {
  readonly start: { col: number; row: number };
  private readonly blocked = new Set<string>();
  private debugLayer?: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly def: LevelDef,
  ) {
    validateLevel(def);
    this.start = startCell(def);
    const rng = new Phaser.Math.RandomDataGenerator([def.seed ?? def.name]);

    def.lanes.forEach((lane, row) => this.drawLane(lane, row));
    this.drawBanks();
    def.lanes.forEach((lane, row) => this.placeProps(lane, row));
    def.lanes.forEach((lane, row) => this.scatterDecals(lane, row, rng));
  }

  laneAt(row: number): LaneDef | undefined {
    return this.def.lanes[row];
  }

  isBlocked(col: number, row: number): boolean {
    return this.blocked.has(cellKey(col, row));
  }

  /** Can the frog stand on this cell? (Hazards like water are handled separately.) */
  isWalkable(col: number, row: number): boolean {
    return inGrid(col, row) && !this.isBlocked(col, row);
  }

  isGoal(row: number): boolean {
    return this.laneAt(row)?.type === 'goal';
  }

  // --- ground ----------------------------------------------------------------

  private drawLane(lane: LaneDef, row: number): void {
    const y = rowTop(row);
    const strip = (key: string) =>
      this.scene.add
        .tileSprite(0, y, GAME_WIDTH, TILE_SIZE, key)
        .setOrigin(0)
        .setDepth(Depth.Ground);

    switch (lane.type) {
      case 'grass': {
        // Scroll the grass texture by row so neighbouring grass lanes join seamlessly.
        strip('bg').tilePositionY = y;
        break;
      }
      case 'path':
      case 'goal': {
        const s = TILE_SIZE / FLOOR_H;
        strip('floor').setTileScale(s, s);
        break;
      }
      case 'road': {
        // One Street image covers two lanes: alternate lanes show its top/bottom half.
        const s = (2 * TILE_SIZE) / STREET_H;
        const i = this.indexInRun(row, 'road');
        const t = strip('street').setTileScale(s, s);
        t.tilePositionY = (i % 2) * (STREET_H / 2);
        // A run that ends on a "top half" lane would show half a dash line at its
        // bottom edge; cover it with a kerb so the road edge looks finished.
        const last = this.laneAt(row + 1)?.type !== 'road';
        if (last && i % 2 === 0) {
          this.scene.add
            .rectangle(0, y + TILE_SIZE - KERB_H, GAME_WIDTH, KERB_H, KERB_COLOR)
            .setOrigin(0)
            .setDepth(Depth.Ground);
        }
        break;
      }
      case 'water': {
        // Water art is ~3 rows tall; consecutive rows show successive thirds.
        const s = (3 * TILE_SIZE) / WATER_H;
        const i = this.indexInRun(row, 'water');
        strip('water').setTileScale(s, s).tilePositionY = (i % 3) * (WATER_H / 3);
        break;
      }
    }
  }

  /** Grass/dirt bank strips where a river meets land, above and below. */
  private drawBanks(): void {
    const isLand = (t?: LaneType) => t === 'grass' || t === 'path' || t === 'goal';
    for (let row = 0; row < GRID_ROWS; row++) {
      if (this.laneAt(row)?.type !== 'water') continue;
      const above = this.laneAt(row - 1)?.type;
      const below = this.laneAt(row + 1)?.type;
      if (isLand(above)) {
        this.scene.add
          .tileSprite(0, rowTop(row) - 6, GAME_WIDTH, 38, 'edge')
          .setOrigin(0)
          .setDepth(Depth.Bank);
      }
      if (isLand(below)) {
        this.scene.add
          .tileSprite(0, rowTop(row + 1) + 6, GAME_WIDTH, 38, 'edge')
          .setOrigin(0, 1)
          .setFlipY(true)
          .setDepth(Depth.Bank);
      }
    }
  }

  /** Position of `row` within its run of consecutive lanes of the same type. */
  private indexInRun(row: number, type: LaneType): number {
    let i = 0;
    while (this.laneAt(row - i - 1)?.type === type) i++;
    return i;
  }

  // --- scenery ---------------------------------------------------------------

  private placeProps(lane: LaneDef, row: number): void {
    for (const prop of lane.props ?? []) {
      const spec = PROPS[prop.kind];
      const x = (prop.col + spec.span / 2) * TILE_SIZE;
      const y = rowTop(row + 1) - spec.baseInset;
      this.scene.add
        .image(x, y, 'env', spec.frame)
        .setScale(spec.scale)
        .setOrigin(0.5, spec.originY)
        .setDepth(sortedDepth(y));

      if (prop.blocking ?? spec.blocking) {
        for (let c = prop.col; c < prop.col + spec.span; c++) this.blocked.add(cellKey(c, row));
      }
    }
  }

  private scatterDecals(lane: LaneDef, row: number, rng: Phaser.Math.RandomDataGenerator): void {
    if (lane.type !== 'grass') return;
    const density = lane.decalDensity ?? 0.35;
    const total = DECALS.reduce((n, d) => n + d.weight, 0);
    for (let col = 0; col < GRID_COLS; col++) {
      if (this.isBlocked(col, row) || rng.frac() > density) continue;
      let pick = rng.frac() * total;
      const decal = DECALS.find((d) => (pick -= d.weight) < 0) ?? DECALS[0];
      this.scene.add
        .image(
          (col + rng.realInRange(0.2, 0.8)) * TILE_SIZE,
          rowTop(row) + rng.realInRange(0.25, 0.8) * TILE_SIZE,
          'env',
          decal.frame,
        )
        .setScale(decal.scale)
        .setFlipX(rng.frac() < 0.5)
        .setDepth(Depth.Decal);
    }
  }

  // --- debug -----------------------------------------------------------------

  /** Grid lines, blocked cells (red), goal row (yellow) and lane labels. */
  setDebugVisible(visible: boolean): void {
    if (!this.debugLayer) {
      const g = this.scene.add.graphics();
      g.lineStyle(1, 0xffffff, 0.35);
      for (let c = 1; c < GRID_COLS; c++)
        g.lineBetween(c * TILE_SIZE, 0, c * TILE_SIZE, GRID_ROWS * TILE_SIZE);
      for (let r = 1; r < GRID_ROWS; r++)
        g.lineBetween(0, r * TILE_SIZE, GAME_WIDTH, r * TILE_SIZE);
      for (const key of this.blocked) {
        const [c, r] = key.split(',').map(Number);
        g.fillStyle(0xff1744, 0.3).fillRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      }
      const labels = this.def.lanes.map((lane, row) => {
        if (lane.type === 'goal') {
          g.lineStyle(3, 0xffd54f, 0.9).strokeRect(
            2,
            rowTop(row) + 2,
            GAME_WIDTH - 4,
            TILE_SIZE - 4,
          );
        }
        return this.scene.add.text(4, rowTop(row) + 2, `${row} ${lane.type}`, {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: '#ffffff',
          backgroundColor: '#00000088',
        });
      });
      this.debugLayer = this.scene.add.container(0, 0, [g, ...labels]).setDepth(Depth.Debug);
    }
    this.debugLayer.setVisible(visible);
  }
}
