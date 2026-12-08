import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import {
  decideBossAction,
  getBossProfile,
  type BossMove,
  type BossProfile,
} from '@/systems/BossBrain';
import type { GameScene } from '@/scenes/GameScene';

type BossPhaseState = 'idle' | 'thinking' | 'windup' | 'executing' | 'recover' | 'defeated';

/**
 * Reactive Cyber-Samurai Sector Boss NPC guarding the Final Checkpoint/Goal.
 *
 * Reads live player movement, attacks, and dashes via `decideBossAction()`:
 * - **Bullets (`shoot`)**: Fires aimed plasma orbs (`guli`) toward the player
 * - **Cyber Laser (`laser`)**: Locks a warning sightline then fires a horizontal plasma beam
 * - **Katana Slash (`katana`)**: Lunges with a wide gleaming crimson katana arc
 * - **Reactive Dodge (`dodge`)**: Backsteps away when the player swings or dashes in
 * - **Ambush Leap (`leap`)**: Suddenly jumps right in front of the player to strike!
 */
export class CyberBoss extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly profile: BossProfile;
  readonly maxHp: number;
  hp: number;
  engaged = false;
  defeated = false;

  private readonly gameScene: GameScene;
  readonly arenaMinX: number;
  private readonly arenaMaxX: number;
  private readonly onDefeated: () => void;

  private aiState: BossPhaseState = 'idle';
  private activeMove: BossMove | null = null;
  private lastMove: BossMove | null = null;
  private stateTimerMs = 0;
  private playerWasAttacking = false;
  private playerWasDashing = false;
  private hurtUntil = 0;
  private phase2Triggered = false;
  private facing = -1; // -1 = facing left toward approaching player

  private laserGfx: Phaser.GameObjects.Graphics;
  private slashGfx: Phaser.GameObjects.Graphics;
  private laserBeamActive = false;
  private laserHitDone = false;
  private laserStartX = 0;
  private laserEndX = 0;
  private laserY = 0;
  private katanaHitActive = false;
  private katanaHitDone = false;
  private tauntBubble: Phaser.GameObjects.Text;
  private tauntTimer?: Phaser.Time.TimerEvent;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    levelId: string,
    arenaMinX: number,
    arenaMaxX: number,
    onDefeated: () => void,
  ) {
    super(scene, x, y, TEX.boss, 0);
    this.gameScene = scene;
    this.profile = getBossProfile(levelId);
    this.maxHp = this.profile.maxHp;
    this.hp = this.maxHp;
    this.arenaMinX = arenaMinX;
    this.arenaMaxX = arenaMaxX;
    this.onDefeated = onDefeated;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies + 2);
    this.body.setSize(30, 52);
    this.body.setOffset(17, 10);
    this.body.setCollideWorldBounds(true);

    this.laserGfx = scene.add.graphics().setDepth(DEPTH.effects + 1);
    this.slashGfx = scene.add.graphics().setDepth(DEPTH.effects + 2);

    this.tauntBubble = scene.add
      .text(x, y - 48, '', {
        fontFamily: 'ui-monospace, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fef08a',
        backgroundColor: '#1e0a2ce6',
        padding: { x: 8, y: 4 },
        align: 'center',
        wordWrap: { width: 220 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.effects + 3)
      .setAlpha(0);

    this.once('destroy', () => {
      this.tauntTimer?.remove(false);
      this.laserGfx.destroy();
      this.slashGfx.destroy();
      this.tauntBubble.destroy();
    });
  }

  get isPhase2(): boolean {
    return this.hp <= this.maxHp * 0.5;
  }

  engage(): void {
    if (this.engaged || this.defeated) return;
    this.engaged = true;
    this.aiState = 'thinking';
    this.stateTimerMs = 450;
    this.say(this.profile.taunts[0] ?? 'Defeat me to unlock the Final Checkpoint!');
    this.emitHudState();
  }

  say(text: string): void {
    if (!this.active || !this.tauntBubble.active) return;
    this.tauntTimer?.remove(false);
    this.tauntBubble.setText(`${this.profile.name}: "${text}"`).setAlpha(1);
    this.tauntTimer = this.gameScene.time.delayedCall(2600, () => {
      if (this.tauntBubble.active) this.tauntBubble.setAlpha(0);
    });
  }

  takeStompDamage(now: number): boolean {
    if (!this.engaged || this.defeated || now < this.hurtUntil) return false;

    const amount = Math.min(30, this.hp);
    this.hurtUntil = now + 140;
    this.hp -= amount;
    this.stopWeapons();
    this.activeMove = null;
    this.aiState = 'recover';
    this.stateTimerMs = this.isPhase2 ? 580 : 640;
    this.setFrame(0);
    this.body.setVelocityX(0);
    synth.play('bossHit');
    this.setTintFill(0xffffff);
    this.gameScene.time.delayedCall(90, () => {
      if (this.active) this.clearTint();
    });

    this.gameScene.burst(this.x, this.y, 0xffd166, 9);
    this.gameScene.shakeCamera(70, 0.004);
    this.spawnDamageNumber(amount);

    if (!this.phase2Triggered && this.hp > 0 && this.isPhase2) {
      this.phase2Triggered = true;
      this.say('PHASE 2 OVERDRIVE! MAX SPEED!');
      this.gameScene.burst(this.x, this.y, 0xff3b6b, 20);
      this.gameScene.shakeCamera(140, 0.007);
      synth.play('katana');
    }

    this.emitHudState();

    if (this.hp <= 0) {
      this.die();
    }
    return true;
  }

  private die(): void {
    if (this.defeated) return;
    this.defeated = true;
    this.aiState = 'defeated';
    this.stopWeapons();
    this.body.enable = false;

    synth.play('bossDefeat');
    this.gameScene.shakeCamera(240, 0.01);
    this.gameScene.burst(this.x, this.y, 0xffd166, 26);
    this.gameScene.burst(this.x, this.y - 16, 0x22d3ee, 22);
    this.say('SYSTEM... DEFEATED! CHECKPOINT UNLOCKED!');

    bus.emit('boss:state', {
      active: false,
      name: this.profile.name,
      hp: 0,
      maxHp: this.maxHp,
      phase: 2,
      defeated: true,
    });

    this.gameScene.tweens.add({
      targets: this,
      alpha: 0,
      y: this.y - 26,
      scaleX: 1.3,
      scaleY: 0.4,
      duration: 460,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        this.setVisible(false);
        this.setActive(false);
      },
    });

    this.onDefeated();
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.defeated) return;

    const dt = Math.min(delta, 40);
    const player = this.gameScene.player;
    if (!player || player.dead) return;

    const view = this.gameScene.cameras.main.worldView;
    const bubbleInset = this.tauntBubble.width / 2 + 10;
    const bubbleX = Phaser.Math.Clamp(this.x, view.left + bubbleInset, view.right - bubbleInset);
    this.tauntBubble.setPosition(bubbleX, this.y - 46);

    // Clamp boss inside its arena bounds
    if (this.x < this.arenaMinX) {
      this.x = this.arenaMinX;
      if (this.body.velocity.x < 0) this.body.setVelocityX(0);
    } else if (this.x > this.arenaMaxX) {
      this.x = this.arenaMaxX;
      if (this.body.velocity.x > 0) this.body.setVelocityX(0);
    }

    if (!this.engaged) {
      // Watch the player approach the arena.
      this.facing = player.x < this.x ? -1 : 1;
      this.setFlipX(this.facing > 0);
      return;
    }

    this.stateTimerMs -= dt;
    this.checkActiveWeaponHits();
    const newAttack = player.isAttacking && !this.playerWasAttacking;
    const newDash = player.isDashing && !this.playerWasDashing;
    this.playerWasAttacking = player.isAttacking;
    this.playerWasDashing = player.isDashing;

    if (this.aiState === 'thinking') {
      this.facing = player.x < this.x ? -1 : 1;
      this.setFlipX(this.facing > 0);
      this.setFrame(0);
      if (time < this.hurtUntil || !this.body.blocked.down) return;

      // Gentle stalk movement toward comfortable fighting distance
      const dx = player.x - this.x;
      const dist = Math.abs(dx);
      const speed = this.isPhase2 ? 125 : 92;
      if (dist > 145) {
        this.body.setVelocityX(Math.sign(dx) * speed);
      } else if (dist < 62) {
        this.body.setVelocityX(-Math.sign(dx) * speed * 0.7);
      } else {
        this.body.setVelocityX(this.body.velocity.x * 0.85);
      }

      const ready = this.stateTimerMs <= 0;
      if (ready || ((newAttack || newDash) && dist < 155)) {
        const move = decideBossAction({
          dx,
          dy: player.y - this.y,
          distance: dist,
          playerVx: player.body.velocity.x,
          playerVy: player.body.velocity.y,
          playerAttacking: player.isAttacking,
          playerDashing: player.isDashing,
          bossHpRatio: this.hp / this.maxHp,
          lastMove: this.lastMove,
          rng: Math.random(),
        });
        if (ready || move === 'dodge') this.startMove(move);
      }
      return;
    }

    if (this.aiState === 'windup') {
      this.body.setVelocityX(this.body.velocity.x * 0.8);
      if (this.activeMove === 'laser') {
        this.drawLaserTelegraph();
      }
      if (this.stateTimerMs <= 0) {
        this.executeMove();
      }
      return;
    }

    if (this.aiState === 'executing') {
      if (this.activeMove === 'laser') {
        this.drawLaserBeam();
      } else if (this.activeMove === 'katana') {
        this.drawKatanaArc();
      }
      if (
        this.activeMove === 'leap'
          ? this.body.blocked.down && this.body.velocity.y >= 0
          : this.stateTimerMs <= 0
      ) {
        this.finishMove();
      }
      return;
    }

    if (this.aiState === 'recover') {
      this.body.setVelocityX(this.body.velocity.x * 0.86);
      if (this.stateTimerMs <= 0) {
        this.aiState = 'thinking';
        this.stateTimerMs = this.isPhase2 ? 320 : 480;
      }
    }
  }

  private startMove(move: BossMove): void {
    const player = this.gameScene.player;
    this.activeMove = move;
    this.lastMove = move;
    this.facing = player.x < this.x ? -1 : 1;
    this.setFlipX(this.facing > 0);
    this.laserGfx.clear();
    this.slashGfx.clear();

    if (move === 'dodge') {
      // Reactive evade: instant jump-back away from incoming player swing!
      this.aiState = 'executing';
      this.stateTimerMs = 280;
      this.setFrame(3);
      const away = -this.facing;
      this.body.setVelocity(away * 290, -240);
      this.spawnBossAfterimage();
      if (Math.random() < 0.55) this.say('Too slow! Dodged!');
      return;
    }

    if (move === 'leap') {
      // Sudden ambush leap right in front of the player!
      this.aiState = 'executing';
      this.setFrame(3);
      const jumpSpeed = Math.sqrt(2 * TUNING.gravity * 80);
      const flightSeconds = 2 * jumpSpeed / TUNING.gravity;
      const targetX = Phaser.Math.Clamp(
        player.x + player.body.velocity.x * 0.18 - this.facing * 46,
        this.arenaMinX,
        this.arenaMaxX,
      );
      const vx = Phaser.Math.Clamp((targetX - this.x) / flightSeconds, -440, 440);
      this.body.setVelocity(vx, -jumpSpeed);
      synth.play('jump');
      this.spawnBossAfterimage();
      if (Math.random() < 0.6) this.say('Surprise! Right in front of you!');
      return;
    }

    this.aiState = 'windup';
    if (move === 'laser') {
      this.setFrame(1);
      this.laserY = this.y - 4;
      this.laserStartX = this.x + this.facing * 24;
      this.laserEndX = Phaser.Math.Clamp(
        this.laserStartX + this.facing * 430,
        this.arenaMinX - 16,
        this.arenaMaxX + 32,
      );
      this.stateTimerMs = this.isPhase2 ? 390 : 480;
      this.setTint(0xffd166);
      if (Math.random() < 0.5) this.say('LASER LOCKED — JUMP!');
    } else if (move === 'katana') {
      this.setFrame(0);
      this.stateTimerMs = this.isPhase2 ? 190 : 240;
      this.setTint(0xff5ca8);
    } else {
      // `shoot`
      this.setFrame(1);
      this.stateTimerMs = 170;
    }
  }

  private executeMove(): void {
    this.clearTint();
    this.aiState = 'executing';
    const player = this.gameScene.player;

    if (this.activeMove === 'shoot') {
      // Fire 2 (Phase 1) or 3 (Phase 2) plasma bullets (`guli`) toward the player!
      const shots = this.isPhase2 ? 3 : 2;
      for (let i = 0; i < shots; i++) {
        this.gameScene.time.delayedCall(i * 125, () => {
          if (this.aiState !== 'executing' || this.activeMove !== 'shoot' || player.dead) return;
          this.fireBulletAt(player.x, player.y);
        });
      }
      this.stateTimerMs = shots * 135 + 120;
    } else if (this.activeMove === 'laser') {
      this.laserBeamActive = true;
      this.laserHitDone = false;
      synth.play('laser');
      this.gameScene.shakeCamera(140, 0.006);
      this.stateTimerMs = this.isPhase2 ? 420 : 360;
    } else if (this.activeMove === 'katana') {
      this.setFrame(2);
      this.katanaHitActive = true;
      this.katanaHitDone = false;
      this.body.setVelocityX(this.facing * (this.isPhase2 ? 290 : 230));
      synth.play('katana');
      this.stateTimerMs = 220;
    }
  }

  private finishMove(): void {
    const justLeapt = this.activeMove === 'leap';
    this.stopWeapons();
    this.setFrame(0);

    // If the Boss just landed right in front of the player from an Ambush Leap, chain into Katana!
    const player = this.gameScene.player;
    if (
      justLeapt &&
      !player.dead &&
      Math.abs(player.x - this.x) < 120 &&
      Math.abs(player.y - this.y) < 55
    ) {
      this.startMove('katana');
      return;
    }

    this.aiState = 'recover';
    this.stateTimerMs = this.isPhase2 ? 260 : 410;
  }

  private stopWeapons(): void {
    this.laserBeamActive = false;
    this.katanaHitActive = false;
    this.laserGfx.clear();
    this.slashGfx.clear();
  }

  private fireBulletAt(tx: number, ty: number): void {
    synth.play('shoot');
    this.facing = tx < this.x ? -1 : 1;
    this.setFlipX(this.facing > 0);
    const originX = this.x + this.facing * 24;
    const originY = this.y - 4;
    const angle = Phaser.Math.Angle.Between(originX, originY, tx, ty);
    const speed = this.isPhase2 ? 340 : 285;

    const bullet = this.gameScene.physics.add
      .image(originX, originY, TEX.bossBullet)
      .setDepth(DEPTH.effects + 1);
    this.gameScene.groups.bossProjectiles.add(bullet);
    const body = bullet.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);

    this.gameScene.time.delayedCall(2200, () => {
      if (bullet.active) bullet.destroy();
    });
  }

  private drawLaserTelegraph(): void {
    this.laserGfx.clear();
    this.laserGfx.lineStyle(2, 0xfde047, 0.55 + 0.35 * Math.sin(this.stateTimerMs * 0.05));
    this.laserGfx.beginPath();
    this.laserGfx.moveTo(this.laserStartX, this.laserY);
    this.laserGfx.lineTo(this.laserEndX, this.laserY);
    this.laserGfx.strokePath();
  }

  private drawLaserBeam(): void {
    this.laserGfx.clear();
    const left = Math.min(this.laserStartX, this.laserEndX);
    const w = Math.abs(this.laserEndX - this.laserStartX);
    this.laserGfx.fillStyle(0xff3b6b, 0.38);
    this.laserGfx.fillRect(left, this.laserY - 12, w, 24);
    this.laserGfx.fillStyle(0xff5ca8, 0.92);
    this.laserGfx.fillRect(left, this.laserY - 6, w, 12);
    this.laserGfx.fillStyle(0xffffff, 1);
    this.laserGfx.fillRect(left, this.laserY - 2, w, 4);
  }

  private drawKatanaArc(): void {
    this.slashGfx.clear();
    const cx = this.x + this.facing * 26;
    const cy = this.y - 2;
    const startA = this.facing < 0 ? Math.PI * 0.55 : -Math.PI * 0.45;
    const endA = this.facing < 0 ? Math.PI * 1.45 : Math.PI * 0.45;
    this.slashGfx.lineStyle(6, 0xff3b6b, 0.85);
    this.slashGfx.beginPath();
    this.slashGfx.arc(cx, cy, 38, startA, endA);
    this.slashGfx.strokePath();
    this.slashGfx.lineStyle(2.5, 0xffffff, 1);
    this.slashGfx.beginPath();
    this.slashGfx.arc(cx, cy, 34, startA, endA);
    this.slashGfx.strokePath();
  }

  private checkActiveWeaponHits(): void {
    const player = this.gameScene.player;
    if (!player || player.dead) return;

    if (this.laserBeamActive && !this.laserHitDone) {
      const minX = Math.min(this.laserStartX, this.laserEndX);
      const maxX = Math.max(this.laserStartX, this.laserEndX);
      const inX = player.body.right > minX && player.body.left < maxX;
      const inY = player.body.bottom > this.laserY - 9 && player.body.top < this.laserY + 9;
      if (inX && inY) {
        this.laserHitDone = true;
        this.gameScene.damagePlayerFromBoss(this.x, 16);
      }
    }

    if (this.katanaHitActive && !this.katanaHitDone) {
      const cx = this.x + this.facing * 38;
      const inX = Math.abs(player.x - cx) < 42;
      const inY = Math.abs(player.y - this.y) < 34;
      if (inX && inY) {
        this.katanaHitDone = true;
        this.gameScene.damagePlayerFromBoss(this.x, 14);
      }
    }
  }

  private spawnBossAfterimage(): void {
    const ghost = this.gameScene.add
      .sprite(this.x, this.y, TEX.boss, 3)
      .setFlipX(this.flipX)
      .setTint(0xff3b6b)
      .setAlpha(0.55)
      .setDepth(this.depth - 1);
    this.gameScene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 210,
      onComplete: () => ghost.destroy(),
    });
  }

  private spawnDamageNumber(amount: number): void {
    const dmg = this.gameScene.add
      .text(this.x + (Math.random() - 0.5) * 18, this.y - 34, `-${amount}`, {
        fontFamily: 'ui-monospace, monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#091120',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 4);
    this.gameScene.tweens.add({
      targets: dmg,
      y: dmg.y - 30,
      alpha: 0,
      duration: 480,
      ease: 'Cubic.easeOut',
      onComplete: () => dmg.destroy(),
    });
  }

  private emitHudState(): void {
    bus.emit('boss:state', {
      active: this.engaged && !this.defeated,
      name: `${this.profile.name} · ${this.profile.title}`,
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.isPhase2 ? 2 : 1,
      defeated: this.defeated,
    });
  }
}
