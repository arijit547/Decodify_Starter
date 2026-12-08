import { describe, expect, it } from 'vitest';
import { KNOWN_ENTITY_TYPES } from '@/content/catalog';
import { WORLDS } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';

function level(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '1-1',
    world: 1,
    name: 'Test Level',
    playerStart: { x: 1, y: 1 },
    legend: { '#': 'solid', '^': 'spike' },
    map: ['#####', '#...#', '#...#', '#####'],
    objects: [{ type: 'goal', x: 3, y: 2 }],
    ...overrides,
  };
}

describe('validateLevel', () => {
  it('accepts a well-formed level', () => {
    const { errors, warnings } = validateLevel(level(), 'ok.json');
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('rejects ragged rows', () => {
    const { errors } = validateLevel(level({ map: ['#####', '#...'] }));
    expect(errors.join('\n')).toContain('all rows must match');
  });

  it('rejects characters missing from the legend', () => {
    const { errors } = validateLevel(level({ map: ['#####', '#..X#', '#####', '#####'] }));
    expect(errors.join('\n')).toContain('"X"');
  });

  it('rejects a spawn inside a solid tile', () => {
    const { errors } = validateLevel(level({ playerStart: { x: 0, y: 0 } }));
    expect(errors.join('\n')).toContain('inside a solid tile');
  });

  it('rejects a level with no goal', () => {
    const { errors } = validateLevel(level({ objects: [] }));
    expect(errors.join('\n')).toContain('no `goal`');
  });

  it('rejects an unknown tile kind', () => {
    const { errors } = validateLevel(level({ legend: { '#': 'lava' } }));
    expect(errors.join('\n')).toContain('unknown tile kind');
  });

  it('warns about objects outside the map', () => {
    const { errors, warnings } = validateLevel(
      level({
        objects: [
          { type: 'goal', x: 3, y: 2 },
          { type: 'coin', x: 99, y: 2 },
        ],
      }),
    );
    expect(errors).toEqual([]);
    expect(warnings.join('\n')).toContain('outside the map');
  });

  it('rejects non-object input without throwing', () => {
    const { errors } = validateLevel(null);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects an empty map', () => {
    const { errors } = validateLevel(level({ map: [] }));
    expect(errors.join('\n')).toContain('non-empty');
  });
});

describe('Decodify 3-world campaign levels', () => {
  it('registers 8 ordered stages across 3 worlds starting with 1-1 and 1-2', () => {
    const levels = WORLDS.flatMap((w) => w.levels);
    expect(WORLDS.length).toBe(3);
    expect(levels.map((l) => l.id)).toEqual(['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2']);
  });

  it('validates every campaign stage with 0 errors, 3 shards, a checkpoint, and known entity types', () => {
    const known = new Set<string>(KNOWN_ENTITY_TYPES);
    for (const stage of WORLDS.flatMap((w) => w.levels)) {
      const { errors, warnings } = validateLevel(stage, stage.id);
      expect(errors, `errors in ${stage.id}`).toEqual([]);
      expect(warnings, `warnings in ${stage.id}`).toEqual([]);

      const objects = stage.objects ?? [];
      const shards = objects.filter((o) => o.type === 'pickup.shard');
      const checkpoints = objects.filter((o) => o.type === 'checkpoint');
      expect(shards.length, `${stage.id} shards`).toBe(3);
      expect(checkpoints.length, `${stage.id} checkpoints`).toBeGreaterThanOrEqual(1);

      for (const obj of objects) {
        expect(known.has(obj.type), `unknown entity "${obj.type}" in ${stage.id}`).toBe(true);
      }
    }
  });
});
