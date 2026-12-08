import type { StorageLike } from '@/systems/SaveManager';

export type SfxName =
  | 'jump'
  | 'doublejump'
  | 'dash'
  | 'phase'
  | 'coin'
  | 'shard'
  | 'stomp'
  | 'spring'
  | 'checkpoint'
  | 'hurt'
  | 'win'
  | 'ui'
  | 'trap'
  | 'crumble'
  | 'troll'
  | 'tungtung'
  | 'bonk'
  | 'punch'
  | 'kick'
  | 'katana'
  | 'laser'
  | 'shoot'
  | 'bossHit'
  | 'bossDefeat';

const MUTE_KEY = 'decodify.muted.v1';

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Zero-dependency Web Audio API procedural sound & **Adaptive Dynamic Music** engine.
 *
 * - Tempo and instrumental layers respond smoothly in real time to player movement speed,
 *   jumping/dashing, and Boss Battle intensity:
 *     - Idle (`intensity ~0.0`): slow chill ambient pulse (`340ms` step)
 *     - Running/Platforming (`0.3..0.65`): mid-tempo bass + synth arpeggio (`220..170ms`)
 *     - High-speed action / Boss (`0.75..1.0`): intense driving cyberpunk lead + drums (`145..120ms`)
 */
export class SoundSynth {
  private ctx: AudioContext | null = null;
  private isMuted = false;
  private musicAllowed = true;
  private adaptiveEnabled = true;
  private musicRequested = false;
  private musicActive = false;
  private musicTimeout: ReturnType<typeof setTimeout> | null = null;
  private step = 0;
  private intensity = 0.15;
  private bossMode = false;

  constructor(private readonly storage: StorageLike | null = detectStorage()) {
    this.loadMutePreference(false);
  }

  loadMutePreference(fallback: boolean): void {
    try {
      const saved = this.storage?.getItem(MUTE_KEY);
      this.isMuted = saved === '1' || (saved == null && fallback);
    } catch {
      this.isMuted = fallback;
    }
  }

  get muted(): boolean {
    return this.isMuted;
  }

  get musicEnabled(): boolean {
    return this.musicAllowed;
  }

  get currentIntensity(): number {
    return this.intensity;
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    try {
      this.storage?.setItem(MUTE_KEY, this.isMuted ? '1' : '0');
    } catch {
      // Ignore private browsing quota errors (`EC-10`).
    }
    if (!this.isMuted) this.unlock();
    this.syncMusic();
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicAllowed = enabled;
    this.syncMusic();
  }

  setAdaptiveMusic(adaptive: boolean): void {
    this.adaptiveEnabled = adaptive;
  }

  /**
   * Smoothly updates dynamic music intensity (`0..1`) from player velocity,
   * airborne/combat actions, and active boss fights.
   */
  setMusicIntensity(targetIntensity: number, bossActive = false): void {
    const clamped = Math.max(0, Math.min(1, targetIntensity));
    this.bossMode = bossActive;
    const effective = this.adaptiveEnabled ? clamped : 0.35;
    // Smooth interpolation so tempo glides organically rather than snapping
    const rate = effective > this.intensity ? 0.14 : 0.05;
    this.intensity += (effective - this.intensity) * rate;
  }

  toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    if (!this.isMuted) this.play('ui');
    return this.isMuted;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  }

  play(name: SfxName): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    switch (name) {
      case 'jump':
        this.tone(ctx, 'square', 240, 520, now, 0.1, 0.08);
        break;
      case 'doublejump':
        this.tone(ctx, 'triangle', 380, 780, now, 0.09, 0.09);
        this.tone(ctx, 'sine', 620, 980, now + 0.03, 0.08, 0.06);
        break;
      case 'dash':
        this.tone(ctx, 'sawtooth', 540, 180, now, 0.13, 0.09);
        break;
      case 'phase':
        this.tone(ctx, 'triangle', 420, 760, now, 0.06, 0.09);
        this.tone(ctx, 'square', 640, 480, now + 0.04, 0.06, 0.05);
        break;
      case 'coin':
        this.tone(ctx, 'sine', 780, 1180, now, 0.09, 0.09);
        break;
      case 'shard':
        this.tone(ctx, 'triangle', 523, 659, now, 0.08, 0.1);
        this.tone(ctx, 'triangle', 659, 988, now + 0.07, 0.1, 0.1);
        this.tone(ctx, 'sine', 988, 1318, now + 0.15, 0.14, 0.09);
        break;
      case 'stomp':
        this.tone(ctx, 'sawtooth', 190, 75, now, 0.11, 0.11);
        this.tone(ctx, 'square', 320, 480, now + 0.04, 0.08, 0.06);
        break;
      case 'spring':
        this.tone(ctx, 'triangle', 220, 880, now, 0.18, 0.1);
        break;
      case 'checkpoint':
        this.tone(ctx, 'sine', 440, 554, now, 0.09, 0.09);
        this.tone(ctx, 'sine', 659, 880, now + 0.09, 0.15, 0.09);
        break;
      case 'hurt':
        this.tone(ctx, 'sawtooth', 220, 80, now, 0.22, 0.11);
        break;
      case 'win':
        this.tone(ctx, 'triangle', 523, 523, now, 0.09, 0.1);
        this.tone(ctx, 'triangle', 659, 659, now + 0.1, 0.09, 0.1);
        this.tone(ctx, 'triangle', 784, 784, now + 0.2, 0.1, 0.1);
        this.tone(ctx, 'sine', 1046, 1046, now + 0.31, 0.24, 0.11);
        break;
      case 'ui':
        this.tone(ctx, 'sine', 620, 740, now, 0.05, 0.06);
        break;
      case 'trap':
        this.tone(ctx, 'sawtooth', 320, 920, now, 0.07, 0.09);
        break;
      case 'crumble':
        this.tone(ctx, 'square', 150, 55, now, 0.16, 0.1);
        this.tone(ctx, 'sawtooth', 110, 42, now + 0.06, 0.14, 0.08);
        break;
      case 'troll':
        this.tone(ctx, 'triangle', 680, 420, now, 0.11, 0.1);
        this.tone(ctx, 'triangle', 560, 280, now + 0.11, 0.14, 0.1);
        break;
      case 'tungtung':
        this.tone(ctx, 'triangle', 340, 190, now, 0.08, 0.13);
        this.tone(ctx, 'triangle', 340, 190, now + 0.12, 0.08, 0.13);
        this.tone(ctx, 'triangle', 390, 210, now + 0.24, 0.09, 0.14);
        break;
      case 'bonk':
        this.tone(ctx, 'sine', 620, 180, now, 0.11, 0.16);
        this.tone(ctx, 'triangle', 920, 320, now, 0.07, 0.12);
        this.tone(ctx, 'square', 220, 95, now + 0.04, 0.14, 0.09);
        break;
      case 'punch':
        this.tone(ctx, 'square', 260, 90, now, 0.07, 0.11);
        this.tone(ctx, 'triangle', 480, 160, now, 0.05, 0.08);
        break;
      case 'kick':
        this.tone(ctx, 'sawtooth', 190, 62, now, 0.11, 0.13);
        this.tone(ctx, 'square', 360, 120, now + 0.02, 0.09, 0.09);
        break;
      case 'katana':
        this.tone(ctx, 'sawtooth', 1180, 260, now, 0.14, 0.1);
        this.tone(ctx, 'sine', 1680, 520, now + 0.02, 0.11, 0.07);
        break;
      case 'laser':
        this.tone(ctx, 'sawtooth', 880, 210, now, 0.24, 0.11);
        this.tone(ctx, 'square', 440, 110, now, 0.24, 0.07);
        break;
      case 'shoot':
        this.tone(ctx, 'square', 720, 260, now, 0.08, 0.09);
        break;
      case 'bossHit':
        this.tone(ctx, 'sawtooth', 320, 110, now, 0.09, 0.13);
        this.tone(ctx, 'triangle', 680, 420, now + 0.02, 0.07, 0.09);
        break;
      case 'bossDefeat':
        this.tone(ctx, 'sawtooth', 420, 90, now, 0.22, 0.13);
        this.tone(ctx, 'triangle', 523, 784, now + 0.15, 0.16, 0.11);
        this.tone(ctx, 'sine', 784, 1318, now + 0.3, 0.32, 0.12);
        break;
    }
  }

  startMusic(): void {
    this.musicRequested = true;
    this.syncMusic();
  }

  stopMusic(): void {
    this.musicRequested = false;
    this.syncMusic();
  }

  private syncMusic(): void {
    const shouldPlay = this.musicRequested && this.musicAllowed && !this.isMuted && typeof window !== 'undefined';
    if (this.musicActive === shouldPlay) return;
    this.musicActive = shouldPlay;
    if (shouldPlay) {
      this.scheduleNextBeat();
      return;
    }
    if (this.musicTimeout !== null) {
      clearTimeout(this.musicTimeout);
      this.musicTimeout = null;
    }
  }

  private scheduleNextBeat(): void {
    if (!this.musicActive) return;

    // Tempo scales smoothly from 340ms (idle chill) down to 120ms (intense action / boss!)
    const level = this.bossMode ? Math.max(0.85, this.intensity) : this.intensity;
    const stepMs = Math.round(340 - level * 215);

    this.musicTimeout = setTimeout(() => {
      if (!this.musicActive) return;
      this.playMusicStep(level);
      this.scheduleNextBeat();
    }, stepMs);
  }

  private playMusicStep(level: number): void {
    if (this.isMuted || !this.musicAllowed) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const idx = this.step;
    this.step += 1;

    const normalBass = [110, 110, 146.83, 130.81, 110, 110, 164.81, 146.83];
    const bossBass = [98, 98, 116.54, 110, 98, 130.81, 146.83, 116.54];
    const arpNotes = [220, 261.63, 329.63, 392, 329.63, 293.66, 261.63, 329.63];
    const bossLead = [440, 0, 523.25, 493.88, 440, 0, 587.33, 523.25];

    // Layer 1 (always): Base synth bass — warm triangle when slow, sharper sawtooth when intense
    const bassFreq = (this.bossMode ? bossBass : normalBass)[idx % 8] ?? 110;
    const bassWave: OscillatorType = level > 0.65 ? 'sawtooth' : 'triangle';
    const bassVol = 0.022 + level * 0.02;
    this.tone(ctx, bassWave, bassFreq, bassFreq * 0.99, now, 0.16, bassVol);

    // Layer 2 (moving, level >= 0.28): Cyber arpeggio shimmer
    if (level >= 0.28 && idx % 2 === 0) {
      const arp = arpNotes[idx % arpNotes.length] ?? 261.63;
      this.tone(ctx, 'triangle', arp, arp * 1.005, now, 0.1, 0.015 + level * 0.015);
    }

    // Layer 3 (fast movement / jumping, level >= 0.55): Kick & synth pulse snare
    if (level >= 0.55) {
      if (idx % 4 === 0) {
        // Electronic kick punch
        this.tone(ctx, 'sine', 135, 42, now, 0.09, 0.055);
      } else if (idx % 4 === 2) {
        // Crisp retro synth hi-hat/snare tick
        this.tone(ctx, 'square', 920, 380, now, 0.035, 0.022);
      }
    }

    // Layer 4 (intense sprint / Boss Battle, level >= 0.78): Driving lead melody
    if (level >= 0.78) {
      const lead = bossLead[idx % bossLead.length] ?? 0;
      if (lead > 0) {
        this.tone(ctx, 'square', lead, lead * 0.995, now, 0.11, 0.026);
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    volume: number,
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    } catch {
      // Audio playback is strictly best-effort.
    }
  }
}

export const synth = new SoundSynth();
