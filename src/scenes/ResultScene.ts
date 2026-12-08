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
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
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
    const accentHex = complete ? (rankInfo?.hex ?? 0x7ef2d0) : 0xff5c7a;
    const accentCss = complete ? (rankInfo?.css ?? '#7ef2d0') : '#ff8a9e';

    createBackground(this, resolveTheme(complete ? 'cyber' : 'core'), GAME.WIDTH);

    // Subtle dark veil over parallax backdrop
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x070d19, 0.72)
      .setOrigin(0)
      .setDepth(DEPTH.overlay - 3);

    // --- Header Banner ---
    this.add
      .text(GAME.WIDTH / 2, 54, complete ? 'PHASE COMPLETE // DECRYPTED' : 'SIGNAL LOST // REBOOT', {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: accentCss,
        stroke: '#070d19',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const sectorSubtitle = `${level?.id.toUpperCase() ?? data.levelId} · ${level?.name ?? 'Unknown Sector'}${
      rankInfo ? `   —   ${rankInfo.label}` : ''
    }`;
    this.add
      .text(GAME.WIDTH / 2, 96, sectorSubtitle, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#d8e8ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // --- Center Cyber Report Card ---
    const cardX = GAME.WIDTH / 2;
    const cardY = 248;
    const cardW = 640;
    const cardH = 248;

    const panel = this.add
      .rectangle(cardX, cardY, cardW, cardH, 0x0c1628, 0.94)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay - 2);
    panel.setStrokeStyle(2.5, accentHex, 0.85);

    // Top accent bar inside panel
    this.add
      .rectangle(cardX, cardY - cardH / 2 + 4, cardW - 6, 5, accentHex, 0.95)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay - 1);

    const leftX = cardX - cardW / 2 + 34;
    const topY = cardY - cardH / 2 + 28;

    if (complete && data.newBest) {
      this.add
        .text(leftX, topY, '★ NEW SECTOR RECORD', {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#0b1220',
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
        color: '#7f9bc0',
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    this.add
      .text(leftX, topY + 46, `${shardIcons.trim()}  (${gotShards}/${totalShards})`, {
        fontFamily: GAME.MONO,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#00f5d4',
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    const scoreValueText = this.add
      .text(leftX, topY + 86, 'SCORE        0 pts', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    // Smooth count-up tween for score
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

    const rows = complete
      ? [
          `CLEAR TIME   ${formatRunTime(data.timeMs)}`,
          `COINS        ${data.coins}`,
          `INTEGRITY    ${'♥'.repeat(data.lives)}${'♡'.repeat(Math.max(0, 3 - data.lives))}`,
        ]
      : [`COINS        ${data.coins}`, `INTEGRITY    ♡♡♡`];

    this.add
      .text(leftX, topY + 114, rows.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#c9dcf5',
        lineSpacing: 8,
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      this.add
        .text(
          leftX,
          cardY + cardH / 2 - 26,
          `BEST  ${best.rank ? `RANK ${best.rank} · ` : ''}${best.score} pts · ${formatRunTime(best.bestTimeMs)}`,
          {
            fontFamily: GAME.MONO,
            fontSize: '12px',
            color: '#8ba3c7',
          },
        )
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.overlay);
    }

    // --- Right Column: Animated Rank Medallion ---
    const badgeX = cardX + cardW / 2 - 120;
    const badgeY = cardY - 4;

    const ringOuter = this.add
      .circle(badgeX, badgeY, 68, accentHex, 0.12)
      .setStrokeStyle(3, accentHex, 0.9)
      .setDepth(DEPTH.overlay);

    const ringInner = this.add
      .circle(badgeX, badgeY, 54, 0x091120, 0.95)
      .setStrokeStyle(1.5, accentHex, 0.45)
      .setDepth(DEPTH.overlay);

    const emblemText = this.add
      .text(badgeX, badgeY - 4, complete ? (data.rank ?? '✓') : '✕', {
        fontFamily: GAME.FONT,
        fontSize: '64px',
        fontStyle: 'bold',
        color: accentCss,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 1);

    const emblemSub = this.add
      .text(badgeX, badgeY + 86, complete ? 'DECRYPTION RANK' : 'RETRY SECTOR', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const medallion = this.add
      .container(0, 0, [ringOuter, ringInner, emblemText, emblemSub])
      .setDepth(DEPTH.overlay);
    medallion.setAlpha(0);
    emblemText.setScale(0.3);

    this.tweens.add({
      targets: medallion,
      alpha: 1,
      duration: 240,
    });
    this.tweens.add({
      targets: emblemText,
      scale: 1,
      duration: 420,
      ease: 'Back.easeOut',
    });

    if (complete) {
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
    }

    // --- Bottom Action Buttons (Clean Horizontal Row) ---
    const btnY = 432;
    if (isAiVault) {
      new Button(this, GAME.WIDTH / 2 - 145, btnY, '⚡ Forge New Vault [G]', {
        width: 260,
        primary: true,
        onClick: () => void this.forgeNextVault(),
      });
      new Button(this, GAME.WIDTH / 2 + 145, btnY, 'Dashboard [ESC]', {
        width: 230,
        onClick: () => this.toSelect(),
      });
    } else if (complete && next) {
      new Button(this, GAME.WIDTH / 2 - 195, btnY, `Next: ${next.name}`, {
        width: 240,
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2 + 45, btnY, 'Retry [R]', {
        width: 170,
        onClick: () => this.retry(),
      });
      new Button(this, GAME.WIDTH / 2 + 235, btnY, 'Dashboard', {
        width: 170,
        onClick: () => this.toSelect(),
      });
    } else {
      new Button(this, GAME.WIDTH / 2 - 125, btnY, complete ? 'Dashboard' : 'Try Again [R]', {
        width: 220,
        primary: true,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, GAME.WIDTH / 2 + 125, btnY, complete ? 'Retry Sector [R]' : 'Dashboard', {
        width: 220,
        onClick: () => (complete ? this.retry() : this.toSelect()),
      });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        complete && next
          ? 'ENTER  next sector      R  retry      ESC  dashboard'
          : isAiVault
            ? 'G  forge new vault      R  retry      ENTER / ESC  dashboard'
            : 'ENTER / ESC  dashboard      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#9fb4cc' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
    if (isAiVault) {
      this.input.keyboard?.on('keydown-G', () => void this.forgeNextVault());
    }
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
