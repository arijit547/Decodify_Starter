import Phaser from 'phaser';
import { getAiStatus } from '@/ai/oracle';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { profileManager } from '@/systems/ProfileManager';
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
 * speedrun timer, AI mode badge, Devil Trap seed badge, Lives, and high-contrast
 * Mute & Pause pill controls.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private shardsText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private phasePill!: Phaser.GameObjects.Text;
  private aiBadge!: Phaser.GameObjects.Text;
  private devilBadge!: Phaser.GameObjects.Text;
  private playerTag!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private muteBg!: Phaser.GameObjects.Rectangle;
  private muteLabel!: Phaser.GameObjects.Text;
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

    // Top OLED HUD bar + luminous hairline border
    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x071020, 0.82)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);
    this.add
      .rectangle(0, 54, GAME.WIDTH, 1.5, 0x38bdf8, 0.45)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(22, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(38, 27, '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffe9a8',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.shardsText = this.add
      .text(84, 27, '', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#22f5d4',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(158, 27, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#e2eeff',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2 - 22, 11, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000099', 3);

    this.timerText = this.add
      .text(GAME.WIDTH / 2 - 22, 33, '00:00.0', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#93c5fd',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.phasePill = this.add
      .text(GAME.WIDTH - 294, 27, '[0] CYAN', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#04121f',
        backgroundColor: '#22d3ee',
        padding: { x: 9, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 178, 27, '', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#fb7185',
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    // High-contrast Mute pill button
    this.muteBg = this.add
      .rectangle(GAME.WIDTH - 130, 27, 74, 30, synth.muted ? 0x475569 : 0x059669, 1)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, synth.muted ? 0x94a3b8 : 0x6ee7b7, 0.95)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });

    this.muteLabel = this.add
      .text(GAME.WIDTH - 130, 27, synth.muted ? 'SFX OFF' : 'SFX ON', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);

    this.muteBg
      .on('pointerover', () => {
        this.muteBg.setFillStyle(synth.muted ? 0x64748b : 0x10b981, 1);
      })
      .on('pointerout', () => {
        this.muteBg.setFillStyle(synth.muted ? 0x475569 : 0x059669, 1);
      })
      .on('pointerdown', () => {
        synth.toggleMute();
        this.refreshMuteButton();
      });

    // High-contrast Pause pill button
    const pauseBg = this.add
      .rectangle(GAME.WIDTH - 48, 27, 76, 30, 0x06b6d4, 1)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0xa5f3fc, 0.95)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });

    this.add
      .text(GAME.WIDTH - 48, 27, 'II PAUSE', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#04121f',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);

    pauseBg
      .on('pointerover', () => {
        pauseBg.setFillStyle(0x22d3ee, 1);
        pauseBg.setStrokeStyle(2, 0xffffff, 1);
      })
      .on('pointerout', () => {
        pauseBg.setFillStyle(0x06b6d4, 1);
        pauseBg.setStrokeStyle(1.5, 0xa5f3fc, 0.95);
      })
      .on('pointerdown', () => {
        synth.play('ui');
        this.pauseGame();
      });

    const aiStatus = getAiStatus();
    this.aiBadge = this.add
      .text(14, 64, this.levelId === 'ai-vault' ? aiStatus.label : '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: aiStatus.mode === 'online' ? '#6ee7b7' : '#ffd166',
        backgroundColor: '#091528e6',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud)
      .setVisible(this.levelId === 'ai-vault');

    const initialDevilText =
      data.devilSeed && data.devilCount !== undefined
        ? `▲ DEVIL #${data.devilSeed} · ${data.devilCount} TRAPS`
        : '▲ DEVIL TRAPS: RANDOM';
    this.devilBadge = this.add
      .text(GAME.WIDTH - 14, 64, initialDevilText, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fda4af',
        backgroundColor: '#3b0a26e6',
        padding: { x: 9, y: 4 },
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud);

    this.playerTag = this.add
      .text(14, this.levelId === 'ai-vault' ? 90 : 64, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#bae6fd',
        backgroundColor: '#071326e6',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud);
    this.refreshPlayerTag();

    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 14, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#f0f7ff',
        backgroundColor: '#071326f0',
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
          .setColor(mode === 'online' ? '#6ee7b7' : '#ffd166')
          .setVisible(true);
      }),
      bus.on('devil:run', ({ seed, count }) => {
        this.devilBadge.setText(`▲ DEVIL #${seed} · ${count} TRAPS`);
      }),
      bus.on('profile:changed', () => {
        this.refreshPlayerTag();
        this.refreshMuteButton();
      }),
      bus.on('deaths:changed', () => this.refreshPlayerTag()),
      bus.on('toast', ({ text }) => {
        if (text) this.showToast(text);
      }),
    );

    this.input.keyboard?.on('keydown-M', () => this.refreshMuteButton());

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
      this.phasePill.setText('[0] CYAN').setBackgroundColor('#22d3ee').setColor('#04121f');
    } else {
      this.phasePill.setText('[1] MAGENTA').setBackgroundColor('#f43f8e').setColor('#ffffff');
    }
  }

  private refreshPlayerTag(): void {
    const chaos = profileManager.settings.trapChaos.toUpperCase();
    this.playerTag.setText(
      `ID: ${profileManager.name}  ·  DEATHS: ${gameState.deathsInLevel}  ·  ${chaos}`,
    );
  }

  private refreshMuteButton(): void {
    this.muteBg
      .setFillStyle(synth.muted ? 0x475569 : 0x059669, 1)
      .setStrokeStyle(1.5, synth.muted ? 0x94a3b8 : 0x6ee7b7, 0.95);
    this.muteLabel.setText(synth.muted ? 'SFX OFF' : 'SFX ON');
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
