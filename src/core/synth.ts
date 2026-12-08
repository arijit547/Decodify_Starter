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
  | 'bonk';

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
 * Zero-dependency Web Audio API procedural sound & synthwave pulse engine.
 *
 * - Zero external audio files (cannot 404, zero licensing risk, 0 KB assets).
 * - Unlocks safely on first user gesture and never throws in headless Node/CI (`EC-09`).
 * - Persists mute toggle (`M`) in `decodify.muted.v1`.
 */
export class SoundSynth {
  private ctx: AudioContext | null = null;
  private isMuted = false;
  private musicAllowed = true;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private step = 0;

  constructor(private readonly storage: StorageLike | null = detectStorage()) {
    try {
      this.isMuted = this.storage?.getItem(MUTE_KEY) === '1';
    } catch {
      this.isMuted = false;
    }
  }

  get muted(): boolean {
    return this.isMuted;
  }

  get musicEnabled(): boolean {
    return this.musicAllowed;
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    try {
      this.storage?.setItem(MUTE_KEY, this.isMuted ? '1' : '0');
    } catch {
      // Ignore private browsing quota errors (`EC-10`).
    }
    if (this.isMuted) {
      this.stopMusic();
    } else {
      this.unlock();
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicAllowed = enabled;
    if (!enabled) {
      this.stopMusic();
    }
  }

  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    try {
      this.storage?.setItem(MUTE_KEY, this.isMuted ? '1' : '0');
    } catch {
      // Ignore private browsing quota errors (`EC-10`).
    }
    if (this.isMuted) {
      this.stopMusic();
    } else {
      this.unlock();
      this.play('ui');
    }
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
        // Rhythmic hollow wooden log drum knocks: TUNG! TUNG! TUNG!
        this.tone(ctx, 'triangle', 340, 190, now, 0.08, 0.13);
        this.tone(ctx, 'triangle', 340, 190, now + 0.12, 0.08, 0.13);
        this.tone(ctx, 'triangle', 390, 210, now + 0.24, 0.09, 0.14);
        break;
      case 'bonk':
        // Comical hollow wooden baseball-bat BONK!
        this.tone(ctx, 'sine', 620, 180, now, 0.11, 0.16);
        this.tone(ctx, 'triangle', 920, 320, now, 0.07, 0.12);
        this.tone(ctx, 'square', 220, 95, now + 0.04, 0.14, 0.09);
        break;
    }
  }

  startMusic(): void {
    if (this.isMuted || !this.musicAllowed || this.musicTimer !== null) return;
    if (typeof window === 'undefined') return;
    const bassNotes = [110, 110, 146.83, 130.81, 110, 110, 164.81, 146.83];

    this.musicTimer = setInterval(() => {
      if (this.isMuted || !this.musicAllowed) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const freq = bassNotes[this.step % bassNotes.length] ?? 110;
      this.step += 1;
      this.tone(ctx, 'triangle', freq, freq * 0.99, ctx.currentTime, 0.18, 0.032);
    }, 260);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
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
