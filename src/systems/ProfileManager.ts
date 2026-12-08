import { bus } from '@/core/EventBus';
import type { StorageLike } from '@/systems/SaveManager';

export type BuiltInAvatarId = 'packet' | 'devil' | 'solar' | 'phantom' | 'emerald' | 'shadow';
export type PixelStyle = 'true' | 'cyber' | 'gameboy';
export type PixelResolution = 12 | 16 | 20;
export type TrapChaos = 'normal' | 'devil' | 'insane';

export interface BuiltInAvatarDef {
  id: BuiltInAvatarId;
  name: string;
  tagline: string;
  body: string;
  bodyDark: string;
  scarf: string;
  visor: string;
  eye: string;
  accent: string;
  headgear: 'none' | 'horns' | 'crown' | 'halo' | 'antenna' | 'bandana';
}

export const BUILT_IN_AVATARS: readonly BuiltInAvatarDef[] = [
  {
    id: 'packet',
    name: 'Packet Bit',
    tagline: 'Original Cyber Runner',
    body: '#f7a83c',
    bodyDark: '#d9842a',
    scarf: '#ef476f',
    visor: '#0f1c2e',
    eye: '#36e6ff',
    accent: '#22d3ee',
    headgear: 'none',
  },
  {
    id: 'devil',
    name: 'Crimson Devil',
    tagline: 'Trap Master',
    body: '#e11d48',
    bodyDark: '#9f1239',
    scarf: '#1e1b4b',
    visor: '#140812',
    eye: '#fde047',
    accent: '#fb7185',
    headgear: 'horns',
  },
  {
    id: 'solar',
    name: 'Solar Hacker',
    tagline: 'Speedrun Gold',
    body: '#eab308',
    bodyDark: '#ca8a04',
    scarf: '#0284c7',
    visor: '#1c1917',
    eye: '#fef08a',
    accent: '#ffd166',
    headgear: 'crown',
  },
  {
    id: 'phantom',
    name: 'Phantom Glitch',
    tagline: 'Neon Ghost',
    body: '#8b5cf6',
    bodyDark: '#6d28d9',
    scarf: '#ec4899',
    visor: '#130c29',
    eye: '#f0abfc',
    accent: '#c084fc',
    headgear: 'halo',
  },
  {
    id: 'emerald',
    name: 'Emerald Bot',
    tagline: 'Kernel Droid',
    body: '#10b981',
    bodyDark: '#047857',
    scarf: '#f59e0b',
    visor: '#06201a',
    eye: '#6ee7b7',
    accent: '#34d399',
    headgear: 'antenna',
  },
  {
    id: 'shadow',
    name: 'Shadow Ninja',
    tagline: 'Stealth Dash',
    body: '#334155',
    bodyDark: '#1e293b',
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
    avatarId: 'packet',
    pixelResolution: 16,
    pixelStyle: 'true',
    settings: {
      sfxEnabled: true,
      musicEnabled: true,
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

      return {
        name: sanitizePlayerName(typeof parsed.name === 'string' ? parsed.name : fallback.name),
        avatarMode,
        avatarId,
        customAvatarDataUrl,
        pixelResolution,
        pixelStyle,
        settings: {
          sfxEnabled: parsed.settings?.sfxEnabled ?? true,
          musicEnabled: parsed.settings?.musicEnabled ?? true,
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
