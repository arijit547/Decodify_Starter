import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { registerAnimations } from '@/core/animations';
import { synth } from '@/core/synth';
import { createGameTextures, TEX } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { profileManager } from '@/systems/ProfileManager';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { openLeaderboardModal } from '@/ui/LeaderboardModal';
import { MENU_ART, menuBackdrop, signalMark, UI } from '@/ui/MenuStyle';
import { isModalOpen, mountModal } from '@/ui/OverlayShell';
import { openProfileModal } from '@/ui/ProfileModal';

function updateLoading(value: number, message: string): void {
  const progress = document.querySelector<HTMLProgressElement>('#boot-progress');
  const percent = document.querySelector('#boot-percent');
  const status = document.querySelector('#boot-status');
  if (progress) progress.value = value;
  if (percent) percent.textContent = `${value}%`;
  if (status) status.textContent = message;
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    updateLoading(15, 'Preparing the game');
    loadTuningOverrides();
    const { settings } = profileManager.get();
    synth.loadMutePreference(!settings.sfxEnabled);
    synth.setMusicEnabled(settings.musicMode !== 'off');
    synth.setAdaptiveMusic(settings.musicMode === 'adaptive');
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    updateLoading(25, 'Loading artwork');
    this.load.on('progress', (loaded: number) => {
      updateLoading(25 + Math.round(loaded * 65), 'Loading artwork');
    });
    this.load.image(MENU_ART, `${import.meta.env.BASE_URL}assets/menu-city.webp`);
    this.load.image(TEX.tungtungImg, `${import.meta.env.BASE_URL}assets/tungtung.png`);
  }

  create(): void {
    registerAnimations(this, PLAYER_SPEC);
    updateLoading(100, 'Ready');
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;
  private buttons: Button[] = [];
  private selected = 0;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    document.getElementById('boot-splash')?.remove();
    this.resetArmed = false;
    this.selected = 0;
    menuBackdrop(this, 0.08);

    signalMark(this, 64, 52);
    this.add
      .text(88, 52, 'DECODE DECEMBER', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: UI.accent,
      })
      .setLetterSpacing(2)
      .setOrigin(0, 0.5);

    this.add
      .text(52, 101, 'DECODIFY', {
        fontFamily: 'Arial Black, Trebuchet MS, sans-serif',
        fontSize: '76px',
        fontStyle: 'bold',
        color: UI.text,
      })
      .setLetterSpacing(-2)
      .setShadow(0, 3, '#050814', 8);

    this.add.text(59, 189, 'Run, phase-shift, and reclaim the sectors.', {
      fontFamily: GAME.FONT,
      fontSize: '18px',
      color: UI.muted,
    });

    this.buttons = [
      new Button(this, 194, 253, 'Play', {
        width: 270,
        height: 48,
        variant: 'primary',
        align: 'left',
        hotkey: 'ENTER',
        onClick: () => {
          synth.unlock();
          this.scene.start(SCENES.LEVEL_SELECT);
        },
      }),
      new Button(this, 194, 313, 'How to Play', {
        width: 270,
        align: 'left',
        onClick: () => this.openControls(),
      }),
      new Button(this, 194, 369, 'Settings', {
        width: 270,
        align: 'left',
        hotkey: 'O',
        onClick: () => openProfileModal(this.game),
      }),
      new Button(this, 194, 425, 'Leaderboard', {
        width: 270,
        align: 'left',
        hotkey: 'L',
        onClick: () => openLeaderboardModal(this.game),
      }),
    ];
    this.buttons.forEach((button, index) => button.on('pointerover', () => this.select(index)));
    this.select(0);

    this.footer = this.add.text(59, 495, '↑ ↓  Select     Enter  Confirm', {
      fontFamily: GAME.MONO,
      fontSize: '12px',
      color: UI.muted,
    });

    const keyboard = this.input.keyboard;
    const move = (delta: number) => {
      if (isModalOpen()) return;
      this.select((this.selected + delta + this.buttons.length) % this.buttons.length);
      synth.play('ui');
    };
    const activate = (event: KeyboardEvent) => {
      if (!isModalOpen() && !event.repeat) this.buttons[this.selected]?.activate();
    };
    keyboard?.on('keydown-UP', () => move(-1));
    keyboard?.on('keydown-W', () => move(-1));
    keyboard?.on('keydown-DOWN', () => move(1));
    keyboard?.on('keydown-S', () => move(1));
    keyboard?.on('keydown-ENTER', activate);
    keyboard?.on('keydown-SPACE', activate);
    keyboard?.on('keydown-O', () => {
      if (!isModalOpen()) this.buttons[2]?.activate();
    });
    keyboard?.on('keydown-L', () => {
      if (!isModalOpen()) this.buttons[3]?.activate();
    });
    keyboard?.on('keydown-R', (event: KeyboardEvent) => {
      if (!isModalOpen() && !event.repeat) this.resetProgress();
    });
    keyboard?.on('keydown-M', () => {
      if (!isModalOpen()) synth.toggleMute();
    });
  }

  private select(index: number): void {
    this.selected = index;
    this.buttons.forEach((button, position) => button.setSelected(position === index));
  }

  private openControls(): void {
    mountModal(this.game, (modal, close) => {
      modal.classList.add('dcd-controls');
      modal.innerHTML = `
        <div class="dcd-header">
          <h2 class="dcd-title">How to Play</h2>
          <button type="button" class="dcd-btn dcd-btn-ghost" data-close>Close</button>
        </div>
        <dl class="dcd-control-list">
          <div><dt>Move</dt><dd><kbd>A</kbd> <kbd>D</kbd> or <kbd>←</kbd> <kbd>→</kbd></dd></div>
          <div><dt>Jump / Double jump</dt><dd><kbd>Space</kbd> / Press twice</dd></div>
          <div><dt>Dash</dt><dd><kbd>Shift</kbd></dd></div>
          <div><dt>Change phase</dt><dd><kbd>E</kbd></dd></div>
          <div><dt>Drop through platforms</dt><dd><kbd>S</kbd> or <kbd>↓</kbd></dd></div>
          <div><dt>Punch / Kick</dt><dd><kbd>F</kbd> / <kbd>V</kbd></dd></div>
          <div><dt>Pause</dt><dd><kbd>Esc</kbd></dd></div>
        </dl>
        <p class="dcd-help-note">Jump over fireballs. Stomp bosses to defeat them and reveal the final checkpoint.</p>
        <p class="dcd-help-note">On touch screens, use the on-screen controls.</p>
      `;
      modal.querySelector('[data-close]')?.addEventListener('click', close);
    });
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer.setText('↑ ↓  Select     Enter  Confirm').setColor(UI.muted);
      });
      return;
    }
    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor(UI.accent);
  }
}
