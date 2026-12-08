import { describe, expect, it } from 'vitest';
import { PhaseController, resolvePhaseTransition } from '@/systems/PhaseSystem';

describe('PhaseSystem', () => {
  it('alternates binary polarity between 0 and 1', () => {
    const phase = new PhaseController();
    expect(phase.bit).toBe(0);
    expect(phase.toggle()).toBe(1);
    expect(phase.bit).toBe(1);
    expect(phase.toggle()).toBe(0);
    phase.reset(1);
    expect(phase.bit).toBe(1);
  });

  it('solidifies immediately when player and block bounding boxes are disjoint', () => {
    const player = { left: 0, right: 16, top: 0, bottom: 24 };
    const block = { left: 64, right: 96, top: 64, bottom: 96 };
    expect(resolvePhaseTransition(player, block)).toBe('solid');
  });

  it('snaps player upward cleanly when feet graze the top 6px of a solidifying block', () => {
    const player = { left: 68, right: 84, top: 44, bottom: 68 }; // 4px into top of block (top=64)
    const block = { left: 64, right: 96, top: 64, bottom: 96 };
    expect(resolvePhaseTransition(player, block)).toEqual({ snapPlayerY: -4 });
  });

  it('defers solidification (pending) when player torso overlaps inside the block', () => {
    const player = { left: 68, right: 84, top: 68, bottom: 92 };
    const block = { left: 64, right: 96, top: 64, bottom: 96 };
    expect(resolvePhaseTransition(player, block)).toBe('pending');
  });
});
