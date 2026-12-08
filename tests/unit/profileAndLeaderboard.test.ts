import { describe, expect, it } from 'vitest';
import { LeaderboardManager } from '@/systems/LeaderboardManager';
import { ProfileManager, sanitizePlayerName } from '@/systems/ProfileManager';
import { quantizePixelBuffer } from '@/utils/pixelify';
import type { StorageLike } from '@/systems/SaveManager';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('ProfileManager, Pixelify, and LeaderboardManager', () => {
  it('sanitizes player callsigns and persists profile + custom pixel avatar + settings', () => {
    expect(sanitizePlayerName('  arijit!@# 547  ')).toBe('ARIJIT 547');
    expect(sanitizePlayerName('   ')).toBe('BIT');

    const storage = makeMemoryStorage();
    const pm = new ProfileManager(storage);
    expect(pm.name).toBe('BIT');

    pm.update({
      name: 'arijit_dev',
      avatarMode: 'custom',
      avatarId: 'devil',
      customAvatarDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      pixelResolution: 20,
      pixelStyle: 'cyber',
      settings: { screenShake: false, trapChaos: 'insane', musicEnabled: false },
    });

    const reloaded = new ProfileManager(storage).get();
    expect(reloaded.name).toBe('ARIJIT_DEV');
    expect(reloaded.avatarMode).toBe('custom');
    expect(reloaded.avatarId).toBe('devil');
    expect(reloaded.customAvatarDataUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(reloaded.pixelResolution).toBe(20);
    expect(reloaded.pixelStyle).toBe('cyber');
    expect(reloaded.settings.screenShake).toBe(false);
    expect(reloaded.settings.trapChaos).toBe('insane');
    expect(reloaded.settings.musicEnabled).toBe(false);
  });

  it('quantizes RGBA buffers across true, cyber, and gameboy pixel styles', () => {
    const raw = new Uint8ClampedArray([
      250, 20, 120, 255, // bright magenta
      10, 240, 250, 255, // bright cyan
      0, 0, 0, 0, // transparent pixel stays transparent
    ]);

    const truePx = quantizePixelBuffer(raw, 'true');
    expect(truePx[3]).toBe(255);
    expect(truePx[11]).toBe(0);

    const cyberPx = quantizePixelBuffer(raw, 'cyber');
    expect(cyberPx[0]).toBe(244); // snaps to cyber neon pink
    expect(cyberPx[4]).toBe(34); // snaps to cyber electric cyan

    const gbPx = quantizePixelBuffer(raw, 'gameboy');
    expect(gbPx[1]).toBeGreaterThan(gbPx[0]); // green channel dominant in GameBoy palette
  });

  it('records, sorts, syncs identity, and resets player entries in LeaderboardManager', () => {
    const storage = makeMemoryStorage();
    const lb = new LeaderboardManager(storage);

    expect(lb.getSorted('score').length).toBe(6);

    lb.recordPlayer({
      name: 'ARIJIT',
      avatarMode: 'custom',
      avatarId: 'packet',
      customAvatarDataUrl: 'data:image/png;base64,abc',
      score: 4200,
      sectorsCleared: 8,
      shards: 24,
      deathsDelta: 0,
      bestTimeMs: 39100,
      rank: 'S',
    });

    const top = lb.getSorted('score');
    expect(top[0].name).toBe('ARIJIT');
    expect(top[0].isPlayer).toBe(true);
    expect(top[0].score).toBe(4200);

    lb.syncIdentity({
      name: 'CYBER_KING',
      avatarMode: 'builtin',
      avatarId: 'solar',
    });
    expect(new LeaderboardManager(storage).getPlayerEntry()?.name).toBe('CYBER_KING');

    lb.resetPlayer();
    expect(lb.getPlayerEntry()).toBeNull();
  });
});
