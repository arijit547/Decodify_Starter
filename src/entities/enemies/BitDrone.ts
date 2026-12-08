import { GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

export interface BitDroneOptions {
  axis?: 'x' | 'y';
  span?: number;
  speed?: number;
}

/**
 * BitDrone (`enemy.hover`): sine-wave aerial corruption drone.
 * Serves as both an airborne obstacle and a mid-air stomp-chain stepping stone
 * that refills Bit's Packet Dash charge!
 */
export class BitDrone extends Enemy {
  private readonly anchorX: number;
  private readonly anchorY: number;
  private readonly axis: 'x' | 'y';
  private readonly amplitudePx: number;
  private readonly angularSpeed: number;
  private elapsed = 0;

  constructor(scene: GameScene, x: number, y: number, options: BitDroneOptions = {}) {
    super(scene, x, y, TEX.drone, 0);
    this.anchorX = x;
    this.anchorY = y;
    this.axis = options.axis === 'y' ? 'y' : 'x';
    this.amplitudePx = Math.max(1, options.span ?? 3) * GAME.TILE_SIZE * 0.5;
    this.angularSpeed = options.speed ?? 2.1;
    this.points = 150;

    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(24, 20);
    this.body.setOffset(4, 6);

    if (!scene.anims.exists('drone-hover')) {
      scene.anims.create({
        key: 'drone-hover',
        frames: [
          { key: TEX.drone, frame: 0 },
          { key: TEX.drone, frame: 1 },
        ],
        frameRate: 8,
        repeat: -1,
      });
    }
    this.play('drone-hover');
    scene.groups.enemies.add(this);
  }

  protected tick(_time: number, delta: number): void {
    this.elapsed += Math.min(delta, 40) / 1000;
    const wave = Math.sin(this.elapsed * this.angularSpeed);
    const cos = Math.cos(this.elapsed * this.angularSpeed);

    if (this.axis === 'x') {
      const targetX = this.anchorX + wave * this.amplitudePx;
      this.body.setVelocity((targetX - this.x) * 12, Math.sin(this.elapsed * 4.5) * 14);
      this.setFlipX(cos > 0);
    } else {
      const targetY = this.anchorY + wave * this.amplitudePx;
      this.body.setVelocity(0, (targetY - this.y) * 12);
    }
  }
}
