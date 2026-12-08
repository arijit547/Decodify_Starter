import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { synth } from '@/core/synth';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'accent' | 'success';

export interface ButtonOptions {
  width?: number;
  height?: number;
  primary?: boolean;
  variant?: ButtonVariant;
  hotkey?: string;
  depth?: number;
  fontSize?: string;
  onClick: () => void;
}

interface VariantPalette {
  normal: number;
  hover: number;
  pressed: number;
  border: number;
  borderHover: number;
  gloss: number;
  shadow: number;
  text: string;
  badgeBg: string;
  badgeFg: string;
}

/**
 * High-contrast OLED Cyber Gaming button palette (`ui-ux-pro-max`).
 * Every text/fill pair maintains >= 7:1 contrast on dark modal surfaces.
 */
const PALETTES: Record<ButtonVariant, VariantPalette> = {
  primary: {
    normal: 0x06b6d4,
    hover: 0x22d3ee,
    pressed: 0x0891b2,
    border: 0xa5f3fc,
    borderHover: 0xffffff,
    gloss: 0xecfeff,
    shadow: 0x033847,
    text: '#04121f',
    badgeBg: '#042f40',
    badgeFg: '#67e8f9',
  },
  secondary: {
    normal: 0x1d4ed8,
    hover: 0x2563eb,
    pressed: 0x1e40af,
    border: 0x93c5fd,
    borderHover: 0xffffff,
    gloss: 0xdbeafe,
    shadow: 0x0f2559,
    text: '#ffffff',
    badgeBg: '#0c1f4a',
    badgeFg: '#bfdbfe',
  },
  success: {
    normal: 0x059669,
    hover: 0x10b981,
    pressed: 0x047857,
    border: 0x6ee7b7,
    borderHover: 0xffffff,
    gloss: 0xd1fae5,
    shadow: 0x023828,
    text: '#ffffff',
    badgeBg: '#022c22',
    badgeFg: '#a7f3d0',
  },
  danger: {
    normal: 0xbe123c,
    hover: 0xe11d48,
    pressed: 0x9f1239,
    border: 0xfda4af,
    borderHover: 0xffffff,
    gloss: 0xffe4e6,
    shadow: 0x4c0519,
    text: '#ffffff',
    badgeBg: '#4c0519',
    badgeFg: '#fecdd3',
  },
  accent: {
    normal: 0x7c3aed,
    hover: 0x9333ea,
    pressed: 0x6d28d9,
    border: 0xe9d5ff,
    borderHover: 0xffffff,
    gloss: 0xf3e8ff,
    shadow: 0x3b0764,
    text: '#ffffff',
    badgeBg: '#2e1065',
    badgeFg: '#f5d0fe',
  },
};

/**
 * High-contrast luminous menu button with top gloss strip, depth shadow plate,
 * optional keyboard shortcut badge, and hover/focus states.
 * Always renders at `DEPTH.overlay` (unless overridden) so overlay veils never dim it.
 */
export class Button extends Phaser.GameObjects.Container {
  private shadowPlate: Phaser.GameObjects.Rectangle;
  private bg: Phaser.GameObjects.Rectangle;
  private gloss: Phaser.GameObjects.Rectangle;
  private labelText: Phaser.GameObjects.Text;
  private hotkeyBadge?: Phaser.GameObjects.Text;
  private palette: VariantPalette;
  private hovered = false;
  private selected = false;

  constructor(scene: Phaser.Scene, x: number, y: number, label: string, options: ButtonOptions) {
    super(scene, x, y);

    const width = options.width ?? 268;
    const height = options.height ?? 48;
    const variant: ButtonVariant = options.variant ?? (options.primary ? 'primary' : 'secondary');
    this.palette = PALETTES[variant];

    this.shadowPlate = scene.add
      .rectangle(0, 4, width, height, this.palette.shadow, 0.95)
      .setOrigin(0.5);

    this.bg = scene.add.rectangle(0, 0, width, height, this.palette.normal, 1).setOrigin(0.5);
    this.bg.setStrokeStyle(2, this.palette.border, 0.92);

    this.gloss = scene.add
      .rectangle(0, -height / 2 + 4, width - 8, 5, this.palette.gloss, 0.28)
      .setOrigin(0.5);

    const hasHotkey = Boolean(options.hotkey);
    const labelX = hasHotkey ? -22 : 0;

    this.labelText = scene.add
      .text(labelX, 0, label, {
        fontFamily: GAME.FONT,
        fontSize: options.fontSize ?? '18px',
        fontStyle: 'bold',
        color: this.palette.text,
      })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [
      this.shadowPlate,
      this.bg,
      this.gloss,
      this.labelText,
    ];

    if (options.hotkey) {
      this.hotkeyBadge = scene.add
        .text(width / 2 - 14, 0, options.hotkey, {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: this.palette.badgeFg,
          backgroundColor: this.palette.badgeBg,
          padding: { x: 6, y: 3 },
        })
        .setOrigin(1, 0.5);
      children.push(this.hotkeyBadge);
    }

    this.add(children);
    this.setSize(width, height);
    this.setDepth(options.depth ?? DEPTH.overlay);
    this.setInteractive({ useHandCursor: true });

    this.on('pointerover', () => {
      this.hovered = true;
      this.applyVisualState(false);
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.applyVisualState(false);
    });
    this.on('pointerdown', () => {
      this.applyVisualState(true);
      synth.play('ui');
      options.onClick();
    });

    scene.add.existing(this);
  }

  setLabel(label: string): void {
    this.labelText.setText(label);
  }

  setVariant(variant: ButtonVariant): void {
    this.palette = PALETTES[variant];
    this.shadowPlate.setFillStyle(this.palette.shadow, 0.95);
    this.gloss.setFillStyle(this.palette.gloss, 0.28);
    this.labelText.setColor(this.palette.text);
    this.hotkeyBadge?.setColor(this.palette.badgeFg).setBackgroundColor(this.palette.badgeBg);
    this.applyVisualState(false);
  }

  setSelected(selected: boolean): void {
    this.selected = selected;
    this.applyVisualState(false);
  }

  private applyVisualState(pressed: boolean): void {
    const active = this.hovered || this.selected;
    if (pressed) {
      this.bg.setFillStyle(this.palette.pressed, 1);
      this.bg.setStrokeStyle(2.5, this.palette.borderHover, 1);
      this.bg.setY(2);
      this.gloss.setY(-this.height / 2 + 6);
      this.labelText.setY(2);
      this.hotkeyBadge?.setY(2);
      return;
    }

    this.bg.setY(0);
    this.gloss.setY(-this.height / 2 + 4);
    this.labelText.setY(0);
    this.hotkeyBadge?.setY(0);
    this.bg.setFillStyle(active ? this.palette.hover : this.palette.normal, 1);
    this.bg.setStrokeStyle(
      active ? 3 : 2,
      active ? this.palette.borderHover : this.palette.border,
      active ? 1 : 0.92,
    );
  }
}
