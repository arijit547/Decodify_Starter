import { kindForChar } from '@/data/legend';
import { seededRandom } from '@/utils/math';
import type { LevelDef } from '@/types';

export type DevilTrapKind = 'popspike' | 'crumble' | 'drop' | 'shift';

export interface DevilTrapPlan {
  kind: DevilTrapKind;
  tx: number;
  ty: number;
  /** Horizontal slide direction in tiles for `shift` traps (-2 or +2). */
  dx?: number;
  /** Spawn ceiling row for `drop` ceiling crushers. */
  ceilingY?: number;
}

export interface DevilRunPlan {
  seed: number;
  traps: DevilTrapPlan[];
  /** Non-zero (-2 or +2) when the Goal flag will cheekily dodge once on approach. */
  trollGoalShiftTiles: number;
}

const TRAP_COUNTS: Record<string, number> = {
  '1-1': 3,
  '1-2': 5,
  '1-3': 6,
  '2-1': 7,
  '2-2': 9,
  'ai-vault': 6,
};

/**
 * Generates a fresh, fully randomized—yet 100% fair and un-softlockable—set of
 * Level Devil surprise traps tailored to the stage's real tile geometry.
 */
export function planDevilTraps(
  def: LevelDef,
  seed = Math.floor(1000 + Math.random() * 8999),
): DevilRunPlan {
  const safeSeed = Math.abs(Math.floor(seed)) || 1337;
  const rand = seededRandom(safeSeed);

  const height = def.map.length;
  const width = def.map[0]?.length ?? 0;

  const kindAt = (x: number, y: number) => {
    const row = def.map[y];
    if (!row || x < 0 || x >= width) return null;
    return kindForChar(def, row[x] ?? '.');
  };

  const objects = def.objects ?? [];
  const goalObj = objects.find((o) => o.type === 'goal');
  const protectedZones: Array<{ x: number; radius: number }> = [
    { x: Math.floor(def.playerStart.x), radius: 5 },
  ];

  for (const obj of objects) {
    const ox = Math.floor(obj.x);
    if (obj.type === 'goal') {
      protectedZones.push({ x: ox, radius: 3 });
    } else if (obj.type === 'checkpoint' || obj.type === 'npc.keeper') {
      protectedZones.push({ x: ox, radius: 1 });
    } else if (obj.type === 'hazard.pulse') {
      protectedZones.push({ x: ox, radius: 1 });
    }
  }

  const isProtected = (tx: number): boolean =>
    protectedZones.some((z) => Math.abs(tx - z.x) <= z.radius);

  // Collect all valid flat solid floor columns with at least 2 empty tiles headroom
  const candidates: Array<{ tx: number; ty: number; hasHighCeiling: boolean }> = [];
  for (let x = 2; x < width - 2; x++) {
    if (isProtected(x)) continue;
    for (let y = 3; y < height - 1; y++) {
      const below = kindAt(x, y + 1);
      const here = kindAt(x, y);
      const above = kindAt(x, y - 1);
      if (below !== 'solid' || here !== null || above !== null) continue;

      // Avoid placing right next to spikes/springs on the same row
      const leftKind = kindAt(x - 1, y);
      const rightKind = kindAt(x + 1, y);
      if (leftKind === 'spike' || leftKind === 'spring' || rightKind === 'spike' || rightKind === 'spring') {
        continue;
      }

      const hasHighCeiling =
        y >= 5 &&
        kindAt(x, y - 2) === null &&
        kindAt(x, y - 3) === null &&
        kindAt(x, y - 4) === null;

      candidates.push({ tx: x, ty: y, hasHighCeiling });
      break; // one candidate per column
    }
  }

  // Fisher-Yates shuffle using seeded RNG
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const targetCount = TRAP_COUNTS[def.id] ?? 5;
  const chosen: DevilTrapPlan[] = [];
  const usedCols: number[] = [];

  for (const cand of candidates) {
    if (chosen.length >= targetCount) break;
    // Enforce >= 4 tile horizontal spacing so traps never stack into an impossible wall
    if (usedCols.some((c) => Math.abs(c - cand.tx) < 4)) continue;

    // Pick randomized trap kind based on local geometry
    const roll = rand();
    let kind: DevilTrapKind;
    let dx: number | undefined;
    let ceilingY: number | undefined;

    if (roll < 0.30) {
      kind = 'popspike';
    } else if (roll < 0.56) {
      kind = 'crumble';
    } else if (roll < 0.80 && cand.hasHighCeiling) {
      kind = 'drop';
      ceilingY = Math.max(2, cand.ty - 4);
    } else {
      kind = 'shift';
      const canRight = kindAt(cand.tx + 2, cand.ty + 1) === 'solid' && kindAt(cand.tx + 2, cand.ty) === null;
      const canLeft = kindAt(cand.tx - 2, cand.ty + 1) === 'solid' && kindAt(cand.tx - 2, cand.ty) === null;
      if (canLeft && canRight) dx = rand() < 0.5 ? -2 : 2;
      else if (canLeft) dx = -2;
      else if (canRight) dx = 2;
      else kind = 'popspike';
    }

    chosen.push({ kind, tx: cand.tx, ty: cand.ty, dx, ceilingY });
    usedCols.push(cand.tx);
  }

  // Cheeky Level Devil Troll Goal Shift (disabled on 1-1 for smooth onboarding & smoke tests)
  let trollGoalShiftTiles = 0;
  if (def.id !== '1-1' && goalObj && rand() < 0.6) {
    const gx = Math.floor(goalObj.x);
    const gy = Math.floor(goalObj.y);
    const canShiftLeft =
      gx - 2 >= 2 &&
      kindAt(gx - 2, gy + 1) === 'solid' &&
      kindAt(gx - 2, gy) === null &&
      kindAt(gx - 2, gy - 1) === null;
    const canShiftRight =
      gx + 2 < width - 1 &&
      kindAt(gx + 2, gy + 1) === 'solid' &&
      kindAt(gx + 2, gy) === null &&
      kindAt(gx + 2, gy - 1) === null;

    if (canShiftLeft) trollGoalShiftTiles = -2;
    else if (canShiftRight) trollGoalShiftTiles = 2;
  }

  return {
    seed: safeSeed,
    traps: chosen.sort((a, b) => a.tx - b.tx),
    trollGoalShiftTiles,
  };
}
