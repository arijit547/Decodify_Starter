import { describe, expect, it } from 'vitest';
import { SoundSynth } from '@/core/synth';
import { decideBossAction, getBossProfile } from '@/systems/BossBrain';

describe('BossBrain reactive AI & Adaptive Dynamic Music', () => {
  it('reactively dodges when player swings or dashes into close range', () => {
    const move = decideBossAction({
      dx: -75,
      dy: 0,
      distance: 75,
      playerVx: 240,
      playerVy: 0,
      playerAttacking: true,
      playerDashing: false,
      bossHpRatio: 0.8,
      lastMove: 'shoot',
      rng: 0.2,
    });
    expect(move).toBe('dodge');
  });

  it('uses Katana Slash in close combat and Ambush Leap against distant/airborne players', () => {
    const close = decideBossAction({
      dx: -60,
      dy: 0,
      distance: 60,
      playerVx: 0,
      playerVy: 0,
      playerAttacking: false,
      playerDashing: false,
      bossHpRatio: 1,
      lastMove: 'shoot',
      rng: 0.5,
    });
    expect(close).toBe('katana');

    const leap = decideBossAction({
      dx: -240,
      dy: -80,
      distance: 240,
      playerVx: 0,
      playerVy: -150,
      playerAttacking: false,
      playerDashing: false,
      bossHpRatio: 0.4,
      lastMove: 'shoot',
      rng: 0.15,
    });
    expect(leap).toBe('leap');
  });

  it('chooses Laser and Plasma Bullets at mid-range and provides unique sector boss profiles', () => {
    const laser = decideBossAction({
      dx: -180,
      dy: 0,
      distance: 180,
      playerVx: 100,
      playerVy: 0,
      playerAttacking: false,
      playerDashing: false,
      bossHpRatio: 0.9,
      lastMove: 'shoot',
      rng: 0.45,
    });
    expect(laser).toBe('laser');

    const shoot = decideBossAction({
      dx: -180,
      dy: 0,
      distance: 180,
      playerVx: 100,
      playerVy: 0,
      playerAttacking: false,
      playerDashing: false,
      bossHpRatio: 0.9,
      lastMove: 'laser',
      rng: 0.2,
    });
    expect(shoot).toBe('shoot');

    expect(getBossProfile('1-1').name).toBe('RONIN-01');
    expect(getBossProfile('3-2').maxHp).toBeGreaterThan(getBossProfile('1-1').maxHp);
  });

  it('smoothly ramps adaptive background music intensity up when moving/fighting and down when idle', () => {
    const s = new SoundSynth(null);
    s.setAdaptiveMusic(true);

    const start = s.currentIntensity;
    for (let i = 0; i < 15; i++) s.setMusicIntensity(1.0, true);
    const high = s.currentIntensity;
    expect(high).toBeGreaterThan(start + 0.5);

    for (let i = 0; i < 30; i++) s.setMusicIntensity(0.05, false);
    expect(s.currentIntensity).toBeLessThan(high - 0.3);
  });
});
