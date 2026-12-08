import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import type { DevilTrapKind } from '@/systems/DevilTrapDirector';
import type { GameScene } from '@/scenes/GameScene';

export interface DevilTrapOptions {
  kind: DevilTrapKind;
  dx?: number;
  ceilingY?: number;
}

type TrapPhase = 'armed' | 'telegraph' | 'active' | 'cooldown';

const TAUNTS: Record<DevilTrapKind, string> = {
  popspike: '😈 LEVEL DEVIL: Surprise pop-up spike!',
  crumble: '😈 LEVEL DEVIL: Fake floor shattered!',
  drop: '😈 LEVEL DEVIL: Watch out above!',
  shift: '😈 LEVEL DEVIL: Sliding ambush block!',
};

/**
 * Reactive Level Devil–style surprise trap (`popspike`, `crumble`, `drop`, `shift`).
 *
 * Uses pause-safe `delta` accumulation (`EC-06`) and always gives a fair `150–260ms`
 * telegraph shake/flash so sharp players can Jump or Packet Dash right past it!
 */
export class DevilTrap extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly kind: DevilTrapKind;
  private readonly homeX: number;
  private readonly homeY: number;
  private readonly targetX: number;
  private readonly floorY: number;
  private readonly gameScene: GameScene;

  private phase: TrapPhase = 'armed';
  private timerMs = 0;
  private lethal = false;
  private taunted = false;

  constructor(scene: GameScene, x: number, y: number, options: DevilTrapOptions) {
    const startY =
      options.kind === 'drop' && options.ceilingY !== undefined
        ? options.ceilingY * GAME.TILE_SIZE + GAME.TILE_SIZE / 2
        : y;
    const texture =
      options.kind === 'crumble'
        ? TEX.trapCrumble
        : options.kind === 'drop'
          ? TEX.trapDrop
          : options.kind === 'shift'
            ? TEX.trapShift
            : TEX.trapPop;

    super(scene, x, startY, texture);
    this.kind = options.kind;
    this.gameScene = scene;
    this.homeX = x;
    this.homeY = startY;
    this.floorY = y;
    this.targetX = x + (options.dx ?? -2) * GAME.TILE_SIZE;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.hazards + 2);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(22, 20);
    this.body.setOffset(5, 10);

    scene.groups.devilTraps.add(this);
    this.resetVisuals();
  }

  get isLethal(): boolean {
    return this.lethal && this.active;
  }

  private resetVisuals(): void {
    this.phase = 'armed';
    this.timerMs = 0;
    this.lethal = false;
    this.setPosition(this.homeX, this.homeY);
    this.clearTint();

    if (this.kind === 'popspike') {
      // Nearly hidden flat seam until approached!
      this.setAlpha(0.28);
      this.setScale(1, 0.25);
      this.y = this.homeY + 12;
    } else if (this.kind === 'crumble') {
      // Looks like an innocent ground patch slightly protruding
      this.setAlpha(0.95);
      this.setScale(1, 1);
      this.y = this.homeY + 14;
    } else if (this.kind === 'drop') {
      this.setAlpha(0.92);
      this.setScale(1, 1);
    } else {
      // `shift` hazard sits quietly until you jump near it
      this.setAlpha(0.92);
      this.setScale(0.9, 0.9);
      this.lethal = true;
    }
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    const dt = Math.min(delta, 40);
    const player = this.gameScene.player;
    if (!player || player.dead) return;

    const dx = Math.abs(player.x - this.x);
    const dy = player.y - this.y;

    if (this.phase === 'armed') {
      const triggered =
        (this.kind === 'popspike' && dx < 62 && Math.abs(dy) < 58) ||
        (this.kind === 'crumble' && dx < 46 && Math.abs(player.y - this.floorY) < 42) ||
        (this.kind === 'drop' && dx < 52 && dy > 0 && dy < 200) ||
        (this.kind === 'shift' && dx < 88 && Math.abs(dy) < 76);

      if (triggered) {
        this.phase = 'telegraph';
        this.timerMs = 0;
        synth.play(this.kind === 'crumble' ? 'crumble' : 'trap');
        if (!this.taunted) {
          this.taunted = true;
          bus.emit('toast', { text: TAUNTS[this.kind] });
        }
      }
      return;
    }

    this.timerMs += dt;

    if (this.phase === 'telegraph') {
      const shake = Math.sin(this.timerMs * 0.14) * 3;
      this.x = this.homeX + shake;
      this.setTint(0xffd166);

      const telegraphMs =
        this.kind === 'crumble' ? 260 : this.kind === 'drop' ? 160 : this.kind === 'shift' ? 140 : 190;

      if (this.timerMs >= telegraphMs) {
        this.phase = 'active';
        this.timerMs = 0;
        this.x = this.homeX;
        this.clearTint();
        this.enterActive();
      }
      return;
    }

    if (this.phase === 'active') {
      this.stepActive(dt);
      return;
    }

    // Cooldown before re-arming cleanly
    if (this.timerMs >= 1600) {
      this.resetVisuals();
    }
  }

  private enterActive(): void {
    this.lethal = true;
    if (this.kind === 'popspike') {
      this.setAlpha(1);
      this.setScale(1, 1);
      this.y = this.homeY;
      this.gameScene.burst(this.x, this.y, 0xff3b6b, 7);
    } else if (this.kind === 'crumble') {
      // Shatter fake crust -> bubbling crimson spike pit for 1.4s
      this.setTexture(TEX.trapPop);
      this.setTint(0xff3b6b);
      this.setAlpha(0.95);
      this.y = this.floorY + 4;
      this.gameScene.burst(this.x, this.floorY + 12, 0xc98a4b, 12);
      this.gameScene.cameras.main.shake(70, 0.003);
    } else if (this.kind === 'drop') {
      this.setTint(0xff5ca8);
    } else if (this.kind === 'shift') {
      this.setTint(0xff3b6b);
      this.setScale(1.05, 1.05);
    }
  }

  private stepActive(dt: number): void {
    if (this.kind === 'popspike') {
      if (this.timerMs >= 1350) {
        this.lethal = false;
        this.setAlpha(0.2);
        this.setScale(1, 0.25);
        this.y = this.homeY + 12;
        this.phase = 'cooldown';
        this.timerMs = 0;
      }
    } else if (this.kind === 'crumble') {
      if (this.timerMs >= 1400) {
        this.lethal = false;
        this.setTexture(TEX.trapCrumble);
        this.setAlpha(0.25);
        this.phase = 'cooldown';
        this.timerMs = 0;
      }
    } else if (this.kind === 'drop') {
      if (this.y < this.floorY) {
        this.y = Math.min(this.floorY, this.y + (620 * dt) / 1000);
        if (this.y >= this.floorY) {
          this.gameScene.burst(this.x, this.floorY + 12, 0xff5ca8, 10);
          this.gameScene.cameras.main.shake(95, 0.0045);
          this.timerMs = 0;
        }
      } else if (this.timerMs >= 680) {
        this.lethal = false;
        this.y = Math.max(this.homeY, this.y - (260 * dt) / 1000);
        if (this.y <= this.homeY) {
          this.phase = 'cooldown';
          this.timerMs = 0;
        }
      }
    } else if (this.kind === 'shift') {
      const dir = Math.sign(this.targetX - this.x);
      const step = (360 * dt) / 1000;
      if (Math.abs(this.targetX - this.x) > step) {
        this.x += dir * step;
      } else {
        this.x = this.targetX;
        if (this.timerMs >= 1200) {
          this.phase = 'cooldown';
          this.timerMs = 0;
        }
      }
    }
  }
}
