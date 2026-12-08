import { registerEntity } from '@/core/Registry';
import { CheckpointNode } from '@/entities/CheckpointNode';
import { CipherShard } from '@/entities/CipherShard';
import { Coin } from '@/entities/Coin';
import { DevilTrap } from '@/entities/DevilTrap';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { PhaseBlock } from '@/entities/PhaseBlock';
import { PulseLaser } from '@/entities/PulseLaser';
import { BitDrone } from '@/entities/enemies/BitDrone';
import { GlitchSentinel } from '@/entities/enemies/GlitchSentinel';
import { Walker } from '@/entities/enemies/Walker';
import type { PhaseBit } from '@/systems/PhaseSystem';

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Oracle'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ----------------------------------------------------- DECODIFY ENTITIES */

registerEntity('block.phase', (scene, spec) => {
  const bit: PhaseBit = Number(spec.bit) === 1 ? 1 : 0;
  return new PhaseBlock(scene, spec.x, spec.y, bit);
});

registerEntity('pickup.shard', (scene, spec) => {
  const tx = Math.floor(spec.x / scene.level.tileSize);
  const ty = Math.floor(spec.y / scene.level.tileSize);
  const shardId = `${scene.levelDef.id}:shard:${tx},${ty}`;
  return new CipherShard(scene, spec.x, spec.y, shardId);
});

registerEntity('checkpoint', (scene, spec) => {
  const tx = Math.floor(spec.x / scene.level.tileSize);
  const ty = Math.floor(spec.y / scene.level.tileSize);
  return new CheckpointNode(scene, spec.x, spec.y, tx, ty);
});

registerEntity('hazard.pulse', (scene, spec) => {
  const bit =
    spec.bit === 0 || spec.bit === 1 ? (Number(spec.bit) as PhaseBit) : undefined;
  return new PulseLaser(scene, spec.x, spec.y, {
    periodMs: spec.periodMs !== undefined ? Number(spec.periodMs) : undefined,
    activeMs: spec.activeMs !== undefined ? Number(spec.activeMs) : undefined,
    offsetMs: spec.offsetMs !== undefined ? Number(spec.offsetMs) : undefined,
    heightTiles: spec.heightTiles !== undefined ? Number(spec.heightTiles) : undefined,
    bit,
  });
});

registerEntity('enemy.hover', (scene, spec) => {
  return new BitDrone(scene, spec.x, spec.y, {
    axis: spec.axis === 'y' ? 'y' : 'x',
    span: spec.span !== undefined ? Number(spec.span) : undefined,
    speed: spec.speed !== undefined ? Number(spec.speed) : undefined,
  });
});

registerEntity('enemy.sentinel', (scene, spec) => {
  const shieldBit: PhaseBit = Number(spec.shieldBit) === 1 ? 1 : 0;
  return new GlitchSentinel(scene, spec.x, spec.y, shieldBit);
});

registerEntity('trap.popspike', (scene, spec) => new DevilTrap(scene, spec.x, spec.y, { kind: 'popspike' }));
registerEntity('trap.crumble', (scene, spec) => new DevilTrap(scene, spec.x, spec.y, { kind: 'crumble' }));
registerEntity('trap.drop', (scene, spec) =>
  new DevilTrap(scene, spec.x, spec.y, {
    kind: 'drop',
    ceilingY: spec.ceilingY !== undefined ? Number(spec.ceilingY) : undefined,
  }),
);
registerEntity('trap.shift', (scene, spec) =>
  new DevilTrap(scene, spec.x, spec.y, {
    kind: 'shift',
    dx: spec.dx !== undefined ? Number(spec.dx) : -2,
  }),
);
