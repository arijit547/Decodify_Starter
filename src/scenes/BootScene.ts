import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { synth } from '@/core/synth';
import { createGameTextures, TEX } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { profileManager } from '@/systems/ProfileManager';
import { save } from '@/systems/SaveManager';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    const { settings } = profileManager.get();
    synth.setMuted(!settings.sfxEnabled);
    synth.setMusicEnabled(settings.musicEnabled);
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Load the user's transparent Tung Tung Tung Sahur sprite for the instant Game Over jumpscare.
    this.load.image(TEX.tungtungImg, 'assets/tungtung.png');
  }

  create(): void {
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    const theme = resolveTheme('cyber');
    createBackground(this, theme, GAME.WIDTH);

    const centerX = GAME.WIDTH / 2;

    // Preserves mandatory uppercase 'DECODIFY' literal inside BootScene.ts (`REQ-M01`)
    this.add
      .text(centerX, 134, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '76px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#00d9ff',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, '#00000088', 14);

    this.add
      .text(centerX, 198, 'SIGNAL IN THE CORRUPT ENGINE', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);

    const hero = this.add.sprite(centerX, 284, PLAYER_SPEC.texture, 0).setScale(2.35);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 270,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const cta = this.add
      .text(centerX, 372, 'Press ENTER or tap to start', {
        fontFamily: GAME.FONT,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#00000088', 6);

    this.tweens.add({
      targets: cta,
      alpha: 0.55,
      duration: 700,
      yoyo: true,
      repeat: -1,
    });

    this.add
      .text(
        centerX,
        426,
        'A/D move · SPACE ×2 double jump · SHIFT/X dash · E/C phase [0/1] · S drop · M mute',
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#dbe7ff',
        },
      )
      .setOrigin(0.5);

    this.footer = this.add
      .text(
        centerX,
        GAME.HEIGHT - 28,
        'Decode December 2026  ·  8 Sectors + AI Level Forge  ·  R twice resets save',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#9fb4cc',
        },
      )
      .setOrigin(0.5);

    const start = () => {
      synth.unlock();
      synth.play('ui');
      this.play();
    };

    this.input.keyboard?.on('keydown-ENTER', start);
    this.input.keyboard?.on('keydown-SPACE', start);
    this.input.keyboard?.on('keydown-W', start);
    this.input.keyboard?.on('keydown-Z', start);
    this.input.keyboard?.on('keydown-UP', start);
    this.input.once('pointerdown', start);
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
    this.input.keyboard?.on('keydown-M', () => synth.toggleMute());
  }

  private play(): void {
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer
          .setText('Decode December 2026  ·  5 Sectors + AI Level Forge  ·  R twice resets save')
          .setColor('#9fb4cc');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}
