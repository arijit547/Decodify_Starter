import { bus } from '@/core/EventBus';
import type { StorageLike } from '@/systems/SaveManager';

export type BuiltInAvatarId =
  | 'cyberpunk'
  | 'packet'
  | 'devil'
  | 'solar'
  | 'phantom'
  | 'emerald'
  | 'shadow';
export type PixelStyle = 'true' | 'cyber' | 'gameboy';
export type PixelResolution = 12 | 16 | 20;
export type TrapChaos = 'normal' | 'devil' | 'insane';
export type MusicMode = 'adaptive' | 'chill' | 'off';

export interface BuiltInAvatarDef {
  id: BuiltInAvatarId;
  name: string;
  tagline: string;
  skin: string;
  hair: string;
  body: string;
  bodyDark: string;
  pants: string;
  shoes: string;
  scarf: string;
  visor: string;
  eye: string;
  accent: string;
  headgear: 'none' | 'horns' | 'crown' | 'halo' | 'antenna' | 'bandana';
}

export const BUILT_IN_AVATARS: readonly BuiltInAvatarDef[] = [
  {
    id: 'cyberpunk',
    name: 'Cyberpunk Neo',
    tagline: 'Goggles & Scarf',
    skin: '#f6b888',
    hair: '#221442',
    body: '#1c2042',
    bodyDark: '#121530',
    pants: '#181a38',
    shoes: '#22d3ee',
    scarf: '#e11d48',
    visor: '#0b1930',
    eye: '#38bdf8',
    accent: '#22d3ee',
    headgear: 'none',
  },
  {
    id: 'packet',
    name: 'Cyber Alex',
    tagline: 'Street Runner',
    skin: '#f6c7a0',
    hair: '#1e293b',
    body: '#f97316',
    bodyDark: '#c2410c',
    pants: '#1e3a5f',
    shoes: '#22d3ee',
    scarf: '#ef476f',
    visor: '#0f1c2e',
    eye: '#36e6ff',
    accent: '#22d3ee',
    headgear: 'none',
  },
  {
    id: 'devil',
    name: 'Crimson Kai',
    tagline: 'Trap Daredevil',
    skin: '#f2be94',
    hair: '#be123c',
    body: '#e11d48',
    bodyDark: '#881337',
    pants: '#18181b',
    shoes: '#fb7185',
    scarf: '#fde047',
    visor: '#140812',
    eye: '#fde047',
    accent: '#fb7185',
    headgear: 'horns',
  },
  {
    id: 'solar',
    name: 'Solar Leo',
    tagline: 'Gold Speedster',
    skin: '#e7ab7c',
    hair: '#facc15',
    body: '#0284c7',
    bodyDark: '#0369a1',
    pants: '#0f172a',
    shoes: '#ffd166',
    scarf: '#ffd166',
    visor: '#1c1917',
    eye: '#fef08a',
    accent: '#ffd166',
    headgear: 'crown',
  },
  {
    id: 'phantom',
    name: 'Neon Aria',
    tagline: 'Cyber Phantom',
    skin: '#f7d2b5',
    hair: '#a855f7',
    body: '#7c3aed',
    bodyDark: '#5b21b6',
    pants: '#1e1b4b',
    shoes: '#f472b6',
    scarf: '#ec4899',
    visor: '#130c29',
    eye: '#f0abfc',
    accent: '#c084fc',
    headgear: 'halo',
  },
  {
    id: 'emerald',
    name: 'Tech Sam',
    tagline: 'Kernel Engineer',
    skin: '#d99b6c',
    hair: '#064e3b',
    body: '#10b981',
    bodyDark: '#047857',
    pants: '#1f2937',
    shoes: '#34d399',
    scarf: '#f59e0b',
    visor: '#06201a',
    eye: '#6ee7b7',
    accent: '#34d399',
    headgear: 'antenna',
  },
  {
    id: 'shadow',
    name: 'Shinobi Ren',
    tagline: 'Shadow Ninja',
    skin: '#f1c29b',
    hair: '#090d16',
    body: '#334155',
    bodyDark: '#0f172a',
    pants: '#0f172a',
    shoes: '#ef4444',
    scarf: '#ef4444',
    visor: '#020617',
    eye: '#38bdf8',
    accent: '#94a3b8',
    headgear: 'bandana',
  },
] as const;

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  musicMode: MusicMode;
  screenShake: boolean;
  trapChaos: TrapChaos;
}

export interface PlayerProfile {
  name: string;
  avatarMode: 'builtin' | 'custom';
  avatarId: BuiltInAvatarId;
  /** Compact 12-20px square PNG data URL of the pixelated uploaded photo. */
  customAvatarDataUrl?: string;
  pixelResolution: PixelResolution;
  pixelStyle: PixelStyle;
  settings: GameSettings;
}

export const PROFILE_KEY = 'decodify.profile.v1';

const VALID_AVATARS = new Set<string>(BUILT_IN_AVATARS.map((a) => a.id));

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function sanitizePlayerName(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_\- ]/g, '')
    .slice(0, 14)
    .trim();
  return cleaned.length > 0 ? cleaned : 'BIT';
}

export function getBuiltInAvatar(id: BuiltInAvatarId): BuiltInAvatarDef {
  return BUILT_IN_AVATARS.find((a) => a.id === id) ?? BUILT_IN_AVATARS[0];
}

export function createDefaultProfile(): PlayerProfile {
  return {
    name: 'BIT',
    avatarMode: 'builtin',
    avatarId: 'cyberpunk',
    pixelResolution: 16,
    pixelStyle: 'true',
    settings: {
      sfxEnabled: true,
      musicEnabled: true,
      musicMode: 'adaptive',
      screenShake: true,
      trapChaos: 'devil',
    },
  };
}

/**
 * Manages player identity (name, built-in/custom pixelated avatar) and
 * persisted gameplay settings (`decodify.profile.v1`).
 */
export class ProfileManager {
  private profile: PlayerProfile;

  constructor(private readonly storage: StorageLike | null = detectStorage()) {
    this.profile = this.load();
  }

  get(): PlayerProfile {
    return {
      ...this.profile,
      settings: { ...this.profile.settings },
    };
  }

  get name(): string {
    return this.profile.name;
  }

  get settings(): GameSettings {
    return this.profile.settings;
  }

  update(partial: Partial<Omit<PlayerProfile, 'settings'>> & { settings?: Partial<GameSettings> }): PlayerProfile {
    const nextName = partial.name !== undefined ? sanitizePlayerName(partial.name) : this.profile.name;
    const nextAvatarId =
      partial.avatarId && VALID_AVATARS.has(partial.avatarId)
        ? partial.avatarId
        : this.profile.avatarId;
    const nextCustomUrl =
      partial.customAvatarDataUrl !== undefined
        ? partial.customAvatarDataUrl
        : this.profile.customAvatarDataUrl;
    const nextMode =
      partial.avatarMode === 'custom' && nextCustomUrl
        ? 'custom'
        : partial.avatarMode === 'builtin'
          ? 'builtin'
          : this.profile.avatarMode === 'custom' && nextCustomUrl
            ? 'custom'
            : 'builtin';

    this.profile = {
      name: nextName,
      avatarMode: nextMode,
      avatarId: nextAvatarId,
      customAvatarDataUrl: nextCustomUrl,
      pixelResolution: partial.pixelResolution ?? this.profile.pixelResolution,
      pixelStyle: partial.pixelStyle ?? this.profile.pixelStyle,
      settings: {
        ...this.profile.settings,
        ...(partial.settings ?? {}),
      },
    };

    this.persist();
    bus.emit('profile:changed', {
      name: this.profile.name,
      avatarMode: this.profile.avatarMode,
      avatarId: this.profile.avatarId,
    });
    return this.get();
  }

  reset(): PlayerProfile {
    this.profile = createDefaultProfile();
    this.persist();
    bus.emit('profile:changed', {
      name: this.profile.name,
      avatarMode: this.profile.avatarMode,
      avatarId: this.profile.avatarId,
    });
    return this.get();
  }

  private load(): PlayerProfile {
    const fallback = createDefaultProfile();
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(PROFILE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      const avatarId =
        parsed.avatarId && VALID_AVATARS.has(parsed.avatarId)
          ? (parsed.avatarId as BuiltInAvatarId)
          : fallback.avatarId;
      const customAvatarDataUrl =
        typeof parsed.customAvatarDataUrl === 'string' &&
        parsed.customAvatarDataUrl.startsWith('data:image/')
          ? parsed.customAvatarDataUrl
          : undefined;
      const avatarMode = parsed.avatarMode === 'custom' && customAvatarDataUrl ? 'custom' : 'builtin';
      const pixelResolution: PixelResolution =
        parsed.pixelResolution === 12 || parsed.pixelResolution === 16 || parsed.pixelResolution === 20
          ? parsed.pixelResolution
          : 16;
      const pixelStyle: PixelStyle =
        parsed.pixelStyle === 'cyber' || parsed.pixelStyle === 'gameboy' ? parsed.pixelStyle : 'true';
      const trapChaos: TrapChaos =
        parsed.settings?.trapChaos === 'normal' || parsed.settings?.trapChaos === 'insane'
          ? parsed.settings.trapChaos
          : 'devil';
      const musicMode: MusicMode =
        parsed.settings?.musicMode === 'chill' || parsed.settings?.musicMode === 'off'
          ? parsed.settings.musicMode
          : parsed.settings?.musicEnabled === false
            ? 'off'
            : 'adaptive';

      return {
        name: sanitizePlayerName(typeof parsed.name === 'string' ? parsed.name : fallback.name),
        avatarMode,
        avatarId,
        customAvatarDataUrl,
        pixelResolution,
        pixelStyle,
        settings: {
          sfxEnabled: parsed.settings?.sfxEnabled ?? true,
          musicEnabled: musicMode !== 'off',
          musicMode,
          screenShake: parsed.settings?.screenShake ?? true,
          trapChaos,
        },
      };
    } catch {
      return fallback;
    }
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(PROFILE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota errors in private browsing.
    }
  }
}

export const profileManager = new ProfileManager();
