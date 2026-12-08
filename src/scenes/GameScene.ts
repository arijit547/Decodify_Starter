import Phaser from 'phaser';
import { enhanceNpcDialogue } from '@/ai/oracle';
import { BOSS_PLAYER_MAX_HP, DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { createPlayer, type PacketHero } from '@/content/player';
import type { CheckpointNode } from '@/entities/CheckpointNode';
import type { CipherShard } from '@/entities/CipherShard';
import type { Coin } from '@/entities/Coin';
import { CyberBoss } from '@/entities/CyberBoss';
import { DevilTrap } from '@/entities/DevilTrap';
import type { Enemy } from '@/entities/Enemy';
import { GlitchSentinel } from '@/entities/enemies/GlitchSentinel';
import { Firebird } from '@/entities/Firebird';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { PhaseBlock } from '@/entities/PhaseBlock';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel, WORLDS } from '@/levels/worlds';
import { planDevilTraps, type DevilRunPlan } from '@/systems/DevilTrapDirector';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { leaderboard } from '@/systems/LeaderboardManager';
import { LevelManager } from '@/systems/LevelManager';
import { PhaseController } from '@/systems/PhaseSystem';
import { profileManager } from '@/systems/ProfileManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  shards: Phaser.Physics.Arcade.Group;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  lasers: Phaser.Physics.Arcade.StaticGroup;
  devilTraps: Phaser.Physics.Arcade.Group;
  trapFireballs: Phaser.Physics.Arcade.Group;
  bossProjectiles: Phaser.Physics.Arcade.Group;
  platforms: Phaser.Physics.Arcade.Group;
  phaseBlocks: Phaser.Physics.Arcade.StaticGroup;
}

interface GameSceneData {
  levelId?: string;
  respawn?: boolean;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: PacketHero;
  boss?: CyberBoss;
  levelDef!: LevelDef;
  phase = new PhaseController();

  private finished = false;
  private dying = false;
  private bossPlayerHp = BOSS_PLAYER_MAX_HP;
  private tuning?: TuningPanel;
  private dropThroughUntil = 0;
  private hitstopUntil = 0;
  private devilPlan?: DevilRunPlan;
  private trollGoalTriggered = false;
  private jumpArc?: Phaser.GameObjects.Graphics;
  private unsubscribers: Array<() => void> = [];
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.bossPlayerHp = BOSS_PLAYER_MAX_HP;
    this.boss = undefined;
    this.dropThroughUntil = 0;
    this.hitstopUntil = 0;
    this.trollGoalTriggered = false;
    this.platformPrev.clear();
    this.phase.reset(0);

    const totalShards = (def.objects ?? []).filter((o) => o.type === 'pickup.shard').length;
    if (data.respawn && gameState.currentLevelId === def.id) {
      gameState.prepareRespawn(totalShards);
    } else {
      gameState.startLevel(def.id, totalShards);
    }
    input.setGameplayActive(true);
    const pauseInputs = () => input.setGameplayActive(false);
    const resumeInputs = () => input.setGameplayActive(true);
    this.events.on('pause', pauseInputs);
    this.events.on('resume', resumeInputs);

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      shards: this.physics.add.group({ allowGravity: false }),
      checkpoints: this.physics.add.staticGroup(),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      lasers: this.physics.add.staticGroup(),
      devilTraps: this.physics.add.group({ allowGravity: false }),
      trapFireballs: this.physics.add.group({ allowGravity: false }),
      bossProjectiles: this.physics.add.group({ allowGravity: false }),
      platforms: this.physics.add.group({ allowGravity: false }),
      phaseBlocks: this.physics.add.staticGroup(),
    };

    // Level Devil Mode: plan randomized physical traps FIRST so `pit` traps can carve real splittable ground slabs!
    const runSeed = Math.floor(1000 + Math.random() * 8999);
    const chaos = profileManager.settings.trapChaos;
    const goalSpec = def.objects?.find((object) => object.type === 'goal');
    const isMainLevel = WORLDS.some((world) => world.levels.includes(def));
    // Boot Sequence's last solid wall sits five tiles left of the exit.
    const arena = isMainLevel && goalSpec
      ? { left: goalSpec.x - (def.id === '1-1' ? 4 : 8), right: goalSpec.x + 1 }
      : undefined;
    this.devilPlan = planDevilTraps(def, runSeed, chaos, arena);

    const pitTileKeys = new Set<string>();
    for (const trap of this.devilPlan.traps) {
      if (trap.kind !== 'pit') continue;
      for (let row = trap.ty + 1; row < def.map.length; row++) {
        pitTileKeys.add(`${trap.tx},${row}`);
        pitTileKeys.add(`${trap.tx + 1},${row}`);
      }
    }

    this.level = new LevelManager(this, def);
    this.level.build(pitTileKeys);

    for (const trap of this.devilPlan.traps) {
      const worldPos = this.level.tileToWorld(trap.tx, trap.ty);
      if (trap.kind === 'firebird') {
        new Firebird(this, worldPos.x, worldPos.y);
        continue;
      }
      new DevilTrap(this, worldPos.x, worldPos.y, {
        kind: trap.kind,
        tx: trap.tx,
        ty: trap.ty,
        dx: trap.dx,
        ceilingY: trap.ceilingY,
      });
    }

    // Stamp physical crimson X markers wherever the player died in this sector
    for (const spot of gameState.deathSpots) {
      this.add.image(spot.x, spot.y, TEX.deathMark).setDepth(DEPTH.hazards - 1).setAlpha(0.85);
    }

    const spawnTile = gameState.checkpoint ?? def.playerStart;
    const spawn = this.level.tileToWorld(spawnTile.x, spawnTile.y);
    this.player = createPlayer(this, spawn.x, spawn.y - 8);
    this.jumpArc = this.add.graphics().setDepth(DEPTH.player - 2);

    const goal = this.level.goal;
    if (arena && goal) {
      const tileSize = this.level.tileSize;
      const arenaMinX = (arena.left + 0.5) * tileSize;
      const arenaMaxX = (arena.right + 0.5) * tileSize;
      goal.setVisible(false);
      goal.body.enable = false;
      this.boss = new CyberBoss(this, goal.x - 2 * tileSize, goal.y - 30, def.id, arenaMinX, arenaMaxX, () => {
        this.groups.bossProjectiles.clear(true, true);
        goal.setVisible(true);
        goal.body.updateFromGameObject();
        goal.body.enable = true;
        gameState.addScore(250);
        this.burst(goal.x, goal.y - 48, 0x22d3ee, 22);
        synth.play('checkpoint');
        bus.emit('toast', {
          text: 'BOSS DEFEATED (+250)! Reach the final checkpoint.',
        });
      });
    }

    this.setupCamera();
    this.setupCollisions();

    this.unsubscribers.push(
      bus.on('phase:changed', ({ bit }) => {
        for (const child of this.groups.phaseBlocks.getChildren()) {
          (child as PhaseBlock).applyPolarity(bit, true);
        }
      }),
    );

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, {
      levelId: def.id,
      devilSeed: this.devilPlan.seed,
      devilCount: this.devilPlan.traps.length,
    });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });
    bus.emit('shards:changed', { shards: gameState.levelShards, total: gameState.totalLevelShards });
    bus.emit('phase:changed', { bit: this.phase.bit });
    if (this.devilPlan) {
      bus.emit('devil:run', {
        seed: this.devilPlan.seed,
        count: this.devilPlan.traps.length,
      });
    }

    this.bindKeys();
    synth.unlock();
    synth.startMusic();

    // Non-blocking AI Oracle NPC enhancement (keeps authored fallback when offline — EC-13).
    const oracleNpc = this.groups.npcs.getChildren()[0] as Npc | undefined;
    if (oracleNpc) {
      void enhanceNpcDialogue(
        oracleNpc,
        {
          levelName: def.name,
          deaths: gameState.deathsInLevel,
          shards: gameState.levelShards,
          coins: gameState.coins,
        },
        () => this.sys.isActive(),
      );
    }

    this.events.once('shutdown', () => {
      this.events.off('pause', pauseInputs);
      this.events.off('resume', resumeInputs);
      input.setGameplayActive(false);
      synth.stopMusic();
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    // Brief safe stomp hitstop (pauses physics world for 45ms without stalling input timers)
    if (this.hitstopUntil > 0) {
      if (time < this.hitstopUntil) return;
      this.hitstopUntil = 0;
      this.physics.world.resume();
    }

    gameState.elapsedMs += Math.min(delta, 50);

    // One-way platform drop-through (`S` / `ArrowDown` — EC-03)
    if (input.down && this.player.body.blocked.down) {
      this.dropThroughUntil = time + 180;
    }

    // Binary Phase-Shift (`E` / `C`)
    if (input.consumePhase()) {
      this.phase.toggle();
      synth.play('phase');
      this.shakeCamera(45, 0.002);
    }

    this.player.update(time, delta);
    this.carryRiders();
    this.checkTrollGoalDodge();
    this.checkBossArenaTrigger();
    this.updateAdaptiveMusic();
    this.drawJumpTrajectory();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  private checkBossArenaTrigger(): void {
    const boss = this.boss;
    const goal = this.level.goal;
    if (!boss || boss.engaged || boss.defeated || !goal) return;
    if (this.player.body.right < boss.arenaMinX || this.player.body.bottom < goal.y - 120) return;

    boss.engage();
    bus.emit('toast', {
      text: `${boss.profile.name} · Jump on the boss's head to deal damage.`,
    });
  }

  private updateAdaptiveMusic(): void {
    const speedRatio = Math.min(1, Math.abs(this.player.body.velocity.x) / TUNING.maxRun);
    const airborne = !this.player.body.blocked.down ? 0.22 : 0;
    const actionBoost = (this.player.isDashing ? 0.28 : 0) + (this.player.isAttacking ? 0.22 : 0);
    const bossActive = Boolean(this.boss && this.boss.engaged && !this.boss.defeated);
    const target = bossActive
      ? 1.0
      : Math.min(0.95, 0.08 + speedRatio * 0.56 + airborne + actionBoost);
    synth.setMusicIntensity(target, bossActive);
  }

  /**
   * Level Devil Troll Goal: once per attempt (on stages 1-2+), when the player
   * walks into approach range of the Goal flag, it cheekily slides 2 tiles onto
   * verified solid ground!
   */
  private checkTrollGoalDodge(): void {
    if (this.trollGoalTriggered || !this.level.goal || !this.devilPlan) return;
    const shift = this.devilPlan.trollGoalShiftTiles;
    if (shift === 0) return;

    const goal = this.level.goal;
    const dx = Math.abs(this.player.x - goal.x);
    const dy = Math.abs(this.player.y - (goal.y - 32));
    // Trigger only on walking/jumping approach (not direct overlap)
    if (dx >= 34 && dx <= 82 && dy < 72) {
      this.trollGoalTriggered = true;
      const targetX = goal.x + shift * this.level.tileSize;
      synth.play('troll');
      this.burst(goal.x, goal.y - 40, 0xff5ca8, 12);
      bus.emit('toast', { text: '😈 LEVEL DEVIL: Haha! The Goal just dodged you!' });

      this.tweens.add({
        targets: goal,
        x: targetX,
        duration: 240,
        ease: 'Back.easeOut',
        onUpdate: () => {
          goal.body.updateFromGameObject();
        },
        onComplete: () => {
          goal.body.updateFromGameObject();
        },
      });
    }
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(
      this.player,
      this.level.oneways,
      undefined,
      () => this.time.now >= this.dropThroughUntil,
    );
    this.physics.add.collider(this.player, this.groups.platforms);
    this.physics.add.collider(this.player, this.groups.phaseBlocks);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.phaseBlocks);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.shards, (_p, object) => {
      this.handleShard(object as CipherShard);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as CheckpointNode);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.lasers, (_p, object) => {
      this.handleLaser(object as Phaser.GameObjects.Rectangle);
    });

    this.physics.add.overlap(this.player, this.groups.devilTraps, (_p, object) => {
      this.handleDevilTrap(object as DevilTrap);
    });

    this.physics.add.overlap(this.player, this.groups.trapFireballs, (_p, object) => {
      const fireball = object as Phaser.Physics.Arcade.Image;
      if (!fireball.active) return;
      const fromX = fireball.x;
      fireball.destroy();
      this.damagePlayerFromTrap(fromX);
    });
    this.physics.add.overlap(this.groups.trapFireballs, this.level.solids, (fireball) => {
      fireball.destroy();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.boss) {
      this.physics.add.collider(this.boss, this.level.solids);
      this.physics.add.collider(this.boss, this.level.oneways);
      this.physics.add.collider(this.boss, this.groups.phaseBlocks);

      this.physics.add.overlap(this.player, this.boss, () => {
        this.handleBossContact();
      });
    }

    this.physics.add.overlap(this.player, this.groups.bossProjectiles, (_p, object) => {
      const proj = object as Phaser.Physics.Arcade.Image;
      if (!proj.active) return;
      const fromX = proj.x;
      proj.destroy();
      this.damagePlayerFromBoss(fromX, 10);
    });
    this.physics.add.overlap(this.groups.bossProjectiles, this.level.solids, (projectile) => {
      projectile.destroy();
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', (event: KeyboardEvent) => {
      if (!event.repeat) this.pauseGame();
    });
    this.input.keyboard?.on('keydown-P', (event: KeyboardEvent) => {
      if (!event.repeat) this.pauseGame();
    });
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) {
        gameState.resetLevelAttempt();
        this.scene.restart({ levelId: this.levelDef.id, respawn: false });
      }
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
    this.input.keyboard?.on('keydown-M', () => synth.toggleMute());
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    synth.play('coin');
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleShard(shard: CipherShard): void {
    if (!shard.collect()) return;
    if (gameState.addShard(shard.shardId)) {
      synth.play('shard');
      this.burst(shard.x, shard.y, 0x00f5d4, 14);
      bus.emit('toast', {
        text: `Cipher Shard ${gameState.levelShards}/${gameState.totalLevelShards} decrypted (+50)`,
      });
    }
  }

  private handleCheckpoint(node: CheckpointNode): void {
    if (!node.activate()) return;
    synth.play('checkpoint');
    gameState.setCheckpoint({ x: node.tileX, y: node.tileY });
    this.burst(node.x, node.y - 32, 0x00f5d4, 14);
    bus.emit('toast', { text: 'Signal Beacon locked — checkpoint saved!' });
  }

  private handleLaser(beam: Phaser.GameObjects.Rectangle): void {
    const beamBody = beam.body as Phaser.Physics.Arcade.StaticBody | null;
    if (!beamBody?.enable) return;
    if (!this.player.hurt(beam.x, this.time.now)) return;
    synth.play('hurt');
    this.burst(this.player.x, this.player.y, 0xff3b6b, 8);
    this.shakeCamera(90, 0.005);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleDevilTrap(trap: DevilTrap): void {
    if (trap.isLauncher) {
      if (this.player.body.velocity.y >= -60 && trap.triggerLaunch(this.time.now)) {
        this.player.springBounce();
      }
      return;
    }
    if (trap.isLethal) this.damagePlayerFromTrap(trap.x);
  }

  private damagePlayerFromTrap(fromX: number): void {
    if (this.dying || this.finished || !this.player.hurt(fromX, this.time.now)) return;
    synth.play('hurt');
    this.burst(this.player.x, this.player.y, 0xff3b6b, 10);
    this.shakeCamera(110, 0.006);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const shielded = enemy instanceof GlitchSentinel && enemy.isShielded;
    const stomping =
      !shielded && player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      synth.play('stomp');
      this.burst(enemy.x, enemy.y, 0x9a6cff, 10);
      this.shakeCamera(70, 0.0035);
      this.triggerHitstop(45);
      return;
    }

    if (shielded && player.body.velocity.y > 40) {
      bus.emit('toast', { text: 'Shield active! Press E to flip Polarity before stomping.' });
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    synth.play('hurt');
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    synth.play('spring');
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  private handleBossContact(): void {
    if (!this.boss?.engaged || this.boss.defeated || this.dying || this.finished) return;
    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= this.boss.body.top + 22;

    if (stomping) {
      if (this.boss.takeStompDamage(this.time.now)) {
        player.bounce();
        synth.play('stomp');
        this.triggerHitstop(45);
      }
      return;
    }

    this.damagePlayerFromBoss(this.boss.x, 8);
  }

  damagePlayerFromBoss(fromX: number, damage: number): void {
    if (this.dying || this.finished) return;
    if (!this.player.hurt(fromX, this.time.now)) return;
    this.bossPlayerHp = Math.max(0, this.bossPlayerHp - damage);
    bus.emit('boss:player-hp', { hp: this.bossPlayerHp });
    if (this.bossPlayerHp === 0) {
      this.killPlayer();
      return;
    }
    synth.play('hurt');
    this.burst(this.player.x, this.player.y, 0xff3b6b, 10);
    this.shakeCamera(110, 0.006);
  }

  /** Resolves player punches and kicks against regular enemies. */
  onPlayerMeleeAttack(
    kind: 'punch' | 'kick',
    hitRect: { x: number; y: number; width: number; height: number },
    direction: number,
  ): void {
    synth.play(kind);

    // Draw crisp comic cyber strike arc right in front of the player
    const cx = hitRect.x + hitRect.width / 2;
    const cy = hitRect.y + hitRect.height / 2;
    const facingRight = direction > 0;
    const arc = this.add.graphics().setDepth(DEPTH.effects + 2);
    const color = kind === 'kick' ? 0xfde047 : 0x22d3ee;
    const r = kind === 'kick' ? 28 : 20;
    const startA = facingRight ? -Math.PI * 0.45 : Math.PI * 0.55;
    const endA = facingRight ? Math.PI * 0.45 : Math.PI * 1.45;
    arc.lineStyle(kind === 'kick' ? 5 : 4, color, 0.92);
    arc.beginPath();
    arc.arc(cx - (facingRight ? 10 : -10), cy, r, startA, endA);
    arc.strokePath();
    arc.lineStyle(2, 0xffffff, 1);
    arc.beginPath();
    arc.arc(cx - (facingRight ? 10 : -10), cy, r - 4, startA, endA);
    arc.strokePath();
    this.tweens.add({
      targets: arc,
      alpha: 0,
      duration: 140,
      onComplete: () => arc.destroy(),
    });

    const overlaps = (body: Phaser.Physics.Arcade.Body) =>
      body.right > hitRect.x &&
      body.left < hitRect.x + hitRect.width &&
      body.bottom > hitRect.y &&
      body.top < hitRect.y + hitRect.height;

    for (const child of this.groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (!enemy.alive || !enemy.body) continue;
      if (overlaps(enemy.body)) {
        enemy.kill();
        gameState.addScore(enemy.points);
        synth.play('stomp');
        this.burst(enemy.x, enemy.y, color, 10);
      }
    }
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    const markY = Math.min(this.player.y, this.level.heightPx - 18);
    gameState.recordDeathSpot(this.player.x, markY);
    this.add.image(this.player.x, markY, TEX.deathMark).setDepth(DEPTH.hazards - 1).setAlpha(0.9);

    synth.play('hurt');
    this.player.kill();
    const alive = gameState.loseLife();
    this.shakeCamera(140, 0.009);

    if (!alive) {
      // Instant transition to the full-screen Tung Tung Tung Sahur surprise lose screen!
      this.gameOver();
      return;
    }

    this.time.delayedCall(620, () => {
      gameState.restoreOnDeath();
      this.scene.restart({ levelId: this.levelDef.id, respawn: true });
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.dying = true;
    this.finishRun('gameover');
  }

  private completeLevel(): void {
    if (this.finished || this.dying || (this.boss && !this.boss.defeated)) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    const rank = gameState.computeRank();
    const prevBest = save.bestFor(this.levelDef.id);
    const isNewBest =
      !prevBest ||
      gameState.score > prevBest.score ||
      gameState.levelShards > (prevBest.shards ?? 0) ||
      (prevBest.bestTimeMs !== undefined && Math.round(gameState.elapsedMs) < prevBest.bestTimeMs);

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
      shards: gameState.levelShards,
      bestTimeMs: Math.round(gameState.elapsedMs),
      rank,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    // Sync live campaign progress to the local competitive leaderboard
    const profile = profileManager.get();
    const allLevels = WORLDS.flatMap((w) => w.levels);
    let sectorsCleared = 0;
    let totalShards = 0;
    let totalScore = 0;
    for (const lvl of allLevels) {
      const b = save.bestFor(lvl.id);
      if (b) {
        sectorsCleared += 1;
        totalShards += b.shards ?? 0;
        totalScore += b.score;
      }
    }
    leaderboard.recordPlayer({
      name: profile.name,
      avatarMode: profile.avatarMode,
      avatarId: profile.avatarId,
      customAvatarDataUrl: profile.customAvatarDataUrl,
      score: Math.max(totalScore, gameState.score),
      sectorsCleared,
      shards: Math.max(totalShards, gameState.levelShards),
      deathsDelta: gameState.deathsInLevel,
      bestTimeMs: Math.round(gameState.elapsedMs),
      rank,
    });

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    synth.play('win');
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete', rank, isNewBest));
  }

  private finishRun(
    outcome: RunResult['outcome'],
    rank?: RunResult['rank'],
    newBest?: boolean,
  ): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      shards: gameState.levelShards,
      totalShards: gameState.totalLevelShards,
      timeMs: Math.round(gameState.elapsedMs),
      deaths: gameState.deathsInLevel,
      rank,
      newBest,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  pauseGame(): void {
    if (this.finished || this.dying || !this.sys.isActive()) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private drawJumpTrajectory(): void {
    const g = this.jumpArc;
    if (!g) return;
    g.clear();

    if (!this.player || this.player.dead || this.finished || this.player.body.blocked.down) {
      return;
    }

    const x0 = this.player.x;
    const y0 = this.player.body.bottom - 6;
    const vx = this.player.body.velocity.x;
    const vy = this.player.body.velocity.y;
    const gravity = TUNING.gravity + this.player.body.gravity.y;

    const steps = 9;
    const stepDt = 0.055;
    for (let i = 1; i <= steps; i++) {
      const t = i * stepDt;
      const px = x0 + vx * t;
      const py = y0 + vy * t + 0.5 * gravity * t * t;
      if (py > this.level.heightPx + 16) break;

      const hitGround = this.level.isSolidAt(px, py);
      const fade = Math.max(0.06, 0.32 * (1 - (i - 1) / steps));

      if (hitGround) {
        g.lineStyle(1.5, 0x67e8f9, 0.34);
        g.strokeCircle(px, py - 2, 4.5);
        break;
      }

      const radius = Math.max(1.5, 3 - i * 0.16);
      g.fillStyle(0xa5f3fc, fade);
      g.fillCircle(px, py, radius);
    }
  }

  onPlayerJump(_x: number, _y: number): void {
    synth.play('jump');
  }

  onPlayerDoubleJump(x: number, y: number): void {
    synth.play('doublejump');
    const ring = this.add
      .circle(x, y, 5, 0x22d3ee, 0)
      .setStrokeStyle(2, 0x67e8f9, 0.65)
      .setDepth(DEPTH.player - 1);
    this.tweens.add({
      targets: ring,
      scale: 2.6,
      alpha: 0,
      duration: 200,
      ease: 'Sine.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  onPlayerDash(x: number, y: number): void {
    synth.play('dash');
    this.burst(x, y, 0x36e6ff, 6);
  }

  emitDust(_x: number, _y: number, _quantity: number): void {
    // Removed white foot dust clouds so the human avatar stays crisp and unobstructed.
  }

  private triggerHitstop(durationMs: number): void {
    if (this.hitstopUntil > 0) return;
    this.hitstopUntil = this.time.now + durationMs;
    this.physics.world.pause();
  }

  shakeCamera(duration: number, intensity: number): void {
    if (!profileManager.settings.screenShake) return;
    this.cameras.main.shake(duration, intensity);
  }

  burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
