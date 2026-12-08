import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { createEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Spring } from '@/entities/Spring';
import { Spikes } from '@/entities/Spikes';
import { tileCenter } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { LevelDef, TileKind } from '@/types';

export interface SplittableTile {
  tx: number;
  ty: number;
  sprite: Phaser.GameObjects.Image;
  collider: Phaser.GameObjects.Rectangle;
  homeX: number;
  homeY: number;
}

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw tiles (including individually splittable ground slabs for Level Devil pit traps)
 *  - build *merged* static bodies for solid and one-way runs
 *  - place objects through the entity registry
 *  - answer `isSolidAt()` for enemies and other systems
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;

  goal?: Goal;

  private solidGrid = new Set<string>();
  private splittableTiles = new Map<string, SplittableTile>();
  private pitTileKeys: ReadonlySet<string> = new Set();
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
  }

  build(pitTileKeys?: ReadonlySet<string>): void {
    this.pitTileKeys = pitTileKeys ?? new Set();
    this.splittableTiles.clear();
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects();

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.solidGrid.has(`${col},${row}`);
  }

  /** Updates logical solid-grid state when a splitting ground pit opens or closes. */
  setSolidCell(tx: number, ty: number, solid: boolean): void {
    const key = `${tx},${ty}`;
    if (solid) this.solidGrid.add(key);
    else this.solidGrid.delete(key);
  }

  /** Returns all individually movable solid tiles in column `tx` from `fromRow` downward. */
  getSplittableColumn(tx: number, fromRow: number): SplittableTile[] {
    const tiles: SplittableTile[] = [];
    for (let y = fromRow; y < this.heightTiles; y++) {
      const tile = this.splittableTiles.get(`${tx},${y}`);
      if (tile) tiles.push(tile);
    }
    return tiles;
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            const key = `${x},${y}`;
            this.solidGrid.add(key);
            const exposedTop = this.kindAt(x, y - 1) !== 'solid';
            const sprite = this.scene.add
              .image(px, py, exposedTop ? TEX.tileGrass : TEX.tileDirt)
              .setDepth(DEPTH.tiles);

            if (this.pitTileKeys.has(key)) {
              // Dedicated static body so this slab can physically split apart and open a real pit!
              const collider = this.scene.add.rectangle(px, py, this.tileSize, this.tileSize, 0x000000, 0);
              this.scene.physics.add.existing(collider, true);
              this.solids.add(collider);
              sprite.setDepth(DEPTH.tiles + 1);
              this.splittableTiles.set(key, {
                tx: x,
                ty: y,
                sprite,
                collider,
                homeX: px,
                homeY: py,
              });
            }
            break;
          }
          case 'oneway':
            this.scene.add.image(px, py, TEX.tileOneway).setDepth(DEPTH.oneway);
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
        }
      }
    }
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   * Tiles reserved for splitting pit traps are excluded here (they own dedicated bodies).
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', false);
      this.buildRunsInRow(y, 'oneway', true);
    }
  }

  private buildRunsInRow(y: number, kind: TileKind, oneWay: boolean): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneways.add(rect);
      } else {
        this.solids.add(rect);
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const isPitTile = !oneWay && this.pitTileKeys.has(`${x},${y}`);
      const matches = x < this.widthTiles && !isPitTile && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private spawnObjects(): void {
    for (const spec of this.def.objects ?? []) {
      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
      };

      const object = createEntity(this.scene, world);
      if (!object) continue;
      this.spawned.push(object);

      if (spec.type === 'goal') this.goal = object as Goal;
    }
  }
}
