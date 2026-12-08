import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { synth } from '@/core/synth';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { Button } from '@/ui/Button';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  private muteLabel!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.76)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 108, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '50px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, GAME.WIDTH / 2, 204, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, GAME.WIDTH / 2, 264, 'Restart sector', { onClick: () => this.restart() });
    new Button(this, GAME.WIDTH / 2, 324, 'Toggle Sound [M]', { onClick: () => this.toggleAudio() });
    new Button(this, GAME.WIDTH / 2, 384, 'Quit to sector select', { onClick: () => this.quit() });

    this.muteLabel = this.add
      .text(GAME.WIDTH / 2, 442, synth.muted ? 'Audio: MUTED' : 'Audio: ON (Web Audio Synth)', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: synth.muted ? '#ffb4b4' : '#7ef2d0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 474, 'ESC / P  resume      R  restart      M  mute      Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-M', () => this.toggleAudio());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
  }

  private toggleAudio(): void {
    synth.toggleMute();
    this.muteLabel
      .setText(synth.muted ? 'Audio: MUTED' : 'Audio: ON (Web Audio Synth)')
      .setColor(synth.muted ? '#ffb4b4' : '#7ef2d0');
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
