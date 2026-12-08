import { seededRandom } from '@/utils/math';
import type { LevelDef, SpawnSpec, ThemeName } from '@/types';

const WIDTH = 48;
const HEIGHT = 16;
const FLOOR_ROW = 14;

/**
 * Deterministic, seeded procedural stage builder used as the guaranteed-playable
 * offline fallback for `[G] AI Level Forge` (`EC-11`).
 *
 * Every generated level passes `validateLevel()` and `checkPlayabilityHeuristics()`
 * with zero errors and always includes 3 Cipher Shards, 1 Checkpoint, and 1 Goal.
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

  // Start deck (cols 0..8)
  fillFloor(0, 8);
  objects.push({
    type: 'npc.keeper',
    x: 5,
    y: FLOOR_ROW - 1,
    name: 'Oracle',
    lines: [
      `Neural Sandbox Seed #${safeSeed} synthesized.`,
      'Flip Polarity [E] and Packet Dash [Shift/X] to clear the vault.',
      'Collect all 3 Cipher Shards for an S-Rank decryption!',
    ],
  });
  objects.push({ type: 'coin', x: 6, y: FLOOR_ROW - 1 });
  objects.push({ type: 'coin', x: 7, y: FLOOR_ROW - 1 });

  // Three modular middle sectors (cols 9..39, each 10 tiles wide)
  const variants = ['phase-bridge', 'drone-chasm', 'sentinel-deck', 'laser-vault'];
  const chosen: string[] = [];
  for (let i = 0; i < 3; i++) {
    const pick = variants[Math.floor(rand() * variants.length)] ?? 'phase-bridge';
    chosen.push(pick);
  }

  chosen.forEach((variant, index) => {
    const base = 9 + index * 10;
    const primaryBit: 0 | 1 = (safeSeed + index) % 2 === 0 ? 0 : 1;
    const altBit: 0 | 1 = primaryBit === 0 ? 1 : 0;

    if (variant === 'phase-bridge') {
      // Gap with alternating [0]/[1] phase pads and raised shard
      fillFloor(base, base + 1);
      fillFloor(base + 8, base + 9);
      objects.push({ type: 'block.phase', x: base + 3, y: FLOOR_ROW - 1, bit: primaryBit });
      objects.push({ type: 'block.phase', x: base + 4, y: FLOOR_ROW - 1, bit: primaryBit });
      objects.push({ type: 'block.phase', x: base + 6, y: FLOOR_ROW - 2, bit: altBit });
      objects.push({ type: 'pickup.shard', x: base + 6, y: FLOOR_ROW - 4 });
      objects.push({ type: 'coin', x: base + 3, y: FLOOR_ROW - 3 });
      objects.push({ type: 'coin', x: base + 4, y: FLOOR_ROW - 3 });
    } else if (variant === 'drone-chasm') {
      // Hovering BitDrone stepping stone across gap + upper one-way deck
      fillFloor(base, base + 1);
      fillFloor(base + 8, base + 9);
      setTile(base + 3, FLOOR_ROW - 4, '=');
      setTile(base + 4, FLOOR_ROW - 4, '=');
      setTile(base + 5, FLOOR_ROW - 4, '=');
      objects.push({ type: 'block.phase', x: base + 3, y: FLOOR_ROW - 1, bit: primaryBit });
      objects.push({
        type: 'enemy.hover',
        x: base + 5,
        y: FLOOR_ROW - 2,
        axis: 'x',
        span: 2.5,
        speed: 2.0,
      });
      objects.push({ type: 'pickup.shard', x: base + 4, y: FLOOR_ROW - 5 });
      objects.push({ type: 'coin', x: base + 3, y: FLOOR_ROW - 5 });
      objects.push({ type: 'coin', x: base + 5, y: FLOOR_ROW - 5 });
    } else if (variant === 'sentinel-deck') {
      // Solid arena guarded by a polarity-shielded GlitchSentinel
      fillFloor(base, base + 9);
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
      objects.push({ type: 'pickup.shard', x: base + 5, y: FLOOR_ROW - 5 });
      objects.push({ type: 'coin', x: base + 3, y: FLOOR_ROW - 4 });
      objects.push({ type: 'coin', x: base + 6, y: FLOOR_ROW - 4 });
    } else {
      // Spring + telegraphed PulseLaser + elevated shard alcove
      fillFloor(base, base + 9);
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
        offsetMs: index * 400,
        heightTiles: 3,
      });
      objects.push({ type: 'pickup.shard', x: base + 5, y: FLOOR_ROW - 6 });
      objects.push({ type: 'coin', x: base + 4, y: FLOOR_ROW - 6 });
      objects.push({ type: 'coin', x: base + 6, y: FLOOR_ROW - 6 });
    }

    if (index === 1) {
      // Guarantee solid footing for mid-stage checkpoint at base + 9
      fillFloor(base + 8, base + 9);
      objects.push({ type: 'checkpoint', x: base + 9, y: FLOOR_ROW - 1 });
    }
  });

  // Goal deck (cols 39..47)
  fillFloor(39, WIDTH - 1);
  objects.push({ type: 'enemy.walker', x: 41, y: FLOOR_ROW - 1 });
  objects.push({ type: 'goal', x: 45, y: FLOOR_ROW - 1 });

  const theme: ThemeName = safeSeed % 2 === 0 ? 'cyber' : 'core';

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
    hint: `AI Forge Seed #${safeSeed} — Phase-Shift [E], Dash [Shift/X], and reach the spire!`,
  };
}
