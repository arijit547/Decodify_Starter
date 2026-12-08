import { describe, expect, it } from 'vitest';
import {
  KNOWN_ENTITY_TYPES,
  isSentinelShielded,
  pulseLaserState,
} from '@/content/catalog';

describe('custom entity catalog and deterministic rules', () => {
  it('declares all built-in and custom Decodify entity types', () => {
    for (const type of [
      'coin',
      'goal',
      'enemy.walker',
      'platform.moving',
      'npc.keeper',
      'block.phase',
      'pickup.shard',
      'checkpoint',
      'hazard.pulse',
      'enemy.hover',
      'enemy.sentinel',
    ]) {
      expect(KNOWN_ENTITY_TYPES).toContain(type);
    }
  });

  it('computes PulseLaser idle -> telegraph -> active states deterministically from scene time', () => {
    // period=2000ms, active=800ms -> active during [1200, 2000), telegraph during [800, 1200)
    expect(pulseLaserState(200, 2000, 800, 0)).toBe('idle');
    expect(pulseLaserState(950, 2000, 800, 0)).toBe('telegraph');
    expect(pulseLaserState(1400, 2000, 800, 0)).toBe('active');
    expect(pulseLaserState(2200, 2000, 800, 0)).toBe('idle');
  });

  it('exposes GlitchSentinel only when world polarity differs from shieldBit', () => {
    expect(isSentinelShielded(0, 0)).toBe(true);
    expect(isSentinelShielded(0, 1)).toBe(false);
    expect(isSentinelShielded(1, 1)).toBe(true);
    expect(isSentinelShielded(1, 0)).toBe(false);
  });
});
