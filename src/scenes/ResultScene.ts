import Phaser from 'phaser';
import { generateVaultLevel } from '@/ai/oracle';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { synth } from '@/core/synth';
import { TEX } from '@/core/textures';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { profileManager } from '@/systems/ProfileManager';
import { save } from '@/systems/SaveManager';
import { Button, type ButtonVariant } from '@/ui/Button';
import { openLeaderboardModal } from '@/ui/LeaderboardModal';
import { menuBackdrop, menuPanel, UI } from '@/ui/MenuStyle';
import { isModalOpen } from '@/ui/OverlayShell';
import type { DecryptionRank, RunResult } from '@/types';

const RANK_COLORS: Record<DecryptionRank, { hex: number; text: string }> = {
  S: { hex: 0xffc686, text: '#ffc686' },
  A: { hex: 0x67ebd5, text: '#67ebd5' },
  B: { hex: 0xc9b0ff, text: '#c9b0ff' },
};

function formatRunTime(ms?: number): string {
  if (ms === undefined) return '–';
  const centiseconds = Math.floor(ms / 10);
  const minutes = Math.floor(centiseconds / 6000);
  const seconds = Math.floor(centiseconds / 100) % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${(centiseconds % 100).toString().padStart(2, '0')}`;
}

interface ResultAction {
  label: string;
  hotkey: string;
  variant?: ButtonVariant;
  run: () => void;
}

export class ResultScene extends Phaser.Scene {
  private result!: RunResult;
  private buttons: Button[] = [];
  private selected = 0;
  private forging = false;
  private forgeSequence = 0;
  private forgeButton?: Button;
  private leaderboardButton?: Button;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    this.forging = false;
    this.forgeButton = undefined;
    this.leaderboardButton = undefined;
    this.forgeSequence += 1;
    synth.stopMusic();
    const complete = data.outcome === 'complete';
    const isVault = data.levelId === 'ai-vault';
    const next = isVault ? undefined : nextLevel(data.levelId);
    menuBackdrop(this, 0.85);

    if (complete) this.buildReport(next === undefined && !isVault);
    else this.buildFullLoseCutscene(data);

    const retry: ResultAction = { label: 'Retry', hotkey: 'R', run: () => this.retry() };
    const leaderboard: ResultAction = {
      label: 'Leaderboard',
      hotkey: 'L',
      run: () => openLeaderboardModal(this.game),
    };
    const select: ResultAction = {
      label: 'Level Select',
      hotkey: 'ESC',
      run: () => this.toSelect(),
    };
    const forge: ResultAction = {
      label: 'New Vault',
      hotkey: 'G',
      variant: 'accent',
      run: () => void this.forgeNextVault(),
    };
    const actions =
      complete && next
        ? [
            { label: 'Next Level', hotkey: 'ENTER', run: () => this.startNext(next.id) },
            retry,
            leaderboard,
            select,
          ]
        : isVault
          ? complete
            ? [forge, retry, leaderboard, select]
            : [retry, forge, leaderboard, select]
          : complete
            ? [select, retry, leaderboard]
            : [retry, leaderboard, select];

    const width = actions.length === 4 ? 206 : 224;
    const gap = 12;
    const total = width * actions.length + gap * (actions.length - 1);
    const y = complete ? 464 : 474;
    this.buttons = actions.map((action, index) => {
      const x = (GAME.WIDTH - total + width) / 2 + index * (width + gap);
      const button = new Button(this, x, y, action.label, {
        width,
        height: 46,
        align: 'left',
        variant: index === 0 ? 'primary' : action.variant,
        hotkey: action.hotkey,
        onClick: action.run,
      });
      button.on('pointerover', () => this.select(index));
      if (action === forge) this.forgeButton = button;
      if (action === leaderboard) this.leaderboardButton = button;
      return button;
    });
    this.select(0);

    if (complete && next) {
      this.add
        .text(GAME.WIDTH / 2, 512, `Next  ·  ${next.id}  ${next.name}`, {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: UI.muted,
        })
        .setOrigin(0.5);
    }

    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-LEFT', () => this.move(-1));
    keyboard?.on('keydown-RIGHT', () => this.move(1));
    keyboard?.on('keydown-ENTER', (event: KeyboardEvent) => {
      if (!event.repeat && !isModalOpen()) this.buttons[this.selected]?.activate();
    });
    const shortcuts = { R: retry, L: leaderboard, ESC: select, G: forge };
    Object.entries(shortcuts).forEach(([key, action]) => {
      keyboard?.on('keydown-' + key, (event: KeyboardEvent) => {
        const index = actions.indexOf(action);
        if (index !== -1 && !event.repeat && !isModalOpen()) this.buttons[index]?.activate();
      });
    });
  }

  private buildReport(campaignComplete: boolean): void {
    const data = this.result;
    const level = getLevel(data.levelId);
    const best = save.bestFor(data.levelId);
    const rank = data.rank ?? 'B';
    const palette = RANK_COLORS[rank];

    this.add.text(36, 27, campaignComplete ? 'Campaign Complete' : 'Level Complete', {
      fontFamily: GAME.FONT,
      fontSize: '38px',
      fontStyle: 'bold',
      color: UI.text,
    });
    this.add.text(38, 80, `${data.levelId.toUpperCase()}   ·   ${level?.name ?? 'Level'}`, {
      fontFamily: GAME.MONO,
      fontSize: '14px',
      color: UI.muted,
    });
    if (data.newBest) {
      this.add
        .text(922, 78, 'NEW PERSONAL BEST', {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: UI.amber,
        })
        .setOrigin(1, 0);
    }

    menuPanel(this, 36, 120, 888, 290, palette.hex);
    this.add.circle(169, 247, 89, palette.hex, 0.08).setStrokeStyle(1, palette.hex, 0.64);
    this.add.circle(169, 247, 72, 0x102031).setStrokeStyle(2, palette.hex, 0.82);
    this.add
      .text(169, 245, rank, {
        fontFamily: 'Arial Black, Trebuchet MS, sans-serif',
        fontSize: '80px',
        fontStyle: 'bold',
        color: palette.text,
      })
      .setOrigin(0.5);
    this.add
      .text(169, 359, 'DECRYPTION RANK', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: UI.muted,
      })
      .setOrigin(0.5);

    const metrics = [
      ['Score', data.score.toLocaleString('en-US')],
      ['Clear Time', formatRunTime(data.timeMs)],
      ['Shards', `${data.shards ?? 0}/${data.totalShards ?? 3}`],
      ['Coins', String(data.coins)],
      ['Deaths', String(data.deaths ?? 0)],
      ['Lives Left', String(data.lives)],
    ];
    metrics.forEach(([label, value], index) => {
      const x = 300 + (index % 3) * 199;
      const y = 150 + Math.floor(index / 3) * 97;
      const tile = this.add.graphics();
      tile.fillStyle(0x19283c).fillRoundedRect(x, y, 183, 79, 8);
      this.add.text(x + 14, y + 13, label, {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: UI.muted,
      });
      this.add.text(x + 14, y + 35, value, {
        fontFamily: GAME.MONO,
        fontSize: '24px',
        fontStyle: 'bold',
        color: UI.text,
      });
    });

    this.add.rectangle(300, 354, 581, 1, UI.border).setOrigin(0);
    this.add.text(300, 373, profileManager.name, {
      fontFamily: GAME.MONO,
      fontSize: '12px',
      fontStyle: 'bold',
      color: UI.accent,
    });
    if (best) {
      this.add
        .text(
          881,
          373,
          `Best  ${best.score.toLocaleString('en-US')} pts  ·  ${formatRunTime(best.bestTimeMs)}`,
          {
            fontFamily: GAME.MONO,
            fontSize: '12px',
            color: UI.muted,
          },
        )
        .setOrigin(1, 0);
    }
  }

  private move(delta: number): void {
    if (isModalOpen()) return;
    this.select((this.selected + delta + this.buttons.length) % this.buttons.length);
    synth.play('ui');
  }

  private select(index: number): void {
    this.selected = index;
    this.buttons.forEach((button, position) => button.setSelected(position === index));
  }

  private buildFullLoseCutscene(data: RunResult): void {
    const cx = GAME.WIDTH / 2;
    const floorY = 392;

    // Full-screen comic anime radial speed-lines (NO inner box/frame!)
    const bgLines = this.add.graphics().setDepth(DEPTH.overlay - 2);
    bgLines.fillStyle(0x160718, 0.86);
    bgLines.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    // Dramatic starburst speed rays radiating from center of full screen
    const rayCount = 24;
    for (let i = 0; i < rayCount; i++) {
      const a0 = (i / rayCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rayCount) * 0.7;
      bgLines.fillStyle(i % 2 === 0 ? 0xf43f5e : 0xfde047, i % 2 === 0 ? 0.1 : 0.06);
      bgLines.fillTriangle(
        cx,
        245,
        cx + Math.cos(a0) * 680,
        245 + Math.sin(a0) * 680,
        cx + Math.cos(a1) * 680,
        245 + Math.sin(a1) * 680,
      );
    }

    // Full-width glowing arena floor spanning the entire 960px screen
    this.add
      .rectangle(cx, floorY + 74, GAME.WIDTH, 148, 0x0b0714, 0.92)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay - 1);
    this.add
      .rectangle(cx, floorY, GAME.WIDTH, 4, 0xf43f5e, 0.95)
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Floating top title (zero borders/boxes)
    const banner = this.add
      .text(cx, 44, 'Game Over', {
        fontFamily: GAME.FONT,
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#7f1d1d',
        strokeThickness: 9,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 3)
      .setScale(1.45);
    this.tweens.add({
      targets: banner,
      scale: 1,
      duration: 210,
      ease: 'Back.easeOut',
    });

    // Floating compact telemetry bar cleanly near the floor
    this.add
      .text(
        cx,
        416,
        `${profileManager.name}   ·   SCORE ${data.score}   ·   COINS ${data.coins}   ·   SHARDS ${data.shards ?? 0}/${data.totalShards ?? 3}   ·   DEATHS ${data.deaths ?? 0}`,
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#f8fafc',
          backgroundColor: '#091224cc',
          padding: { x: 14, y: 5 },
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 2);

    // Giant dizzy hero standing open on the full-screen floor
    const heroHomeX = cx - 105;
    const heroY = floorY - 56;
    const hero = this.add
      .sprite(heroHomeX, heroY, TEX.hero, 7)
      .setScale(2.5)
      .setDepth(DEPTH.overlay + 1);

    // Use the user's real transparent Tung Tung PNG (fallback to procedural if missing)
    const useRealPng = this.textures.exists(TEX.tungtungImg);
    const tungKey = useRealPng ? TEX.tungtungImg : TEX.tungtung;
    const tungStartX = GAME.WIDTH + 140;
    const tungHitX = heroHomeX + 148;
    const tungY = floorY - 126;

    const tung = this.add
      .sprite(tungStartX, tungY, tungKey, useRealPng ? undefined : 0)
      .setDepth(DEPTH.overlay + 2);

    if (useRealPng) {
      // Scale user's transparent Tung Tung PNG to a massive, unmistakable 270px tall!
      const h = tung.height || 400;
      tung.setScale(270 / h);
    } else {
      tung.setScale(2.1);
    }
    const baseTungScale = tung.scaleX;

    const shout = this.add
      .text(cx, 118, '', {
        fontFamily: GAME.FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#881337',
        strokeThickness: 9,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 5);

    const explodeStars = (x: number, y: number, count: number) => {
      const burst = this.add.particles(x, y, TEX.particle, {
        speed: { min: 90, max: 300 },
        angle: { min: 150, max: 360 },
        lifespan: 540,
        scale: { start: 1.25, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xfde047, 0xff5ca8, 0xffffff],
        emitting: false,
      });
      burst.setDepth(DEPTH.overlay + 5);
      burst.explode(count);
      this.time.delayedCall(680, () => burst.destroy());
    };

    const deliverWhack = (
      label: string,
      withAudio: boolean,
      knockAway: boolean,
      onDone?: () => void,
    ) => {
      if (!this.sys.isActive()) return;

      // Fast dramatic lean-back windup (95ms) -> EXPLOSIVE BAT LUNGE!
      if (!useRealPng) tung.setFrame(2);
      this.tweens.add({
        targets: tung,
        angle: 16,
        x: tungHitX + 26,
        scaleX: baseTungScale * 1.06,
        scaleY: baseTungScale * 0.96,
        duration: 95,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!this.sys.isActive()) return;
          if (!useRealPng) tung.setFrame(3);
          this.tweens.add({
            targets: tung,
            angle: -20,
            x: tungHitX - 30,
            scaleX: baseTungScale * 1.14,
            scaleY: baseTungScale * 0.92,
            duration: 85,
            ease: 'Back.easeOut',
          });

          if (withAudio) synth.play('bonk');
          this.cameras.main.shake(150, knockAway ? 0.014 : 0.008);
          if (knockAway) this.cameras.main.flash(140, 255, 224, 120);
          explodeStars(hero.x + 18, heroY - 20, knockAway ? 32 : 16);

          shout
            .setText(label)
            .setPosition(hero.x + 28, 122)
            .setScale(0.3)
            .setAlpha(1);
          this.tweens.add({
            targets: shout,
            scale: knockAway ? 1.38 : 1.15,
            duration: 130,
            ease: 'Back.easeOut',
          });

          if (knockAway) {
            this.tweens.add({
              targets: hero,
              x: 90,
              y: heroY - 65,
              angle: -280,
              scaleX: 2.8,
              scaleY: 1.7,
              duration: 280,
              ease: 'Cubic.easeOut',
              onComplete: () => {
                this.tweens.add({
                  targets: hero,
                  y: floorY - 30,
                  angle: -90,
                  scaleX: 2.5,
                  scaleY: 2.5,
                  duration: 230,
                  ease: 'Bounce.easeOut',
                  onComplete: () => onDone?.(),
                });
              },
            });
          } else {
            this.tweens.add({
              targets: hero,
              scaleX: 3.1,
              scaleY: 1.6,
              x: hero.x - 18,
              duration: 80,
              yoyo: true,
              ease: 'Quad.easeOut',
              onComplete: () => {
                this.time.delayedCall(90, () => onDone?.());
              },
            });
          }
        },
      });
    };

    const runSurpriseSequence = (withAudio: boolean) => {
      if (!this.sys.isActive()) return;
      this.tweens.killTweensOf([hero, tung, shout]);

      hero.setPosition(heroHomeX, heroY).setAngle(0).setScale(2.5).setFrame(7);
      tung
        .setPosition(tungStartX, tungY)
        .setAngle(-8)
        .setScale(baseTungScale * 1.15);
      shout.setText('').setAlpha(0);

      if (withAudio) {
        synth.play('tungtung');
        this.cameras.main.flash(110, 255, 80, 120);
      }

      // LIGHTNING-FAST SURPRISE JUMPSCARE ENTRY (`155ms`!)
      this.tweens.add({
        targets: tung,
        x: tungHitX,
        y: tungY,
        scaleX: baseTungScale,
        scaleY: baseTungScale,
        duration: 155,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          if (!this.sys.isActive()) return;
          deliverWhack('BONK!!', withAudio, false, () => {
            deliverWhack('THWACK!!', withAudio, false, () => {
              deliverWhack('MEGA BONK!!', withAudio, true);
            });
          });
        },
      });
    };

    runSurpriseSequence(true);
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    this.forgeSequence += 1;
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private async forgeNextVault(): Promise<void> {
    if (this.forging) return;
    this.forging = true;
    this.forgeButton?.setEnabled(false);
    this.leaderboardButton?.setEnabled(false);
    this.forgeButton?.setLabel('Generating…');
    const sequence = ++this.forgeSequence;
    const isCurrent = () => this.sys.isActive() && this.forgeSequence === sequence;
    const result = await generateVaultLevel({ shouldApply: isCurrent });
    if (!isCurrent()) return;
    gameState.startRun(result.level.id);
    this.scene.start(SCENES.GAME, { levelId: result.level.id });
  }

  private toSelect(): void {
    this.forgeSequence += 1;
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT, { levelId: this.result.levelId });
  }
}
