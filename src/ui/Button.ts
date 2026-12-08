import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { synth } from '@/core/synth';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'accent' | 'success';

export interface ButtonOptions {
  width?: number;
  height?: number;
  variant?: ButtonVariant;
  hotkey?: string;
  depth?: number;
  fontSize?: string;
  align?: 'left' | 'center';
  onClick: () => void;
}

interface Palette {
  fill: number;
  hover: number;
  line: number;
  text: string;
  key: string;
}

const PALETTES: Record<ButtonVariant, Palette> = {
  primary: { fill: 0x67ebd5, hover: 0xa0ffeb, line: 0xb5ffee, text: '#091720', key: '#254f4a' },
  secondary: { fill: 0x172137, hover: 0x243853, line: 0x3d5573, text: '#edf5ff', key: '#a6bdcf' },
  danger: { fill: 0x351e32, hover: 0x512641, line: 0xa75972, text: '#ffd8e0', key: '#e9a6b9' },
  accent: { fill: 0x2b2441, hover: 0x41345f, line: 0x866bac, text: '#f3e6ff', key: '#d0b4ee' },
  success: { fill: 0x143931, hover: 0x1c4f44, line: 0x4baa90, text: '#bbfbe9', key: '#93d9c6' },
};

export class Button extends Phaser.GameObjects.Container {
  private readonly surface: Phaser.GameObjects.Graphics;
  private readonly labelText: Phaser.GameObjects.Text;
  private readonly hotkeyBadge?: Phaser.GameObjects.Text;
  private palette: Palette;
  private hovered = false;
  private pressed = false;
  private selected = false;
  private enabled = true;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    private readonly options: ButtonOptions,
  ) {
    super(scene, x, y);
    const width = options.width ?? 268;
    const height = options.height ?? 46;
    this.palette = PALETTES[options.variant ?? 'secondary'];
    this.surface = scene.add.graphics();
    const leftAligned = options.align === 'left';
    this.labelText = scene.add
      .text(leftAligned ? -width / 2 + 16 : options.hotkey ? -16 : 0, 0, label, {
        fontFamily: GAME.FONT,
        fontSize: options.fontSize ?? '16px',
        fontStyle: 'bold',
      })
      .setOrigin(leftAligned ? 0 : 0.5, 0.5);
    this.add([this.surface, this.labelText]);

    if (options.hotkey) {
      this.hotkeyBadge = scene.add
        .text(width / 2 - 12, 0, options.hotkey, {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          fontStyle: 'bold',
        })
        .setOrigin(1, 0.5);
      this.add(this.hotkeyBadge);
    }

    this.setSize(width, height).setDepth(options.depth ?? DEPTH.overlay);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerover', () => {
      this.hovered = true;
      this.redraw();
    });
    const release = () => {
      this.pressed = false;
      this.redraw();
    };
    this.on('pointerout', () => {
      this.hovered = false;
      release();
    });
    this.on('pointerupoutside', release);
    this.on('pointerdown', () => {
      if (!this.enabled) return;
      this.pressed = true;
      this.redraw();
    });
    this.on('pointerup', () => {
      const wasPressed = this.pressed;
      release();
      if (wasPressed) this.activate();
    });
    scene.add.existing(this);
    this.redraw();
  }

  activate(): void {
    if (!this.enabled || !this.visible) return;
    synth.play('ui');
    this.options.onClick();
  }

  setLabel(label: string): void {
    this.labelText.setText(label);
  }

  setVariant(variant: ButtonVariant): void {
    this.palette = PALETTES[variant];
    this.redraw();
  }

  setSelected(selected: boolean): void {
    this.selected = selected;
    this.redraw();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.pressed = false;
    if (this.input) this.input.cursor = enabled ? 'pointer' : 'default';
    this.redraw();
  }

  private redraw(): void {
    const { width, height, palette, enabled } = this;
    const active = enabled && (this.hovered || this.selected);
    const y = -height / 2 + (this.pressed ? 2 : 0);
    const x = -width / 2;
    this.surface.clear();
    this.surface.fillStyle(0x060a15, 0.6).fillRoundedRect(x, -height / 2 + 3, width, height, 7);
    this.surface
      .fillStyle(enabled ? (active ? palette.hover : palette.fill) : 0x171e30)
      .fillRoundedRect(x, y, width, height, 7);
    this.surface
      .lineStyle(active ? 2 : 1, active ? 0x91f7e4 : enabled ? palette.line : 0x344056)
      .strokeRoundedRect(x, y, width, height, 7);

    if (this.hotkeyBadge) {
      const badgeWidth = this.hotkeyBadge.width + 12;
      this.surface
        .fillStyle(0x091220, active ? 0.12 : 0.18)
        .fillRoundedRect(width / 2 - 6 - badgeWidth, y + height / 2 - 9, badgeWidth, 18, 4);
    }
    this.labelText.setY(this.pressed ? 2 : 0).setColor(enabled ? palette.text : '#9caabd');
    this.hotkeyBadge?.setY(this.pressed ? 2 : 0).setColor(enabled ? palette.key : '#8090a5');
  }
}
