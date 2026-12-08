import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { seededRandom } from '@/utils/math';
import type { Theme } from '@/types';

/**
 * Multi-layer parallax backdrop. Dark/cyber skies automatically receive
 * crisp pixel stars and subtle digital circuit gridlines for theme identity.
 */
export function createBackground(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  scene.cameras.main.setBackgroundColor(theme.sky);

  const isDarkSky =
    ((theme.sky >> 16) & 0xff) + ((theme.sky >> 8) & 0xff) + (theme.sky & 0xff) < 220;

  if (isDarkSky) {
    const stars = scene.add.graphics().setScrollFactor(0.05).setDepth(DEPTH.hills - 2);
    const rand = seededRandom(theme.sky & 0xffff);
    for (let i = 0; i < 65; i++) {
      const sx = rand() * (GAME.WIDTH + 240);
      const sy = rand() * (GAME.HEIGHT * 0.72);
      const size = rand() > 0.75 ? 2 : 1;
      stars.fillStyle(rand() > 0.8 ? theme.accent : 0xeaf3ff, 0.25 + rand() * 0.55);
      stars.fillRect(Math.round(sx), Math.round(sy), size, size);
    }

    // Subtle cyber grid lines on the lower horizon
    const grid = scene.add.graphics().setScrollFactor(0.15).setDepth(DEPTH.hills - 1);
    grid.lineStyle(1, theme.accent, 0.08);
    const gridW = widthPx * 0.15 + GAME.WIDTH + 128;
    for (let x = 0; x < gridW; x += 64) {
      grid.lineBetween(x, 0, x, GAME.HEIGHT);
    }
    for (let y = 64; y < GAME.HEIGHT; y += 64) {
      grid.lineBetween(0, y, gridW, y);
    }
  }

  // Sun / moon / signal core orb, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(isDarkSky ? theme.accent : 0xffffff, isDarkSky ? 0.12 : 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(isDarkSky ? theme.cloud : 0xffffff, isDarkSky ? 0.2 : 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 48);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, isDarkSky ? 0.18 : 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}
