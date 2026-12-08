import { GAME } from '@/config/game';
import { kindForChar } from '@/data/legend';
import type { TrapChaos } from '@/systems/ProfileManager';
import { seededRandom } from '@/utils/math';
import type { LevelDef } from '@/types';

/**
 * 100% physical Level Devil traps:
 * - `pit`: sudden 2-tile wide splitting ground chasm that opens right under your feet!
 * - `popspike`: hidden floor spikes popping up
 * - `crumble`: fake solid floor shattering into a hazard
 * - `drop`: spiked ceiling crusher slamming down
 * - `shift`: sliding physical ambush block
 * - `firebird`: flying ambush that spits a low fireball toward the player
 * - `fakedoor`: decoy glowing exit portal that snaps into spikes
 * - `launch`: hidden pressurized piston pad catapulting the player upward
 */
export type DevilTrapKind =
  | 'pit'
  | 'popspike'
  | 'crumble'
  | 'drop'
  | 'shift'
  | 'firebird'
  | 'fakedoor'
  | 'launch';

export interface DevilTrapPlan {
  kind: DevilTrapKind;
  tx: number;
  ty: number;
  /** Horizontal slide direction in tiles for `shift`. */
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
  '2-3': 11,
  '3-1': 13,
  '3-2': 15,
  'ai-vault': 10,
};

const CHAOS_MULTIPLIER: Record<TrapChaos, number> = {
  normal: 0.75,
  devil: 1.0,
  insane: 1.45,
};

/** Maximum horizontal distance the bird's fire can travel from its trap tile. */
export const FIREBIRD_RANGE = 224;

/**
 * Generates a fresh, fully randomized—yet 100% fair, physical, and un-softlockable—
 * set of Level Devil traps tailored to the stage's real tile geometry.
 */
export function planDevilTraps(
  def: LevelDef,
  seed = Math.floor(1000 + Math.random() * 8999),
  chaos: TrapChaos = 'devil',
  bossArena?: { left: number; right: number },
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
  const occupiedCols = new Set<number>();

  for (const obj of objects) {
    const ox = Math.floor(obj.x);
    occupiedCols.add(ox);
    if (obj.type === 'goal') {
      protectedZones.push({ x: ox, radius: 3 });
    } else if (obj.type === 'checkpoint' || obj.type === 'npc.keeper') {
      protectedZones.push({ x: ox, radius: 1 });
    } else if (obj.type === 'hazard.pulse') {
      protectedZones.push({ x: ox, radius: 1 });
    }
  }

  const isProtected = (tx: number): boolean =>
    Boolean(bossArena && tx >= bossArena.left - 1 && tx <= bossArena.right + 1) ||
    protectedZones.some((z) => Math.abs(tx - z.x) <= z.radius);
  const firebirdBuffer = Math.ceil(FIREBIRD_RANGE / (def.tileSize ?? GAME.TILE_SIZE)) + 1;

  // Collect all valid flat solid floor columns with at least 2 empty tiles headroom
  const candidates: Array<{
    tx: number;
    ty: number;
    hasHighCeiling: boolean;
    canFly: boolean;
    canPitSplit: boolean;
  }> = [];

  for (let x = 2; x < width - 3; x++) {
    if (isProtected(x)) continue;
    for (let y = 3; y < height - 1; y++) {
      const below = kindAt(x, y + 1);
      const here = kindAt(x, y);
      const above = kindAt(x, y - 1);
      if (below !== 'solid' || here !== null || above !== null) continue;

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

      const flatRun =
        kindAt(x - 1, y + 1) === 'solid' &&
        kindAt(x + 1, y + 1) === 'solid' &&
        kindAt(x + 2, y + 1) === 'solid';

      // A splitting ground pit needs 2 flat solid tiles (`x`, `x+1`) framed by solid ledges (`x-1`, `x+2`),
      // with empty headroom above both tiles and no objects sitting right over the split seam.
      const canPitSplit =
        flatRun &&
        !isProtected(x + 1) &&
        !occupiedCols.has(x) &&
        !occupiedCols.has(x + 1) &&
        kindAt(x + 1, y) === null &&
        kindAt(x + 1, y - 1) === null &&
        kindAt(x + 2, y) !== 'spike' &&
        kindAt(x - 1, y) !== 'spike';

      const canFly = hasHighCeiling &&
        (!bossArena || x < bossArena.left - firebirdBuffer || x > bossArena.right + firebirdBuffer) &&
        [-2, -1, 0, 1, 2].every((offset) => {
          const col = x + offset;
          return kindAt(col, y + 1) === 'solid' &&
            kindAt(col, y) === null &&
            kindAt(col, y - 1) === null &&
            kindAt(col, y - 2) === null;
        });

      candidates.push({ tx: x, ty: y, hasHighCeiling, canFly, canPitSplit });
      break;
    }
  }

  // Fisher-Yates shuffle using seeded RNG
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const baseCount = TRAP_COUNTS[def.id] ?? 5;
  const targetCount = Math.max(2, Math.round(baseCount * CHAOS_MULTIPLIER[chaos]));
  const minSpacing = chaos === 'insane' ? 3 : 4;
  const chosen: DevilTrapPlan[] = [];
  const usedCols: number[] = [];
  let hasFakeDoor = false;
  let pitCount = 0;
  const maxPits = chaos === 'insane' ? 4 : width >= 100 ? 3 : 2;

  // First guarantee at least 1 signature splitting ground pit whenever the map has a clean flat floor!
  for (const cand of candidates) {
    if (!cand.canPitSplit) continue;
    chosen.push({ kind: 'pit', tx: cand.tx, ty: cand.ty });
    usedCols.push(cand.tx);
    pitCount += 1;
    break;
  }

  const firebirdSite = candidates.find(
    (cand) => cand.canFly && usedCols.every((col) => Math.abs(col - cand.tx) >= minSpacing),
  );
  if (firebirdSite) {
    chosen.push({ kind: 'firebird', tx: firebirdSite.tx, ty: firebirdSite.ty });
    usedCols.push(firebirdSite.tx);
  }

  for (const cand of candidates) {
    if (chosen.length >= targetCount) break;
    if (usedCols.some((c) => Math.abs(c - cand.tx) < minSpacing)) continue;

    const roll = rand();
    let kind: DevilTrapKind;
    let ceilingY: number | undefined;

    if (roll < 0.18 && cand.canPitSplit && pitCount < maxPits) {
      kind = 'pit';
      pitCount += 1;
    } else if (roll < 0.38) {
      kind = 'popspike';
    } else if (roll < 0.55) {
      kind = 'crumble';
    } else if (roll < 0.70 && cand.hasHighCeiling) {
      kind = 'drop';
      ceilingY = Math.max(2, cand.ty - 4);
    } else if (roll < 0.93 && cand.hasHighCeiling) {
      kind = 'launch';
    } else if (!hasFakeDoor && def.id !== '1-1' && cand.tx > width * 0.35 && cand.tx < width * 0.8) {
      kind = 'fakedoor';
      hasFakeDoor = true;
    } else {
      kind = 'popspike';
    }

    chosen.push({ kind, tx: cand.tx, ty: cand.ty, ceilingY });
    usedCols.push(cand.tx);
  }

  // Cheeky Level Devil Troll Goal Shift (disabled on 1-1 for smooth onboarding & smoke tests)
  let trollGoalShiftTiles = 0;
  if (!bossArena && def.id !== '1-1' && goalObj && rand() < 0.65) {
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
