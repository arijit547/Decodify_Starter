import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { input, type TouchAction } from '@/systems/InputManager';

/**
 * On-screen controls for touch devices, including Dash (`⚡`) and Binary Phase-Shift (`0|1`).
 */
export class TouchControls {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {
    scene.input.addPointer(4);

    this.makeButton(70, GAME.HEIGHT - 74, 36, '◀', 'left');
    this.makeButton(158, GAME.HEIGHT - 74, 36, '▶', 'right');
    this.makeButton(GAME.WIDTH - 76, GAME.HEIGHT - 84, 42, '⤒', 'jump');
    this.makeButton(GAME.WIDTH - 170, GAME.HEIGHT - 70, 32, '⚡', 'dash');
    this.makeButton(GAME.WIDTH - 150, GAME.HEIGHT - 150, 30, '0|1', 'phase');
  }

  private makeButton(
    x: number,
    y: number,
    radius: number,
    glyph: string,
    action: TouchAction,
  ): void {
    const circle = this.scene.add
      .circle(x, y, radius, 0xffffff, 0.16)
      .setStrokeStyle(2, 0xffffff, 0.35)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: false });

    const label = this.scene.add
      .text(x, y, glyph, {
        fontFamily: GAME.FONT,
        fontSize: `${Math.round(radius * 0.55)}px`,
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const press = (down: boolean) => {
      input.setTouch(action, down);
      circle.setFillStyle(0xffffff, down ? 0.34 : 0.16);
    };

    circle.on('pointerdown', () => press(true));
    circle.on('pointerup', () => press(false));
    circle.on('pointerout', () => press(false));
    circle.on('pointerupoutside', () => press(false));

    this.objects.push(circle, label);
  }

  destroy(): void {
    input.setTouch('left', false);
    input.setTouch('right', false);
    input.setTouch('jump', false);
    input.setTouch('dash', false);
    input.setTouch('phase', false);
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
  }
}
