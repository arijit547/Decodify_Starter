import Phaser from 'phaser';
import { generateVaultLevel } from '@/ai/oracle';
import { GAME, SCENES } from '@/config/game';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { WORLDS } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { profileManager } from '@/systems/ProfileManager';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { openLeaderboardModal } from '@/ui/LeaderboardModal';
import { menuBackdrop, menuPanel, UI } from '@/ui/MenuStyle';
import { isModalOpen } from '@/ui/OverlayShell';
import { openProfileModal } from '@/ui/ProfileModal';
import type { LevelDef } from '@/types';

interface Card {
  level?: LevelDef;
  container: Phaser.GameObjects.Container;
  surface: Phaser.GameObjects.Graphics;
  row: number;
  col: number;
  locked: boolean;
}

const CAMPAIGN = WORLDS.flatMap((world) => world.levels);
const CARD_WIDTH = 185;
const CARD_HEIGHT = 86;
const ROW_ACCENTS = [0x67ebd5, 0x9db9f6, 0xf3b47e];
const FORGE_ACCENT = 0xc0a7ff;

function formatRecord(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;
}

export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private forging = false;
  private forgeSeq = 0;
  private detailTag!: Phaser.GameObjects.Text;
  private detailTitle!: Phaser.GameObjects.Text;
  private detailBody!: Phaser.GameObjects.Text;
  private detailRecord!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private playButton!: Button;
  private backButton!: Button;
  private dialogButtons: Button[] = [];
  private playerLabel!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data: { levelId?: string } = {}): void {
    this.cards = [];
    this.forging = false;
    this.forgeSeq += 1;
    menuBackdrop(this, 0.87);

    const cleared = CAMPAIGN.filter((level) => save.bestFor(level.id)).length;
    this.add.text(34, 22, 'Level Select', {
      fontFamily: GAME.FONT,
      fontSize: '33px',
      fontStyle: 'bold',
      color: UI.text,
    });
    this.add.image(45, 76, TEX.hero, 0).setDisplaySize(26, 26);
    this.playerLabel = this.add
      .text(64, 76, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: UI.muted,
      })
      .setOrigin(0, 0.5);
    const updateProfile = () =>
      this.playerLabel.setText(
        `${profileManager.name}   ·   ${cleared}/${CAMPAIGN.length} levels cleared`,
      );
    updateProfile();

    const profile = new Button(this, 571, 47, 'Settings', {
      width: 120,
      height: 38,
      hotkey: 'O',
      fontSize: '14px',
      onClick: () => {
        if (!this.forging) openProfileModal(this.game, updateProfile);
      },
    });
    const leaderboard = new Button(this, 714, 47, 'Leaderboard', {
      width: 145,
      height: 38,
      hotkey: 'L',
      fontSize: '14px',
      onClick: () => {
        if (!this.forging) openLeaderboardModal(this.game, updateProfile);
      },
    });
    this.dialogButtons = [profile, leaderboard];
    this.backButton = new Button(this, 865, 47, 'Back', {
      width: 114,
      height: 38,
      hotkey: 'ESC',
      fontSize: '14px',
      onClick: () => this.goBack(),
    });

    WORLDS.forEach((world, row) => {
      const y = 105 + row * 125;
      this.add.text(34, y, world.name, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: UI.muted,
      });
      world.levels.forEach((level, col) => this.createCard(row, col, y + 62, level));
      if (row === WORLDS.length - 1) this.createCard(row, world.levels.length, y + 62);
    });

    menuPanel(this, 636, 105, 286, 375);
    this.detailTag = this.add
      .text(660, 128, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: UI.accent,
      })
      .setLetterSpacing(1);
    this.detailTitle = this.add.text(660, 154, '', {
      fontFamily: GAME.FONT,
      fontSize: '26px',
      fontStyle: 'bold',
      color: UI.text,
      wordWrap: { width: 238 },
    });
    this.detailBody = this.add.text(660, 224, '', {
      fontFamily: GAME.FONT,
      fontSize: '15px',
      color: UI.muted,
      lineSpacing: 5,
      wordWrap: { width: 235 },
    });
    this.add.rectangle(660, 339, 238, 1, UI.border).setOrigin(0);
    this.detailRecord = this.add.text(660, 353, '', {
      fontFamily: GAME.MONO,
      fontSize: '11px',
      color: UI.muted,
      lineSpacing: 5,
      wordWrap: { width: 235 },
    });
    this.statusText = this.add.text(660, 401, '', {
      fontFamily: GAME.FONT,
      fontSize: '12px',
      color: UI.amber,
      wordWrap: { width: 238 },
    });
    this.playButton = new Button(this, 779, 448, 'Play Level', {
      width: 238,
      height: 42,
      variant: 'primary',
      align: 'left',
      hotkey: 'ENTER',
      onClick: () => this.activateSelected(),
    });

    this.add.text(34, 506, 'Arrows  Select     Enter  Confirm     1–8  Quick Play     G  Forge', {
      fontFamily: GAME.MONO,
      fontSize: '11px',
      color: UI.muted,
    });
    const preferred = data.levelId
      ? this.cards.findIndex((card) => card.level?.id === data.levelId && !card.locked)
      : -1;
    const nextUncleared = this.cards.findIndex(
      (card) => card.level && !card.locked && !save.bestFor(card.level.id),
    );
    this.select(preferred >= 0 ? preferred : Math.max(0, nextUncleared));

    const keyboard = this.input.keyboard;
    for (const [keys, delta] of [
      [['LEFT', 'A'], -1],
      [['RIGHT', 'D'], 1],
    ] as const) {
      keys.forEach((key) => keyboard?.on('keydown-' + key, () => this.move(delta, 0)));
    }
    for (const [keys, delta] of [
      [['UP', 'W'], -1],
      [['DOWN', 'S'], 1],
    ] as const) {
      keys.forEach((key) => keyboard?.on('keydown-' + key, () => this.move(0, delta)));
    }
    for (const key of ['ENTER', 'SPACE', 'Z']) {
      keyboard?.on('keydown-' + key, (event: KeyboardEvent) => {
        if (!isModalOpen() && !event.repeat) this.activateSelected();
      });
    }
    keyboard?.on('keydown-O', () => profile.activate());
    keyboard?.on('keydown-L', () => leaderboard.activate());
    keyboard?.on('keydown-ESC', (event: KeyboardEvent) => {
      if (!isModalOpen() && !event.repeat) this.goBack();
    });
    keyboard?.on('keydown-G', () => {
      if (!isModalOpen() && !this.forging) {
        this.select(this.cards.length - 1);
        void this.triggerAiForge();
      }
    });
    keyboard?.on('keydown-U', () => {
      if (this.forging || isModalOpen()) return;
      synth.play('checkpoint');
      save.unlockAll(CAMPAIGN.map((level) => level.id));
      this.scene.restart({ levelId: this.cards[this.selected]?.level?.id });
    });
    keyboard?.on('keydown-M', () => {
      if (!isModalOpen()) synth.toggleMute();
    });
    keyboard?.on('keydown', (event: KeyboardEvent) => {
      const quickPlay = /^Digit([1-8])$/.exec(event.code);
      if (!quickPlay || this.forging || isModalOpen() || event.repeat) return;
      this.select(Number(quickPlay[1]) - 1);
      this.activateSelected();
    });
  }

  private createCard(row: number, col: number, y: number, level?: LevelDef): void {
    const x = 34 + col * (CARD_WIDTH + 10);
    const locked = Boolean(level && !save.isUnlocked(level.id));
    const best = level ? save.bestFor(level.id) : undefined;
    const surface = this.add.graphics();
    const tag = this.add.text(13, 10, level?.id ?? 'BONUS', {
      fontFamily: GAME.MONO,
      fontSize: '11px',
      fontStyle: 'bold',
      color: locked ? '#91a1b8' : level ? UI.accent : '#d4bbff',
    });
    const name = this.add.text(13, 28, level?.name ?? 'AI Vault', {
      fontFamily: GAME.FONT,
      fontSize: '15px',
      fontStyle: 'bold',
      color: locked ? '#b2bfd0' : UI.text,
      wordWrap: { width: CARD_WIDTH - 22 },
    });
    const state = this.add
      .text(
        13,
        71,
        locked
          ? 'Locked'
          : best
            ? `Cleared · Rank ${best.rank ?? '–'}`
            : level
              ? 'Ready to play'
              : 'Generate a level',
        {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          color: UI.muted,
        },
      )
      .setOrigin(0, 0.5);
    const content = this.add.container(-CARD_WIDTH / 2, -CARD_HEIGHT / 2, [
      surface,
      tag,
      name,
      state,
    ]);
    const container = this.add.container(x + CARD_WIDTH / 2, y, [content]);
    container.setSize(CARD_WIDTH, CARD_HEIGHT).setInteractive({ useHandCursor: true });
    const index = this.cards.length;
    container.on('pointerup', () => {
      if (this.forging) return;
      this.select(index);
      synth.play('ui');
    });
    this.cards.push({ level, container, surface, row, col, locked });
  }

  private select(index: number): void {
    const current = this.cards[index];
    if (!current || this.forging) return;
    this.selected = index;
    this.cards.forEach(({ surface, locked, row, level }, i) => {
      const active = i === index;
      const accent = level ? ROW_ACCENTS[row] : FORGE_ACCENT;
      surface.clear();
      surface
        .fillStyle(active ? 0x23364c : locked ? 0x131c2d : 0x17253a)
        .fillRoundedRect(0, 0, CARD_WIDTH, CARD_HEIGHT, 9);
      surface
        .lineStyle(active ? 2 : 1, active ? accent : UI.border)
        .strokeRoundedRect(0, 0, CARD_WIDTH, CARD_HEIGHT, 9);
      if (!locked) surface.fillStyle(accent).fillRoundedRect(CARD_WIDTH - 25, 14, 12, 3, 1);
    });

    const level = current.level;
    const best = level ? save.bestFor(level.id) : undefined;
    this.detailTag.setText(level ? `LEVEL ${level.id}` : 'BONUS LEVEL');
    this.detailTitle.setText(level?.name ?? 'AI Vault');
    this.detailBody.setText(
      level?.hint ??
        'Generate a fresh vault. The game can create an offline vault if the AI service is unavailable.',
    );
    this.detailRecord.setText(
      best
        ? `Best score  ${best.score}\nBest time   ${best.bestTimeMs ? formatRecord(best.bestTimeMs) : '–'}`
        : level
          ? 'No clear recorded'
          : '',
    );
    const previous = CAMPAIGN[index - 1];
    this.statusText.setText(current.locked && previous ? `Clear ${previous.name} to unlock.` : '');
    this.playButton.setVariant(level ? 'primary' : 'accent');
    this.playButton.setLabel(current.locked ? 'Locked' : level ? 'Play Level' : 'Generate & Play');
    this.playButton.setEnabled(!current.locked);
  }

  private move(dx: number, dy: number): void {
    if (this.forging || isModalOpen()) return;
    const current = this.cards[this.selected];
    if (!current) return;
    const rows = WORLDS.length;
    const cols = 3;
    const row = (current.row + dy + rows) % rows;
    const col = (current.col + dx + cols) % cols;
    const target = this.cards.findIndex((card) => card.row === row && card.col === col);
    if (target !== -1) {
      this.select(target);
      synth.play('ui');
    }
  }

  private activateSelected(): void {
    if (isModalOpen()) return;
    if (this.forging) {
      void this.triggerAiForge(true);
      return;
    }
    const card = this.cards[this.selected];
    if (!card || card.locked) return;
    if (!card.level) {
      void this.triggerAiForge();
      return;
    }
    synth.unlock();
    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }

  private goBack(): void {
    if (this.forging) {
      this.forgeSeq += 1;
      this.forging = false;
      this.dialogButtons.forEach((button) => button.setEnabled(true));
      this.select(this.selected);
      this.backButton.setLabel('Back');
      return;
    }
    this.scene.start(SCENES.TITLE);
  }

  private async triggerAiForge(offline = false): Promise<void> {
    if (this.forging && !offline) return;
    this.forging = true;
    const sequence = ++this.forgeSeq;
    const isCurrent = () => this.sys.isActive() && this.forgeSeq === sequence;
    synth.unlock();
    synth.play('phase');
    this.statusText.setText('Generating vault…');
    this.dialogButtons.forEach((button) => button.setEnabled(false));
    this.playButton.setLabel('Play Offline Now');
    this.backButton.setLabel('Cancel');

    const result = await generateVaultLevel({
      shouldApply: isCurrent,
      checkHealth: offline ? async () => false : undefined,
    });
    if (!isCurrent()) return;
    this.forging = false;
    gameState.startRun(result.level.id);
    this.scene.start(SCENES.GAME, { levelId: result.level.id });
  }
}
