import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { input, type TouchAction } from '@/systems/InputManager';

/**
 * On-screen movement and combat controls for touch devices.
 */
export class TouchControls {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {
    scene.input.addPointer(4);

    this.makeButton(70, GAME.HEIGHT - 74, 36, '◀', 'left');
    this.makeButton(158, GAME.HEIGHT - 74, 36, '▶', 'right');
    this.makeButton(GAME.WIDTH - 76, GAME.HEIGHT - 84, 42, 'Jump', 'jump');
    this.makeButton(GAME.WIDTH - 170, GAME.HEIGHT - 70, 32, 'Dash', 'dash');
    this.makeButton(GAME.WIDTH - 150, GAME.HEIGHT - 150, 30, 'Phase', 'phase');
    this.makeButton(GAME.WIDTH - 248, GAME.HEIGHT - 70, 32, 'Punch', 'punch');
    this.makeButton(GAME.WIDTH - 226, GAME.HEIGHT - 150, 30, 'Kick', 'kick');
  }

  private makeButton(
    x: number,
    y: number,
    radius: number,
    glyph: string,
    action: TouchAction,
  ): void {
    const circle = this.scene.add
      .circle(x, y, radius, 0x101d30, 0.74)
      .setStrokeStyle(2, 0x91f7e4, 0.65)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: false });

    const label = this.scene.add
      .text(x, y, glyph, {
        fontFamily: GAME.FONT,
        fontSize: `${Math.round(radius * 0.55)}px`,
        color: '#edf5ff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const press = (down: boolean) => {
      input.setTouch(action, down);
      circle.setFillStyle(down ? 0x246357 : 0x101d30, down ? 0.94 : 0.74);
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
    input.setTouch('punch', false);
    input.setTouch('kick', false);
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
  }
}
