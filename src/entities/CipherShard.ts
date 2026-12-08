import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Cipher Shard (`pickup.shard`): optional mastery collectible (3 per stage).
 * Awards +50 score and contributes to the S / A / B Decryption Rank.
 */
export class CipherShard extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  readonly shardId: string;
  collected = false;

  constructor(scene: GameScene, x: number, y: number, shardId: string) {
    super(scene, x, y, TEX.shard);
    this.shardId = shardId;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.items + 1);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(20, 22);
    this.body.setOffset(2, 1);

    if (gameState.hasShard(shardId)) {
      this.collected = true;
      this.body.enable = false;
      this.setVisible(false);
      return;
    }

    scene.groups.shards.add(this);

    scene.tweens.add({
      targets: this,
      y: y - 6,
      duration: 820,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 24,
      alpha: 0,
      scale: 1.9,
      duration: 280,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
