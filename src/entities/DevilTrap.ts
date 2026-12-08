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
  popspike: 'TRAP: Hidden pop-up floor spikes!',
  crumble: 'TRAP: Fake ground shattered beneath you!',
  drop: 'TRAP: Ceiling crusher incoming!',
  shift: 'TRAP: Sliding iron ambush block!',
  saw: 'TRAP: Chasing buzzsaw unleashed — JUMP!',
  fakedoor: 'TRAP: Decoy portal! That was a spike trap!',
  launch: 'TRAP: Pressurized floor piston launched you!',
};

function textureForKind(kind: DevilTrapKind): string {
  switch (kind) {
    case 'crumble':
      return TEX.trapCrumble;
    case 'drop':
      return TEX.trapDrop;
    case 'shift':
      return TEX.trapShift;
    case 'saw':
      return TEX.trapSaw;
    case 'fakedoor':
      return TEX.trapFakeDoor;
    case 'launch':
      return TEX.trapLaunch;
    default:
      return TEX.trapPop;
  }
}

/**
 * Reactive 100% physical Level Devil–style surprise trap:
 * `popspike`, `crumble`, `drop`, `shift`, `saw`, `fakedoor`, `launch`.
 *
 * Uses pause-safe `delta` accumulation (`EC-06`) and always provides a clear
 * physical telegraph (`140–260ms`) so alert players can Jump or Packet Dash!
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
  private launchCooldownUntil = 0;

  constructor(scene: GameScene, x: number, y: number, options: DevilTrapOptions) {
    const startY =
      options.kind === 'drop' && options.ceilingY !== undefined
        ? options.ceilingY * GAME.TILE_SIZE + GAME.TILE_SIZE / 2
        : options.kind === 'fakedoor'
          ? y - 8
          : y;

    super(scene, x, startY, textureForKind(options.kind));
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

    if (options.kind === 'fakedoor') {
      this.body.setSize(22, 36);
      this.body.setOffset(5, 8);
    } else if (options.kind === 'saw') {
      this.body.setSize(22, 22);
      this.body.setOffset(5, 5);
    } else {
      this.body.setSize(22, 20);
      this.body.setOffset(5, 10);
    }

    scene.groups.devilTraps.add(this);
    this.resetVisuals();
  }

  get isLethal(): boolean {
    return this.lethal && this.active;
  }

  get isLauncher(): boolean {
    return this.kind === 'launch' && this.active;
  }

  /** Physical piston launch reaction (non-lethal surprise knockup). */
  triggerLaunch(now: number): boolean {
    if (this.kind !== 'launch' || now < this.launchCooldownUntil) return false;
    this.launchCooldownUntil = now + 700;
    this.phase = 'active';
    this.timerMs = 0;
    this.setAlpha(1);
    this.setScale(1, 1.35);
    this.y = this.floorY - 4;
    synth.play('spring');
    this.gameScene.burst(this.x, this.y, 0xf97316, 10);
    this.gameScene.shakeCamera(75, 0.004);
    if (!this.taunted) {
      this.taunted = true;
      bus.emit('toast', { text: TAUNTS.launch });
    }
    return true;
  }

  private resetVisuals(): void {
    this.phase = 'armed';
    this.timerMs = 0;
    this.lethal = false;
    this.setPosition(this.homeX, this.homeY);
    this.setAngle(0);
    this.setTexture(textureForKind(this.kind));
    this.clearTint();

    if (this.kind === 'popspike') {
      this.setAlpha(0.28);
      this.setScale(1, 0.25);
      this.y = this.homeY + 12;
    } else if (this.kind === 'crumble') {
      this.setAlpha(0.95);
      this.setScale(1, 1);
      this.y = this.homeY + 14;
    } else if (this.kind === 'drop') {
      this.setAlpha(0.94);
      this.setScale(1, 1);
    } else if (this.kind === 'saw') {
      // Sits slightly buried in the track until triggered
      this.setAlpha(0.6);
      this.setScale(0.75, 0.75);
      this.y = this.floorY + 10;
    } else if (this.kind === 'fakedoor') {
      this.setAlpha(0.98);
      this.setScale(1, 1);
    } else if (this.kind === 'launch') {
      // Disguised flush with the floor until stepped on
      this.setAlpha(0.62);
      this.setScale(1, 0.45);
      this.y = this.floorY + 10;
    } else {
      // `shift` block
      this.setAlpha(0.94);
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
        (this.kind === 'shift' && dx < 88 && Math.abs(dy) < 76) ||
        (this.kind === 'saw' && dx < 120 && Math.abs(player.y - this.floorY) < 64) ||
        (this.kind === 'fakedoor' && dx < 44 && Math.abs(dy) < 56);

      if (triggered) {
        this.phase = 'telegraph';
        this.timerMs = 0;
        synth.play(this.kind === 'crumble' ? 'crumble' : this.kind === 'fakedoor' ? 'troll' : 'trap');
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
      if (this.kind === 'saw') {
        this.angle += dt * 0.55;
      }

      const telegraphMs =
        this.kind === 'crumble'
          ? 260
          : this.kind === 'drop'
            ? 160
            : this.kind === 'shift'
              ? 140
              : this.kind === 'saw'
                ? 220
                : this.kind === 'fakedoor'
                  ? 180
                  : 190;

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

    if (this.timerMs >= 1650) {
      this.resetVisuals();
    }
  }

  private enterActive(): void {
    if (this.kind === 'launch') return;
    this.lethal = true;

    if (this.kind === 'popspike') {
      this.setAlpha(1);
      this.setScale(1, 1);
      this.y = this.homeY;
      this.gameScene.burst(this.x, this.y, 0xff3b6b, 7);
    } else if (this.kind === 'crumble') {
      this.setTexture(TEX.trapPop);
      this.setTint(0xff3b6b);
      this.setAlpha(0.95);
      this.y = this.floorY + 4;
      this.gameScene.burst(this.x, this.floorY + 12, 0xc98a4b, 12);
      this.gameScene.shakeCamera(70, 0.003);
    } else if (this.kind === 'drop') {
      this.setTint(0xff5ca8);
    } else if (this.kind === 'shift') {
      this.setTint(0xff3b6b);
      this.setScale(1.05, 1.05);
    } else if (this.kind === 'saw') {
      this.setAlpha(1);
      this.setScale(1, 1);
      this.y = this.floorY + 2;
      this.gameScene.burst(this.x, this.y, 0xffd166, 10);
      this.gameScene.shakeCamera(65, 0.003);
    } else if (this.kind === 'fakedoor') {
      // Morph decoy portal into jagged crimson spikes!
      this.setTexture(TEX.trapPop);
      this.setTint(0xff3b6b);
      this.setScale(1.15, 1.15);
      this.y = this.floorY;
      this.gameScene.burst(this.x, this.y, 0xff3b6b, 14);
      this.gameScene.shakeCamera(95, 0.0045);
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
          this.gameScene.shakeCamera(95, 0.0045);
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
    } else if (this.kind === 'saw') {
      // Spin rapidly and physically chase the player's horizontal position along a bounded track
      this.angle += dt * 0.9;
      const player = this.gameScene.player;
      const chaseDir = player ? Math.sign(player.x - this.x) || 1 : Math.sign(this.targetX - this.homeX) || 1;
      const maxRange = 170;
      const nextX = this.x + (chaseDir * 175 * dt) / 1000;
      if (Math.abs(nextX - this.homeX) <= maxRange) {
        this.x = nextX;
      }
      if (this.timerMs >= 1950) {
        this.lethal = false;
        this.setAlpha(0.3);
        this.phase = 'cooldown';
        this.timerMs = 0;
      }
    } else if (this.kind === 'fakedoor') {
      if (this.timerMs >= 1450) {
        this.lethal = false;
        this.setAlpha(0.25);
        this.phase = 'cooldown';
        this.timerMs = 0;
      }
    } else if (this.kind === 'launch') {
      if (this.timerMs >= 320) {
        this.resetVisuals();
      }
    }
  }
}
