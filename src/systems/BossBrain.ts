export type BossMove = 'katana' | 'shoot' | 'laser' | 'dodge' | 'leap';

export interface BossSenseState {
  /** Signed horizontal offset (`player.x - boss.x`). */
  dx: number;
  /** Signed vertical offset (`player.y - boss.y`). */
  dy: number;
  /** Horizontal absolute distance between player and boss. */
  distance: number;
  playerVx: number;
  playerVy: number;
  playerAttacking: boolean;
  playerDashing: boolean;
  bossHpRatio: number;
  lastMove: BossMove | null;
  /** Uniform random value in `[0, 1)`. */
  rng: number;
}

export interface BossProfile {
  name: string;
  title: string;
  maxHp: number;
  accentHex: number;
  taunts: string[];
}

export const BOSS_ROSTER: Record<string, BossProfile> = {
  '1-1': {
    name: 'RONIN-01',
    title: 'BOOT GUARDIAN',
    maxHp: 90,
    accentHex: 0xff3b6b,
    taunts: ['Halt, runner! You’ll have to stomp me to get through!'],
  },
  '1-2': {
    name: 'VIPER-X',
    title: 'SIGNAL ASSASSIN',
    maxHp: 110,
    accentHex: 0xf43f8e,
    taunts: ['Signal Drift ends right here!', 'Watch the katana — and the laser!'],
  },
  '1-3': {
    name: 'SYNTAX SAMURAI',
    title: 'CHASM WARDEN',
    maxHp: 130,
    accentHex: 0xc084fc,
    taunts: ['Your packets end at my blade!', 'Jump over my laser if you can!'],
  },
  '2-1': {
    name: 'BITFLIP SHOGUN',
    title: 'FOUNDRY OVERLORD',
    maxHp: 150,
    accentHex: 0xf97316,
    taunts: ['I read every move you make!', 'Try hitting me — I will dodge!'],
  },
  '2-2': {
    name: 'KERNEL WARDEN',
    title: 'CORE ENFORCER',
    maxHp: 170,
    accentHex: 0xff3b6b,
    taunts: ['No unauthorized runner enters the Core!', 'Overclocking plasma rifles!'],
  },
  '2-3': {
    name: 'FIREWALL DAIMYO',
    title: 'OVERDRIVE RONIN',
    maxHp: 190,
    accentHex: 0xfb923c,
    taunts: ['Three checkpoints and you still face ME!', 'Brace for the crimson beam!'],
  },
  '3-1': {
    name: 'ABYSS BLADE',
    title: 'DEVIL SAMURAI',
    maxHp: 210,
    accentHex: 0x38bdf8,
    taunts: ['Survived the splitting pits? Now fight my katana!', 'Phase 2 awaits you!'],
  },
  '3-2': {
    name: 'SINGULARITY SHOGUN',
    title: 'FINAL BOSS',
    maxHp: 240,
    accentHex: 0xffd166,
    taunts: ['The Final Checkpoint belongs to ME!', 'All weapons armed: Bullets, Laser, Katana!'],
  },
  'ai-vault': {
    name: 'NEURAL RONIN',
    title: 'AI VAULT GUARDIAN',
    maxHp: 130,
    accentHex: 0xa855f7,
    taunts: ['Synthesized to stop you!', 'Adapt or get bonked!'],
  },
};

export function getBossProfile(levelId: string): BossProfile {
  return (
    BOSS_ROSTER[levelId] ?? {
      name: 'CYBER RONIN',
      title: 'SECTOR BOSS',
      maxHp: 120,
      accentHex: 0xff3b6b,
      taunts: ['Defeat me to unlock the Final Checkpoint!'],
    }
  );
}

/**
 * Pure reactive AI combat brain for the Sector Boss NPC.
 * Reads live player movement, distance, attacks, and dashes to pick smart counter-actions:
 * - `dodge`: evades incoming close-range punches/kicks/dashes
 * - `katana`: close-quarters neon katana slash
 * - `leap`: suddenly leaps right in front of a distant or airborne player
 * - `laser`: locks onto grounded mid-range runners with a sweeping beam
 * - `shoot`: fires aimed plasma bullets (`guli`) toward the player
 */
export function decideBossAction(s: BossSenseState): BossMove {
  const enraged = s.bossHpRatio <= 0.5;
  const closingSpeed = -Math.sign(s.dx) * s.playerVx;
  const rising = s.playerVy < -100;

  // 1. Reactive EVADE when player swings or dashes right into close range
  if (
    (s.distance < 115 || (s.distance < 155 && closingSpeed > 160)) &&
    (s.playerAttacking || s.playerDashing) &&
    s.lastMove !== 'dodge' &&
    s.rng < (enraged ? 0.68 : 0.55)
  ) {
    return 'dodge';
  }

  // 2. Close range (< 108px): Katana Slash or quick dodge-out
  if (s.distance < 108 && Math.abs(s.dy) < 55 && !rising) {
    if (s.lastMove === 'katana' && s.rng < 0.35) {
      return 'dodge';
    }
    return 'katana';
  }

  // 3. Far range or player jumping high: Sudden Ambush Leap right in front of the player!
  if ((s.distance > 195 || s.dy < -55 || rising) && s.lastMove !== 'leap' && s.rng < (enraged ? 0.48 : 0.38)) {
    return 'leap';
  }

  // 4. Mid-range grounded player: Cyber Laser sweep OR Rapid Plasma Bullets
  if (s.distance >= 108 && s.distance <= 320 && Math.abs(s.dy) < 62 && !rising && s.lastMove !== 'laser') {
    if (s.rng < 0.52) return 'laser';
    return 'shoot';
  }

  // 5. Default versatile counter: Aimed Plasma Bullets (`guli`) or Surprise Leap
  if (s.rng < 0.72 || s.lastMove === 'leap') return 'shoot';
  return 'leap';
}
