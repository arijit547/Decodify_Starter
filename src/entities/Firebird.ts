import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { FIREBIRD_RANGE } from '@/systems/DevilTrapDirector';
import type { GameScene } from '@/scenes/GameScene';

const FIRE_AT_MS = 560;
const DEPART_AT_MS = 780;
const WING_FRAMES = [0, 1, 2, 1];

/** One surprise pass. Aim each flame at the runner's side of the flight lane. */
export class Firebird extends Phaser.GameObjects.Sprite {
  private readonly floorY: number;
  private readonly mouthGlow: Phaser.GameObjects.Arc;
  private approachSide = 0;
  private elapsed = 0;
  private fired = false;

  constructor(
    private readonly gameScene: GameScene,
    private readonly homeX: number,
    tileY: number,
  ) {
    const floorY = tileY + gameScene.level.tileSize / 2;
    super(gameScene, homeX, floorY - 95, TEX.firebird, 0);
    this.floorY = floorY;
    this.setDepth(DEPTH.enemies + 1).setVisible(false);
    gameScene.add.existing(this);
    this.mouthGlow = gameScene.add.circle(0, 0, 6, 0xffb648)
      .setDepth(this.depth + 1)
      .setVisible(false);
    this.once('destroy', () => this.mouthGlow.destroy());
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    const { player } = this.gameScene;
    if (!player || player.dead) return;

    if (this.approachSide === 0) {
      if (Math.abs(player.x - this.homeX) > 100 || Math.abs(player.body.bottom - this.floorY) > 56) return;
      this.approachSide = player.x <= this.homeX ? 1 : -1;
      this.setVisible(true);
      synth.play('trap');
      bus.emit('toast', { text: 'FIREBIRD INCOMING · Jump over the fireball!' });
    }

    this.elapsed += Math.min(delta, 40);
    const dive = Phaser.Math.Clamp(this.elapsed / 390, 0, 1);
    const exit = Phaser.Math.Clamp((this.elapsed - DEPART_AT_MS) / 420, 0, 1);
    this.setPosition(
      this.homeX + this.approachSide * (84 - 20 * dive + 88 * exit),
      this.floorY - 104 + 59 * dive - 71 * exit + Math.sin(this.elapsed / 68) * 3,
    );
    this.setFrame(WING_FRAMES[Math.floor(this.elapsed / 72) % WING_FRAMES.length]);
    const facing = player.x < this.x ? -1 : 1;
    this.setFlipX(facing < 0);

    if (this.elapsed < FIRE_AT_MS) {
      const charge = Phaser.Math.Clamp((this.elapsed - 280) / (FIRE_AT_MS - 280), 0, 1);
      this.mouthGlow
        .setPosition(this.x + facing * 27, this.y + 1)
        .setScale(0.35 + charge)
        .setAlpha(charge)
        .setVisible(true);
    } else if (!this.fired) {
      this.fired = true;
      this.mouthGlow.setVisible(false);
      this.breatheFire(facing);
    }

    if (exit === 1) this.destroy();
  }

  private breatheFire(facing: number): void {
    const scene = this.gameScene;
    const targetX = scene.player.x;
    const originX = this.x + facing * Math.min(29, Math.abs(targetX - this.x) / 2);
    const originY = this.y + 1;
    // Aim toward the runner, keeping the fire low enough to clear with a jump.
    const targetY = Math.max(scene.player.body.center.y, this.floorY - 27);
    const angle = Phaser.Math.Angle.Between(originX, originY, targetX, targetY);
    const speedX = Math.cos(angle) * 290;
    const speedY = Math.sin(angle) * 290;
    const fireball = scene.physics.add.image(originX, originY, TEX.fireball)
      .setDepth(DEPTH.effects)
      .setRotation(angle);
    scene.groups.trapFireballs.add(fireball);
    fireball.body.setCircle(7, 9, 3);
    fireball.setVelocity(speedX, speedY);
    scene.burst(originX, originY, 0xffa647, 12);
    synth.play('shoot');

    const farEdge = this.homeX + Math.sign(speedX) * FIREBIRD_RANGE;
    const travelMs = Math.abs((farEdge - originX) / speedX) * 1000;
    scene.time.delayedCall(Math.min(travelMs, 1050), () => {
      if (fireball.active) fireball.destroy();
    });
  }
}
