import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { synth } from '@/core/synth';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { Button } from '@/ui/Button';
import { isModalOpen } from '@/ui/OverlayShell';
import { openProfileModal } from '@/ui/ProfileModal';

/** High-contrast cyber pause modal running above the frozen GameScene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  private soundBtn!: Button;
  private buttons: Button[] = [];
  private actions: Array<() => void> = [];
  private selected = 0;

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    this.buttons = [];
    this.actions = [];
    this.selected = 0;
    input.clearTransient();

    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;
    const level = getLevel(this.levelId);

    // Backdrop dim veil (strictly below DEPTH.overlay so buttons stay luminous)
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x050914, 0.78)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 3);

    // Centered OLED Cyber Modal Card
    const cardW = 420;
    const cardH = 458;
    const card = this.add
      .rectangle(cx, cy, cardW, cardH, 0x0b1526, 0.97)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay - 2);
    card.setStrokeStyle(2.5, 0x22d3ee, 0.92);

    // Luminous top accent bar
    this.add
      .rectangle(cx, cy - cardH / 2 + 4, cardW - 6, 5, 0x22d3ee, 1)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(cx, cy - 184, 'SYSTEM PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#04121f',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(cx, cy - 148, `${this.levelId.toUpperCase()}  ·  ${level?.name ?? 'Active Sector'}`, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#67e8f9',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const btnW = 340;
    const btnH = 46;

    const resumeBtn = new Button(this, cx, cy - 92, '▶  RESUME', {
      width: btnW,
      height: btnH,
      variant: 'primary',
      hotkey: 'ESC',
      onClick: () => this.resume(),
    });

    const restartBtn = new Button(this, cx, cy - 32, '↻  RESTART SECTOR', {
      width: btnW,
      height: btnH,
      variant: 'secondary',
      hotkey: 'R',
      onClick: () => this.restart(),
    });

    const settingsBtn = new Button(this, cx, cy + 28, '◈  PROFILE & SETTINGS', {
      width: btnW,
      height: btnH,
      variant: 'accent',
      hotkey: 'O',
      onClick: () => this.openSettings(),
    });

    this.soundBtn = new Button(this, cx, cy + 88, this.soundLabel(), {
      width: btnW,
      height: btnH,
      variant: synth.muted ? 'secondary' : 'success',
      hotkey: 'M',
      onClick: () => this.toggleAudio(),
    });

    const quitBtn = new Button(this, cx, cy + 148, '✕  QUIT TO DASHBOARD', {
      width: btnW,
      height: btnH,
      variant: 'danger',
      hotkey: 'Q',
      onClick: () => this.quit(),
    });

    this.buttons = [resumeBtn, restartBtn, settingsBtn, this.soundBtn, quitBtn];
    this.actions = [
      () => this.resume(),
      () => this.restart(),
      () => this.openSettings(),
      () => this.toggleAudio(),
      () => this.quit(),
    ];
    this.updateSelection(0);

    this.add
      .text(cx, cy + 200, '↑/↓  select    ENTER  confirm    O  settings    P  resume', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#94b8db',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => {
      if (!isModalOpen()) this.resume();
    });
    this.input.keyboard?.on('keydown-P', () => {
      if (!isModalOpen()) this.resume();
    });
    this.input.keyboard?.on('keydown-R', () => {
      if (!isModalOpen()) this.restart();
    });
    this.input.keyboard?.on('keydown-O', () => {
      if (!isModalOpen()) this.openSettings();
    });
    this.input.keyboard?.on('keydown-M', () => {
      if (!isModalOpen()) this.toggleAudio();
    });
    this.input.keyboard?.on('keydown-Q', () => {
      if (!isModalOpen()) this.quit();
    });
    this.input.keyboard?.on('keydown-UP', () => {
      if (!isModalOpen()) this.moveSelection(-1);
    });
    this.input.keyboard?.on('keydown-W', () => {
      if (!isModalOpen()) this.moveSelection(-1);
    });
    this.input.keyboard?.on('keydown-DOWN', () => {
      if (!isModalOpen()) this.moveSelection(1);
    });
    this.input.keyboard?.on('keydown-S', () => {
      if (!isModalOpen()) this.moveSelection(1);
    });
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (!isModalOpen()) this.actions[this.selected]?.();
    });
  }

  private soundLabel(): string {
    return synth.muted ? '♪  SOUND: MUTED' : '♪  SOUND: ON';
  }

  private moveSelection(delta: number): void {
    synth.play('ui');
    this.updateSelection(this.selected + delta);
  }

  private updateSelection(index: number): void {
    this.selected = (index + this.buttons.length) % this.buttons.length;
    this.buttons.forEach((btn, i) => btn.setSelected(i === this.selected));
  }

  private openSettings(): void {
    openProfileModal(this.game, () => {
      this.soundBtn.setLabel(this.soundLabel());
      this.soundBtn.setVariant(synth.muted ? 'secondary' : 'success');
    });
  }

  private toggleAudio(): void {
    synth.toggleMute();
    this.soundBtn.setLabel(this.soundLabel());
    this.soundBtn.setVariant(synth.muted ? 'secondary' : 'success');
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    gameState.resetLevelAttempt();
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId, respawn: false });
  }

  private quit(): void {
    synth.stopMusic();
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
