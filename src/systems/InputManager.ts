/**
 * One global input abstraction: keyboard today, touch (and whatever you add)
 * behind the same four intents.
 *
 * Game code never asks "is Space down?" — it asks for the *intent*:
 * `input.left`, `input.right`, `input.jumpHeld`, `input.consumeJump()`.
 */

const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
const DOWN_KEYS = ['ArrowDown', 'KeyS'];
const JUMP_KEYS = ['Space', 'KeyZ', 'KeyW', 'ArrowUp'];
/** Air dash. */
const DASH_KEYS = ['KeyC', 'ShiftLeft', 'ShiftRight', 'KeyK'];
/** Phase shift: swap which signal blocks are solid. */
const PHASE_KEYS = ['KeyX', 'KeyE', 'KeyJ'];

const CAPTURED = new Set([
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...DOWN_KEYS,
  ...JUMP_KEYS,
  ...DASH_KEYS,
  ...PHASE_KEYS,
]);

type TouchAction = 'left' | 'right' | 'jump' | 'dash' | 'phase';

class InputManager {
  private held = new Set<string>();
  private jumpQueued = false;
  private dashQueued = false;
  private phaseQueued = false;
  private touch = { left: false, right: false, jump: false, dash: false, phase: false };

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  // No preventDefault here: Phaser's KeyboardManager ignores events that are
  // already default-prevented, which silently broke arrow/Space navigation in
  // the menus. Page scrolling is blocked by Phaser's key captures instead
  // (see BootScene) and by `overflow: hidden` in index.html.
  private onKeyDown = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      if (event.repeat) return;
      this.held.add(event.code);
      if (JUMP_KEYS.includes(event.code)) this.jumpQueued = true;
      if (DASH_KEYS.includes(event.code)) this.dashQueued = true;
      if (PHASE_KEYS.includes(event.code)) this.phaseQueued = true;
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      this.held.delete(event.code);
    }
  };

  private onBlur = (): void => {
    this.held.clear();
    this.touch.left = this.touch.right = this.touch.jump = false;
    this.touch.dash = this.touch.phase = false;
  };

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

  /**
   * Returns true exactly once per jump press. The player calls this every
   * frame; the result feeds the jump buffer.
   */
  consumeJump(): boolean {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  /** True exactly once per dash press. */
  consumeDash(): boolean {
    if (!this.dashQueued) return false;
    this.dashQueued = false;
    return true;
  }

  /** True exactly once per phase-shift press. */
  consumePhase(): boolean {
    if (!this.phaseQueued) return false;
    this.phaseQueued = false;
    return true;
  }

  /** Called by on-screen touch buttons. */
  setTouch(action: TouchAction, down: boolean): void {
    this.touch[action] = down;
    if (!down) return;
    if (action === 'jump') this.jumpQueued = true;
    if (action === 'dash') this.dashQueued = true;
    if (action === 'phase') this.phaseQueued = true;
  }

  /** Drop transient state between levels so a held key does not leak. */
  clearTransient(): void {
    this.jumpQueued = false;
    this.dashQueued = false;
    this.phaseQueued = false;
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export const input = new InputManager();
