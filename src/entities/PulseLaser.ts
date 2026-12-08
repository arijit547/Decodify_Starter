import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { pulseLaserState } from '@/content/catalog';
import { TEX } from '@/core/textures';
import type { PhaseBit } from '@/systems/PhaseSystem';
import type { GameScene } from '@/scenes/GameScene';

export interface PulseLaserOptions {
  periodMs?: number;
  activeMs?: number;
  offsetMs?: number;
  heightTiles?: number;
  /** Optional polarity lock: fires only when world polarity matches `bit`. */
  bit?: PhaseBit;
}

/**
 * Telegraphed Corruption Pulse Laser (`hazard.pulse`).
 *
 * Driven strictly by Phaser scene `time` so pausing never drifts cycles (`EC-06`).
 * Projects a vertical warning beam (telegraph) before firing a lethal beam.
 */
export class PulseLaser extends Phaser.GameObjects.Sprite {
  private readonly periodMs: number;
  private readonly activeMs: number;
  private readonly offsetMs: number;
  private readonly bit?: PhaseBit;
  private readonly gameScene: GameScene;
  private readonly beam: Phaser.GameObjects.Rectangle;
  private readonly beamBody: Phaser.Physics.Arcade.StaticBody;
  private elapsedMs = 0;

  constructor(scene: GameScene, x: number, y: number, options: PulseLaserOptions = {}) {
    super(scene, x, y, TEX.laserEmitter);
    this.gameScene = scene;
    this.periodMs = options.periodMs ?? 2200;
    this.activeMs = options.activeMs ?? 850;
    this.offsetMs = options.offsetMs ?? 0;
    this.bit = options.bit;

    const beamHeight = Math.max(1, options.heightTiles ?? 3) * GAME.TILE_SIZE - 8;

    scene.add.existing(this);
    this.setDepth(DEPTH.hazards + 1);

    this.beam = scene.add
      .rectangle(x, y - 10 - beamHeight / 2, 10, beamHeight, 0xff3b6b, 0)
      .setDepth(DEPTH.hazards);
    scene.physics.add.existing(this.beam, true);
    this.beamBody = this.beam.body as Phaser.Physics.Arcade.StaticBody;
    this.beamBody.enable = false;
    scene.groups.lasers.add(this.beam);

    this.once('destroy', () => {
      this.beam.destroy();
    });
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    // Accumulate active scene delta so PauseScene freezes laser cycles cleanly (`EC-06`)
    this.elapsedMs += Math.min(delta, 40);

    if (this.bit !== undefined) {
      const active = this.gameScene.phase.bit === this.bit;
      this.beam.setFillStyle(this.bit === 0 ? 0x36e6ff : 0xff5ca8, active ? 0.88 : 0.14);
      this.beam.setDisplaySize(active ? 10 : 4, this.beam.height);
      this.beamBody.enable = active;
      return;
    }

    const state = pulseLaserState(this.elapsedMs, this.periodMs, this.activeMs, this.offsetMs);
    if (state === 'active') {
      this.beam.setFillStyle(0xff3b6b, 0.92);
      this.beam.setDisplaySize(10, this.beam.height);
      this.beamBody.enable = true;
    } else if (state === 'telegraph') {
      const pulse = 0.25 + 0.2 * Math.sin(this.elapsedMs / 40);
      this.beam.setFillStyle(0xffd166, pulse);
      this.beam.setDisplaySize(4, this.beam.height);
      this.beamBody.enable = false;
    } else {
      this.beam.setFillStyle(0xff3b6b, 0);
      this.beamBody.enable = false;
    }
  }
}
