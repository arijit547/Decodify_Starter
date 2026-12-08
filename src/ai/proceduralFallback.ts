import { seededRandom } from '@/utils/math';
import type { LevelDef, SpawnSpec, ThemeName } from '@/types';

const WIDTH = 88;
const HEIGHT = 16;
const FLOOR_ROW = 14;

/**
 * Deterministic, seeded lengthy procedural stage builder (`88` tiles, `6` modular
 * randomized chunks, `3` Signal Beacon Checkpoints, `3` Cipher Shards) used as the
 * guaranteed-playable offline fallback for `[G] AI Level Forge` (`EC-11`).
 */
export function buildProceduralFallbackLevel(seed = 1): LevelDef {
  const safeSeed = Math.abs(Math.floor(seed)) || 1;
  const rand = seededRandom(safeSeed);

  const grid: string[][] = Array.from({ length: HEIGHT }, () =>
    Array.from({ length: WIDTH }, () => '.'),
  );
  const objects: SpawnSpec[] = [];

  const setTile = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) {
      grid[y][x] = ch;
    }
  };

  const fillFloor = (startX: number, endX: number) => {
    for (let x = startX; x <= endX; x++) {
      setTile(x, FLOOR_ROW, '#');
      setTile(x, FLOOR_ROW + 1, '#');
    }
  };

  // Start deck (cols 0..9)
  fillFloor(0, 9);
  objects.push({
    type: 'npc.keeper',
    x: 5,
    y: FLOOR_ROW - 1,
    name: 'Oracle',
    lines: [
      `Lengthy Neural Vault #${safeSeed} synthesized (3 Checkpoints)!`,
      'Double Jump [SPACE x2], Dash [Shift/X], and flip Polarity [E].',
      'Watch out — the ground can split open beneath your feet!',
    ],
  });
  objects.push({ type: 'coin', x: 7, y: FLOOR_ROW - 1 });
  objects.push({ type: 'coin', x: 8, y: FLOOR_ROW - 1 });

  // Six lengthy randomized modular chunks (cols 10..75, each 11 tiles wide)
  const variants = ['phase-bridge', 'drone-chasm', 'sentinel-deck', 'laser-vault', 'sprint-deck'];
  const chosen: string[] = [];
  for (let i = 0; i < 6; i++) {
    const pick = variants[Math.floor(rand() * variants.length)] ?? 'phase-bridge';
    chosen.push(pick);
  }

  chosen.forEach((variant, index) => {
    const base = 10 + index * 11;
    const primaryBit: 0 | 1 = (safeSeed + index) % 2 === 0 ? 0 : 1;
    const altBit: 0 | 1 = primaryBit === 0 ? 1 : 0;
    const hasShard = index === 0 || index === 2 || index === 4;

    if (variant === 'phase-bridge') {
      fillFloor(base, base + 2);
      fillFloor(base + 8, base + 10);
      objects.push({ type: 'block.phase', x: base + 4, y: FLOOR_ROW - 1, bit: primaryBit });
      objects.push({ type: 'block.phase', x: base + 5, y: FLOOR_ROW - 1, bit: primaryBit });
      objects.push({ type: 'block.phase', x: base + 7, y: FLOOR_ROW - 2, bit: altBit });
      if (hasShard) objects.push({ type: 'pickup.shard', x: base + 7, y: FLOOR_ROW - 4 });
      objects.push({ type: 'coin', x: base + 4, y: FLOOR_ROW - 3 });
      objects.push({ type: 'coin', x: base + 5, y: FLOOR_ROW - 3 });
    } else if (variant === 'drone-chasm') {
      fillFloor(base, base + 2);
      fillFloor(base + 8, base + 10);
      setTile(base + 4, FLOOR_ROW - 4, '=');
      setTile(base + 5, FLOOR_ROW - 4, '=');
      setTile(base + 6, FLOOR_ROW - 4, '=');
      objects.push({ type: 'block.phase', x: base + 4, y: FLOOR_ROW - 1, bit: primaryBit });
      objects.push({
        type: 'enemy.hover',
        x: base + 6,
        y: FLOOR_ROW - 2,
        axis: 'x',
        span: 2.5,
        speed: 2.1,
      });
      if (hasShard) objects.push({ type: 'pickup.shard', x: base + 5, y: FLOOR_ROW - 5 });
      objects.push({ type: 'coin', x: base + 4, y: FLOOR_ROW - 5 });
      objects.push({ type: 'coin', x: base + 6, y: FLOOR_ROW - 5 });
    } else if (variant === 'sentinel-deck') {
      fillFloor(base, base + 10);
      setTile(base + 3, FLOOR_ROW - 3, '=');
      setTile(base + 4, FLOOR_ROW - 3, '=');
      setTile(base + 5, FLOOR_ROW - 3, '=');
      setTile(base + 6, FLOOR_ROW - 3, '=');
      objects.push({
        type: 'enemy.sentinel',
        x: base + 5,
        y: FLOOR_ROW - 1,
        shieldBit: primaryBit,
      });
      if (hasShard) objects.push({ type: 'pickup.shard', x: base + 5, y: FLOOR_ROW - 5 });
      objects.push({ type: 'coin', x: base + 3, y: FLOOR_ROW - 4 });
      objects.push({ type: 'coin', x: base + 6, y: FLOOR_ROW - 4 });
    } else if (variant === 'sprint-deck') {
      // Wide flat solid deck ideal for randomized physical Devil traps & splitting pits!
      fillFloor(base, base + 10);
      setTile(base + 4, FLOOR_ROW - 4, '=');
      setTile(base + 5, FLOOR_ROW - 4, '=');
      setTile(base + 6, FLOOR_ROW - 4, '=');
      if (hasShard) objects.push({ type: 'pickup.shard', x: base + 5, y: FLOOR_ROW - 5 });
      objects.push({ type: 'coin', x: base + 4, y: FLOOR_ROW - 5 });
      objects.push({ type: 'coin', x: base + 6, y: FLOOR_ROW - 5 });
    } else {
      fillFloor(base, base + 10);
      setTile(base + 2, FLOOR_ROW - 1, 'S');
      setTile(base + 4, FLOOR_ROW - 5, '=');
      setTile(base + 5, FLOOR_ROW - 5, '=');
      setTile(base + 6, FLOOR_ROW - 5, '=');
      objects.push({
        type: 'hazard.pulse',
        x: base + 5,
        y: FLOOR_ROW - 1,
        periodMs: 2200,
        activeMs: 800,
        offsetMs: index * 350,
        heightTiles: 3,
      });
      if (hasShard) objects.push({ type: 'pickup.shard', x: base + 5, y: FLOOR_ROW - 6 });
      objects.push({ type: 'coin', x: base + 4, y: FLOOR_ROW - 6 });
      objects.push({ type: 'coin', x: base + 6, y: FLOOR_ROW - 6 });
    }

    // Place 3 well-spaced Signal Beacon Checkpoints across the lengthy run!
    if (index === 1 || index === 3 || index === 5) {
      fillFloor(base + 8, base + 10);
      objects.push({ type: 'checkpoint', x: base + 9, y: FLOOR_ROW - 1 });
    }
  });

  // Goal deck (cols 76..87)
  fillFloor(76, WIDTH - 1);
  objects.push({ type: 'enemy.walker', x: 79, y: FLOOR_ROW - 1 });
  objects.push({ type: 'goal', x: WIDTH - 3, y: FLOOR_ROW - 1 });

  const theme: ThemeName = safeSeed % 3 === 0 ? 'dusk' : safeSeed % 2 === 0 ? 'cyber' : 'core';

  return {
    id: 'ai-vault',
    world: 3,
    name: `Neural Vault #${safeSeed}`,
    theme,
    playerStart: { x: 2, y: FLOOR_ROW - 1 },
    legend: {
      '#': 'solid',
      '=': 'oneway',
      '^': 'spike',
      S: 'spring',
    },
    map: grid.map((row) => row.join('')),
    objects,
    hint: `AI Forge Seed #${safeSeed} (3 Checkpoints) — Double Jump [SPACE x2], Dash [Shift/X], watch the floor!`,
  };
}
