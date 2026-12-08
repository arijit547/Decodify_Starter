import {
  getBuiltInAvatar,
  type BuiltInAvatarId,
  type PixelResolution,
  type PixelStyle,
  type PlayerProfile,
} from '@/systems/ProfileManager';

const CYBER_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [10, 16, 32],
  [26, 38, 68],
  [34, 211, 238],
  [6, 182, 212],
  [244, 63, 142],
  [192, 132, 252],
  [124, 58, 237],
  [52, 211, 153],
  [255, 209, 102],
  [249, 115, 22],
  [248, 250, 252],
  [148, 163, 184],
];

const GAMEBOY_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [15, 56, 15],
  [48, 98, 48],
  [139, 172, 15],
  [155, 188, 15],
];

export function nearestPaletteColor(
  r: number,
  g: number,
  b: number,
  palette: ReadonlyArray<readonly [number, number, number]>,
): readonly [number, number, number] {
  let best = palette[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const color of palette) {
    const dr = r - color[0];
    const dg = g - color[1];
    const db = b - color[2];
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = color;
    }
  }
  return best;
}

/**
 * Quantizes an RGBA pixel buffer into crisp 2D retro pixel-art colors.
 * Pure function (Node-testable) operating on `Uint8ClampedArray`.
 */
export function quantizePixelBuffer(
  data: Uint8ClampedArray,
  style: PixelStyle,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 40) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
      continue;
    }

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    if (style === 'cyber') {
      const [nr, ng, nb] = nearestPaletteColor(r, g, b, CYBER_PALETTE);
      out[i] = nr;
      out[i + 1] = ng;
      out[i + 2] = nb;
      out[i + 3] = 255;
    } else if (style === 'gameboy') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const idx = lum < 64 ? 0 : lum < 128 ? 1 : lum < 192 ? 2 : 3;
      const [nr, ng, nb] = GAMEBOY_PALETTE[idx];
      out[i] = nr;
      out[i + 1] = ng;
      out[i + 2] = nb;
      out[i + 3] = 255;
    } else {
      // Crisp 6-level retro 16-bit posterization + gentle contrast lift
      const quant = (v: number) => Math.min(255, Math.round(v / 42) * 42);
      out[i] = quant(r);
      out[i + 1] = quant(g);
      out[i + 2] = quant(b);
      out[i + 3] = 255;
    }
  }
  return out;
}

export interface PixelifyResult {
  /** Compact square pixel-art PNG data URL (`res x res`) saved in profile storage. */
  pixelDataUrl: string;
  /** Crisp nearest-neighbor 96x96 preview data URL for immediate UI display. */
  previewDataUrl: string;
}

/**
 * Converts any uploaded image file or `HTMLImageElement` into a centered 2D pixel-art avatar.
 */
export function pixelifyImageElement(
  img: HTMLImageElement,
  resolution: PixelResolution = 16,
  style: PixelStyle = 'true',
): PixelifyResult {
  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const side = Math.min(srcW, srcH);
  const sx = Math.floor((srcW - side) / 2);
  const sy = Math.floor((srcH - side) / 2);

  const tiny = document.createElement('canvas');
  tiny.width = resolution;
  tiny.height = resolution;
  const tctx = tiny.getContext('2d');
  if (!tctx) {
    return { pixelDataUrl: '', previewDataUrl: '' };
  }
  tctx.imageSmoothingEnabled = true;
  tctx.drawImage(img, sx, sy, side, side, 0, 0, resolution, resolution);

  const raw = tctx.getImageData(0, 0, resolution, resolution);
  const quantized = quantizePixelBuffer(raw.data, style);
  const nextImg = new ImageData(new Uint8ClampedArray(quantized), resolution, resolution);
  tctx.putImageData(nextImg, 0, 0);

  // Add subtle 1px pixel-art border frame around outer corners for crisp sprite silhouette
  tctx.strokeStyle = 'rgba(7, 13, 25, 0.85)';
  tctx.lineWidth = 1;
  tctx.strokeRect(0.5, 0.5, resolution - 1, resolution - 1);

  const pixelDataUrl = tiny.toDataURL('image/png');

  // Upscaled crisp preview (nearest-neighbor)
  const preview = document.createElement('canvas');
  preview.width = 96;
  preview.height = 96;
  const pctx = preview.getContext('2d');
  if (pctx) {
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(tiny, 0, 0, 96, 96);
  }

  return {
    pixelDataUrl,
    previewDataUrl: preview.toDataURL('image/png'),
  };
}

export function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });
}

export function readFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Invalid file payload'));
        return;
      }
      loadImageFromDataUrl(reader.result).then(resolve, reject);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export const HERO_SPRITE_SIZE = 48;

/**
 * Dedicated high-detail `48 × 48` pixel-art renderer for the signature
 * **Cyberpunk Neo** runner (spiky cyan-rimmed dark-violet hair, glowing cyan
 * forehead goggles, long billowing crimson scarf, cyan shoulder orb & backpack,
 * blue fingerless cyber gloves, neon leg stripe, and glowing cyan high-top boots).
 */
function drawCyberpunkNeoFrame(ctx: CanvasRenderingContext2D, ox: number, index: number): void {
  const isRun = index >= 1 && index <= 4;
  const phase = isRun ? index - 1 : 0;
  const bob = isRun ? ([0, -1, 0, -1][phase] ?? 0) : 0;
  const jump = index === 5;
  const fall = index === 6;
  const hurt = index === 7;

  // Dynamic anime run stride & scarf flutter
  const strideF = isRun ? ([5, 1, -4, 0][phase] ?? 0) : jump ? 4 : fall ? 5 : hurt ? 4 : 1;
  const strideB = isRun ? ([-5, 0, 5, -1][phase] ?? 0) : jump ? -4 : fall ? -4 : hurt ? -3 : -2;
  const liftF = isRun ? ([1, 3, 0, 2][phase] ?? 0) : jump ? 5 : fall ? 1 : 0;
  const liftB = isRun ? ([3, 0, 2, 1][phase] ?? 0) : jump ? 3 : fall ? 2 : 0;
  const armF = isRun ? ([-3, 1, 4, 0][phase] ?? 0) : jump ? -5 : fall ? 4 : 2;
  const scarfWave = isRun ? ([0, -2, -1, 1][phase] ?? 0) : jump ? 3 : fall ? -3 : 0;

  // --- 1. Long Billowing Crimson Scarf Tail (behind body) ---
  ctx.fillStyle = '#9f1239';
  ctx.beginPath();
  ctx.moveTo(ox + 20, 21 + bob);
  ctx.lineTo(ox + 11, 18 + bob + scarfWave);
  ctx.lineTo(ox + 2, 22 + bob + scarfWave * 1.4);
  ctx.lineTo(ox + 5, 26 + bob + scarfWave * 1.2);
  ctx.lineTo(ox + 13, 23 + bob + scarfWave * 0.5);
  ctx.lineTo(ox + 21, 24 + bob);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.moveTo(ox + 20, 20 + bob);
  ctx.lineTo(ox + 11, 17 + bob + scarfWave);
  ctx.lineTo(ox + 3, 20 + bob + scarfWave * 1.3);
  ctx.lineTo(ox + 7, 23 + bob + scarfWave);
  ctx.lineTo(ox + 14, 21 + bob + scarfWave * 0.5);
  ctx.lineTo(ox + 21, 23 + bob);
  ctx.closePath();
  ctx.fill();

  // --- 2. Glowing Cyber Backpack ---
  ctx.fillStyle = '#141936';
  roundedRect(ctx, ox + 13, 22 + bob, 6, 9, 2);
  ctx.fill();
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(ox + 14, 24 + bob, 2, 4);
  ctx.fillStyle = '#a5f3fc';
  ctx.fillRect(ox + 14, 24 + bob, 1, 2);

  // --- 3. Back Leg + Neon Sneaker ---
  const bLegX = ox + 18 + strideB;
  const bLegY = 33 + bob - liftB;
  ctx.fillStyle = '#11132b';
  ctx.fillRect(bLegX, bLegY, 5, 9);
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(bLegX - 1, bLegY + 7, 7, 4);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(bLegX - 1, bLegY + 10, 8, 2); // glowing cyan sole

  // --- 4. Front Leg with Neon Cyan Thigh Stripe + High-Top Sneaker ---
  const fLegX = ox + 24 + strideF;
  const fLegY = 33 + bob - liftF;
  ctx.fillStyle = '#1d1c42';
  ctx.fillRect(fLegX, fLegY, 6, 9);
  // Iconic cyan neon leg stripe
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(fLegX + 2, fLegY + 2, 2, 4);
  // High-top cyber sneaker
  ctx.fillStyle = '#252652';
  ctx.fillRect(fLegX, fLegY + 7, 8, 4);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(fLegX + 5, fLegY + 8, 3, 2); // white toe cap
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(fLegX, fLegY + 10, 9, 2); // glowing cyan sole
  ctx.fillStyle = '#a5f3fc';
  ctx.fillRect(fLegX + 1, fLegY + 7, 3, 1); // ankle strap glow

  // --- 5. Dark Cyber Jacket Torso + Red Core Accent ---
  ctx.fillStyle = '#171a38';
  roundedRect(ctx, ox + 18, 21 + bob, 12, 13, 3);
  ctx.fill();
  // Red chest panel + glowing cyan waist emblem
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(ox + 21, 26 + bob, 6, 4);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(ox + 23, 29 + bob, 3, 3);
  ctx.fillStyle = '#a5f3fc';
  ctx.fillRect(ox + 24, 30 + bob, 1, 1);

  // Scarf wrap around neck
  ctx.fillStyle = '#e11d48';
  roundedRect(ctx, ox + 18, 19 + bob, 14, 4, 2);
  ctx.fill();
  ctx.fillStyle = '#fb7185';
  ctx.fillRect(ox + 20, 19 + bob, 9, 1);

  // --- 6. Spiky Dark-Violet Hair with Electric Cyan Rim-Light ---
  // Outer electric cyan rim-light spikes!
  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.moveTo(ox + 15, 16 + bob);
  ctx.lineTo(ox + 9, 12 + bob);
  ctx.lineTo(ox + 14, 10 + bob);
  ctx.lineTo(ox + 10, 6 + bob);
  ctx.lineTo(ox + 17, 6 + bob);
  ctx.lineTo(ox + 16, 2 + bob);
  ctx.lineTo(ox + 23, 4 + bob);
  ctx.lineTo(ox + 26, 1 + bob);
  ctx.lineTo(ox + 30, 5 + bob);
  ctx.lineTo(ox + 33, 6 + bob);
  ctx.lineTo(ox + 32, 13 + bob);
  ctx.lineTo(ox + 18, 17 + bob);
  ctx.closePath();
  ctx.fill();

  // Inner dark violet-indigo hair mass
  ctx.fillStyle = '#231347';
  ctx.beginPath();
  ctx.moveTo(ox + 16, 16 + bob);
  ctx.lineTo(ox + 11, 12 + bob);
  ctx.lineTo(ox + 16, 10 + bob);
  ctx.lineTo(ox + 12, 7 + bob);
  ctx.lineTo(ox + 18, 7 + bob);
  ctx.lineTo(ox + 18, 3 + bob);
  ctx.lineTo(ox + 23, 5 + bob);
  ctx.lineTo(ox + 26, 3 + bob);
  ctx.lineTo(ox + 30, 6 + bob);
  ctx.lineTo(ox + 32, 12 + bob);
  ctx.lineTo(ox + 19, 17 + bob);
  ctx.closePath();
  ctx.fill();

  // --- 7. Anime Side-Profile Face + Sharp Blue Eye ---
  ctx.fillStyle = '#f6b888';
  roundedRect(ctx, ox + 21, 11 + bob, 11, 9, 3);
  ctx.fill();
  // Ear + cheek shading
  ctx.fillStyle = '#e09664';
  ctx.fillRect(ox + 20, 14 + bob, 2, 3);
  ctx.fillRect(ox + 22, 18 + bob, 7, 2);
  // Dark hair bangs framing brow
  ctx.fillStyle = '#1b0f38';
  ctx.fillRect(ox + 20, 10 + bob, 6, 4);
  ctx.fillRect(ox + 24, 10 + bob, 8, 2);

  if (hurt) {
    ctx.strokeStyle = '#ff3b6b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ox + 26, 13 + bob);
    ctx.lineTo(ox + 30, 16 + bob);
    ctx.moveTo(ox + 30, 13 + bob);
    ctx.lineTo(ox + 26, 16 + bob);
    ctx.stroke();
  } else {
    // Determined bright cyan anime eye
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 26, 13 + bob, 4, 3);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(ox + 28, 13 + bob, 2, 3);
    ctx.fillStyle = '#071024';
    ctx.fillRect(ox + 29, 14 + bob, 1, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 28, 13 + bob, 1, 1);
    // Crisp determined mouth
    ctx.fillStyle = '#9a5438';
    ctx.fillRect(ox + 29, 18 + bob, 2, 1);
  }

  // --- 8. Iconic White-Framed Glowing Cyan Cyber Goggles on Forehead! ---
  // Strap wrapping around hair
  ctx.fillStyle = '#334155';
  ctx.fillRect(ox + 18, 8 + bob, 8, 3);
  // White/silver goggle housing
  ctx.fillStyle = '#f1f5f9';
  roundedRect(ctx, ox + 24, 6 + bob, 10, 6, 2);
  ctx.fill();
  // Glowing cyan glass lenses
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(ox + 25, 7 + bob, 8, 4);
  ctx.fillStyle = '#67e8f9';
  ctx.fillRect(ox + 26, 7 + bob, 5, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + 27, 7 + bob, 2, 1);

  // --- 9. Glowing Cyan Circular Shoulder Pauldron + Blue Cyber Glove Arm ---
  const armX = ox + 23 + Math.round(armF * 0.7);
  const armY = jump ? 19 + bob : 24 + bob;
  // Upper arm sleeve (dark + crimson cuff)
  ctx.fillStyle = '#252652';
  ctx.fillRect(ox + 22, 22 + bob, 5, 6);
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(armX, armY + 1, 5, 3);
  // Blue fingerless cyber glove + skin fist
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(armX + 4, armY + 1, 4, 4);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(armX + 5, armY + 2, 2, 2);
  ctx.fillStyle = '#f6b888';
  ctx.fillRect(armX + 7, armY + 1, 3, 4);

  // Glowing shoulder orb (centerpiece cyber detail)
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(ox + 23.5, 24 + bob, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.arc(ox + 23.5, 24 + bob, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ecfeff';
  ctx.fillRect(ox + 22.5, 22.8 + bob, 1.5, 1.5);
}

/**
 * Draws the 8-frame (`384 x 48`) animated full-human 2D playable hero spritesheet
 * (distinct head, hair/face or uploaded 2D pixelated photo, neck, cyber jacket torso,
 * articulated swinging arms/hands, and striding legs/sneakers).
 */
export function drawStyledHeroSheet(
  ctx: CanvasRenderingContext2D,
  profile: PlayerProfile,
  customImg?: HTMLImageElement | null,
): void {
  const preset = getBuiltInAvatar(profile.avatarId);
  const useCustom = profile.avatarMode === 'custom' && Boolean(customImg);
  const frameSize = HERO_SPRITE_SIZE;

  ctx.imageSmoothingEnabled = false;

  for (let index = 0; index < 8; index++) {
    const ox = index * frameSize;
    ctx.save();
    ctx.clearRect(ox, 0, frameSize, frameSize);

    if (!useCustom && profile.avatarId === 'cyberpunk') {
      drawCyberpunkNeoFrame(ctx, ox, index);
      ctx.restore();
      continue;
    }

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? -1 : 0;
    const hurt = index === 7;
    const jump = index === 5;
    const fall = index === 6;

    // Articulated human stride & arm swing poses per frame
    const legSwing = isRun ? ([4, 0, -4, 0][phase] ?? 0) : jump ? 3 : fall ? 5 : hurt ? 4 : 0;
    const legLiftA = isRun ? ([0, 2, 0, 0][phase] ?? 0) : jump ? 4 : 0;
    const legLiftB = isRun ? ([0, 0, 0, 2][phase] ?? 0) : jump ? 2 : 0;
    const armSwing = isRun ? ([-4, 0, 4, 0][phase] ?? 0) : jump ? -6 : fall ? 5 : 0;

    // --- 1. Back Arm (human sleeve + hand) ---
    const backArmX = ox + 17 - Math.round(armSwing * 0.8);
    const backArmY = jump ? 17 + bob : 22 + bob;
    ctx.fillStyle = preset.bodyDark;
    ctx.fillRect(backArmX, backArmY, 4, 9);
    ctx.fillStyle = preset.skin;
    ctx.fillRect(backArmX, backArmY + 8, 4, 3);

    // --- 2. Back Leg (human trouser + sneaker) ---
    const backLegX = ox + 19 - legSwing;
    const backLegY = 33 + bob - legLiftB;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(backLegX, backLegY, 5, 9);
    ctx.fillStyle = preset.shoes;
    ctx.fillRect(backLegX, backLegY + 8, 7, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(backLegX, backLegY + 11, 7, 1);

    // --- 3. Front Leg (human trouser + sneaker) ---
    const frontLegX = ox + 24 + legSwing;
    const frontLegY = 33 + bob - legLiftA;
    ctx.fillStyle = preset.pants;
    ctx.fillRect(frontLegX, frontLegY, 5, 9);
    ctx.fillStyle = preset.shoes;
    ctx.fillRect(frontLegX, frontLegY + 8, 7, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(frontLegX, frontLegY + 11, 7, 1);

    // --- 4. Human Torso (jacket, collar, zipper, belt & scarf) ---
    ctx.fillStyle = preset.body;
    roundedRect(ctx, ox + 17, 20 + bob, 14, 14, 3);
    ctx.fill();
    // Jacket shadow & side shading
    ctx.fillStyle = preset.bodyDark;
    ctx.fillRect(ox + 17, 29 + bob, 14, 5);
    // Center cyber zipper / emblem
    ctx.fillStyle = preset.accent;
    ctx.fillRect(ox + 23, 22 + bob, 2, 10);
    // Waist belt + buckle
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(ox + 17, 32 + bob, 14, 2);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(ox + 23, 32 + bob, 3, 2);
    // Flowing scarf collar
    ctx.fillStyle = preset.scarf;
    ctx.fillRect(ox + 16, 19 + bob, 16, 3);
    ctx.fillRect(ox + 11, 20 + bob + (isRun ? phase % 2 : 0), 6, 3);

    // --- 5. Human Neck ---
    ctx.fillStyle = preset.skin;
    ctx.fillRect(ox + 21, 16 + bob, 6, 4);

    // --- 6. Human Head (Built-in detailed human face + hair OR Uploaded 2D Pixelated Photo!) ---
    if (useCustom && customImg) {
      const headX = ox + 15;
      const headY = 1 + bob;
      ctx.fillStyle = '#070d19';
      ctx.fillRect(headX - 1, headY - 1, 20, 19);
      ctx.drawImage(customImg, headX, headY, 18, 17);
      ctx.strokeStyle = hurt ? '#ff3b6b' : preset.accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(headX - 0.5, headY - 0.5, 19, 18);
      if (hurt) {
        ctx.fillStyle = 'rgba(255, 59, 107, 0.45)';
        ctx.fillRect(headX, headY, 18, 17);
      }
    } else {
      // Human face shape + ear
      ctx.fillStyle = preset.skin;
      roundedRect(ctx, ox + 17, 5 + bob, 14, 13, 4);
      ctx.fill();
      ctx.fillRect(ox + 16, 10 + bob, 2, 3); // ear

      // Stylized human hair crown + bangs
      ctx.fillStyle = preset.hair;
      roundedRect(ctx, ox + 16, 3 + bob, 16, 6, 3);
      ctx.fill();
      ctx.fillRect(ox + 16, 6 + bob, 3, 5); // sideburn/back hair
      ctx.fillRect(ox + 19, 2 + bob, 4, 2); // spiky hair tuft
      ctx.fillRect(ox + 25, 2 + bob, 4, 2);

      // Headgear per human character
      if (preset.headgear === 'horns') {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(ox + 17, 1 + bob, 3, 3);
        ctx.fillRect(ox + 28, 1 + bob, 3, 3);
      } else if (preset.headgear === 'crown') {
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(ox + 18, 1 + bob, 12, 3);
        ctx.fillRect(ox + 23, 0 + bob, 2, 2);
      } else if (preset.headgear === 'halo') {
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ox + 18, 0.5 + bob, 12, 2.5);
      } else if (preset.headgear === 'antenna') {
        ctx.fillStyle = '#6ee7b7';
        ctx.fillRect(ox + 15, 7 + bob, 2, 5); // cyber headset
        ctx.fillRect(ox + 15, 11 + bob, 5, 2); // mic boom
      } else if (preset.headgear === 'bandana') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(ox + 16, 6 + bob, 16, 3);
        ctx.fillRect(ox + 11, 7 + bob, 5, 2); // bandana tails
        // Lower ninja face mask
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(ox + 18, 13 + bob, 13, 5);
      }

      // Expressive human eyes / cyber shades + mouth
      if (hurt) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.4;
        [21.5, 27.5].forEach((ex) => {
          ctx.beginPath();
          ctx.moveTo(ox + ex - 1.5, 9.5 + bob);
          ctx.lineTo(ox + ex + 1.5, 12.5 + bob);
          ctx.moveTo(ox + ex + 1.5, 9.5 + bob);
          ctx.lineTo(ox + ex - 1.5, 12.5 + bob);
          ctx.stroke();
        });
      } else {
        // White sclera + colored iris + highlight
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox + 20, 9 + bob, 4, 3);
        ctx.fillRect(ox + 26, 9 + bob, 4, 3);
        ctx.fillStyle = preset.visor;
        ctx.fillRect(ox + 22, 9 + bob, 2, 3);
        ctx.fillRect(ox + 28, 9 + bob, 2, 3);
        ctx.fillStyle = preset.eye;
        ctx.fillRect(ox + 22, 10 + bob, 1, 1);
        ctx.fillRect(ox + 28, 10 + bob, 1, 1);
        // Subtle smile (hidden if ninja mask)
        if (preset.headgear !== 'bandana') {
          ctx.fillStyle = '#9a5b3c';
          ctx.fillRect(ox + 23, 14 + bob, 4, 1);
        }
      }
    }

    // --- 7. Front Arm (human sleeve + hand) ---
    const frontArmX = ox + 26 + Math.round(armSwing * 0.85);
    const frontArmY = jump ? 16 + bob : 22 + bob;
    ctx.fillStyle = preset.body;
    ctx.fillRect(frontArmX, frontArmY, 4, 9);
    ctx.fillStyle = preset.skin;
    ctx.fillRect(frontArmX, frontArmY + 8, 4, 3);

    // Subtle crisp dark outline around jacket
    ctx.strokeStyle = 'rgba(7, 13, 25, 0.55)';
    ctx.lineWidth = 1;
    roundedRect(ctx, ox + 17, 20 + bob, 14, 14, 3);
    ctx.stroke();

    ctx.restore();
  }
}

const portraitCache = new Map<string, string>();

/** Renders a crisp 64×64 full-human pixel-art portrait data URL for any built-in avatar. */
export function renderBuiltInPortraitDataUrl(avatarId: BuiltInAvatarId): string {
  const cached = portraitCache.get(avatarId);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const sheet = document.createElement('canvas');
  sheet.width = HERO_SPRITE_SIZE * 8;
  sheet.height = HERO_SPRITE_SIZE;
  const sctx = sheet.getContext('2d');
  if (!sctx) return '';

  const fakeProfile: PlayerProfile = {
    name: 'BIT',
    avatarMode: 'builtin',
    avatarId,
    pixelResolution: 16,
    pixelStyle: 'true',
    settings: {
      sfxEnabled: true,
      musicEnabled: true,
      musicMode: 'adaptive',
      screenShake: true,
      trapChaos: 'devil',
    },
  };
  drawStyledHeroSheet(sctx, fakeProfile, null);

  const out = document.createElement('canvas');
  out.width = 64;
  out.height = 64;
  const octx = out.getContext('2d');
  if (!octx) return '';

  const preset = getBuiltInAvatar(avatarId);
  octx.fillStyle = '#091529';
  octx.fillRect(0, 0, 64, 64);
  octx.imageSmoothingEnabled = false;
  octx.drawImage(sheet, 0, 0, HERO_SPRITE_SIZE, HERO_SPRITE_SIZE, 2, 2, 60, 60);
  octx.strokeStyle = preset.accent;
  octx.lineWidth = 3;
  octx.strokeRect(1.5, 1.5, 61, 61);

  const url = out.toDataURL('image/png');
  portraitCache.set(avatarId, url);
  return url;
}
