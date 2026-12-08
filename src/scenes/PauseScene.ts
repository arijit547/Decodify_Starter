import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { synth } from '@/core/synth';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { Button } from '@/ui/Button';
import { menuPanel, UI } from '@/ui/MenuStyle';
import { isModalOpen } from '@/ui/OverlayShell';
import { openProfileModal } from '@/ui/ProfileModal';

export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  private selected = 0;
  private buttons: Button[] = [];

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    this.scene.bringToTop();
    const center = GAME.WIDTH / 2;
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, UI.background, 0.78)
      .setOrigin(0)
      .setInteractive();
    menuPanel(this, center - 220, 52, 440, 431);

    this.add
      .text(center, 80, 'Paused', {
        fontFamily: GAME.FONT,
        fontSize: '36px',
        fontStyle: 'bold',
        color: UI.text,
      })
      .setOrigin(0.5, 0);
    this.add
      .text(center, 126, `Level ${this.levelId}  ·  ${getLevel(this.levelId)?.name ?? ''}`, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: UI.muted,
      })
      .setOrigin(0.5, 0);

    const resume = new Button(this, center, 186, 'Resume', {
      width: 344,
      align: 'left',
      variant: 'primary',
      hotkey: 'ESC',
      onClick: () => this.resume(),
    });
    const restart = new Button(this, center, 241, 'Restart Level', {
      width: 344,
      align: 'left',
      hotkey: 'R',
      onClick: () => this.restart(),
    });
    const settings = new Button(this, center, 296, 'Settings', {
      width: 344,
      align: 'left',
      hotkey: 'O',
      onClick: () => openProfileModal(this.game, refreshAudio),
    });
    const audio = new Button(this, center, 351, '', {
      width: 344,
      align: 'left',
      hotkey: 'M',
      onClick: () => {
        synth.toggleMute();
        refreshAudio();
      },
    });
    const leave = new Button(this, center, 406, 'Level Select', {
      width: 344,
      align: 'left',
      hotkey: 'Q',
      onClick: () => this.quit(),
    });
    const refreshAudio = () => {
      audio.setLabel(synth.muted ? 'Sound Off' : 'Sound On');
    };
    refreshAudio();

    this.buttons = [resume, restart, settings, audio, leave];
    this.buttons.forEach((button, index) => button.on('pointerover', () => this.select(index)));
    this.select(0);
    this.add
      .text(center, 456, '↑ ↓  Select     Enter  Confirm', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: UI.muted,
      })
      .setOrigin(0.5);

    const keyboard = this.input.keyboard;
    for (const key of ['UP', 'W']) keyboard?.on('keydown-' + key, () => this.move(-1));
    for (const key of ['DOWN', 'S']) keyboard?.on('keydown-' + key, () => this.move(1));
    keyboard?.on('keydown-ENTER', (event: KeyboardEvent) => {
      if (!event.repeat && !isModalOpen()) this.buttons[this.selected]?.activate();
    });
    const shortcuts = { ESC: resume, P: resume, R: restart, O: settings, M: audio, Q: leave };
    Object.entries(shortcuts).forEach(([key, button]) => {
      keyboard?.on('keydown-' + key, (event: KeyboardEvent) => {
        if (!event.repeat && !isModalOpen()) button.activate();
      });
    });
  }

  private move(delta: number): void {
    if (isModalOpen()) return;
    this.select((this.selected + delta + this.buttons.length) % this.buttons.length);
    synth.play('ui');
  }

  private select(index: number): void {
    this.selected = index;
    this.buttons.forEach((button, position) => button.setSelected(index === position));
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
    manager.start(SCENES.LEVEL_SELECT, { levelId: this.levelId });
  }
}
