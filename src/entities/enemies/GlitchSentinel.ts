import { DEPTH } from '@/config/game';
import { isSentinelShielded } from '@/content/catalog';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { PhaseBlock } from '@/entities/PhaseBlock';
import type { PhaseBit } from '@/systems/PhaseSystem';
import type { GameScene } from '@/scenes/GameScene';

/**
 * GlitchSentinel (`enemy.sentinel`): polarity-shielded corruption patroller.
 *
 * When world polarity equals `shieldBit`, its spiky energy barrier is UP and
 * stomping hurts the player. Flip Binary Polarity (`E` / `C`) to drop its
 * shield and stomp it for +200 points + a Packet Dash refill!
 */
export class GlitchSentinel extends Enemy {
  readonly shieldBit: PhaseBit;
  private dir = -1;
  private readonly gameScene: GameScene;
  private readonly shieldRing: Phaser.GameObjects.Arc;

  constructor(scene: GameScene, x: number, y: number, shieldBit: PhaseBit = 0) {
    super(scene, x, y, TEX.sentinel, 0);
    this.gameScene = scene;
    this.shieldBit = shieldBit;
    this.speed = 74;
    this.points = 200;

    this.body.setSize(24, 26);
    this.body.setOffset(4, 6);

    if (!scene.anims.exists('sentinel-march')) {
      scene.anims.create({
        key: 'sentinel-march',
        frames: [
          { key: TEX.sentinel, frame: 0 },
          { key: TEX.sentinel, frame: 1 },
        ],
        frameRate: 6,
        repeat: -1,
      });
    }
    this.play('sentinel-march');
    scene.groups.enemies.add(this);

    const ringColor = shieldBit === 0 ? 0x36e6ff : 0xff5ca8;
    this.shieldRing = scene.add
      .circle(x, y, 18, ringColor, 0.18)
      .setStrokeStyle(2, ringColor, 0.95)
      .setDepth(DEPTH.enemies + 1);

    this.once('destroy', () => {
      this.shieldRing.destroy();
    });
  }

  get isShielded(): boolean {
    return isSentinelShielded(this.shieldBit, this.gameScene.phase.bit);
  }

  protected tick(time: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    const level = this.gameScene.level;
    if (level) {
      const aheadX = this.x + this.dir * (this.body.halfWidth + 5);
      const footY = this.body.bottom + 4;
      const hasFloor = level.isSolidAt(aheadX, footY) || this.hasSolidPhaseBlockAt(aheadX, footY);
      if (!hasFloor) this.dir *= -1;
    }

    const shielded = this.isShielded;
    this.setVelocityX(this.dir * (shielded ? this.speed : this.speed * 0.72));
    this.setFlipX(this.dir > 0);

    this.shieldRing.setPosition(this.x, this.y);
    this.shieldRing.setVisible(shielded && this.alive);
    if (shielded) {
      this.shieldRing.setScale(1 + 0.07 * Math.sin(time / 90));
      this.clearTint();
    } else {
      this.setTint(0x9ab0c8);
    }
  }

  private hasSolidPhaseBlockAt(px: number, py: number): boolean {
    for (const child of this.gameScene.groups.phaseBlocks.getChildren()) {
      const block = child as PhaseBlock;
      if (!block.isSolid) continue;
      if (px >= block.x - 16 && px <= block.x + 16 && py >= block.y - 16 && py <= block.y + 16) {
        return true;
      }
    }
    return false;
  }
}
