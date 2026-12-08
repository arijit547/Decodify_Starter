import { TUNING } from '@/config/physics';
import { Player } from '@/entities/Player';
import { input } from '@/systems/InputManager';
import type { GameScene } from '@/scenes/GameScene';

export interface PlayerSpec {
  texture: string;
  body: { width: number; height: number; offsetX: number; offsetY: number };
  anims: {
    idle: number[];
    run: number[];
    jump: number[];
    fall: number[];
    hurt: number[];
  };
  runFrameRate: number;
}

export const PLAYER_SPEC: PlayerSpec = {
  texture: 'hero',
  body: { width: 18, height: 36, offsetX: 15, offsetY: 10 },
  anims: {
    idle: [0],
    run: [1, 2, 3, 4],
    jump: [5],
    fall: [6],
    hurt: [7],
  },
  runFrameRate: 12,
};

/**
 * Bit — the Decodify diagnostic packet hero.
 *
 * Extends the reference `Player` controller cleanly with:
 * - Packet Dash (`Shift` / `X` / `K`): 140ms horizontal burst (1 mid-air charge,
 *   refilled on ground, spring launch, or enemy stomp), wall-cancel, and world clamp (`EC-02`).
 * - Squash & stretch visual juice on jump/land + dash afterimages.
 */
export class PacketHero extends Player {
  private airJumpsLeft = 1;
  private dashCharges = 1;
  private dashRemainingMs = 0;
  private dashDir = 1;
  private dashCooldownUntil = 0;
  private attackCooldownUntil = 0;
  private attackingUntil = 0;
  private wasOnGround = false;
  private wasJumpingUp = false;
  private ghostTimer = 0;
  private gameScene: GameScene;

  constructor(scene: GameScene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec);
    this.gameScene = scene;
  }

  get isDashing(): boolean {
    return this.dashRemainingMs > 0;
  }

  get isAttacking(): boolean {
    return this.scene.time.now < this.attackingUntil;
  }

  get hasDashCharge(): boolean {
    return this.dashCharges > 0;
  }

  get remainingAirJumps(): number {
    return this.airJumpsLeft;
  }

  refillDash(): void {
    this.dashCharges = 1;
  }

  protected override tryAirJump(): boolean {
    if (this.airJumpsLeft <= 0) return false;
    this.airJumpsLeft -= 1;
    this.body.setVelocityY(-TUNING.jumpVelocity * 0.94);
    this.body.setGravityY(0);
    this.popScale(0.8, 1.24);
    this.gameScene.onPlayerDoubleJump(this.x, this.body.bottom - 2);
    return true;
  }

  override bounce(strength = TUNING.stompBounce): void {
    super.bounce(strength);
    this.airJumpsLeft = 1;
    this.dashCharges = 1;
    this.dashRemainingMs = 0;
    this.body.setAllowGravity(true);
    this.popScale(0.84, 1.2);
  }

  override springBounce(): void {
    super.springBounce();
    this.airJumpsLeft = 1;
    this.dashCharges = 1;
    this.dashRemainingMs = 0;
    this.body.setAllowGravity(true);
    this.popScale(0.78, 1.28);
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const onGround = this.body.blocked.down;
    if (onGround) {
      this.airJumpsLeft = 1;
      this.dashCharges = 1;
      if (!this.wasOnGround) {
        this.popScale(1.16, 0.86);
      }
    }

    // Melee combat: Punch (`F` / `J`) and Heavy Kick (`V` / `B`).
    if (time >= this.attackCooldownUntil) {
      if (input.consumePunch()) {
        this.performMelee('punch', time);
      } else if (input.consumeKick()) {
        this.performMelee('kick', time);
      }
    }

    // Trigger Packet Dash when charged and off cooldown
    if (
      this.dashRemainingMs <= 0 &&
      this.dashCharges > 0 &&
      time >= this.dashCooldownUntil &&
      input.consumeDash()
    ) {
      const inputDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.dashDir = inputDir !== 0 ? inputDir : this.direction;
      this.dashCharges = 0;
      this.dashRemainingMs = TUNING.dashMs;
      this.dashCooldownUntil = time + TUNING.dashMs + TUNING.dashCooldownMs;
      this.ghostTimer = 0;
      this.body.setAllowGravity(false);
      this.body.setMaxVelocity(Math.max(TUNING.dashSpeed + 40, TUNING.maxRun * 2.2), TUNING.maxFall);
      this.body.setVelocity(this.dashDir * TUNING.dashSpeed, 0);
      this.setFlipX(this.dashDir < 0);
      this.popScale(1.3, 0.74);
      this.gameScene.onPlayerDash(this.x, this.y);
    }

    if (this.dashRemainingMs > 0) {
      this.dashRemainingMs -= delta;
      this.ghostTimer += delta;

      if (this.ghostTimer >= 35) {
        this.ghostTimer = 0;
        this.spawnAfterimage();
      }

      // Cancel dash cleanly if colliding into a wall (`EC-02`)
      const hitWall =
        (this.dashDir < 0 && this.body.blocked.left) ||
        (this.dashDir > 0 && this.body.blocked.right);

      if (hitWall || this.dashRemainingMs <= 0) {
        this.dashRemainingMs = 0;
        this.body.setAllowGravity(true);
        this.body.setVelocityX(this.dashDir * TUNING.maxRun * 0.85);
      } else {
        this.body.setVelocity(this.dashDir * TUNING.dashSpeed, 0);
      }
    } else {
      super.update(time, delta);

      // Celeste-inspired smooth jump curve:
      // 1) Apex hang (reduced gravity near peak while jump is held) for silky mid-air control
      // 2) Crisp asymmetric descent (slightly stronger fall gravity) for responsive landings
      if (!this.body.blocked.down) {
        const vy = this.body.velocity.y;
        if (input.jumpHeld && Math.abs(vy) < 95) {
          this.body.setGravityY(-TUNING.gravity * 0.45);
        } else if (vy > 60) {
          this.body.setGravityY(TUNING.gravity * 0.28);
        } else {
          this.body.setGravityY(0);
        }
      } else {
        this.body.setGravityY(0);
      }

      // Detect jump takeoff for subtle stretch + SFX hook
      const jumpingUpNow = !this.body.blocked.down && this.body.velocity.y < -TUNING.jumpVelocity * 0.8;
      if (this.wasOnGround && jumpingUpNow && !this.wasJumpingUp) {
        this.popScale(0.84, 1.2);
        this.gameScene.onPlayerJump(this.x, this.body.bottom - 2);
      }
      this.wasJumpingUp = jumpingUpNow;
    }

    // Clamp horizontally within level bounds so dashing/walking never leaves map (`EC-02`)
    const maxX = Math.max(16, this.gameScene.level.widthPx - 8);
    if (this.x < 8) {
      this.x = 8;
      if (this.body.velocity.x < 0) this.body.setVelocityX(0);
    } else if (this.x > maxX) {
      this.x = maxX;
      if (this.body.velocity.x > 0) this.body.setVelocityX(0);
    }

    this.wasOnGround = onGround;
  }

  private performMelee(kind: 'punch' | 'kick', time: number): void {
    const dir = Number(input.right) - Number(input.left) || this.direction;
    const isKick = kind === 'kick';
    this.attackCooldownUntil = time + (isKick ? 310 : 190);
    this.attackingUntil = time + (isKick ? 200 : 140);

    // Snappy combat step-in + squash/stretch pose
    this.body.setVelocityX(this.body.velocity.x * 0.4 + dir * (isKick ? 145 : 95));
    this.popScale(isKick ? 1.32 : 1.22, isKick ? 0.82 : 0.9);

    const reachX = isKick ? 36 : 28;
    const boxW = isKick ? 62 : 48;
    const boxH = isKick ? 40 : 32;
    const hitX = this.x + dir * reachX;
    const hitY = this.y + (isKick ? 2 : -2);

    this.gameScene.onPlayerMeleeAttack(
      kind,
      { x: hitX - boxW / 2, y: hitY - boxH / 2, width: boxW, height: boxH },
      dir,
    );
  }

  private popScale(sx: number, sy: number): void {
    this.scene.tweens.killTweensOf(this);
    this.setScale(sx, sy);
    this.scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      duration: 140,
      ease: 'Back.easeOut',
    });
  }

  private spawnAfterimage(): void {
    const ghost = this.scene.add
      .sprite(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX)
      .setTint(0x36e6ff)
      .setAlpha(0.55)
      .setDepth(this.depth - 1);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 180,
      onComplete: () => ghost.destroy(),
    });
  }
}

export function createPlayer(scene: GameScene, x: number, y: number): PacketHero {
  return new PacketHero(scene, x, y, PLAYER_SPEC);
}
