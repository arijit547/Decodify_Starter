import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Signal Beacon Checkpoint (`checkpoint`): saves player respawn position and
 * snapshots score/coins/shards so deaths feel fair without allowing score farming.
 */
export class CheckpointNode extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly tileX: number;
  readonly tileY: number;
  private activated = false;

  constructor(scene: GameScene, x: number, y: number, tileX: number, tileY: number) {
    super(scene, x, y + 16, TEX.checkpointOff);
    this.tileX = tileX;
    this.tileY = tileY;

    this.setOrigin(0.5, 1);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.items);
    this.body.setSize(26, 44);
    this.body.updateFromGameObject();
    scene.groups.checkpoints.add(this);

    const cp = gameState.checkpoint;
    if (cp && cp.x === tileX && cp.y === tileY) {
      this.activated = true;
      this.setTexture(TEX.checkpointOn);
    }
  }

  activate(): boolean {
    if (this.activated) return false;
    this.activated = true;
    this.setTexture(TEX.checkpointOn);
    this.scene.tweens.add({
      targets: this,
      scaleY: 1.18,
      scaleX: 0.9,
      duration: 120,
      yoyo: true,
      ease: 'Back.easeOut',
    });
    return true;
  }
}
