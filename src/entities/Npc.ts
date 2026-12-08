import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface NpcOptions {
  name: string;
  lines: string[];
  /** Optional texture key. Defaults to the built-in robot. */
  texture?: string;
}

const LINE_ADVANCE_COOLDOWN_MS = 3600;
const BUBBLE_HOLD_MS = 5800;

/**
 * A friendly helper / Oracle NPC with a smooth, unhurried cyber speech bubble.
 */
export class Npc extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly npcName: string;
  private lines: string[];
  private lineIndex = 0;
  private nextTalkAt = 0;
  private bubble?: Phaser.GameObjects.Text;
  private hideTimer?: Phaser.Time.TimerEvent;
  private label: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, options: NpcOptions) {
    super(scene, x, y, options.texture ?? TEX.npc);
    this.npcName = options.name;
    this.lines = options.lines.length > 0 ? options.lines : ['...'];

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.npcs);
    this.body.setSize(26, 28);
    this.body.setOffset(3, 4);
    scene.groups.npcs.add(this);

    this.label = scene.add
      .text(x, y + 19, this.npcName, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#7ef2d0',
        stroke: '#0b1220',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.npcs);

    this.once('destroy', () => {
      this.hideTimer?.remove(false);
      this.label.destroy();
      this.bubble?.destroy();
    });
  }

  /**
   * Replace the dialogue and restart at the first line (used by AI Oracle).
   */
  setLines(lines: string[]): void {
    if (lines.length === 0) return;
    this.lines = lines;
    this.lineIndex = 0;
  }

  /** Show the next line with a comfortable 3.6s reading pace. */
  talk(time: number): void {
    if (time < this.nextTalkAt) return;
    this.nextTalkAt = time + LINE_ADVANCE_COOLDOWN_MS;

    const idx = this.lineIndex % this.lines.length;
    const line = this.lines[idx] ?? '...';
    this.lineIndex += 1;
    const progress = this.lines.length > 1 ? `  [${idx + 1}/${this.lines.length}]` : '';
    this.showBubble(`${line}${progress}`);
  }

  private showBubble(text: string): void {
    this.hideTimer?.remove(false);
    this.hideTimer = undefined;

    const prev = this.bubble;
    if (prev) {
      this.scene.tweens.killTweensOf(prev);
      prev.destroy();
    }

    // Clamp horizontally so speech bubbles near level start never clip off-screen
    const clampedX = Math.max(125, this.x);

    const bubble = this.scene.add
      .text(clampedX, this.y - 26, text, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#eef7ff',
        backgroundColor: '#0c172aee',
        padding: { x: 10, y: 7 },
        align: 'center',
        wordWrap: { width: 230 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.npcs + 2)
      .setAlpha(0);

    this.bubble = bubble;

    this.scene.tweens.add({
      targets: bubble,
      alpha: 1,
      y: bubble.y - 6,
      duration: 280,
      ease: 'Sine.easeOut',
    });

    this.hideTimer = this.scene.time.delayedCall(BUBBLE_HOLD_MS, () => {
      if (this.bubble !== bubble) return;
      this.scene.tweens.add({
        targets: bubble,
        alpha: 0,
        y: bubble.y - 4,
        duration: 420,
        ease: 'Sine.easeIn',
        onComplete: () => {
          if (this.bubble === bubble) this.bubble = undefined;
          bubble.destroy();
        },
      });
    });
  }
}
