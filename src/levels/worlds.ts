import level11 from './world1/1-1.json';
import level12 from './world1/1-2.json';
import level13 from './world1/1-3.json';
import level21 from './world2/2-1.json';
import level22 from './world2/2-2.json';
import level23 from './world2/2-3.json';
import level31 from './world3/3-1.json';
import level32 from './world3/3-2.json';
import type { LevelDef } from '@/types';

export interface World {
  id: number;
  name: string;
  levels: LevelDef[];
}

export const WORLDS: World[] = [
  {
    id: 1,
    name: 'World 1 · Surface Cartridge',
    levels: [
      level11 as unknown as LevelDef,
      level12 as unknown as LevelDef,
      level13 as unknown as LevelDef,
    ],
  },
  {
    id: 2,
    name: 'World 2 · Corrupted Kernel',
    levels: [
      level21 as unknown as LevelDef,
      level22 as unknown as LevelDef,
      level23 as unknown as LevelDef,
    ],
  },
  {
    id: 3,
    name: "World 3 · Devil's Gauntlet",
    levels: [
      level31 as unknown as LevelDef,
      level32 as unknown as LevelDef,
    ],
  },
];

const runtimeLevels = new Map<string, LevelDef>();

/** Register a level that was built at runtime. Replaces any level with the same id. */
export function registerLevel(level: LevelDef): void {
  runtimeLevels.set(level.id, level);
}

export function allLevels(): LevelDef[] {
  return [...WORLDS.flatMap((world) => world.levels), ...runtimeLevels.values()];
}

export function getLevel(id: string): LevelDef | undefined {
  return allLevels().find((level) => level.id === id);
}

export function nextLevel(id: string): LevelDef | undefined {
  const campaign = WORLDS.flatMap((world) => world.levels);
  const levels = campaign.some((level) => level.id === id) ? campaign : [...runtimeLevels.values()];
  const index = levels.findIndex((level) => level.id === id);
  return index >= 0 ? levels[index + 1] : undefined;
}

export function levelNumber(id: string): number {
  return allLevels().findIndex((level) => level.id === id) + 1;
}
