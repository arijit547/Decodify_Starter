import { describe, expect, it } from 'vitest';
import { buildProceduralFallbackLevel } from '@/ai/proceduralFallback';
import { WORLDS } from '@/levels/worlds';
import { GAME } from '@/config/game';
import { FIREBIRD_RANGE, planDevilTraps } from '@/systems/DevilTrapDirector';

describe('DevilTrapDirector — fully randomized, fair Level Devil trap planner', () => {
  it('produces distinct randomized trap layouts across different seeds', () => {
    const level12 = WORLDS[0].levels[1];
    const planA = planDevilTraps(level12, 1001);
    const planB = planDevilTraps(level12, 7777);

    expect(planA.traps.length).toBeGreaterThanOrEqual(4);
    expect(planB.traps.length).toBeGreaterThanOrEqual(4);
    expect(planA.traps).not.toEqual(planB.traps);
  });

  it('never places traps in spawn safe zone, goal zone, checkpoints, or NPCs, and enforces >=4 tile spacing', () => {
    const allStages = [...WORLDS.flatMap((w) => w.levels), buildProceduralFallbackLevel(42)];

    for (const stage of allStages) {
      for (const seed of [101, 2026, 9876]) {
        const plan = planDevilTraps(stage, seed);
        expect(plan.traps.length, `${stage.id} seed ${seed} trap count`).toBeGreaterThanOrEqual(2);

        const protectedObjs = (stage.objects ?? []).filter(
          (o) => o.type === 'goal' || o.type === 'checkpoint' || o.type === 'npc.keeper',
        );

        const sortedX = plan.traps.map((t) => t.tx).sort((a, b) => a - b);
        for (let i = 1; i < sortedX.length; i++) {
          expect(sortedX[i] - sortedX[i - 1]).toBeGreaterThanOrEqual(4);
        }

        for (const trap of plan.traps) {
          // Never within 5 tiles of playerStart
          expect(Math.abs(trap.tx - stage.playerStart.x)).toBeGreaterThanOrEqual(6);

          for (const obj of protectedObjs) {
            const minClear = obj.type === 'goal' ? 4 : 2;
            expect(
              Math.abs(trap.tx - Math.floor(obj.x)),
              `trap at x=${trap.tx} too close to ${obj.type} at x=${obj.x} in ${stage.id}`,
            ).toBeGreaterThanOrEqual(minClear);
          }
        }
      }
    }
  });

  it('disables troll goal dodge on 1-1 for clean onboarding/smoke stability and enables safe shifts on later stages', () => {
    const level11 = WORLDS[0].levels[0];
    for (let s = 1; s <= 15; s++) {
      expect(planDevilTraps(level11, s).trollGoalShiftTiles).toBe(0);
    }

    const level13 = WORLDS[0].levels[2];
    const shifts = Array.from({ length: 20 }, (_, i) => planDevilTraps(level13, 500 + i).trollGoalShiftTiles);
    expect(shifts.some((dx) => dx !== 0)).toBe(true);
  });

  it('spawns physical traps (pit, firebird, launch, fakedoor) and scales trap density with TrapChaos', () => {
    const level22 = WORLDS[1].levels[1];
    const seenKinds = new Set<string>();
    for (let s = 100; s < 160; s++) {
      const plan = planDevilTraps(level22, s, 'insane');
      plan.traps.forEach((t) => seenKinds.add(t.kind));
    }
    expect(seenKinds.has('pit')).toBe(true);
    expect(seenKinds.has('firebird')).toBe(true);
    expect(seenKinds.has('launch')).toBe(true);
    expect(seenKinds.has('fakedoor')).toBe(true);
    expect(seenKinds.has('shift')).toBe(false);

    // Every stage with flat floor guarantees at least 1 splitting ground pit trap
    const plan12 = planDevilTraps(WORLDS[0].levels[1], 1234, 'devil');
    expect(plan12.traps.some((t) => t.kind === 'pit')).toBe(true);

    const normal = planDevilTraps(level22, 4242, 'normal');
    const insane = planDevilTraps(level22, 4242, 'insane');
    expect(insane.traps.length).toBeGreaterThan(normal.traps.length);
  });

  it('places a firebird at seeded positions outside the boss arena', () => {
    for (const level of WORLDS.flatMap((world) => world.levels)) {
      const goal = level.objects!.find((object) => object.type === 'goal')!;
      const arena = { left: goal.x - (level.id === '1-1' ? 4 : 8), right: goal.x + 1 };
      const tileSize = level.tileSize ?? GAME.TILE_SIZE;
      const positions = new Set<number>();

      for (let seed = 1000; seed < 1020; seed++) {
        const birds = planDevilTraps(level, seed, 'devil', arena).traps.filter(
          (trap) => trap.kind === 'firebird',
        );
        expect(birds, level.id).toHaveLength(1);
        const [{ tx }] = birds;
        expect(tx + FIREBIRD_RANGE / tileSize < arena.left || tx - FIREBIRD_RANGE / tileSize > arena.right).toBe(true);
        positions.add(tx);
      }

      expect(positions.size, level.id).toBeGreaterThan(1);
    }
  });
});
