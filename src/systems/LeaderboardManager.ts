import type { StorageLike } from '@/systems/SaveManager';
import type { BuiltInAvatarId } from '@/systems/ProfileManager';
import type { DecryptionRank } from '@/types';

export interface LeaderboardEntry {
  id: string;
  name: string;
  isPlayer: boolean;
  avatarMode: 'builtin' | 'custom';
  avatarId: BuiltInAvatarId;
  customAvatarDataUrl?: string;
  score: number;
  sectorsCleared: number;
  shards: number;
  deaths: number;
  bestTimeMs: number;
  rank: DecryptionRank;
}

export type LeaderboardSort = 'score' | 'deaths' | 'shards';

export const LEADERBOARD_KEY = 'decodify.leaderboard.v1';

const RIVAL_SEEDS: readonly LeaderboardEntry[] = [
  {
    id: 'rival-kai',
    name: 'KAI_0X',
    isPlayer: false,
    avatarMode: 'builtin',
    avatarId: 'solar',
    score: 3680,
    sectorsCleared: 8,
    shards: 23,
    deaths: 2,
    bestTimeMs: 41200,
    rank: 'S',
  },
  {
    id: 'rival-nova',
    name: 'NOVA_BIT',
    isPlayer: false,
    avatarMode: 'builtin',
    avatarId: 'phantom',
    score: 2940,
    sectorsCleared: 7,
    shards: 19,
    deaths: 4,
    bestTimeMs: 48600,
    rank: 'A',
  },
  {
    id: 'rival-vex',
    name: 'VEX_DEVIL',
    isPlayer: false,
    avatarMode: 'builtin',
    avatarId: 'devil',
    score: 2220,
    sectorsCleared: 6,
    shards: 15,
    deaths: 6,
    bestTimeMs: 53900,
    rank: 'A',
  },
  {
    id: 'rival-zara',
    name: 'ZARA_SYN',
    isPlayer: false,
    avatarMode: 'builtin',
    avatarId: 'emerald',
    score: 1580,
    sectorsCleared: 4,
    shards: 11,
    deaths: 5,
    bestTimeMs: 59400,
    rank: 'A',
  },
  {
    id: 'rival-mira',
    name: 'MIRA_99',
    isPlayer: false,
    avatarMode: 'builtin',
    avatarId: 'shadow',
    score: 740,
    sectorsCleared: 2,
    shards: 5,
    deaths: 7,
    bestTimeMs: 68200,
    rank: 'B',
  },
  {
    id: 'rival-zero',
    name: 'ZERO_DAY',
    isPlayer: false,
    avatarMode: 'builtin',
    avatarId: 'packet',
    score: 360,
    sectorsCleared: 1,
    shards: 2,
    deaths: 9,
    bestTimeMs: 79500,
    rank: 'B',
  },
];

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export interface PlayerBoardUpdate {
  name: string;
  avatarMode: 'builtin' | 'custom';
  avatarId: BuiltInAvatarId;
  customAvatarDataUrl?: string;
  score: number;
  sectorsCleared: number;
  shards: number;
  deathsDelta?: number;
  bestTimeMs?: number;
  rank?: DecryptionRank;
}

const RANK_WEIGHT: Record<DecryptionRank, number> = { S: 3, A: 2, B: 1 };

/**
 * Local competitive leaderboard (`decodify.leaderboard.v1`) combining seeded
 * cyber-runner rivals with the player's live profile, custom pixelated avatar,
 * best score, shards, deaths, and fastest clear.
 */
export class LeaderboardManager {
  private playerEntry: LeaderboardEntry | null = null;

  constructor(private readonly storage: StorageLike | null = detectStorage()) {
    this.playerEntry = this.load();
  }

  getPlayerEntry(): LeaderboardEntry | null {
    return this.playerEntry ? { ...this.playerEntry } : null;
  }

  recordPlayer(update: PlayerBoardUpdate): LeaderboardEntry {
    const prev = this.playerEntry;
    const prevRank = prev?.rank ?? 'B';
    const nextRank =
      update.rank && RANK_WEIGHT[update.rank] >= RANK_WEIGHT[prevRank] ? update.rank : prevRank;

    const bestTimeMs =
      update.bestTimeMs && update.bestTimeMs > 0
        ? prev && prev.bestTimeMs > 0
          ? Math.min(prev.bestTimeMs, update.bestTimeMs)
          : update.bestTimeMs
        : (prev?.bestTimeMs ?? 0);

    this.playerEntry = {
      id: 'local-player',
      name: update.name,
      isPlayer: true,
      avatarMode: update.avatarMode,
      avatarId: update.avatarId,
      customAvatarDataUrl: update.customAvatarDataUrl,
      score: Math.max(prev?.score ?? 0, update.score),
      sectorsCleared: Math.max(prev?.sectorsCleared ?? 0, update.sectorsCleared),
      shards: Math.max(prev?.shards ?? 0, update.shards),
      deaths: Math.max(0, (prev?.deaths ?? 0) + (update.deathsDelta ?? 0)),
      bestTimeMs,
      rank: nextRank,
    };

    this.persist();
    return { ...this.playerEntry };
  }

  syncIdentity(identity: {
    name: string;
    avatarMode: 'builtin' | 'custom';
    avatarId: BuiltInAvatarId;
    customAvatarDataUrl?: string;
  }): void {
    if (!this.playerEntry) return;
    this.playerEntry = {
      ...this.playerEntry,
      name: identity.name,
      avatarMode: identity.avatarMode,
      avatarId: identity.avatarId,
      customAvatarDataUrl: identity.customAvatarDataUrl,
    };
    this.persist();
  }

  getSorted(sortBy: LeaderboardSort = 'score'): LeaderboardEntry[] {
    const all: LeaderboardEntry[] = RIVAL_SEEDS.map((r) => ({ ...r }));
    if (this.playerEntry) {
      all.push({ ...this.playerEntry });
    }

    return all.sort((a, b) => {
      if (sortBy === 'deaths') {
        if (a.deaths !== b.deaths) return a.deaths - b.deaths;
        return b.score - a.score;
      }
      if (sortBy === 'shards') {
        if (b.shards !== a.shards) return b.shards - a.shards;
        return b.score - a.score;
      }
      if (b.score !== a.score) return b.score - a.score;
      return a.deaths - b.deaths;
    });
  }

  resetPlayer(): void {
    this.playerEntry = null;
    if (!this.storage) return;
    try {
      this.storage.removeItem(LEADERBOARD_KEY);
    } catch {
      // Ignore storage errors.
    }
  }

  private load(): LeaderboardEntry | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(LEADERBOARD_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LeaderboardEntry;
      if (!parsed || typeof parsed.name !== 'string' || typeof parsed.score !== 'number') {
        return null;
      }
      return {
        ...parsed,
        id: 'local-player',
        isPlayer: true,
      };
    } catch {
      return null;
    }
  }

  private persist(): void {
    if (!this.storage || !this.playerEntry) return;
    try {
      this.storage.setItem(LEADERBOARD_KEY, JSON.stringify(this.playerEntry));
    } catch {
      // Ignore storage quota errors.
    }
  }
}

export const leaderboard = new LeaderboardManager();
