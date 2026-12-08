/**
 * One global input abstraction: keyboard today, touch (and whatever you add)
 * behind clean action intents.
 *
 * Game code never asks "is Space down?" — it asks for the *intent*:
 * `input.left`, `input.right`, `input.down`, `input.jumpHeld`, `input.consumeJump()`,
 * `input.consumeDash()`, `input.consumePhase()`.
 */

const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
const DOWN_KEYS = ['ArrowDown', 'KeyS'];
const JUMP_KEYS = ['Space', 'KeyZ', 'KeyW', 'ArrowUp'];
const DASH_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyX', 'KeyK'];
const PHASE_KEYS = ['KeyE', 'KeyC'];
const PUNCH_KEYS = ['KeyF', 'KeyJ'];
// NOTE: G is reserved for AI Forge (Phaser ignores defaultPrevented key events).
const KICK_KEYS = ['KeyV', 'KeyB'];

const CAPTURED = new Set([
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...DOWN_KEYS,
  ...JUMP_KEYS,
  ...DASH_KEYS,
  ...PHASE_KEYS,
  ...PUNCH_KEYS,
  ...KICK_KEYS,
]);

export type TouchAction = 'left' | 'right' | 'jump' | 'dash' | 'phase' | 'punch' | 'kick';

class InputManager {
  private gameplayActive = false;
  private held = new Set<string>();
  private jumpQueued = false;
  private dashQueued = false;
  private phaseQueued = false;
  private punchQueued = false;
  private kickQueued = false;
  private touch = {
    left: false,
    right: false,
    jump: false,
    dash: false,
    phase: false,
    punch: false,
    kick: false,
  };

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.gameplayActive || this.isTypingTarget(event.target)) return;
    if (CAPTURED.has(event.code)) {
      event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      if (JUMP_KEYS.includes(event.code)) this.jumpQueued = true;
      if (DASH_KEYS.includes(event.code)) this.dashQueued = true;
      if (PHASE_KEYS.includes(event.code)) this.phaseQueued = true;
      if (PUNCH_KEYS.includes(event.code)) this.punchQueued = true;
      if (KICK_KEYS.includes(event.code)) this.kickQueued = true;
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (!this.gameplayActive || this.isTypingTarget(event.target)) return;
    if (CAPTURED.has(event.code)) {
      event.preventDefault();
      this.held.delete(event.code);
    }
  };

  private onBlur = (): void => {
    this.held.clear();
    this.touch.left =
      this.touch.right =
      this.touch.jump =
      this.touch.dash =
      this.touch.phase =
      this.touch.punch =
      this.touch.kick =
        false;
    this.clearTransient();
  };

  setGameplayActive(active: boolean): void {
    this.gameplayActive = active;
    this.onBlur();
  }

  get left(): boolean {
    return this.touch.left || LEFT_KEYS.some((k) => this.held.has(k));
  }

  get right(): boolean {
    return this.touch.right || RIGHT_KEYS.some((k) => this.held.has(k));
  }

  get down(): boolean {
    return DOWN_KEYS.some((k) => this.held.has(k));
  }

  /** True while a jump button is held — used for variable jump height. */
  get jumpHeld(): boolean {
    return this.touch.jump || JUMP_KEYS.some((k) => this.held.has(k));
  }

  /** Returns true once per jump press. Feeds the jump buffer. */
  consumeJump(): boolean {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  /** Returns true once per Packet Dash press (`Shift` / `X` / `K`). */
  consumeDash(): boolean {
    if (!this.dashQueued) return false;
    this.dashQueued = false;
    return true;
  }

  /** Returns true once per Binary Phase-Shift press (`E` / `C`). */
  consumePhase(): boolean {
    if (!this.phaseQueued) return false;
    this.phaseQueued = false;
    return true;
  }

  /** Returns true once per Punch (`Ghushi`: `F` / `J`). */
  consumePunch(): boolean {
    if (!this.punchQueued) return false;
    this.punchQueued = false;
    return true;
  }

  /** Returns true once per Kick (`Latthi`: `V` / `B`). */
  consumeKick(): boolean {
    if (!this.kickQueued) return false;
    this.kickQueued = false;
    return true;
  }

  /** Called by on-screen touch buttons. */
  setTouch(action: TouchAction, down: boolean): void {
    if (down && !this.gameplayActive) return;
    this.touch[action] = down;
    if (action === 'jump' && down) this.jumpQueued = true;
    if (action === 'dash' && down) this.dashQueued = true;
    if (action === 'phase' && down) this.phaseQueued = true;
    if (action === 'punch' && down) this.punchQueued = true;
    if (action === 'kick' && down) this.kickQueued = true;
  }

  /** Drop transient state between levels so a held key does not leak. */
  clearTransient(): void {
    this.jumpQueued = false;
    this.dashQueued = false;
    this.phaseQueued = false;
    this.punchQueued = false;
    this.kickQueued = false;
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export const input = new InputManager();
