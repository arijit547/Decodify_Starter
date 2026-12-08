import { bus } from '@/core/EventBus';
import type { DecryptionRank, TilePoint } from '@/types';

interface AttemptSnapshot {
  coins: number;
  levelCoins: number;
  score: number;
  levelShards: number;
  collectedShardIds: Set<string>;
}

/**
 * Run state that must survive a scene restart: lives, coins, score, shards,
 * and active mid-level checkpoint snapshots.
 */
class GameState {
  lives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  /** Unique Cipher Shards collected in the current level. */
  levelShards = 0;
  totalLevelShards = 0;
  elapsedMs = 0;
  deathsInLevel = 0;
  deathSpots: Array<{ x: number; y: number }> = [];
  currentLevelId = '';
  checkpoint: TilePoint | null = null;
  collectedShardIds = new Set<string>();

  private levelStartSnapshot: AttemptSnapshot = this.emptySnapshot();
  private checkpointSnapshot: AttemptSnapshot | null = null;

  private emptySnapshot(): AttemptSnapshot {
    return {
      coins: 0,
      levelCoins: 0,
      score: 0,
      levelShards: 0,
      collectedShardIds: new Set<string>(),
    };
  }

  private takeSnapshot(): AttemptSnapshot {
    return {
      coins: this.coins,
      levelCoins: this.levelCoins,
      score: this.score,
      levelShards: this.levelShards,
      collectedShardIds: new Set(this.collectedShardIds),
    };
  }

  private applySnapshot(snap: AttemptSnapshot): void {
    this.coins = snap.coins;
    this.levelCoins = snap.levelCoins;
    this.score = snap.score;
    this.levelShards = snap.levelShards;
    this.collectedShardIds = new Set(snap.collectedShardIds);
    bus.emit('coins:changed', { coins: this.coins });
    bus.emit('score:changed', { score: this.score });
    bus.emit('shards:changed', { shards: this.levelShards, total: this.totalLevelShards });
  }

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.startLevel(levelId);
  }

  /** Entering a fresh level keeps lives/score and snapshots the entry baseline. */
  startLevel(levelId: string, totalShards = 0): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.levelShards = 0;
    this.totalLevelShards = totalShards;
    this.elapsedMs = 0;
    this.deathsInLevel = 0;
    this.deathSpots = [];
    this.checkpoint = null;
    this.collectedShardIds.clear();
    this.levelStartSnapshot = this.takeSnapshot();
    this.checkpointSnapshot = null;
  }

  /** Called when restarting the same level after death with checkpoint active. */
  prepareRespawn(totalShards: number): void {
    this.totalLevelShards = totalShards;
    bus.emit('shards:changed', { shards: this.levelShards, total: this.totalLevelShards });
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addShard(id: string): boolean {
    if (this.collectedShardIds.has(id)) return false;
    this.collectedShardIds.add(id);
    this.levelShards = this.collectedShardIds.size;
    this.addScore(50);
    bus.emit('shards:changed', { shards: this.levelShards, total: this.totalLevelShards });
    return true;
  }

  hasShard(id: string): boolean {
    return this.collectedShardIds.has(id);
  }

  setCheckpoint(pt: TilePoint): boolean {
    if (this.checkpoint && this.checkpoint.x === pt.x && this.checkpoint.y === pt.y) {
      return false;
    }
    this.checkpoint = { x: pt.x, y: pt.y };
    this.checkpointSnapshot = this.takeSnapshot();
    bus.emit('checkpoint:reached', { tx: pt.x, ty: pt.y });
    return true;
  }

  /** Record a physical death coordinate so GameScene can stamp crimson X markers. */
  recordDeathSpot(x: number, y: number): void {
    this.deathSpots.push({ x, y });
    if (this.deathSpots.length > 24) this.deathSpots.shift();
  }

  /** Roll back post-checkpoint earnings on death so players cannot farm score. */
  restoreOnDeath(): void {
    this.deathsInLevel += 1;
    bus.emit('deaths:changed', { deaths: this.deathsInLevel });
    this.applySnapshot(this.checkpointSnapshot ?? this.levelStartSnapshot);
  }

  /** Manual `R` restart: clear checkpoint and restore level-entry score/coins. */
  resetLevelAttempt(): void {
    this.checkpoint = null;
    this.checkpointSnapshot = null;
    this.elapsedMs = 0;
    this.applySnapshot(this.levelStartSnapshot);
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  computeRank(): DecryptionRank {
    const allShards = this.totalLevelShards > 0 ? this.levelShards >= this.totalLevelShards : true;
    if (allShards && this.deathsInLevel === 0) return 'S';
    if (
      (this.totalLevelShards > 0 && this.levelShards >= Math.max(1, this.totalLevelShards - 1)) ||
      this.deathsInLevel <= 1
    ) {
      return 'A';
    }
    return 'B';
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.levelShards = 0;
    this.totalLevelShards = 0;
    this.elapsedMs = 0;
    this.deathsInLevel = 0;
    this.currentLevelId = '';
    this.checkpoint = null;
    this.collectedShardIds.clear();
    this.levelStartSnapshot = this.emptySnapshot();
    this.checkpointSnapshot = null;
  }
}

export const gameState = new GameState();
