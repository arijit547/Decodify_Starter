import Phaser from 'phaser';
import { profileManager, type PlayerProfile } from '@/systems/ProfileManager';
import { seededRandom } from '@/utils/math';
import { drawStyledHeroSheet, HERO_SPRITE_SIZE, loadImageFromDataUrl } from '@/utils/pixelify';

/**
 * All art in the starter is **generated at runtime** with the canvas API.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - participants can read exactly how a sprite is made
 *
 * To use your own art, drop a PNG in `public/assets/` and either load it in
 * PreloadScene or replace a generator here.
 */

export const TEX = {
  hero: 'hero',
  walker: 'walker',
  npc: 'npc',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',
  phase0: 'phase-0',
  phase1: 'phase-1',
  shard: 'shard',
  checkpointOff: 'checkpoint-off',
  checkpointOn: 'checkpoint-on',
  laserEmitter: 'laser-emitter',
  drone: 'drone',
  sentinel: 'sentinel',
  trapPop: 'trap-pop',
  trapCrumble: 'trap-crumble',
  trapDrop: 'trap-drop',
  trapShift: 'trap-shift',
  firebird: 'firebird',
  fireball: 'fireball',
  trapFakeDoor: 'trap-fakedoor',
  trapLaunch: 'trap-launch',
  deathMark: 'death-mark',
  tungtung: 'tungtung',
  tungtungImg: 'tungtung-real',
  boss: 'cyber-boss',
  bossBullet: 'boss-bullet',
} as const;

/** The hero sheet is 8 frames of 48×48 full-human sprites, laid out left to right. */
export const HERO_FRAME_SIZE = HERO_SPRITE_SIZE;
export const HERO_FRAME_COUNT = 8;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function drawDirt(ctx: Ctx): void {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, 32, 32);

  // subtle banding so large ground masses do not look flat
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 10 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 4 + Math.floor(rand() * 16), 2, 2);
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawGrassTop(ctx: Ctx): void {
  drawDirt(ctx);

  ctx.fillStyle = '#4fae56';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#6fd272';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 9, 32, 2);

  // little blades poking down into the dirt
  ctx.fillStyle = '#4fae56';
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 3);
    ctx.fillRect(x + 1, 12, 1, 2);
  }
}

function drawOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#e8ab63';
  ctx.fillRect(0, 6, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(0, 12, 32, 2);
  // a hint of support so the platform reads as solid
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(6, 14, 3, 4);
  ctx.fillRect(23, 14, 3, 4);
}

function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(2, 26, 28, 5);
  ctx.fillStyle = '#c9d1d9';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 12);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.fillRect(x + 3, 16, 1, 8);
  }
}

function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // base
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(3, 27, 26, 5);
  // coil
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 26);
  ctx.lineTo(23, 23);
  ctx.lineTo(9, 20);
  ctx.lineTo(23, 17);
  ctx.stroke();
  // top plate
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 4, 11, 24, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7a99';
  ctx.fillRect(6, 11, 20, 3);
}

function drawPlatform(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = '#b07a3c';
  rounded(ctx, 0, 2, 96, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#d79a55';
  ctx.fillRect(2, 3, 92, 5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(2, 17, 92, 3);
  ctx.fillStyle = '#5d3d1c';
  [10, 48, 86].forEach((x) => {
    circle(ctx, x, 11, 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------- items */

function drawCoin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = '#c98a12';
  ctx.fill();
  circle(ctx, 12, 12, 8);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  circle(ctx, 12, 12, 5);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(9, 8, 3, Math.PI * 0.9, Math.PI * 1.7);
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b8790a';
  ctx.fillRect(11, 7, 2, 10);
}

function drawGoal(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 96);
  // pole
  ctx.fillStyle = '#b9c2cc';
  ctx.fillRect(13, 6, 6, 90);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(13, 6, 2, 90);
  // ball on top
  circle(ctx, 16, 6, 4);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // flag
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(31, 18);
  ctx.lineTo(19, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff8ba5';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(26, 14);
  ctx.lineTo(19, 18);
  ctx.closePath();
  ctx.fill();
}

function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // antenna
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(16, 3);
  ctx.stroke();
  circle(ctx, 16, 3, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // body
  ctx.fillStyle = '#5aa9f2';
  rounded(ctx, 7, 7, 18, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8ac6ff';
  rounded(ctx, 9, 8, 14, 8, 5);
  ctx.fill();
  // visor
  ctx.fillStyle = '#122030';
  rounded(ctx, 9, 14, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  circle(ctx, 13, 17, 1.6);
  ctx.fill();
  circle(ctx, 19, 17, 1.6);
  ctx.fill();
  // feet
  ctx.fillStyle = '#2f5f8f';
  rounded(ctx, 8, 26, 6, 4, 2);
  ctx.fill();
  rounded(ctx, 18, 26, 6, 4, 2);
  ctx.fill();
}

function drawWalker(ctx: Ctx): void {
  // two 32×32 frames side by side
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, footShift: number) => {
    const h = 18 + squash;
    const top = 30 - h;
    ctx.fillStyle = '#8f5cf7';
    rounded(ctx, ox + 6, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#b58bff';
    rounded(ctx, ox + 8, top + 2, 16, 7, 5);
    ctx.fill();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 12, top + 8, 3);
    ctx.fill();
    circle(ctx, ox + 20, top + 8, 3);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 12.8, top + 8.4, 1.4);
    ctx.fill();
    circle(ctx, ox + 20.8, top + 8.4, 1.4);
    ctx.fill();

    // feet
    ctx.fillStyle = '#4a2f99';
    rounded(ctx, ox + 7 + footShift, 27, 7, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - footShift, 27, 7, 4, 2);
    ctx.fill();
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

function drawHero(ctx: Ctx): void {
  const ink = '#241a12';
  const body = '#f7a83c';
  const bodyDark = '#d9842a';
  const scarf = '#ef476f';
  const shoe = '#2c2f3a';

  const drawFrame = (index: number) => {
    const ox = index * HERO_FRAME_SIZE;
    ctx.save();
    ctx.clearRect(ox, 0, 32, 32);

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? 1 : 0;
    const hurt = index === 7;

    let footA = 26;
    let footB = 26;
    let offA = -6;
    let offB = 2;

    if (isRun) {
      const swing = [0, 2, 0, -2][phase] ?? 0;
      const lift = [0, 1, 0, 1][phase] ?? 0;
      offA = -6 + swing;
      offB = 2 - swing;
      footA = 26 - lift;
      footB = 26 - (1 - lift);
    } else if (index === 5) {
      // jump: feet tucked
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (index === 6) {
      // fall: feet spread
      offA = -8;
      offB = 4;
    } else if (hurt) {
      footA = 25;
      footB = 25;
      offA = -8;
      offB = 4;
    }

    // shoes
    ctx.fillStyle = shoe;
    rounded(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();

    // body
    ctx.fillStyle = body;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.fill();
    ctx.fillStyle = bodyDark;
    rounded(ctx, ox + 8, 21 + bob, 16, 6, 5);
    ctx.fill();

    // scarf
    ctx.fillStyle = scarf;
    rounded(ctx, ox + 8, 16 + bob, 16, 4, 2);
    ctx.fill();
    ctx.fillRect(ox + 21, 18 + bob, 5, 3);

    // cyber visor + glowing packet eyes
    ctx.fillStyle = '#0f1c2e';
    rounded(ctx, ox + 10, 9.5 + bob, 13, 6.2, 2.5);
    ctx.fill();
    if (hurt) {
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 1.4;
      [13.5, 19.5].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.5, 11 + bob);
        ctx.lineTo(ox + x + 1.5, 14 + bob);
        ctx.moveTo(ox + x + 1.5, 11 + bob);
        ctx.lineTo(ox + x - 1.5, 14 + bob);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = '#36e6ff';
      ctx.fillRect(ox + 12, 11.4 + bob, 3, 2.6);
      ctx.fillRect(ox + 18, 11.4 + bob, 3, 2.6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + 12.5, 11.4 + bob, 1, 1);
      ctx.fillRect(ox + 18.5, 11.4 + bob, 1, 1);
    }

    // arms
    ctx.fillStyle = body;
    if (index === 5) {
      rounded(ctx, ox + 5, 10 + bob, 4, 8, 2);
      ctx.fill();
    } else {
      rounded(ctx, ox + 5, 15 + bob, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 15 + bob, 4, 7, 2);
      ctx.fill();
    }

    // outline
    ctx.strokeStyle = 'rgba(36, 26, 18, 0.55)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < HERO_FRAME_COUNT; i++) drawFrame(i);
}

function drawPhaseBlock(ctx: Ctx, bit: 0 | 1): void {
  const fill = bit === 0 ? '#0d3b54' : '#4a1242';
  const border = bit === 0 ? '#36e6ff' : '#ff5ca8';
  const glow = bit === 0 ? 'rgba(54, 230, 255, 0.25)' : 'rgba(255, 92, 168, 0.25)';

  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = fill;
  rounded(ctx, 1, 1, 30, 30, 4);
  ctx.fill();

  ctx.fillStyle = glow;
  ctx.fillRect(4, 4, 24, 8);

  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  rounded(ctx, 2, 2, 28, 28, 4);
  ctx.stroke();

  // Crisp binary glyph (0 or 1)
  ctx.fillStyle = border;
  if (bit === 0) {
    ctx.fillRect(12, 10, 8, 2);
    ctx.fillRect(12, 20, 8, 2);
    ctx.fillRect(11, 12, 2, 8);
    ctx.fillRect(19, 12, 2, 8);
  } else {
    ctx.fillRect(15, 10, 3, 12);
    ctx.fillRect(13, 12, 2, 2);
    ctx.fillRect(12, 20, 8, 2);
  }
}

function drawShard(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  ctx.beginPath();
  ctx.moveTo(12, 1);
  ctx.lineTo(22, 12);
  ctx.lineTo(12, 23);
  ctx.lineTo(2, 12);
  ctx.closePath();
  ctx.fillStyle = '#00d9ff';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(12, 5);
  ctx.lineTo(18, 12);
  ctx.lineTo(12, 19);
  ctx.lineTo(6, 12);
  ctx.closePath();
  ctx.fillStyle = '#a8fff5';
  ctx.fill();
}

function drawCheckpoint(ctx: Ctx, lit: boolean): void {
  ctx.clearRect(0, 0, 32, 48);
  // Base pedestal
  ctx.fillStyle = '#2d3748';
  rounded(ctx, 5, 41, 22, 7, 2);
  ctx.fill();
  // Mast
  ctx.fillStyle = lit ? '#a8fff5' : '#64748b';
  ctx.fillRect(14, 14, 4, 28);
  // Signal core diamond
  ctx.beginPath();
  ctx.moveTo(16, 2);
  ctx.lineTo(25, 11);
  ctx.lineTo(16, 20);
  ctx.lineTo(7, 11);
  ctx.closePath();
  ctx.fillStyle = lit ? '#00f5d4' : '#334155';
  ctx.fill();
  ctx.strokeStyle = lit ? '#ffffff' : '#94a3b8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (lit) {
    circle(ctx, 16, 11, 3.2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

function drawLaserEmitter(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#2b303c';
  rounded(ctx, 3, 21, 26, 11, 3);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillRect(8, 16, 16, 6);
  ctx.fillStyle = '#ff3b6b';
  rounded(ctx, 10, 13, 12, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(13, 14, 6, 2);
}

function drawDrone(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, wingShift: number) => {
    // Rotors / wings
    ctx.fillStyle = '#36e6ff';
    ctx.fillRect(ox + 2, 7 + wingShift, 9, 3);
    ctx.fillRect(ox + 21, 7 - wingShift, 9, 3);
    // Chassis
    ctx.fillStyle = '#1e293b';
    rounded(ctx, ox + 7, 10, 18, 13, 6);
    ctx.fill();
    ctx.strokeStyle = '#36e6ff';
    ctx.lineWidth = 1.4;
    rounded(ctx, ox + 7, 10, 18, 13, 6);
    ctx.stroke();
    // Glowing scanner eye
    circle(ctx, ox + 16, 16, 4);
    ctx.fillStyle = '#ff5ca8';
    ctx.fill();
    circle(ctx, ox + 17, 15, 1.5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  };
  frame(0, 0);
  frame(32, 2);
}

function drawSentinel(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, step: number) => {
    // Armored body
    ctx.fillStyle = '#311b47';
    rounded(ctx, ox + 5, 7, 22, 21, 5);
    ctx.fill();
    ctx.strokeStyle = '#ff5ca8';
    ctx.lineWidth = 1.5;
    rounded(ctx, ox + 5, 7, 22, 21, 5);
    ctx.stroke();
    // Visor slit
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(ox + 8, 13, 16, 5);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(ox + 10 + step, 14, 5, 3);
    ctx.fillRect(ox + 17 + step, 14, 5, 3);
    // Treads
    ctx.fillStyle = '#64748b';
    rounded(ctx, ox + 6 + step, 27, 8, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - step, 27, 8, 4, 2);
    ctx.fill();
  };
  frame(0, -1);
  frame(32, 1);
}

function drawTrapPop(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#311226';
  ctx.fillRect(2, 26, 28, 6);
  ctx.fillStyle = '#ff3b6b';
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 8);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawTrapCrumble(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#4fae56';
  ctx.fillRect(0, 14, 32, 6);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 20, 32, 12);
  // Subtle devil hairline crack
  ctx.strokeStyle = '#ff3b6b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(9, 15);
  ctx.lineTo(15, 22);
  ctx.lineTo(12, 27);
  ctx.lineTo(20, 31);
  ctx.stroke();
}

function drawTrapDrop(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#2b1b3d';
  rounded(ctx, 2, 2, 28, 12, 3);
  ctx.fill();
  ctx.strokeStyle = '#ff5ca8';
  ctx.lineWidth = 1.5;
  rounded(ctx, 2, 2, 28, 12, 3);
  ctx.stroke();
  // Downward crimson crusher teeth
  ctx.fillStyle = '#ff3b6b';
  for (let i = 0; i < 3; i++) {
    const x = 4 + i * 8;
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x + 4, 30);
    ctx.lineTo(x + 8, 14);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTrapShift(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#26133a';
  rounded(ctx, 3, 6, 26, 22, 4);
  ctx.fill();
  ctx.strokeStyle = '#ff3b6b';
  ctx.lineWidth = 2;
  rounded(ctx, 3, 6, 26, 22, 4);
  ctx.stroke();
  // Evil glowing eyes
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(8, 13, 5, 4);
  ctx.fillRect(19, 13, 5, 4);
  ctx.fillStyle = '#ff3b6b';
  ctx.fillRect(10, 21, 12, 3);
}

function fillPolygon(ctx: Ctx, points: Array<[number, number]>, color: string): void {
  const [start, ...rest] = points;
  ctx.beginPath();
  ctx.moveTo(...start);
  for (const point of rest) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawFirebird(ctx: Ctx): void {
  for (const [index, wingTip] of [5, 19, 38].entries()) {
    ctx.save();
    ctx.translate(index * 64, 0);

    fillPolygon(ctx, [[30, 28], [19, 21], [4, 25], [13, 30], [6, 35], [29, 35]], '#fb6336');
    fillPolygon(ctx, [[37, 31], [30, 36], [17, wingTip + 10], [12, wingTip], [25, wingTip + 4], [34, 24]], '#45182c');
    fillPolygon(ctx, [[21, 32], [22, 25], [39, 23], [43, 16], [52, 16], [62, 25], [53, 30], [42, 38], [28, 39]], '#5a1d2e');
    fillPolygon(ctx, [[26, 32], [38, 30], [52, 23], [61, 25], [51, 29], [42, 36], [29, 36]], '#f97342');
    fillPolygon(ctx, [[35, 31], [27, 34], [19, wingTip + 8], [8, wingTip + 4], [18, wingTip], [28, wingTip + 4]], '#972d36');
    fillPolygon(ctx, [[28, 31], [16, wingTip + 8], [8, wingTip + 4], [17, wingTip + 3], [23, wingTip + 7]], '#ff984e');
    fillPolygon(ctx, [[41, 19], [43, 11], [48, 16], [51, 12], [52, 19]], '#ffc373');
    ctx.fillStyle = '#fff3bc';
    ctx.fillRect(49, 20, 4, 3);
    ctx.fillRect(57, 24, 4, 2);
    ctx.restore();
  }
}

function drawFireball(ctx: Ctx): void {
  fillPolygon(ctx, [[2, 6], [12, 7], [19, 2], [27, 5], [30, 10], [27, 15], [19, 18], [10, 14], [3, 15], [8, 10]], '#fa4a24');
  fillPolygon(ctx, [[10, 10], [17, 6], [23, 4], [28, 9], [24, 14], [17, 15]], '#ffb544');
  fillPolygon(ctx, [[16, 10], [22, 7], [26, 10], [22, 13]], '#fff3bc');
}

function drawTrapFakeDoor(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 48);
  // Decoy neon portal frame looking tempting like a goal/exit
  ctx.fillStyle = '#1b1433';
  rounded(ctx, 4, 4, 24, 42, 4);
  ctx.fill();
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2;
  rounded(ctx, 4, 4, 24, 42, 4);
  ctx.stroke();

  // Glowing core + subtle devil slit
  ctx.fillStyle = '#10b981';
  rounded(ctx, 8, 9, 16, 34, 2);
  ctx.fill();
  ctx.fillStyle = '#a7f3d0';
  ctx.fillRect(13, 13, 6, 10);
  // Tiny red devil tell at bottom threshold
  ctx.fillStyle = '#ff3b6b';
  ctx.fillRect(8, 41, 16, 3);
}

function drawTrapLaunch(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // Heavy iron housing
  ctx.fillStyle = '#334155';
  ctx.fillRect(3, 25, 26, 7);
  // Pressurized glowing piston rod
  ctx.fillStyle = '#f97316';
  ctx.fillRect(11, 17, 10, 9);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(14, 17, 4, 8);
  // Crimson-amber hazard top pad
  ctx.fillStyle = '#ef4444';
  rounded(ctx, 2, 12, 28, 6, 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.fillRect(6, 13, 6, 2);
  ctx.fillRect(20, 13, 6, 2);
}

function drawDeathMark(ctx: Ctx): void {
  ctx.clearRect(0, 0, 20, 20);
  ctx.strokeStyle = '#ff3b6b';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, 4);
  ctx.lineTo(16, 16);
  ctx.moveTo(16, 4);
  ctx.lineTo(4, 16);
  ctx.stroke();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(5, 5);
  ctx.lineTo(15, 15);
  ctx.moveTo(15, 5);
  ctx.lineTo(5, 15);
  ctx.stroke();
}

/**
 * Draws a 4-frame (`288 × 112`, each `72 × 112`) authentic pixel-art
 * **Tung Tung Tung Sahur**: tall slender cylindrical wooden log body,
 * VERY THIN LONG stick-like legs & arms (`chikon ar lomba pa`), big staring
 * eyes, long nose, and big wooden baseball bat!
 *  - Frame 0: Long-legged sprint stride A
 *  - Frame 1: Long-legged sprint stride B
 *  - Frame 2: Wind-up (bat lifted HIGH overhead ready to whack!)
 *  - Frame 3: BIG SMASH / BARI MARA (bat swung all the way down to the left!)
 */
function drawTungTung(ctx: Ctx): void {
  ctx.clearRect(0, 0, 288, 112);

  for (let f = 0; f < 4; f++) {
    const ox = f * 72;
    const bob = f === 1 ? -2 : f === 2 ? -3 : f === 3 ? 2 : 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(ox + 40, 107, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- 1. LONG, VERY SKINNY LEGS (`chikon ar lomba pa` ~42px long!) ---
    const kneeShiftA = f === 0 ? 11 : f === 1 ? -10 : f === 2 ? -4 : 6;
    const kneeShiftB = f === 0 ? -11 : f === 1 ? 10 : f === 2 ? 6 : -7;
    const footLiftA = f === 0 ? 5 : f === 1 ? 0 : 0;
    const footLiftB = f === 1 ? 5 : 0;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Back skinny leg (dark wood outline + warm tan stick)
    const hipY = 63 + bob;
    const drawSkinnyLeg = (hipX: number, stride: number, lift: number, shade: string) => {
      const kneeX = hipX + stride * 0.55;
      const kneeY = hipY + 21 - lift * 0.5;
      const footX = hipX + stride;
      const footY = 104 - lift;

      ctx.strokeStyle = '#4a260e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      ctx.strokeStyle = shade;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      // Thin bare wooden foot pointing left
      ctx.fillStyle = shade;
      ctx.fillRect(footX - 7, footY - 1, 9, 3);
      ctx.fillStyle = '#4a260e';
      ctx.fillRect(footX - 7, footY + 2, 9, 1);
    };

    drawSkinnyLeg(ox + 36, kneeShiftB, footLiftB, '#9a5d2e');
    drawSkinnyLeg(ox + 43, kneeShiftA, footLiftA, '#c4834c');

    // --- 2. Back Skinny Arm ---
    ctx.strokeStyle = '#4a260e';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(ox + 46, 38 + bob);
    ctx.lineTo(ox + 56, 51 + bob + (f === 2 ? -8 : 0));
    ctx.lineTo(ox + 53, 64 + bob + (f === 2 ? -10 : 0));
    ctx.stroke();
    ctx.strokeStyle = '#a66634';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ox + 46, 38 + bob);
    ctx.lineTo(ox + 56, 51 + bob + (f === 2 ? -8 : 0));
    ctx.lineTo(ox + 53, 64 + bob + (f === 2 ? -10 : 0));
    ctx.stroke();

    // --- 3. Tall Slender Cylindrical Wooden Log Body (classic Tung Tung proportions!) ---
    const bodyX = ox + 30;
    const bodyY = 12 + bob;
    const bodyW = 20;
    const bodyH = 53;

    ctx.fillStyle = '#b97842';
    rounded(ctx, bodyX, bodyY, bodyW, bodyH, 7);
    ctx.fill();
    // Smooth tan wood highlight on left, deeper bark shadow on right
    ctx.fillStyle = '#d3955f';
    rounded(ctx, bodyX + 2, bodyY + 2, 9, bodyH - 4, 4);
    ctx.fill();
    ctx.fillStyle = '#8b5124';
    ctx.fillRect(bodyX + bodyW - 4, bodyY + 4, 4, bodyH - 8);
    // Crisp dark outline
    ctx.strokeStyle = '#4a260e';
    ctx.lineWidth = 1.5;
    rounded(ctx, bodyX, bodyY, bodyW, bodyH, 7);
    ctx.stroke();

    // Top cut-log flat oval cap
    ctx.fillStyle = '#e5b887';
    ctx.beginPath();
    ctx.ellipse(bodyX + bodyW / 2, bodyY + 3, bodyW / 2 - 0.5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b3a17';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Subtle wood grain strokes
    ctx.fillStyle = '#8b5124';
    ctx.fillRect(bodyX + 5, bodyY + 38, 1.5, 10);
    ctx.fillRect(bodyX + 13, bodyY + 40, 1.5, 11);

    // --- 4. Iconic Eerie-Goofy Tung Tung Face (facing LEFT!) ---
    // Big round staring white eyes with subtle dark eyelids
    ctx.fillStyle = '#ffffff';
    circle(ctx, bodyX + 5.5, bodyY + 17, 4.4);
    ctx.fill();
    circle(ctx, bodyX + 14, bodyY + 17, 4.4);
    ctx.fill();
    ctx.strokeStyle = '#3b1d0a';
    ctx.lineWidth = 1.1;
    circle(ctx, bodyX + 5.5, bodyY + 17, 4.4);
    ctx.stroke();
    circle(ctx, bodyX + 14, bodyY + 17, 4.4);
    ctx.stroke();

    // Small intense pupils staring left
    ctx.fillStyle = '#09090b';
    circle(ctx, bodyX + 4.3, bodyY + 17, 1.8);
    ctx.fill();
    circle(ctx, bodyX + 12.8, bodyY + 17, 1.8);
    ctx.fill();

    // Arched eyebrows
    ctx.strokeStyle = '#3b1d0a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bodyX + 2, bodyY + 11);
    ctx.lineTo(bodyX + 8.5, bodyY + 12.5);
    ctx.moveTo(bodyX + 17.5, bodyY + 11);
    ctx.lineTo(bodyX + 11, bodyY + 12.5);
    ctx.stroke();

    // Long slender nose + cheeky slightly-open smirk
    ctx.fillStyle = '#995929';
    rounded(ctx, bodyX + 7.5, bodyY + 19, 4, 7, 2);
    ctx.fill();
    ctx.fillStyle = '#3b1d0a';
    rounded(ctx, bodyX + 5.5, bodyY + 28, 9, 3.5, 1.5);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bodyX + 7, bodyY + 28.5, 6, 1.3);

    // --- 5. Long Skinny Front Arm + BIG WOODEN BASEBALL BAT! ---
    const shX = bodyX + 2;
    const shY = bodyY + 26;
    let handX = ox + 17;
    let handY = bodyY + 34;

    if (f === 2) {
      // Wind-up HIGH overhead!
      handX = ox + 24;
      handY = bodyY + 12;
    } else if (f === 3) {
      // SMASH forward & downward to the left!
      handX = ox + 13;
      handY = bodyY + 39;
    } else if (f === 1) {
      handX = ox + 19;
      handY = bodyY + 27;
    }

    // Skinny wooden arm
    ctx.strokeStyle = '#4a260e';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo((shX + handX) / 2, (shY + handY) / 2 + 3);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.strokeStyle = '#c4834c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo((shX + handX) / 2, (shY + handY) / 2 + 3);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Wooden Baseball Bat anchored cleanly in his hand
    ctx.save();
    ctx.translate(handX, handY);
    if (f === 2) {
      // Raised high behind/above head for dramatic windup
      ctx.rotate(0.55);
      drawBatShape(ctx, -3, -32);
    } else if (f === 3) {
      // Swung all the way down-left delivering the BARI/BONK!
      ctx.rotate(-1.45);
      drawBatShape(ctx, -3, -34);
    } else {
      // Carried upright/angled forward while sprinting
      ctx.rotate(f === 1 ? -0.35 : -0.15);
      drawBatShape(ctx, -3, -30);
    }
    ctx.restore();

    // Impact comic sparks on Frame 3 (SMASH!)
    if (f === 3) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(ox + 1, bodyY + 28, 4, 3);
      ctx.fillRect(ox + 4, bodyY + 46, 4, 3);
      ctx.fillRect(ox + 8, bodyY + 24, 3, 4);
    }
  }
}

function drawBatShape(ctx: Ctx, x: number, y: number): void {
  // Tapered wooden baseball bat (thick barrel at top, slim grip at bottom)
  ctx.fillStyle = '#d99b52';
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 32); // handle bottom
  ctx.lineTo(x + 5, y + 32);
  ctx.lineTo(x + 7.5, y + 4); // thick barrel right
  ctx.arc(x + 3, y + 4, 4.5, 0, Math.PI, true); // rounded top
  ctx.lineTo(x - 1.5, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5c3111';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Wood highlight on barrel
  ctx.fillStyle = '#f5d0a1';
  ctx.fillRect(x + 1, y + 5, 2, 16);
}

/**
 * Draws a 4-frame (`256 × 64`, each `64 × 64`) Cyber-Samurai Boss NPC:
 *  - Frame 0: Armored samurai combat stance (katana ready)
 *  - Frame 1: Plasma rifle / laser arm aimed forward
 *  - Frame 2: Wide glowing crimson-white Katana Slash swing!
 *  - Frame 3: Mid-air ambush leap / dodge dash pose
 */
function drawCyberBoss(ctx: Ctx): void {
  ctx.clearRect(0, 0, 256, 64);

  for (let f = 0; f < 4; f++) {
    const ox = f * 64;
    const bob = f === 1 ? 1 : f === 3 ? -3 : 0;

    // Flowing crimson neon samurai cape
    ctx.fillStyle = '#881337';
    ctx.beginPath();
    ctx.moveTo(ox + 34, 22 + bob);
    ctx.lineTo(ox + 54, 30 + bob + (f === 3 ? -6 : 0));
    ctx.lineTo(ox + 50, 52 + bob);
    ctx.lineTo(ox + 32, 48 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(ox + 44, 30 + bob, 4, 18);

    // Armored legs + greaves
    const legA = f === 3 ? -6 : f === 2 ? -5 : -2;
    const legB = f === 3 ? 6 : f === 2 ? 7 : 3;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(ox + 26 + legA, 44 + bob, 7, 16);
    ctx.fillRect(ox + 34 + legB, 44 + bob, 7, 16);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox + 26 + legA, 55 + bob, 8, 4);
    ctx.fillRect(ox + 34 + legB, 55 + bob, 8, 4);

    // Cyber-samurai chest armor + glowing core
    ctx.fillStyle = '#1e1b4b';
    rounded(ctx, ox + 22, 22 + bob, 22, 24, 5);
    ctx.fill();
    ctx.strokeStyle = '#ff3b6b';
    ctx.lineWidth = 1.6;
    rounded(ctx, ox + 22, 22 + bob, 22, 24, 5);
    ctx.stroke();
    // Shoulder pauldrons
    ctx.fillStyle = '#312e81';
    rounded(ctx, ox + 17, 21 + bob, 8, 9, 3);
    ctx.fill();
    rounded(ctx, ox + 40, 21 + bob, 8, 9, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(ox + 30, 28 + bob, 6, 5); // reactor emblem

    // Kabuto cyber-samurai helmet + glowing crimson visor (facing LEFT!)
    ctx.fillStyle = '#0f172a';
    rounded(ctx, ox + 23, 8 + bob, 20, 16, 5);
    ctx.fill();
    // Golden samurai helmet crest (kabuto horns)
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(ox + 32, 10 + bob);
    ctx.lineTo(ox + 22, 2 + bob);
    ctx.lineTo(ox + 27, 10 + bob);
    ctx.moveTo(ox + 34, 10 + bob);
    ctx.lineTo(ox + 44, 2 + bob);
    ctx.lineTo(ox + 39, 10 + bob);
    ctx.fill();
    // Fierce glowing crimson visor slit
    ctx.fillStyle = '#ff3b6b';
    ctx.fillRect(ox + 24, 15 + bob, 13, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 25, 16 + bob, 5, 2);

    // Weapons per stance!
    if (f === 1) {
      // Frame 1: Plasma Rifle / Laser Cannon aimed LEFT
      ctx.fillStyle = '#334155';
      ctx.fillRect(ox + 4, 28 + bob, 22, 7);
      ctx.fillStyle = '#ff3b6b';
      ctx.fillRect(ox + 2, 29 + bob, 6, 5);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(ox + 10, 30 + bob, 8, 2);
    } else if (f === 2) {
      // Frame 2: Dramatic glowing Neon Katana Slash!
      ctx.strokeStyle = '#ff3b6b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ox + 22, 32 + bob, 22, Math.PI * 0.65, Math.PI * 1.45);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox + 26, 30 + bob);
      ctx.lineTo(ox + 2, 16 + bob);
      ctx.stroke();
    } else {
      // Frames 0 & 3: Drawn glowing Neon Katana held diagonally
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ox + 24, 34 + bob);
      ctx.lineTo(ox + 6, 14 + bob);
      ctx.stroke();
      ctx.strokeStyle = '#ff3b6b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ox + 24, 34 + bob);
      ctx.lineTo(ox + 6, 14 + bob);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(ox + 22, 32 + bob, 5, 4); // katana hilt
    }
  }
}

function drawBossBullet(ctx: Ctx): void {
  ctx.clearRect(0, 0, 16, 16);
  circle(ctx, 8, 8, 7);
  ctx.fillStyle = '#ff3b6b';
  ctx.fill();
  circle(ctx, 8, 8, 4.5);
  ctx.fillStyle = '#fde047';
  ctx.fill();
  circle(ctx, 7, 7, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

/**
 * Redraws the live `TEX.hero` spritesheet in place using the player's current
 * built-in avatar palette OR their uploaded 2D pixelated photo.
 */
export function refreshHeroAvatarTexture(
  manager: Phaser.Textures.TextureManager,
  profile: PlayerProfile = profileManager.get(),
): void {
  if (!manager.exists(TEX.hero)) return;
  const tex = manager.get(TEX.hero) as Phaser.Textures.CanvasTexture;
  const ctx = tex.getContext?.();
  if (!ctx) return;

  if (profile.avatarMode === 'custom' && profile.customAvatarDataUrl && typeof Image !== 'undefined') {
    void loadImageFromDataUrl(profile.customAvatarDataUrl)
      .then((img) => {
        if (!manager.exists(TEX.hero)) return;
        drawStyledHeroSheet(ctx, profile, img);
        tex.refresh();
      })
      .catch(() => {
        drawStyledHeroSheet(ctx, { ...profile, avatarMode: 'builtin' }, null);
        tex.refresh();
      });
    return;
  }

  drawStyledHeroSheet(ctx, profile, null);
  tex.refresh();
}

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.tileDirt, 32, 32, drawDirt);
  makeCanvas(scene, TEX.tileGrass, 32, 32, drawGrassTop);
  makeCanvas(scene, TEX.tileOneway, 32, 32, drawOneway);
  makeCanvas(scene, TEX.phase0, 32, 32, (ctx) => drawPhaseBlock(ctx, 0));
  makeCanvas(scene, TEX.phase1, 32, 32, (ctx) => drawPhaseBlock(ctx, 1));
  makeCanvas(scene, TEX.shard, 24, 24, drawShard);
  makeCanvas(scene, TEX.checkpointOff, 32, 48, (ctx) => drawCheckpoint(ctx, false));
  makeCanvas(scene, TEX.checkpointOn, 32, 48, (ctx) => drawCheckpoint(ctx, true));
  makeCanvas(scene, TEX.laserEmitter, 32, 32, drawLaserEmitter);
  makeCanvas(scene, TEX.drone, 64, 32, drawDrone);
  makeCanvas(scene, TEX.sentinel, 64, 32, drawSentinel);
  makeCanvas(scene, TEX.trapPop, 32, 32, drawTrapPop);
  makeCanvas(scene, TEX.trapCrumble, 32, 32, drawTrapCrumble);
  makeCanvas(scene, TEX.trapDrop, 32, 32, drawTrapDrop);
  makeCanvas(scene, TEX.trapShift, 32, 32, drawTrapShift);
  makeCanvas(scene, TEX.firebird, 192, 48, drawFirebird);
  makeCanvas(scene, TEX.fireball, 32, 20, drawFireball);
  makeCanvas(scene, TEX.trapFakeDoor, 32, 48, drawTrapFakeDoor);
  makeCanvas(scene, TEX.trapLaunch, 32, 32, drawTrapLaunch);
  makeCanvas(scene, TEX.deathMark, 20, 20, drawDeathMark);
  makeCanvas(scene, TEX.tungtung, 288, 112, drawTungTung);
  makeCanvas(scene, TEX.boss, 256, 64, drawCyberBoss);
  makeCanvas(scene, TEX.bossBullet, 16, 16, drawBossBullet);
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Hero and walker are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    drawStyledHeroSheet(ctx, profileManager.get(), null);
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);
  refreshHeroAvatarTexture(scene.textures, profileManager.get());

  addStripFrames(scene, TEX.walker, 2, 32);
  addStripFrames(scene, TEX.drone, 2, 32);
  addStripFrames(scene, TEX.sentinel, 2, 32);
  addRectStripFrames(scene, TEX.firebird, 3, 64, 48);
  addRectStripFrames(scene, TEX.tungtung, 4, 72, 112);
  addStripFrames(scene, TEX.boss, 4, 64);
}

function addRectStripFrames(
  scene: Phaser.Scene,
  key: string,
  count: number,
  w: number,
  h: number,
): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * w, 0, w, h);
  }
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, size: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * size, 0, size, size);
  }
}
