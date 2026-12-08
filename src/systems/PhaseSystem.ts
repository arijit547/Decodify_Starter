import { bus } from '@/core/EventBus';

export type PhaseBit = 0 | 1;

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type PhaseResolution = 'solid' | 'pending' | { snapPlayerY: number };

const MAX_LEDGE_SNAP_PX = 6;

/**
 * Pure AABB anti-softlock resolver when a PhaseBlock becomes solid.
 *
 * - Disjoint boxes -> solidify immediately.
 * - Player feet grazing top <= 6px -> snap player up cleanly onto the block.
 * - Deeper interior overlap -> defer solidification ('pending') until player exits.
 */
export function resolvePhaseTransition(player: Box, block: Box): PhaseResolution {
  const overlapsX = player.right > block.left && player.left < block.right;
  const overlapsY = player.bottom > block.top && player.top < block.bottom;

  if (!overlapsX || !overlapsY) return 'solid';

  const penetrationTop = player.bottom - block.top;
  if (penetrationTop > 0 && penetrationTop <= MAX_LEDGE_SNAP_PX && player.top < block.top) {
    return { snapPlayerY: -penetrationTop };
  }

  return 'pending';
}

export class PhaseController {
  private current: PhaseBit = 0;

  get bit(): PhaseBit {
    return this.current;
  }

  toggle(): PhaseBit {
    this.current = this.current === 0 ? 1 : 0;
    bus.emit('phase:changed', { bit: this.current });
    return this.current;
  }

  reset(initial: PhaseBit = 0): void {
    this.current = initial;
    bus.emit('phase:changed', { bit: this.current });
  }
}
