import Phaser from 'phaser';
import { generateVaultLevel } from '@/ai/oracle';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { profileManager } from '@/systems/ProfileManager';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { openLeaderboardModal } from '@/ui/LeaderboardModal';
import { isModalOpen } from '@/ui/OverlayShell';
import type { DecryptionRank, RunResult } from '@/types';

const RANK_THEME: Record<DecryptionRank, { hex: number; css: string; label: string }> = {
  S: { hex: 0xffd166, css: '#ffd166', label: 'PERFECT DECRYPTION' },
  A: { hex: 0x36e6ff, css: '#36e6ff', label: 'CLEAN SIGNAL' },
  B: { hex: 0xff5ca8, css: '#ff5ca8', label: 'SECTOR CLEARED' },
};

function formatRunTime(ms?: number): string {
  if (!ms || ms <= 0) return '--:--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, '0');
  const secs = (totalSec % 60).toFixed(2).padStart(5, '0');
  return `${mins}:${secs}`;
}

/**
 * Custom Cyber Decryption / Phase Complete Report Screen (`ResultScene`).
 */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;
  private forging = false;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    this.forging = false;
    synth.stopMusic();

    const complete = data.outcome === 'complete';
    const isAiVault = data.levelId === 'ai-vault';
    const level = getLevel(data.levelId);
    const next = isAiVault ? undefined : nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);
    const rankInfo = complete && data.rank ? RANK_THEME[data.rank] : null;
    const accentHex = complete ? (rankInfo?.hex ?? 0x7ef2d0) : 0xf43f5e;
    const accentCss = complete ? (rankInfo?.css ?? '#7ef2d0') : '#fb7185';

    createBackground(this, resolveTheme(complete ? 'cyber' : 'core'), GAME.WIDTH);

    // Subtle dark veil over parallax backdrop (strictly below DEPTH.overlay)
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x060c18, 0.72)
      .setOrigin(0)
      .setDepth(DEPTH.overlay - 3);

    // --- Header Banner ---
    this.add
      .text(
        GAME.WIDTH / 2,
        46,
        complete ? 'PHASE COMPLETE // DECRYPTED' : 'GAME OVER // TUNG TUNG TUNG SAHUR!',
        {
          fontFamily: GAME.FONT,
          fontSize: '34px',
          fontStyle: 'bold',
          color: complete ? accentCss : '#fde047',
          stroke: '#060c18',
          strokeThickness: 8,
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const sectorSubtitle = `${level?.id.toUpperCase() ?? data.levelId} · ${level?.name ?? 'Unknown Sector'}${
      rankInfo ? `   —   ${rankInfo.label}` : '   —   OUT OF INTEGRITY'
    }`;
    this.add
      .text(GAME.WIDTH / 2, 84, sectorSubtitle, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#e2eeff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    if (complete) {
      // --- Center Cyber Decryption Report Card (Victory Screen) ---
      const cardX = GAME.WIDTH / 2;
      const cardY = 246;
      const cardW = 656;
      const cardH = 248;

      const panel = this.add
        .rectangle(cardX, cardY, cardW, cardH, 0x0b1526, 0.96)
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay - 2);
      panel.setStrokeStyle(2.5, accentHex, 0.9);

      this.add
        .rectangle(cardX, cardY - cardH / 2 + 4, cardW - 6, 5, accentHex, 0.98)
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay - 1);

      const leftX = cardX - cardW / 2 + 34;
      const topY = cardY - cardH / 2 + 28;

      if (data.newBest) {
        this.add
          .text(leftX, topY, '★ NEW SECTOR RECORD', {
            fontFamily: GAME.MONO,
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#06101f',
            backgroundColor: '#ffd166',
            padding: { x: 8, y: 3 },
          })
          .setOrigin(0, 0)
          .setDepth(DEPTH.overlay);
      }

      const totalShards = data.totalShards ?? 3;
      const gotShards = data.shards ?? 0;
      const shardIcons = '◆ '.repeat(gotShards) + '◇ '.repeat(Math.max(0, totalShards - gotShards));

      this.add
        .text(leftX, topY + 30, 'CIPHER SHARDS', {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#8cb3dc',
        })
        .setOrigin(0, 0)
        .setDepth(DEPTH.overlay);

      this.add
        .text(leftX, topY + 46, `${shardIcons.trim()}  (${gotShards}/${totalShards})`, {
          fontFamily: GAME.MONO,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#22f5d4',
        })
        .setOrigin(0, 0)
        .setDepth(DEPTH.overlay);

      const scoreValueText = this.add
        .text(leftX, topY + 86, 'SCORE        0 pts', {
          fontFamily: GAME.MONO,
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0, 0)
        .setDepth(DEPTH.overlay);

      const counter = { value: 0 };
      this.tweens.add({
        targets: counter,
        value: data.score,
        duration: 550,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          scoreValueText.setText(`SCORE        ${Math.round(counter.value)} pts`);
        },
      });

      const rows = [
        `RUNNER       ${profileManager.name}`,
        `CLEAR TIME   ${formatRunTime(data.timeMs)}   ·   DEATHS ${data.deaths ?? 0}`,
        `COINS        ${data.coins}   ·   INTEGRITY ${'♥'.repeat(data.lives)}${'♡'.repeat(Math.max(0, 3 - data.lives))}`,
      ];

      this.add
        .text(leftX, topY + 114, rows.join('\n'), {
          fontFamily: GAME.MONO,
          fontSize: '15px',
          color: '#d8e9ff',
          lineSpacing: 8,
        })
        .setOrigin(0, 0)
        .setDepth(DEPTH.overlay);

      if (best) {
        this.add
          .text(
            leftX,
            cardY + cardH / 2 - 26,
            `BEST  ${best.rank ? `RANK ${best.rank} · ` : ''}${best.score} pts · ${formatRunTime(best.bestTimeMs)}`,
            {
              fontFamily: GAME.MONO,
              fontSize: '12px',
              color: '#9fc2e6',
            },
          )
          .setOrigin(0, 0.5)
          .setDepth(DEPTH.overlay);
      }

      // Animated Rank Medallion
      const badgeX = cardX + cardW / 2 - 130;
      const badgeY = cardY - 4;

      const ringOuter = this.add
        .circle(badgeX, badgeY, 68, accentHex, 0.14)
        .setStrokeStyle(3, accentHex, 0.95)
        .setDepth(DEPTH.overlay);

      const ringInner = this.add
        .circle(badgeX, badgeY, 54, 0x091120, 0.96)
        .setStrokeStyle(1.5, accentHex, 0.5)
        .setDepth(DEPTH.overlay);

      const emblemText = this.add
        .text(badgeX, badgeY - 4, data.rank ?? '✓', {
          fontFamily: GAME.FONT,
          fontSize: '64px',
          fontStyle: 'bold',
          color: accentCss,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay + 1);

      const emblemSub = this.add
        .text(badgeX, badgeY + 86, 'DECRYPTION RANK', {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#b4cbe5',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      const medallion = this.add
        .container(0, 0, [ringOuter, ringInner, emblemText, emblemSub])
        .setDepth(DEPTH.overlay);
      medallion.setAlpha(0);
      emblemText.setScale(0.3);

      this.tweens.add({ targets: medallion, alpha: 1, duration: 240 });
      this.tweens.add({
        targets: emblemText,
        scale: 1,
        duration: 420,
        ease: 'Back.easeOut',
      });

      const burst = this.add.particles(badgeX, badgeY, TEX.particle, {
        speed: { min: 50, max: 180 },
        angle: { min: 0, max: 360 },
        lifespan: 650,
        scale: { start: 0.9, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: accentHex,
        emitting: false,
      });
      burst.setDepth(DEPTH.overlay + 2);
      burst.explode(data.rank === 'S' ? 24 : 14);
      this.time.delayedCall(900, () => burst.destroy());
    } else {
      // --- Dedicated Full-Screen Lose Cutscene: Tung Tung Tung Sahur Whacking Animation! ---
      this.buildFullLoseCutscene(data);
    }

    // --- Bottom High-Contrast Action Buttons ---
    const btnY = 434;
    if (isAiVault) {
      new Button(this, GAME.WIDTH / 2 - 224, btnY, '◆  FORGE NEW VAULT', {
        width: 248,
        height: 50,
        variant: 'accent',
        hotkey: 'G',
        fontSize: '15px',
        onClick: () => void this.forgeNextVault(),
      });
      new Button(this, GAME.WIDTH / 2 + 22, btnY, '★  LEADERBOARD', {
        width: 204,
        height: 50,
        variant: 'secondary',
        hotkey: 'L',
        fontSize: '15px',
        onClick: () => openLeaderboardModal(this.game),
      });
      new Button(this, GAME.WIDTH / 2 + 244, btnY, '◈  DASHBOARD', {
        width: 196,
        height: 50,
        variant: 'primary',
        hotkey: 'ESC',
        fontSize: '15px',
        onClick: () => this.toSelect(),
      });
    } else if (complete && next) {
      new Button(this, GAME.WIDTH / 2 - 252, btnY, `▶  NEXT: ${next.name}`, {
        width: 256,
        height: 50,
        variant: 'primary',
        hotkey: 'ENTER',
        fontSize: '15px',
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2 - 26, btnY, '↻  RETRY', {
        width: 158,
        height: 50,
        variant: 'secondary',
        hotkey: 'R',
        fontSize: '15px',
        onClick: () => this.retry(),
      });
      new Button(this, GAME.WIDTH / 2 + 150, btnY, '★  RANKS', {
        width: 158,
        height: 50,
        variant: 'accent',
        hotkey: 'L',
        fontSize: '15px',
        onClick: () => openLeaderboardModal(this.game),
      });
      new Button(this, GAME.WIDTH / 2 + 324, btnY, '◈  HOME', {
        width: 156,
        height: 50,
        variant: 'secondary',
        hotkey: 'ESC',
        fontSize: '15px',
        onClick: () => this.toSelect(),
      });
    } else {
      new Button(
        this,
        GAME.WIDTH / 2 - 224,
        btnY,
        complete ? '◈  DASHBOARD' : '↻  TRY AGAIN',
        {
          width: 218,
          height: 50,
          variant: 'primary',
          hotkey: complete ? 'ENTER' : 'R',
          fontSize: '15px',
          onClick: () => (complete ? this.toSelect() : this.retry()),
        },
      );
      new Button(this, GAME.WIDTH / 2, btnY, '★  LEADERBOARD', {
        width: 204,
        height: 50,
        variant: 'accent',
        hotkey: 'L',
        fontSize: '15px',
        onClick: () => openLeaderboardModal(this.game),
      });
      new Button(
        this,
        GAME.WIDTH / 2 + 224,
        btnY,
        complete ? '↻  RETRY' : '◈  DASHBOARD',
        {
          width: 218,
          height: 50,
          variant: 'secondary',
          hotkey: complete ? 'R' : 'ESC',
          fontSize: '15px',
          onClick: () => (complete ? this.retry() : this.toSelect()),
        },
      );
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        complete && next
          ? 'ENTER  next sector    R  retry    L  leaderboard    ESC  dashboard'
          : isAiVault
            ? 'G  forge new vault    R  retry    L  leaderboard    ENTER / ESC  dashboard'
            : 'ENTER / ESC  dashboard    R  retry    L  leaderboard',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#b4cbe5' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (isModalOpen()) return;
      if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (!isModalOpen()) this.toSelect();
    });
    this.input.keyboard?.on('keydown-R', () => {
      if (!isModalOpen()) this.retry();
    });
    this.input.keyboard?.on('keydown-L', () => {
      if (!isModalOpen()) openLeaderboardModal(this.game);
    });
    if (isAiVault) {
      this.input.keyboard?.on('keydown-G', () => {
        if (!isModalOpen()) void this.forgeNextVault();
      });
    }
  }

  /**
   * Dedicated full-screen Game Over cutscene screen:
   * Tall skinny-legged Tung Tung Tung Sahur sprints onto the wide spotlight stage
   * and repeatedly whacks ("bari martese!") the dizzy hero with his wooden bat!
   */
  private buildFullLoseCutscene(data: RunResult): void {
    const cx = GAME.WIDTH / 2;
    const stageY = 232;
    const stageW = 760;
    const stageH = 244;
    const floorY = stageY + 84;

    // Wide cinematic arena backdrop
    const stageBg = this.add
      .rectangle(cx, stageY, stageW, stageH, 0x13091a, 0.96)
      .setOrigin(0.5)
      .setStrokeStyle(2.5, 0xf43f5e, 0.95)
      .setDepth(DEPTH.overlay - 2);
    void stageBg;

    // Overhead spotlight cone illuminating the bonk zone
    const spot = this.add.graphics().setDepth(DEPTH.overlay - 1);
    spot.fillStyle(0xfde047, 0.08);
    spot.fillTriangle(cx - 40, stageY - stageH / 2 + 4, cx - 220, floorY, cx + 180, floorY);

    // Stage floor + glowing crimson edge
    this.add
      .rectangle(cx, floorY + 18, stageW - 6, 34, 0x261133, 1)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay - 1);
    this.add
      .rectangle(cx, floorY + 1, stageW - 6, 3, 0xfb7185, 0.95)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Compact run summary bar cleanly below the cutscene stage
    const statsBar = this.add
      .rectangle(cx, 376, stageW, 34, 0x0b1526, 0.95)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x38bdf8, 0.6)
      .setDepth(DEPTH.overlay);
    void statsBar;

    this.add
      .text(
        cx,
        376,
        `RUNNER: ${profileManager.name}    ·    SCORE: ${data.score} PTS    ·    COINS: ${data.coins}    ·    SHARDS: ${data.shards ?? 0}/${data.totalShards ?? 3}    ·    DEATHS: ${data.deaths ?? 0}`,
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#e2eeff',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 1);

    const heroHomeX = cx - 95;
    const heroY = floorY - 40;
    const hero = this.add
      .sprite(heroHomeX, heroY, TEX.hero, 7)
      .setScale(1.9)
      .setDepth(DEPTH.overlay + 1);

    const tungStartX = cx + 295;
    const tungHitX = heroHomeX + 94;
    const tungY = floorY - 76;
    const tung = this.add
      .sprite(tungStartX, tungY, TEX.tungtung, 0)
      .setScale(1.48)
      .setDepth(DEPTH.overlay + 2);

    const shout = this.add
      .text(cx, stageY - 82, '', {
        fontFamily: GAME.FONT,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#881337',
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 4);

    const explodeStars = (x: number, y: number, count: number) => {
      const burst = this.add.particles(x, y, TEX.particle, {
        speed: { min: 70, max: 210 },
        angle: { min: 170, max: 360 },
        lifespan: 520,
        scale: { start: 1.0, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: 0xfde047,
        emitting: false,
      });
      burst.setDepth(DEPTH.overlay + 4);
      burst.explode(count);
      this.time.delayedCall(650, () => burst.destroy());
    };

    const deliverWhack = (
      label: string,
      withAudio: boolean,
      knockAway: boolean,
      onDone?: () => void,
    ) => {
      if (!this.sys.isActive()) return;
      // Frame 2: Wind up wooden bat HIGH overhead!
      tung.setFrame(2);
      this.time.delayedCall(180, () => {
        if (!this.sys.isActive()) return;
        // Frame 3: SMASH DOWN ("BARI MARA!")
        tung.setFrame(3);
        if (withAudio) synth.play('bonk');
        this.cameras.main.shake(110, 0.005);
        explodeStars(hero.x + 12, heroY - 12, knockAway ? 22 : 12);

        shout.setText(label).setPosition(hero.x + 18, stageY - 74).setScale(0.35).setAlpha(1);
        this.tweens.add({
          targets: shout,
          scale: knockAway ? 1.35 : 1.15,
          duration: 160,
          ease: 'Back.easeOut',
        });

        if (knockAway) {
          // Final heavy whack sends the dizzy hero tumbling left across the stage!
          this.tweens.add({
            targets: hero,
            x: cx - 265,
            y: heroY - 36,
            angle: -180,
            scaleX: 2.1,
            scaleY: 1.4,
            duration: 300,
            ease: 'Cubic.easeOut',
            onComplete: () => {
              this.tweens.add({
                targets: hero,
                y: floorY - 22,
                angle: -90,
                scaleX: 1.9,
                scaleY: 1.9,
                duration: 240,
                ease: 'Bounce.easeOut',
                onComplete: () => onDone?.(),
              });
            },
          });
        } else {
          // Squash & wobble bounce on each bat hit!
          this.tweens.add({
            targets: hero,
            scaleX: 2.35,
            scaleY: 1.3,
            x: hero.x - 12,
            duration: 90,
            yoyo: true,
            ease: 'Quad.easeOut',
            onComplete: () => onDone?.(),
          });
        }
      });
    };

    const runCutsceneLoop = (withAudio: boolean) => {
      if (!this.sys.isActive()) return;
      this.tweens.killTweensOf([hero, tung, shout]);

      hero.setPosition(heroHomeX, heroY).setAngle(0).setScale(1.9).setFrame(7);
      tung.setPosition(tungStartX, tungY).setFrame(0);
      shout.setText('TUNG! TUNG! TUNG!').setPosition(cx + 80, stageY - 82).setScale(0.95).setAlpha(1);

      if (withAudio) synth.play('tungtung');

      // Fast long-legged sprint frames (0 <-> 1)
      let stride = 0;
      const runEvt = this.time.addEvent({
        delay: 85,
        repeat: 6,
        callback: () => {
          if (!tung.active) return;
          stride = 1 - stride;
          tung.setFrame(stride);
        },
      });

      this.tweens.add({
        targets: tung,
        x: tungHitX,
        duration: 560,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          runEvt.remove(false);
          if (!this.sys.isActive()) return;
          // 3-hit comedy whacking sequence ("Tung Tung ore bari martese!")
          deliverWhack('BONK!', withAudio, false, () => {
            this.time.delayedCall(220, () => {
              deliverWhack('THWACK!', withAudio, false, () => {
                this.time.delayedCall(220, () => {
                  deliverWhack('MEGA BONK!!', withAudio, true);
                });
              });
            });
          });
        },
      });
    };

    runCutsceneLoop(true);
    this.time.addEvent({
      delay: 3900,
      loop: true,
      callback: () => runCutsceneLoop(false),
    });
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private async forgeNextVault(): Promise<void> {
    if (this.forging) return;
    this.forging = true;
    const res = await generateVaultLevel();
    if (!this.sys.isActive()) return;
    this.forging = false;
    gameState.startRun(res.level.id);
    this.scene.start(SCENES.GAME, { levelId: res.level.id });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}
