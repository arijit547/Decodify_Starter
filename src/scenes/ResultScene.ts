import Phaser from 'phaser';
import { generateVaultLevel } from '@/ai/oracle';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import type { RunResult } from '@/types';

function formatRunTime(ms?: number): string {
  if (!ms || ms <= 0) return '--:--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, '0');
  const secs = (totalSec % 60).toFixed(2).padStart(5, '0');
  return `${mins}:${secs}`;
}

/** End-of-level / game-over screen with Decryption Rank, Shards, and Split Time. */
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

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x0b1f22 : 0x24101a, 0.94)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(GAME.WIDTH / 2, 82, complete ? 'SECTOR DECRYPTED' : 'SIGNAL LOST', {
        fontFamily: GAME.FONT,
        fontSize: '48px',
        fontStyle: 'bold',
        color: complete ? '#7ef2d0' : '#ffb4b4',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const rankStr = complete && data.rank ? `   ·   RANK ${data.rank}` : '';
    this.add
      .text(GAME.WIDTH / 2, 134, `${level?.name ?? data.levelId}${rankStr}`, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: data.rank === 'S' ? '#ffd166' : '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const lines = complete
      ? [
          `Cipher Shards     ♦ ${data.shards ?? 0} / ${data.totalShards ?? 0}`,
          `Clear Time        ${formatRunTime(data.timeMs)}`,
          `Coins / Score     ${data.coins} coins  ·  ${data.score} pts`,
          `Lives remaining   ${data.lives}`,
        ]
      : [
          `Cipher Shards     ♦ ${data.shards ?? 0} / ${data.totalShards ?? 0}`,
          `Coins / Score     ${data.coins} coins  ·  ${data.score} pts`,
        ];

    this.add
      .text(GAME.WIDTH / 2, 178, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#dbe7ff',
        align: 'center',
        lineSpacing: 7,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      this.add
        .text(
          GAME.WIDTH / 2,
          292,
          `Sector Best: ♦ ${best.shards ?? 0}/3  ·  ${best.score} pts  ·  ${formatRunTime(best.bestTimeMs)}`,
          {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (isAiVault) {
      new Button(this, GAME.WIDTH / 2, 368, '⚡ Forge Another AI Vault [G]', {
        primary: true,
        onClick: () => void this.forgeNextVault(),
      });
      new Button(this, GAME.WIDTH / 2, 428, 'Back to sector select', {
        onClick: () => this.toSelect(),
      });
    } else if (complete && next) {
      new Button(this, GAME.WIDTH / 2, 368, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2, 428, 'Retry this sector', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 368, complete ? 'Back to sector select' : 'Try again', {
        primary: !complete,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, GAME.WIDTH / 2, 428, 'Sector select', { onClick: () => this.toSelect() });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 24,
        complete && next
          ? 'ENTER  next      R  retry      ESC  sector select'
          : isAiVault
            ? 'G  forge new vault      R  retry      ENTER / ESC  sector select'
            : 'ENTER / ESC  sector select      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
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
