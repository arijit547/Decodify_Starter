import Phaser from 'phaser';
import { getAiStatus } from '@/ai/oracle';
import { BOSS_PLAYER_MAX_HP, DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { profileManager } from '@/systems/ProfileManager';
import { Button } from '@/ui/Button';
import { UI } from '@/ui/MenuStyle';
import { TouchControls } from '@/ui/TouchControls';
import type { GameScene } from '@/scenes/GameScene';

const BOSS_BAR_WIDTH = 392;
const BOSS_BAR_Y = 102;
const TOAST_Y = 98;

function formatTimer(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / 100);
  const mins = Math.floor(tenths / 600)
    .toString()
    .padStart(2, '0');
  const secs = Math.floor(tenths / 10 % 60).toString().padStart(2, '0');
  return `${mins}:${secs}.${tenths % 10}`;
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
  private audioButton!: Button;
  private previousMute?: boolean;
  private bossBarContainer!: Phaser.GameObjects.Container;
  private bossNameText!: Phaser.GameObjects.Text;
  private bossHpFill!: Phaser.GameObjects.Rectangle;
  private bossHpText!: Phaser.GameObjects.Text;
  private bossPhaseText!: Phaser.GameObjects.Text;
  private playerHpText!: Phaser.GameObjects.Text;
  private playerHpFill!: Phaser.GameObjects.Rectangle;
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
      .rectangle(0, 0, GAME.WIDTH, 58, UI.background, 0.96)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);
    this.add
      .rectangle(0, 58, GAME.WIDTH, 1, 0x537298, 0.64)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    for (const [x, label] of [[16, 'COINS'], [94, 'SHARDS'], [176, 'SCORE']] as const) {
      this.add.text(x, 11, label, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#a5b9d1',
      }).setDepth(DEPTH.hud);
    }

    for (const x of [78, 160, 284]) {
      this.add.rectangle(x, 29, 1, 28, 0x47627f, 0.56).setDepth(DEPTH.hud);
    }

    this.add.image(23, 37, TEX.coin).setDisplaySize(18, 18).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(37, 37, '', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffe9a8',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.shardsText = this.add
      .text(94, 37, '', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#22f5d4',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(176, 37, '', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#e2eeff',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(445, 10, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000099', 3);

    this.timerText = this.add
      .text(445, 34, '00:00.0', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#93c5fd',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.phasePill = this.add
      .text(GAME.WIDTH - 306, 29, 'PHASE 0', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#04121f',
        backgroundColor: UI.accent,
        padding: { x: 11, y: 6 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 184, 29, '', {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        color: '#fb7185',
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.previousMute = undefined;
    this.audioButton = new Button(this, GAME.WIDTH - 132, 29, '', {
      width: 84, height: 32, fontSize: '12px', depth: DEPTH.hud,
      onClick: () => {
        synth.toggleMute();
        this.refreshMuteButton();
      },
    });
    new Button(this, GAME.WIDTH - 47, 29, 'Pause', {
      width: 72, height: 32, fontSize: '12px', depth: DEPTH.hud, variant: 'primary',
      onClick: () => this.pauseGame(),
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

    const barW = BOSS_BAR_WIDTH;
    const barBg = this.add
      .rectangle(0, 0, barW + 20, 72, 0x211525, 0.96)
      .setOrigin(0.5)
      .setStrokeStyle(1, 0xfb7185, 0.88);
    this.bossNameText = this.add
      .text(-barW / 2, -21, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fff0f3',
      })
      .setOrigin(0, 0.5);
    this.bossHpText = this.add
      .text(barW / 2, -21, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fda4af',
      })
      .setOrigin(1, 0.5);
    this.bossPhaseText = this.add.text(-barW / 2, -2, '', {
      fontFamily: GAME.MONO,
      fontSize: '10px',
      color: '#f9bbcb',
    }).setOrigin(0, 0.5);
    const track = this.add.rectangle(-barW / 2 + 58, -2, barW - 58, 8, 0x553147).setOrigin(0, 0.5);
    this.bossHpFill = this.add.rectangle(-barW / 2 + 58, -2, barW - 58, 8, 0xfb527b).setOrigin(0, 0.5);
    const playerLabel = this.add.text(-barW / 2, 19, 'YOU', {
      fontFamily: GAME.MONO,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#a5f3fc',
    }).setOrigin(0, 0.5);
    this.playerHpText = this.add.text(barW / 2, 19, '', {
      fontFamily: GAME.MONO,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#a5f3fc',
    }).setOrigin(1, 0.5);
    const playerTrack = this.add.rectangle(-barW / 2 + 58, 19, barW - 134, 8, 0x20434c).setOrigin(0, 0.5);
    this.playerHpFill = this.add.rectangle(-barW / 2 + 58, 19, barW - 134, 8, 0x58deeb).setOrigin(0, 0.5);
    this.refreshBossPlayerHp(BOSS_PLAYER_MAX_HP);

    this.bossBarContainer = this.add
      .container(GAME.WIDTH / 2, BOSS_BAR_Y, [
        barBg, this.bossNameText, this.bossHpText, this.bossPhaseText, track, this.bossHpFill,
        playerLabel, playerTrack, this.playerHpFill, this.playerHpText,
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 2)
      .setVisible(false);

    this.toast = this.add
      .text(GAME.WIDTH / 2, TOAST_Y, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#f0f7ff',
        backgroundColor: '#0a1423f5',
        padding: { x: 16, y: 8 },
        align: 'center',
        wordWrap: { width: 460 },
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    this.refreshMuteButton();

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
      bus.on('boss:player-hp', ({ hp }) => this.refreshBossPlayerHp(hp)),
      bus.on('boss:state', ({ active, name, hp, maxHp, phase }) => {
        this.toast.setY(active && hp > 0 ? BOSS_BAR_Y + 44 : TOAST_Y);
        if (!active || hp <= 0) {
          this.bossBarContainer.setVisible(false);
          return;
        }
        this.bossBarContainer.setVisible(true);
        const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
        this.bossNameText.setText(name);
        this.bossPhaseText.setText(`PHASE ${phase}`);
        this.bossHpText.setText(`${hp}/${maxHp} HP`);
        this.bossHpFill.setScale(ratio, 1);
        this.bossHpFill.setFillStyle(phase === 2 ? 0xfde047 : 0xff3b6b, 1);
      }),
      bus.on('toast', ({ text }) => {
        if (text) this.showToast(text);
      }),
    );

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
    const timer = formatTimer(gameState.elapsedMs);
    if (timer !== this.timerText.text) this.timerText.setText(timer);
    this.refreshMuteButton();
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.shardsText.setText(`♦ ${gameState.levelShards}/${gameState.totalLevelShards}`);
    this.scoreText.setText(`${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private refreshPhase(bit: 0 | 1): void {
    if (bit === 0) {
      this.phasePill.setText('PHASE 0').setBackgroundColor(UI.accent).setColor('#04121f');
    } else {
      this.phasePill.setText('PHASE 1').setBackgroundColor('#f5a7d3').setColor('#2c0c22');
    }
  }

  private refreshPlayerTag(): void {
    const chaos = profileManager.settings.trapChaos.toUpperCase();
    this.playerTag.setText(
      `ID: ${profileManager.name}  ·  DEATHS: ${gameState.deathsInLevel}  ·  ${chaos}`,
    );
  }

  private refreshMuteButton(): void {
    if (this.previousMute === synth.muted) return;
    this.previousMute = synth.muted;
    this.audioButton.setLabel(synth.muted ? 'Sound Off' : 'Sound On');
    this.audioButton.setVariant(synth.muted ? 'secondary' : 'success');
  }

  private refreshBossPlayerHp(hp: number): void {
    this.playerHpText.setText(`${hp}/${BOSS_PLAYER_MAX_HP} HP`);
    this.playerHpFill.setScale(hp / BOSS_PLAYER_MAX_HP, 1)
      .setFillStyle(hp <= 25 ? 0xfbbf24 : 0x58deeb);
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
    (this.scene.get(SCENES.GAME) as GameScene).pauseGame();
  }
}
