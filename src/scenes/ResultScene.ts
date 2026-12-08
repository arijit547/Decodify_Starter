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
    if (complete) {
      this.add
        .text(GAME.WIDTH / 2, 46, 'PHASE COMPLETE // DECRYPTED', {
          fontFamily: GAME.FONT,
          fontSize: '34px',
          fontStyle: 'bold',
          color: accentCss,
          stroke: '#060c18',
          strokeThickness: 8,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      const sectorSubtitle = `${level?.id.toUpperCase() ?? data.levelId} · ${level?.name ?? 'Unknown Sector'}${
        rankInfo ? `   —   ${rankInfo.label}` : ''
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
    }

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
    const btnY = complete ? 434 : 466;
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
   * Unframed FULL-SCREEN instant surprise Game Over jumpscare!
   * The real Tung Tung Tung Sahur bursts right across the entire 960×540 canvas
   * the millisecond you lose and repeatedly whacks your hero!
   */
  private buildFullLoseCutscene(data: RunResult): void {
    const cx = GAME.WIDTH / 2;
    const floorY = 392;

    // Full-screen comic anime radial speed-lines (NO inner box/frame!)
    const bgLines = this.add.graphics().setDepth(DEPTH.overlay - 2);
    bgLines.fillStyle(0x160718, 0.86);
    bgLines.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    // Dramatic starburst speed rays radiating from center of full screen
    const rayCount = 24;
    for (let i = 0; i < rayCount; i++) {
      const a0 = (i / rayCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rayCount) * 0.7;
      bgLines.fillStyle(i % 2 === 0 ? 0xf43f5e : 0xfde047, i % 2 === 0 ? 0.1 : 0.06);
      bgLines.fillTriangle(
        cx,
        245,
        cx + Math.cos(a0) * 680,
        245 + Math.sin(a0) * 680,
        cx + Math.cos(a1) * 680,
        245 + Math.sin(a1) * 680,
      );
    }

    // Full-width glowing arena floor spanning the entire 960px screen
    this.add
      .rectangle(cx, floorY + 74, GAME.WIDTH, 148, 0x0b0714, 0.92)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay - 1);
    this.add
      .rectangle(cx, floorY, GAME.WIDTH, 4, 0xf43f5e, 0.95)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Floating top title (zero borders/boxes)
    const banner = this.add
      .text(cx, 44, 'TUNG TUNG TUNG SAHUR!!', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#7f1d1d',
        strokeThickness: 9,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 3)
      .setScale(1.45);
    this.tweens.add({
      targets: banner,
      scale: 1,
      duration: 210,
      ease: 'Back.easeOut',
    });

    // Floating compact telemetry bar cleanly near the floor
    this.add
      .text(
        cx,
        416,
        `${profileManager.name}   ·   SCORE ${data.score}   ·   COINS ${data.coins}   ·   SHARDS ${data.shards ?? 0}/${data.totalShards ?? 3}   ·   DEATHS ${data.deaths ?? 0}`,
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#f8fafc',
          backgroundColor: '#091224cc',
          padding: { x: 14, y: 5 },
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 2);

    // Giant dizzy hero standing open on the full-screen floor
    const heroHomeX = cx - 105;
    const heroY = floorY - 56;
    const hero = this.add
      .sprite(heroHomeX, heroY, TEX.hero, 7)
      .setScale(2.5)
      .setDepth(DEPTH.overlay + 1);

    // Use the user's real transparent Tung Tung PNG (fallback to procedural if missing)
    const useRealPng = this.textures.exists(TEX.tungtungImg);
    const tungKey = useRealPng ? TEX.tungtungImg : TEX.tungtung;
    const tungStartX = GAME.WIDTH + 140;
    const tungHitX = heroHomeX + 148;
    const tungY = floorY - 126;

    const tung = this.add
      .sprite(tungStartX, tungY, tungKey, useRealPng ? undefined : 0)
      .setDepth(DEPTH.overlay + 2);

    if (useRealPng) {
      // Scale user's transparent Tung Tung PNG to a massive, unmistakable 270px tall!
      const h = tung.height || 400;
      tung.setScale(270 / h);
    } else {
      tung.setScale(2.1);
    }
    const baseTungScale = tung.scaleX;

    const shout = this.add
      .text(cx, 118, '', {
        fontFamily: GAME.FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#881337',
        strokeThickness: 9,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 5);

    const explodeStars = (x: number, y: number, count: number) => {
      const burst = this.add.particles(x, y, TEX.particle, {
        speed: { min: 90, max: 300 },
        angle: { min: 150, max: 360 },
        lifespan: 540,
        scale: { start: 1.25, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xfde047, 0xff5ca8, 0xffffff],
        emitting: false,
      });
      burst.setDepth(DEPTH.overlay + 5);
      burst.explode(count);
      this.time.delayedCall(680, () => burst.destroy());
    };

    const deliverWhack = (
      label: string,
      withAudio: boolean,
      knockAway: boolean,
      onDone?: () => void,
    ) => {
      if (!this.sys.isActive()) return;

      // Fast dramatic lean-back windup (95ms) -> EXPLOSIVE BAT LUNGE!
      if (!useRealPng) tung.setFrame(2);
      this.tweens.add({
        targets: tung,
        angle: 16,
        x: tungHitX + 26,
        scaleX: baseTungScale * 1.06,
        scaleY: baseTungScale * 0.96,
        duration: 95,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!this.sys.isActive()) return;
          if (!useRealPng) tung.setFrame(3);
          this.tweens.add({
            targets: tung,
            angle: -20,
            x: tungHitX - 30,
            scaleX: baseTungScale * 1.14,
            scaleY: baseTungScale * 0.92,
            duration: 85,
            ease: 'Back.easeOut',
          });

          if (withAudio) synth.play('bonk');
          this.cameras.main.shake(150, knockAway ? 0.014 : 0.008);
          if (knockAway) this.cameras.main.flash(140, 255, 224, 120);
          explodeStars(hero.x + 18, heroY - 20, knockAway ? 32 : 16);

          shout.setText(label).setPosition(hero.x + 28, 122).setScale(0.3).setAlpha(1);
          this.tweens.add({
            targets: shout,
            scale: knockAway ? 1.38 : 1.15,
            duration: 130,
            ease: 'Back.easeOut',
          });

          if (knockAway) {
            this.tweens.add({
              targets: hero,
              x: 90,
              y: heroY - 65,
              angle: -280,
              scaleX: 2.8,
              scaleY: 1.7,
              duration: 280,
              ease: 'Cubic.easeOut',
              onComplete: () => {
                this.tweens.add({
                  targets: hero,
                  y: floorY - 30,
                  angle: -90,
                  scaleX: 2.5,
                  scaleY: 2.5,
                  duration: 230,
                  ease: 'Bounce.easeOut',
                  onComplete: () => onDone?.(),
                });
              },
            });
          } else {
            this.tweens.add({
              targets: hero,
              scaleX: 3.1,
              scaleY: 1.6,
              x: hero.x - 18,
              duration: 80,
              yoyo: true,
              ease: 'Quad.easeOut',
              onComplete: () => {
                this.time.delayedCall(90, () => onDone?.());
              },
            });
          }
        },
      });
    };

    const runSurpriseSequence = (withAudio: boolean) => {
      if (!this.sys.isActive()) return;
      this.tweens.killTweensOf([hero, tung, shout]);

      hero.setPosition(heroHomeX, heroY).setAngle(0).setScale(2.5).setFrame(7);
      tung
        .setPosition(tungStartX, tungY)
        .setAngle(-8)
        .setScale(baseTungScale * 1.15);
      shout.setText('').setAlpha(0);

      if (withAudio) {
        synth.play('tungtung');
        this.cameras.main.flash(110, 255, 80, 120);
      }

      // LIGHTNING-FAST SURPRISE JUMPSCARE ENTRY (`155ms`!)
      this.tweens.add({
        targets: tung,
        x: tungHitX,
        y: tungY,
        scaleX: baseTungScale,
        scaleY: baseTungScale,
        duration: 155,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          if (!this.sys.isActive()) return;
          deliverWhack('BONK!!', withAudio, false, () => {
            deliverWhack('THWACK!!', withAudio, false, () => {
              deliverWhack('MEGA BONK!!', withAudio, true);
            });
          });
        },
      });
    };

    // Fires IMMEDIATELY at 0ms on scene enter!
    runSurpriseSequence(true);
    this.time.addEvent({
      delay: 3200,
      loop: true,
      callback: () => runSurpriseSequence(false),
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
