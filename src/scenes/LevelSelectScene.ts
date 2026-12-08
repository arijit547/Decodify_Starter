import Phaser from 'phaser';
import { generateVaultLevel } from '@/ai/oracle';
import { buildProceduralFallbackLevel } from '@/ai/proceduralFallback';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { synth } from '@/core/synth';
import { registerLevel, WORLDS } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import type { LevelDef } from '@/types';

interface Card {
  kind: 'level' | 'ai-forge';
  level?: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
  row: number;
  col: number;
}

function formatTime(ms?: number): string {
  if (!ms || ms <= 0) return '--:--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${secs}`;
}

/**
 * Responsive 2-World Level Select + `[G] AI Level Forge` (`EC-07`, `REQ-M08`).
 *
 * Fixes the starter's horizontal/vertical card overflow so all 5 campaign stages
 * and the AI Vault card fit cleanly inside 960×540 with WASD/Arrow 2D navigation
 * and the preserved `U` judge unlock-all shortcut.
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

    this.add
      .text(GAME.WIDTH / 2, 38, 'Select Sector', {
        fontFamily: GAME.FONT,
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 7,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 70, 'Clear a sector to unlock the next — or press G to forge an AI Vault', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#b8d7ff',
      })
      .setOrigin(0.5);

    const rowBaseY = [174, 344];
    const labelY = [100, 270];

    WORLDS.forEach((world, worldIndex) => {
      this.add
        .text(GAME.WIDTH / 2, labelY[worldIndex] ?? 100 + worldIndex * 170, world.name.toUpperCase(), {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: worldIndex === 0 ? '#7ef2d0' : '#ff8fd0',
        })
        .setOrigin(0.5);

      // World 2 row includes the 2 campaign levels + the AI Level Forge card (3 slots total)
      const slotCount = worldIndex === 1 ? world.levels.length + 1 : world.levels.length;
      const cardY = rowBaseY[worldIndex] ?? 174 + worldIndex * 170;

      world.levels.forEach((level, col) => {
        this.createLevelCard(level, worldIndex, col, slotCount, cardY);
      });

      if (worldIndex === 1) {
        this.createAiForgeCard(worldIndex, world.levels.length, slotCount, cardY);
      }
    });

    this.statusText = this.add
      .text(
        GAME.WIDTH / 2,
        444,
        'AI Forge uses FreeLLMAPI (/llm/v1) when online and falls back to instant seeded vaults offline.',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#9fd8ff',
          backgroundColor: '#0b1220aa',
          padding: { x: 12, y: 6 },
        },
      )
      .setOrigin(0.5);

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 28,
        'WASD / ←→↑↓  select    ENTER  play    1-5  quick    G  AI Forge    U  unlock all    M  mute    ESC  title',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.select(0);

    // Full WASD + Arrow navigation (`DISC-04`)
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

    // Judge unlock-all shortcut (`REQ-M08`, must remain intact!)
    this.input.keyboard?.on('keydown-U', () => {
      if (this.forging) return;
      synth.play('checkpoint');
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });

    // Discoverable <5s AI Level Forge shortcut (`REQ-B01`)
    this.input.keyboard?.on('keydown-G', () => {
      void this.triggerAiForge();
    });

    this.input.keyboard?.on('keydown-M', () => synth.toggleMute());
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.forging) return;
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
    const width = 250;
    const height = 122;
    const gap = 26;
    const x = this.cardPositionX(col, totalCols, width, gap);

    const frame = this.add.rectangle(0, 0, width, height, 0x131d2f, 0.94).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(-width / 2 + 12, -height / 2 + 8, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7ef2d0',
      })
      .setOrigin(0, 0);

    const themeTag = this.add
      .text(width / 2 - 12, -height / 2 + 8, (level.theme ?? 'meadow').toUpperCase(), {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#8ba3c7',
      })
      .setOrigin(1, 0);

    const name = this.add
      .text(0, -18, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#6c7c94',
        align: 'center',
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const statsLabel = best
      ? `♦ ${best.shards ?? 0}/3  ·  ${best.score} pts  ·  ${formatTime(best.bestTimeMs)}`
      : 'Not cleared yet';

    const stats = this.add
      .text(0, 14, statsLabel, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 20, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, themeTag, name, stats, badge]);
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
    const width = 250;
    const height = 122;
    const gap = 26;
    const x = this.cardPositionX(col, totalCols, width, gap);

    const frame = this.add.rectangle(0, 0, width, height, 0x221238, 0.96).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xff5ca8, 0.75);

    const tag = this.add
      .text(-width / 2 + 12, -height / 2 + 8, 'AI BONUS', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ffd166',
      })
      .setOrigin(0, 0);

    const keyHint = this.add
      .text(width / 2 - 12, -height / 2 + 8, '[G]', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#36e6ff',
      })
      .setOrigin(1, 0);

    const title = this.add
      .text(0, -16, '⚡ AI Level Forge', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const desc = this.add
      .text(0, 14, 'Live LLM or Offline Seed Vault', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#e0c6ff',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 20, 'GENERATE & PLAY', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ff8fd0',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, tag, keyHint, title, desc, badge]);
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
        active ? 0xffd166 : isForge ? 0xff5ca8 : 0xffffff,
        active ? 0.98 : isForge ? 0.65 : 0.2,
      );
      card.frame.setFillStyle(
        active ? (isForge ? 0x331854 : 0x1e2e48) : isForge ? 0x221238 : 0x131d2f,
        0.96,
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
    const targetRow = (current.row + deltaRow + 2) % 2;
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
      .setText('⚡ Forging Neural Vault via AI Gateway... (press SPACE for instant offline seed)')
      .setColor('#ffd166');

    const result = await generateVaultLevel();
    if (mySeq !== this.forgeSeq || !this.sys.isActive()) return;

    this.forging = false;
    const tag =
      result.source === 'live-ai'
        ? `Live AI Vault #${result.seed} validated!`
        : `Gateway offline — launched Deterministic Seed #${result.seed}!`;
    this.statusText.setText(tag).setColor('#7ef2d0');

    gameState.startRun(result.level.id);
    this.scene.start(SCENES.GAME, { levelId: result.level.id });
  }
}
