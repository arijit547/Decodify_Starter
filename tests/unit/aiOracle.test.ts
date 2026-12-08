import { describe, expect, it, vi } from 'vitest';
import {
  checkPlayabilityHeuristics,
  enhanceNpcDialogue,
  generateVaultLevel,
} from '@/ai/oracle';
import { buildProceduralFallbackLevel } from '@/ai/proceduralFallback';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

describe('AI Level Forge & Offline Procedural Fallback', () => {
  it('builds a deterministic, validateLevel-clean, playable offline fallback stage', () => {
    const a = buildProceduralFallbackLevel(42);
    const b = buildProceduralFallbackLevel(42);
    const c = buildProceduralFallbackLevel(99);

    expect(a).toEqual(b);
    expect(a.map).not.toEqual(c.map);
    expect(a.id).toBe('ai-vault');
    expect(validateLevel(a, 'ai-vault').errors).toEqual([]);
    expect(checkPlayabilityHeuristics(a)).toEqual([]);
  });

  it('rejects floating goals and unknown entity types in playability heuristics', () => {
    const base = buildProceduralFallbackLevel(7);
    const broken: LevelDef = {
      ...base,
      objects: [
        { type: 'goal', x: 10, y: 2 }, // floating in open sky
        { type: 'enemy.dragon_boss', x: 5, y: 12 }, // unregistered type
      ],
    };

    const issues = checkPlayabilityHeuristics(broken);
    expect(issues.join('\n')).toContain('goal');
    expect(issues.join('\n')).toContain('enemy.dragon_boss');
  });

  it('rejects uncrossable chasms (>6 tiles), embedded goals, and out-of-bounds objects (EC-12)', () => {
    const base = buildProceduralFallbackLevel(7);
    const width = base.map[0].length;
    const emptyRow = '.'.repeat(width);
    const abyssFloor = '#####'.padEnd(width - 5, '.') + '#####';
    const unplayable: LevelDef = {
      ...base,
      map: [
        ...Array.from({ length: 14 }, () => emptyRow),
        abyssFloor,
        abyssFloor,
      ],
      playerStart: { x: 2, y: 13 },
      objects: [
        { type: 'goal', x: width - 2, y: 14 }, // embedded inside solid row 14
        { type: 'coin', x: 99, y: 5 }, // out of bounds
      ],
    };

    const issues = checkPlayabilityHeuristics(unplayable);
    const text = issues.join('\n');
    expect(text).toContain('gap');
    expect(text).toContain('inside');
    expect(text).toContain('outside');
  });

  it('retries once with validator feedback when attempt 1 is invalid, then returns live-ai', async () => {
    const valid = buildProceduralFallbackLevel(123);
    const prompts: string[] = [];
    const mockAskRaw = vi
      .fn<(prompt: string, system: string) => Promise<string | null>>()
      .mockImplementationOnce(async (p) => {
        prompts.push(p);
        return JSON.stringify({ ...valid, objects: [] }); // missing goal -> fails validateLevel
      })
      .mockImplementationOnce(async (p) => {
        prompts.push(p);
        return JSON.stringify(valid);
      });

    const result = await generateVaultLevel({
      seed: 123,
      checkHealth: async () => true,
      askRaw: mockAskRaw,
    });

    expect(result.source).toBe('live-ai');
    expect(result.level.id).toBe('ai-vault');
    expect(mockAskRaw).toHaveBeenCalledTimes(2);
    expect(prompts[1]).toContain('goal');
  });

  it('falls back immediately to deterministic offline-seed when gateway health check fails', async () => {
    const mockAskRaw = vi.fn();
    const result = await generateVaultLevel({
      seed: 77,
      checkHealth: async () => false,
      askRaw: mockAskRaw,
    });

    expect(result.source).toBe('offline-seed');
    expect(mockAskRaw).not.toHaveBeenCalled();
    expect(validateLevel(result.level, 'ai-vault').errors).toEqual([]);
  });

  it('guards enhanceNpcDialogue against inactive NPCs or restarted scenes (EC-13)', async () => {
    const setLines = vi.fn();
    const inactiveNpc = { npcName: 'Oracle', active: false, setLines };

    const updatedInactive = await enhanceNpcDialogue(
      inactiveNpc,
      { levelName: 'Syntax Chasm', deaths: 2, shards: 1, coins: 12 },
      () => true,
      {
        checkHealth: async () => true,
        askLinesFn: async () => ['Line one.', 'Line two.'],
      },
    );
    expect(updatedInactive).toBe(false);
    expect(setLines).not.toHaveBeenCalled();

    const activeNpc = { npcName: 'Oracle', active: true, setLines };
    const updatedActive = await enhanceNpcDialogue(
      activeNpc,
      { levelName: 'Syntax Chasm', deaths: 2, shards: 1, coins: 12 },
      () => true,
      {
        checkHealth: async () => true,
        askLinesFn: async () => ['Watch the phase blocks.', 'Stomp drones to refill dash.'],
      },
    );
    expect(updatedActive).toBe(true);
    expect(setLines).toHaveBeenCalledWith([
      'Watch the phase blocks.',
      'Stomp drones to refill dash.',
    ]);
  });
});
