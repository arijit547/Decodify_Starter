import type Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';

export const MENU_ART = 'menu-city';
export const UI = {
  background: 0x0a1020,
  panel: 0x111b2d,
  border: 0x364963,
  mint: 0x67ebd5,
  text: '#edf5ff',
  muted: '#a8bed2',
  accent: '#67ebd5',
  amber: '#f4be82',
} as const;

export function menuBackdrop(scene: Phaser.Scene, shade = 0): void {
  scene.add
    .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, UI.background)
    .setOrigin(0)
    .setDepth(DEPTH.background);
  if (scene.textures.exists(MENU_ART)) {
    scene.add
      .image(0, 0, MENU_ART)
      .setOrigin(0)
      .setDisplaySize(GAME.WIDTH, GAME.HEIGHT)
      .setDepth(DEPTH.background + 1);
  }
  if (shade > 0) {
    scene.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, UI.background, shade)
      .setOrigin(0)
      .setDepth(DEPTH.background + 2);
  }
}

export function menuPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  accent: number = UI.mint,
): void {
  const card = scene.add.graphics();
  card.fillStyle(0x060a14, 0.72).fillRoundedRect(x, y + 6, width, height, 15);
  card.fillStyle(UI.panel, 0.98).fillRoundedRect(x, y, width, height, 15);
  card.lineStyle(1, UI.border).strokeRoundedRect(x, y, width, height, 15);
  card.fillStyle(accent).fillRoundedRect(x + 18, y, 46, 3, 1);
}

export function signalMark(scene: Phaser.Scene, x: number, y: number): void {
  const mark = scene.add.graphics({ x, y });
  mark.fillStyle(UI.mint).fillPoints(
    [
      { x: 0, y: -13 },
      { x: 10, y: -3 },
      { x: 0, y: 7 },
      { x: -10, y: -3 },
    ],
    true,
  );
  mark.lineStyle(2, UI.mint).strokePoints([
    { x: -10, y: 5 },
    { x: 0, y: 15 },
    { x: 10, y: 5 },
  ]);
}
