import Phaser from 'phaser';
import { generateVaultLevel, isAiEndpointConfigured } from '@/ai/oracle';
import { buildProceduralFallbackLevel } from '@/ai/proceduralFallback';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { registerLevel, WORLDS } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { profileManager } from '@/systems/ProfileManager';
import { save } from '@/systems/SaveManager';
import { openLeaderboardModal } from '@/ui/LeaderboardModal';
import { isModalOpen } from '@/ui/OverlayShell';
import { openProfileModal } from '@/ui/ProfileModal';
import type { DecryptionRank, LevelDef } from '@/types';

interface Card {
  kind: 'level' | 'ai-forge';
  level?: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
  row: number;
  col: number;
}

const THEME_ACCENTS: Record<string, number> = {
  meadow: 0x34d399,
  dusk: 0xfb923c,
  cave: 0xa78bfa,
  cyber: 0x22d3ee,
  core: 0xf43f8e,
};

const RANK_COLORS: Record<DecryptionRank, { bg: string; fg: string }> = {
  S: { bg: '#ffd166', fg: '#04121f' },
  A: { bg: '#22d3ee', fg: '#04121f' },
  B: { bg: '#f43f8e', fg: '#ffffff' },
};

function formatTime(ms?: number): string {
  if (!ms || ms <= 0) return '--:--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${secs}`;
}

/**
 * Custom Cartridge Dashboard (`LevelSelectScene`):
 * - Top telemetry bar (cleared sectors, total Cipher Shards, aggregate score, AI mode)
 * - High-contrast OLED 2-World grid with luminous CTA pills and Rank S/A/B badges
 * - Dedicated `[G] AI Level Forge` card + preserved `U` judge unlock-all shortcut
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private forging = false;
  private forgeSeq = 0;
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.selected = 0;
    this.forging = false;
    this.forgeSeq += 1;

    const theme = resolveTheme('cyber');
    createBackground(this, theme, GAME.WIDTH);

    // --- Top Cartridge Telemetry Dashboard Bar ---
    const allCampaign = WORLDS.flatMap((w) => w.levels);
    let clearedCount = 0;
    let totalShards = 0;
    let totalScore = 0;
    for (const lvl of allCampaign) {
      const b = save.bestFor(lvl.id);
      if (b) {
        clearedCount += 1;
        totalShards += b.shards ?? 0;
        totalScore += b.score;
      }
    }

    const dashBar = this.add
      .rectangle(GAME.WIDTH / 2, 34, GAME.WIDTH - 48, 48, 0x081326, 0.94)
      .setOrigin(0.5);
    dashBar.setStrokeStyle(2, 0x22d3ee, 0.65);

    // Live 2D Hero Avatar Icon + Callsign in Dashboard Header
    const avatarFrame = this.add
      .rectangle(48, 34, 34, 34, 0x0c1e38, 1)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x22d3ee, 0.95)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openProfile());
    void avatarFrame;
    this.add.image(48, 34, TEX.hero, 0).setDisplaySize(28, 28).setOrigin(0.5);

    this.add
      .text(74, 26, profileManager.name, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#22d3ee',
      })
      .setOrigin(0, 0.5);

    const maxShards = allCampaign.length * 3;
    this.add
      .text(74, 43, `SECTORS ${clearedCount}/${allCampaign.length} · ♦ ${totalShards}/${maxShards} · ${totalScore} PTS`, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#cbd5e1',
      })
      .setOrigin(0, 0.5);

    // High-contrast Profile & Settings button pill in top bar
    const profileBtnBg = this.add
      .rectangle(GAME.WIDTH - 322, 34, 152, 30, 0x7c3aed, 1)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0xe9d5ff, 0.95)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(GAME.WIDTH - 322, 34, '◈ PROFILE [O]', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    profileBtnBg
      .on('pointerover', () => profileBtnBg.setFillStyle(0x9333ea, 1))
      .on('pointerout', () => profileBtnBg.setFillStyle(0x7c3aed, 1))
      .on('pointerdown', () => {
        synth.play('ui');
        this.openProfile();
      });

    // High-contrast Leaderboard button pill in top bar
    const lbBtnBg = this.add
      .rectangle(GAME.WIDTH - 178, 34, 124, 30, 0x1d4ed8, 1)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x93c5fd, 0.95)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(GAME.WIDTH - 178, 34, '★ RANKS [L]', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    lbBtnBg
      .on('pointerover', () => lbBtnBg.setFillStyle(0x2563eb, 1))
      .on('pointerout', () => lbBtnBg.setFillStyle(0x1d4ed8, 1))
      .on('pointerdown', () => {
        synth.play('ui');
        this.openLeaderboard();
      });

    const aiReady = isAiEndpointConfigured();
    this.add
      .text(GAME.WIDTH - 36, 34, aiReady ? 'AI: LIVE' : 'AI: SEED', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: aiReady ? '#04121f' : '#fef08a',
        backgroundColor: aiReady ? '#34d399' : '#4c1d95',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(1, 0.5);

    // --- World Rows (3 Worlds + AI Forge in crisp 3x3 Grid) ---
    const labelY = [72, 206, 340];
    const rowBaseY = [134, 268, 402];

    WORLDS.forEach((world, worldIndex) => {
      this.add
        .text(GAME.WIDTH / 2, labelY[worldIndex] ?? 72 + worldIndex * 134, world.name.toUpperCase(), {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: worldIndex === 0 ? '#67e8f9' : worldIndex === 1 ? '#f472b6' : '#fde047',
        })
        .setOrigin(0.5);

      const isLastWorld = worldIndex === WORLDS.length - 1;
      const slotCount = isLastWorld ? world.levels.length + 1 : world.levels.length;
      const cardY = rowBaseY[worldIndex] ?? 134 + worldIndex * 134;

      world.levels.forEach((level, col) => {
        this.createLevelCard(level, worldIndex, col, slotCount, cardY);
      });

      if (isLastWorld) {
        this.createAiForgeCard(worldIndex, world.levels.length, slotCount, cardY);
      }
    });

    this.statusText = this.add
      .text(
        GAME.WIDTH / 2,
        482,
        '8 Sectors + AI Forge · Press O for Profile/Settings, L for Leaderboard, G for Random AI Vault.',
        {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#bae6fd',
          backgroundColor: '#071326e6',
          padding: { x: 14, y: 5 },
        },
      )
      .setOrigin(0.5);

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 20,
        'WASD/Arrows select · ENTER play · 1-8 quick · O Profile · L Ranks · G AI Forge · U unlock all',
        { fontFamily: GAME.MONO, fontSize: '11px', color: '#cfe0f5' },
      )
      .setOrigin(0.5);

    this.select(0);

    // Navigation & shortcuts (`DISC-04`, `REQ-M08`)
    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-A', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-D', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.moveRow(-1));
    this.input.keyboard?.on('keydown-W', () => this.moveRow(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.moveRow(1));
    this.input.keyboard?.on('keydown-S', () => this.moveRow(1));

    this.input.keyboard?.on('keydown-ENTER', () => this.activateSelected());
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (this.forging) {
        this.launchInstantOfflineVault();
      } else {
        this.activateSelected();
      }
    });
    this.input.keyboard?.on('keydown-Z', () => this.activateSelected());

    this.input.keyboard?.on('keydown-U', () => {
      if (this.forging) return;
      synth.play('checkpoint');
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });

    this.input.keyboard?.on('keydown-G', () => {
      if (!isModalOpen()) void this.triggerAiForge();
    });

    this.input.keyboard?.on('keydown-O', () => {
      if (!this.forging && !isModalOpen()) this.openProfile();
    });

    this.input.keyboard?.on('keydown-L', () => {
      if (!this.forging && !isModalOpen()) this.openLeaderboard();
    });

    this.input.keyboard?.on('keydown-M', () => {
      if (!isModalOpen()) synth.toggleMute();
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.forging || isModalOpen()) return;
      this.scene.start(SCENES.TITLE);
    });

    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (this.forging) return;
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.activateSelected();
      }
    });
  }

  private openProfile(): void {
    openProfileModal(this.game, () => {
      if (this.sys.isActive()) this.scene.restart();
    });
  }

  private openLeaderboard(): void {
    openLeaderboardModal(this.game, () => {
      if (this.sys.isActive()) this.scene.restart();
    });
  }

  private cardPositionX(col: number, totalCols: number, width: number, gap: number): number {
    const totalW = totalCols * width + (totalCols - 1) * gap;
    return GAME.WIDTH / 2 - totalW / 2 + width / 2 + col * (width + gap);
  }

  private createLevelCard(
    level: LevelDef,
    row: number,
    col: number,
    totalCols: number,
    y: number,
  ): void {
    const unlocked = save.isUnlocked(level.id);
    const width = 276;
    const height = 104;
    const gap = 20;
    const x = this.cardPositionX(col, totalCols, width, gap);
    const accent = THEME_ACCENTS[level.theme ?? 'meadow'] ?? 0x22d3ee;

    const frame = this.add
      .rectangle(0, 0, width, height, unlocked ? 0x10203a : 0x0d1524, 0.96)
      .setOrigin(0.5);
    frame.setStrokeStyle(2, unlocked ? 0x38bdf8 : 0x334155, unlocked ? 0.55 : 0.45);

    const topStripe = this.add
      .rectangle(0, -height / 2 + 2.5, width - 4, 4, unlocked ? accent : 0x475569, unlocked ? 1 : 0.5)
      .setOrigin(0.5);

    const number = this.add
      .text(-width / 2 + 10, -height / 2 + 9, `SECTOR ${level.id}`, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: unlocked ? '#67e8f9' : '#94a3b8',
      })
      .setOrigin(0, 0);

    const best = save.bestFor(level.id);
    const rankStyle = best?.rank ? RANK_COLORS[best.rank] : null;
    const rightBadge = this.add
      .text(
        width / 2 - 10,
        -height / 2 + 9,
        best?.rank ? `RANK ${best.rank}` : (level.theme ?? 'meadow').toUpperCase(),
        {
          fontFamily: GAME.MONO,
          fontSize: '9px',
          fontStyle: 'bold',
          color: rankStyle ? rankStyle.fg : '#cbd5e1',
          backgroundColor: rankStyle ? rankStyle.bg : '#1e293b',
          padding: { x: 5, y: 2 },
        },
      )
      .setOrigin(1, 0);

    const name = this.add
      .text(0, -13, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#94a3b8',
        align: 'center',
      })
      .setOrigin(0.5);

    const shardCount = best?.shards ?? 0;
    const shardVisual = '◆'.repeat(shardCount) + '◇'.repeat(Math.max(0, 3 - shardCount));
    const statsLabel = best
      ? `${shardVisual}  ·  ${best.score} pts  ·  ${formatTime(best.bestTimeMs)}`
      : '◇◇◇  ·  Not decrypted yet';

    const stats = this.add
      .text(0, 8, statsLabel, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: best ? '#a5f3fc' : '#94a3b8',
        align: 'center',
      })
      .setOrigin(0.5);

    const ctaPill = this.add
      .rectangle(0, height / 2 - 18, width - 24, 24, unlocked ? 0x06b6d4 : 0x1e293b, 1)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, unlocked ? 0xa5f3fc : 0x475569, 0.9);

    const badge = this.add
      .text(0, height / 2 - 18, unlocked ? '▶  PLAY SECTOR' : 'LOCKED  [PRESS U]', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: unlocked ? '#04121f' : '#fda4af',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [
      frame,
      topStripe,
      number,
      rightBadge,
      name,
      stats,
      ctaPill,
      badge,
    ]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.activateSelected();
    });

    this.cards.push({ kind: 'level', level, container, frame, locked: !unlocked, row, col });
  }

  private createAiForgeCard(row: number, col: number, totalCols: number, y: number): void {
    const width = 276;
    const height = 104;
    const gap = 20;
    const x = this.cardPositionX(col, totalCols, width, gap);

    const frame = this.add.rectangle(0, 0, width, height, 0x261242, 0.97).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xc084fc, 0.85);

    const topStripe = this.add
      .rectangle(0, -height / 2 + 2.5, width - 4, 4, 0xe879f9, 1)
      .setOrigin(0.5);

    const tag = this.add
      .text(-width / 2 + 10, -height / 2 + 9, 'AI BONUS TRACK', {
        fontFamily: GAME.MONO,
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#fde047',
      })
      .setOrigin(0, 0);

    const keyHint = this.add
      .text(width / 2 - 10, -height / 2 + 9, 'KEY G', {
        fontFamily: GAME.MONO,
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#04121f',
        backgroundColor: '#22d3ee',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(1, 0);

    const title = this.add
      .text(0, -13, 'AI Level Forge', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const desc = this.add
      .text(0, 8, 'Lengthy Random Vault (3 Checkpoints)', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#e9d5ff',
      })
      .setOrigin(0.5);

    const ctaPill = this.add
      .rectangle(0, height / 2 - 18, width - 24, 24, 0x9333ea, 1)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0xf5d0fe, 0.95);

    const badge = this.add
      .text(0, height / 2 - 18, '◆  SYNTHESIZE & PLAY', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [
      frame,
      topStripe,
      tag,
      keyHint,
      title,
      desc,
      ctaPill,
      badge,
    ]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.activateSelected();
    });

    this.cards.push({ kind: 'ai-forge', container, frame, locked: false, row, col });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      const isForge = card.kind === 'ai-forge';
      card.frame.setStrokeStyle(
        active ? 3 : 2,
        active ? 0xffd166 : isForge ? 0xc084fc : card.locked ? 0x334155 : 0x38bdf8,
        active ? 1 : isForge ? 0.85 : card.locked ? 0.45 : 0.55,
      );
      card.frame.setFillStyle(
        active
          ? isForge
            ? 0x3b1866
            : 0x183158
          : isForge
            ? 0x261242
            : card.locked
              ? 0x0d1524
              : 0x10203a,
        0.97,
      );
    });
  }

  private move(delta: number): void {
    if (this.forging) return;
    synth.play('ui');
    this.select(this.selected + delta);
  }

  private moveRow(deltaRow: number): void {
    if (this.forging) return;
    const current = this.cards[this.selected];
    if (!current) return;
    const totalRows = WORLDS.length;
    const targetRow = (current.row + deltaRow + totalRows) % totalRows;
    const candidates = this.cards
      .map((card, idx) => ({ card, idx }))
      .filter((item) => item.card.row === targetRow);
    if (candidates.length === 0) return;

    const best =
      candidates.find((item) => item.card.col === current.col) ??
      candidates[candidates.length - 1];
    synth.play('ui');
    this.select(best.idx);
  }

  private activateSelected(): void {
    if (this.forging) return;
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.kind === 'ai-forge') {
      void this.triggerAiForge();
      return;
    }

    if (card.locked || !card.level) {
      synth.play('hurt');
      this.cameras.main.shake(120, 0.004);
      return;
    }

    synth.unlock();
    synth.play('ui');
    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }

  private launchInstantOfflineVault(): void {
    this.forgeSeq += 1;
    const seed = Math.floor(100 + Math.random() * 899);
    const fallback = buildProceduralFallbackLevel(seed);
    registerLevel(fallback);
    this.forging = false;
    gameState.startRun('ai-vault');
    this.scene.start(SCENES.GAME, { levelId: 'ai-vault' });
  }

  private async triggerAiForge(): Promise<void> {
    if (this.forging) return;
    this.forging = true;
    const mySeq = ++this.forgeSeq;
    synth.unlock();
    synth.play('phase');

    this.statusText
      .setText('Forging Neural Vault via AI Gateway... (press SPACE for instant offline seed)')
      .setColor('#fde047');

    const result = await generateVaultLevel();
    if (mySeq !== this.forgeSeq || !this.sys.isActive()) return;

    this.forging = false;
    const tag =
      result.source === 'live-ai'
        ? `Live AI Vault #${result.seed} validated!`
        : `Gateway offline — launched Deterministic Seed #${result.seed}!`;
    this.statusText.setText(tag).setColor('#6ee7b7');

    gameState.startRun(result.level.id);
    this.scene.start(SCENES.GAME, { levelId: result.level.id });
  }
}
