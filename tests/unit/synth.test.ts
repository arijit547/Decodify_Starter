import { describe, expect, it } from 'vitest';
import { SoundSynth } from '@/core/synth';

describe('SoundSynth headless safety and mute persistence', () => {
  it('never throws when AudioContext is unavailable in Node/CI (EC-09)', () => {
    const synth = new SoundSynth(null);
    expect(() => synth.unlock()).not.toThrow();
    expect(() => synth.play('jump')).not.toThrow();
    expect(() => synth.play('dash')).not.toThrow();
    expect(() => synth.play('phase')).not.toThrow();
    expect(() => synth.play('shard')).not.toThrow();
    expect(() => synth.startMusic()).not.toThrow();
    expect(() => synth.stopMusic()).not.toThrow();
  });

  it('toggles and persists muted state cleanly across instances', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };

    const a = new SoundSynth(storage);
    expect(a.muted).toBe(false);
    expect(a.toggleMute()).toBe(true);
    expect(a.muted).toBe(true);

    const b = new SoundSynth(storage);
    expect(b.muted).toBe(true);
    expect(b.toggleMute()).toBe(false);
  });
});
