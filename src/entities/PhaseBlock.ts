import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { resolvePhaseTransition, type PhaseBit } from '@/systems/PhaseSystem';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Binary Phase Block (`block.phase`): solid when the world's Signal Polarity
 * matches `this.bit`, translucent wireframe otherwise.
 *
 * Uses `resolvePhaseTransition` so flipping polarity while the player overlaps
 * the block never traps or ejects them into a wall (`EC-01`).
 */
export class PhaseBlock extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly bit: PhaseBit;
  private pendingSolid = false;
  private gameScene: GameScene;

  constructor(scene: GameScene, x: number, y: number, bit: PhaseBit = 0) {
    super(scene, x, y, bit === 0 ? TEX.phase0 : TEX.phase1);
    this.bit = bit;
    this.gameScene = scene;

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.tiles + 2);
    scene.groups.phaseBlocks.add(this);

    this.applyPolarity(scene.phase.bit, false);
  }

  get isSolid(): boolean {
    return Boolean(this.body?.enable);
  }

  applyPolarity(activeBit: PhaseBit, checkPlayerOverlap = true): void {
    const shouldBeSolid = activeBit === this.bit;

    if (!shouldBeSolid) {
      this.pendingSolid = false;
      this.body.enable = false;
      this.setAlpha(0.22);
      return;
    }

    if (!checkPlayerOverlap || !this.gameScene.player?.body) {
      this.solidifyNow();
      return;
    }

    const pBody = this.gameScene.player.body;
    const resolution = resolvePhaseTransition(
      { left: pBody.left, right: pBody.right, top: pBody.top, bottom: pBody.bottom },
      {
        left: this.x - 16,
        right: this.x + 16,
        top: this.y - 16,
        bottom: this.y + 16,
      },
    );

    if (resolution === 'solid') {
      this.solidifyNow();
    } else if (resolution === 'pending') {
      this.pendingSolid = true;
      this.body.enable = false;
      this.setAlpha(0.55);
    } else {
      this.gameScene.player.y += resolution.snapPlayerY;
      pBody.updateFromGameObject();
      this.solidifyNow();
    }
  }

  private solidifyNow(): void {
    this.pendingSolid = false;
    this.body.enable = true;
    this.setAlpha(1);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.pendingSolid) return;
    if (this.gameScene.phase.bit !== this.bit) {
      this.pendingSolid = false;
      return;
    }

    const pBody = this.gameScene.player?.body;
    if (!pBody) {
      this.solidifyNow();
      return;
    }

    const resolution = resolvePhaseTransition(
      { left: pBody.left, right: pBody.right, top: pBody.top, bottom: pBody.bottom },
      {
        left: this.x - 16,
        right: this.x + 16,
        top: this.y - 16,
        bottom: this.y + 16,
      },
    );
    if (resolution === 'solid') {
      this.solidifyNow();
    }
  }
}
