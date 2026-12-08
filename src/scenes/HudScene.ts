import Phaser from 'phaser';
import { getAiStatus } from '@/ai/oracle';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, ms) / 1000;
  const mins = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, '0');
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${secs}`;
}

/**
 * Parallel HUD scene displaying Coins, Score, Cipher Shards, live Binary Polarity,
 * speedrun timer, AI mode badge, Lives, Mute toggle, and Pause trigger.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private shardsText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private phasePill!: Phaser.GameObjects.Text;
  private aiBadge!: Phaser.GameObjects.Text;
  private devilBadge!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private muteBtn!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string; devilSeed?: number; devilCount?: number }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.62)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(24, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(42, 27, '', { fontFamily: GAME.FONT, fontSize: '17px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.shardsText = this.add
      .text(92, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#00f5d4' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(168, 27, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 12, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.timerText = this.add
      .text(GAME.WIDTH / 2, 34, '00:00.0', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.phasePill = this.add
      .text(GAME.WIDTH - 208, 27, '[0] CYAN', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#0b1220',
        backgroundColor: '#36e6ff',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 96, 27, '', { fontFamily: GAME.FONT, fontSize: '19px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.muteBtn = this.add
      .text(GAME.WIDTH - 62, 27, synth.muted ? 'M:OFF' : 'M:ON', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: synth.muted ? '#94a3b8' : '#7ef2d0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        synth.toggleMute();
        this.refreshMuteLabel();
      });

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    const aiStatus = getAiStatus();
    this.aiBadge = this.add
      .text(14, 62, this.levelId === 'ai-vault' ? aiStatus.label : '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: aiStatus.mode === 'online' ? '#7ef2d0' : '#ffd166',
        backgroundColor: '#0b1220cc',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud)
      .setVisible(this.levelId === 'ai-vault');

    const initialDevilText =
      data.devilSeed && data.devilCount !== undefined
        ? `😈 DEVIL #${data.devilSeed} · ${data.devilCount} RANDOM TRAPS`
        : '😈 DEVIL TRAPS: RANDOM';
    this.devilBadge = this.add
      .text(GAME.WIDTH - 14, 62, initialDevilText, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ff8fd0',
        backgroundColor: '#1b0b22cc',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud);

    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 14, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#e8f4ff',
        backgroundColor: '#081120e6',
        padding: { x: 14, y: 6 },
        align: 'center',
        wordWrap: { width: 780 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('shards:changed', () => this.refreshStats()),
      bus.on('phase:changed', ({ bit }) => this.refreshPhase(bit)),
      bus.on('ai:status', ({ mode, label }) => {
        if (this.levelId !== 'ai-vault') return;
        this.aiBadge
          .setText(label)
          .setColor(mode === 'online' ? '#7ef2d0' : '#ffd166')
          .setVisible(true);
      }),
      bus.on('devil:run', ({ seed, count }) => {
        this.devilBadge.setText(`😈 DEVIL #${seed} · ${count} RANDOM TRAPS`);
      }),
      bus.on('toast', ({ text }) => {
        if (text) this.showToast(text);
      }),
    );

    this.input.keyboard?.on('keydown-M', () => this.refreshMuteLabel());

    if (level?.hint) {
      this.time.delayedCall(350, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.toastTimer?.remove(false);
      this.toastTimer = undefined;
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    this.timerText.setText(formatTimer(gameState.elapsedMs));
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.shardsText.setText(`♦ ${gameState.levelShards}/${gameState.totalLevelShards}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private refreshPhase(bit: 0 | 1): void {
    if (bit === 0) {
      this.phasePill.setText('[0] CYAN').setBackgroundColor('#36e6ff').setColor('#0b1220');
    } else {
      this.phasePill.setText('[1] MAGENTA').setBackgroundColor('#ff5ca8').setColor('#ffffff');
    }
  }

  private refreshMuteLabel(): void {
    this.muteBtn
      .setText(synth.muted ? 'M:OFF' : 'M:ON')
      .setColor(synth.muted ? '#94a3b8' : '#7ef2d0');
  }

  private showToast(text: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = undefined;
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 240,
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(5200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 480 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
