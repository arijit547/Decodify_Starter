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

/**
 * Draws the 8-frame (`256 x 32`) animated 2D playable hero spritesheet using
 * either one of the 6 built-in avatars OR the player's uploaded 2D pixelated photo.
 */
export function drawStyledHeroSheet(
  ctx: CanvasRenderingContext2D,
  profile: PlayerProfile,
  customImg?: HTMLImageElement | null,
): void {
  const preset = getBuiltInAvatar(profile.avatarId);
  const useCustom = profile.avatarMode === 'custom' && Boolean(customImg);
  const frameSize = 32;

  ctx.imageSmoothingEnabled = false;

  for (let index = 0; index < 8; index++) {
    const ox = index * frameSize;
    ctx.save();
    ctx.clearRect(ox, 0, frameSize, frameSize);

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
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (index === 6) {
      offA = -8;
      offB = 4;
    } else if (hurt) {
      footA = 25;
      footB = 25;
      offA = -8;
      offB = 4;
    }

    // Shoes
    ctx.fillStyle = '#1f2433';
    roundedRect(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    roundedRect(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();

    if (useCustom && customImg) {
      // Compact cyber torso underneath the custom 2D pixelated photo head
      ctx.fillStyle = preset.bodyDark;
      roundedRect(ctx, ox + 9, 18 + bob, 14, 9, 3);
      ctx.fill();
      ctx.fillStyle = preset.scarf;
      ctx.fillRect(ox + 9, 18 + bob, 14, 3);
      ctx.fillRect(ox + 21, 19 + bob, 5, 3);

      // Arms
      ctx.fillStyle = preset.accent;
      if (index === 5) {
        roundedRect(ctx, ox + 5, 13 + bob, 4, 7, 2);
        ctx.fill();
      } else {
        roundedRect(ctx, ox + 5, 18 + bob, 4, 6, 2);
        ctx.fill();
        roundedRect(ctx, ox + 23, 18 + bob, 4, 6, 2);
        ctx.fill();
      }

      // Uploaded photo rendered as crisp 18x18 pixel-art character head!
      const headX = ox + 7;
      const headY = 1 + bob;
      ctx.fillStyle = '#070d19';
      ctx.fillRect(headX - 1, headY - 1, 20, 20);
      ctx.drawImage(customImg, headX, headY, 18, 18);
      ctx.strokeStyle = hurt ? '#ff3b6b' : preset.accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(headX - 0.5, headY - 0.5, 19, 19);

      if (hurt) {
        ctx.fillStyle = 'rgba(255, 59, 107, 0.45)';
        ctx.fillRect(headX, headY, 18, 18);
      }

      ctx.restore();
      continue;
    }

    // Built-in cyber hero body
    ctx.fillStyle = preset.body;
    roundedRect(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.fill();
    ctx.fillStyle = preset.bodyDark;
    roundedRect(ctx, ox + 8, 21 + bob, 16, 6, 5);
    ctx.fill();

    // Scarf / belt
    ctx.fillStyle = preset.scarf;
    roundedRect(ctx, ox + 8, 16 + bob, 16, 4, 2);
    ctx.fill();
    ctx.fillRect(ox + 21, 18 + bob, 5, 3);

    // Distinctive pixel headgear per built-in avatar
    if (preset.headgear === 'horns') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(ox + 9, 8 + bob);
      ctx.lineTo(ox + 6, 2 + bob);
      ctx.lineTo(ox + 13, 7 + bob);
      ctx.moveTo(ox + 23, 8 + bob);
      ctx.lineTo(ox + 26, 2 + bob);
      ctx.lineTo(ox + 19, 7 + bob);
      ctx.fill();
    } else if (preset.headgear === 'crown') {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(ox + 10, 4 + bob, 12, 3);
      ctx.fillRect(ox + 10, 2 + bob, 2, 3);
      ctx.fillRect(ox + 15, 1 + bob, 2, 4);
      ctx.fillRect(ox + 20, 2 + bob, 2, 3);
    } else if (preset.headgear === 'halo') {
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + 10, 2 + bob, 12, 3);
    } else if (preset.headgear === 'antenna') {
      ctx.fillStyle = '#6ee7b7';
      ctx.fillRect(ox + 15, 2 + bob, 2, 5);
      ctx.fillRect(ox + 14, 1 + bob, 4, 2);
    } else if (preset.headgear === 'bandana') {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(ox + 8, 8 + bob, 16, 3);
      ctx.fillRect(ox + 23, 9 + bob, 5, 2);
    }

    // Cyber visor + glowing eyes
    ctx.fillStyle = preset.visor;
    roundedRect(ctx, ox + 10, 10 + bob, 13, 6, 2.5);
    ctx.fill();
    if (hurt) {
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 1.4;
      [13.5, 19.5].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.5, 11.5 + bob);
        ctx.lineTo(ox + x + 1.5, 14.5 + bob);
        ctx.moveTo(ox + x + 1.5, 11.5 + bob);
        ctx.lineTo(ox + x - 1.5, 14.5 + bob);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = preset.eye;
      ctx.fillRect(ox + 12, 11.6 + bob, 3, 2.6);
      ctx.fillRect(ox + 18, 11.6 + bob, 3, 2.6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + 12.5, 11.6 + bob, 1, 1);
      ctx.fillRect(ox + 18.5, 11.6 + bob, 1, 1);
    }

    // Arms
    ctx.fillStyle = preset.body;
    if (index === 5) {
      roundedRect(ctx, ox + 5, 10 + bob, 4, 8, 2);
      ctx.fill();
    } else {
      roundedRect(ctx, ox + 5, 15 + bob, 4, 7, 2);
      ctx.fill();
      roundedRect(ctx, ox + 23, 15 + bob, 4, 7, 2);
      ctx.fill();
    }

    // Outline
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = 1;
    roundedRect(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.stroke();

    ctx.restore();
  }
}

const portraitCache = new Map<string, string>();

/** Renders a crisp 64×64 pixel-art portrait data URL for any built-in avatar. */
export function renderBuiltInPortraitDataUrl(avatarId: BuiltInAvatarId): string {
  const cached = portraitCache.get(avatarId);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const sheet = document.createElement('canvas');
  sheet.width = 256;
  sheet.height = 32;
  const sctx = sheet.getContext('2d');
  if (!sctx) return '';

  const fakeProfile: PlayerProfile = {
    name: 'BIT',
    avatarMode: 'builtin',
    avatarId,
    pixelResolution: 16,
    pixelStyle: 'true',
    settings: { sfxEnabled: true, musicEnabled: true, screenShake: true, trapChaos: 'devil' },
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
  octx.drawImage(sheet, 0, 0, 32, 32, 4, 4, 56, 56);
  octx.strokeStyle = preset.accent;
  octx.lineWidth = 3;
  octx.strokeRect(1.5, 1.5, 61, 61);

  const url = out.toDataURL('image/png');
  portraitCache.set(avatarId, url);
  return url;
}
