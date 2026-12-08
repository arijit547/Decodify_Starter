import type { PhaseBit } from '@/systems/PhaseSystem';

/**
 * Single source of truth for registered entity types, kept Phaser-free so
 * both Vitest unit tests and the AI level validator can reference it in Node.
 */
export const KNOWN_ENTITY_TYPES = [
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
  'trap.popspike',
  'trap.crumble',
  'trap.drop',
  'trap.shift',
] as const;

export type KnownEntityType = (typeof KNOWN_ENTITY_TYPES)[number];

export type LaserState = 'idle' | 'telegraph' | 'active';

const TELEGRAPH_MS = 400;

/**
 * Deterministic PulseLaser state computed purely from Phaser scene time so
 * pausing/resuming never desynchronizes laser cycles (`EC-06`).
 */
export function pulseLaserState(
  timeMs: number,
  periodMs = 2200,
  activeMs = 850,
  offsetMs = 0,
): LaserState {
  const safePeriod = Math.max(600, periodMs);
  const safeActive = Math.min(safePeriod - 200, Math.max(200, activeMs));
  const phase = (((timeMs + offsetMs) % safePeriod) + safePeriod) % safePeriod;
  const activeStart = safePeriod - safeActive;
  const telegraphStart = Math.max(0, activeStart - TELEGRAPH_MS);

  if (phase >= activeStart) return 'active';
  if (phase >= telegraphStart) return 'telegraph';
  return 'idle';
}

/**
 * GlitchSentinel keeps its thorny corruption shield up whenever world polarity
 * matches its `shieldBit`. Flipping polarity exposes it to a stomp.
 */
export function isSentinelShielded(shieldBit: PhaseBit, activeBit: PhaseBit): boolean {
  return shieldBit === activeBit;
}
