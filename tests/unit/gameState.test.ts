import { beforeEach, describe, expect, it } from 'vitest';
import { gameState } from '@/systems/GameState';

describe('GameState checkpoints, shards, and anti-score-farming', () => {
  beforeEach(() => {
    gameState.reset();
  });

  it('rolls back post-checkpoint score and coins on death while keeping checkpoint', () => {
    gameState.startRun('1-1');
    gameState.startLevel('1-1', 3);

    gameState.addCoin();
    gameState.addCoin();
    gameState.addCoin(); // +30 score, 3 coins
    expect(gameState.setCheckpoint({ x: 20, y: 12 })).toBe(true);

    gameState.addCoin();
    gameState.addCoin(); // +20 post-checkpoint
    expect(gameState.score).toBe(50);
    expect(gameState.coins).toBe(5);

    gameState.restoreOnDeath();

    expect(gameState.score).toBe(30);
    expect(gameState.coins).toBe(3);
    expect(gameState.levelCoins).toBe(3);
    expect(gameState.checkpoint).toEqual({ x: 20, y: 12 });
    expect(gameState.deathsInLevel).toBe(1);
  });

  it('rolls back all level earnings and clears checkpoint on manual attempt reset (R)', () => {
    gameState.startRun('1-1');
    gameState.addScore(100); // carried from prior level
    gameState.startLevel('1-2', 3);

    gameState.addCoin();
    gameState.addShard('1-2:shard:0');
    gameState.setCheckpoint({ x: 18, y: 12 });

    expect(gameState.score).toBe(160);
    expect(gameState.levelShards).toBe(1);

    gameState.resetLevelAttempt();

    expect(gameState.score).toBe(100);
    expect(gameState.coins).toBe(0);
    expect(gameState.levelCoins).toBe(0);
    expect(gameState.levelShards).toBe(0);
    expect(gameState.checkpoint).toBeNull();
  });

  it('deduplicates shard pickups and awards +50 points per unique shard', () => {
    gameState.startRun('1-1');
    gameState.startLevel('1-1', 3);

    expect(gameState.addShard('1-1:shard:0')).toBe(true);
    expect(gameState.addShard('1-1:shard:0')).toBe(false);
    expect(gameState.levelShards).toBe(1);
    expect(gameState.score).toBe(50);
  });

  it('computes S, A, and B decryption ranks from shards and deaths', () => {
    gameState.startRun('1-1');
    gameState.startLevel('1-1', 3);
    gameState.addShard('s1');
    gameState.addShard('s2');
    gameState.addShard('s3');
    expect(gameState.computeRank()).toBe('S');

    gameState.restoreOnDeath();
    expect(gameState.computeRank()).toBe('A');

    gameState.startLevel('1-2', 3);
    gameState.restoreOnDeath();
    gameState.restoreOnDeath();
    expect(gameState.computeRank()).toBe('B');
  });
});
