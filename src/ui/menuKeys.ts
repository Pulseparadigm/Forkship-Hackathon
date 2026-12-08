import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { toggleMute } from '@/core/sfx';

export interface KeyOptions {
  /** Also fire on keyboard auto-repeat (holding the key). Default false. */
  repeat?: boolean;
  /** Ignore presses for this long after binding, ms. */
  graceMs?: number;
}

/**
 * Bind keys (`'ENTER'`, `'LEFT'`, ...) to one action, safely.
 *
 * - **Each key event is handled once.** Phaser handles key events as they
 *   arrive but only clears its queue once per frame, so when several events
 *   land in one slow frame the earlier ones are dispatched again (a `→` then
 *   `D` on Level Select moved two cards). The same event object comes back,
 *   so a WeakSet drops the duplicates.
 * - **Events from before the binding are ignored.** A scene created in the
 *   middle of a frame would otherwise receive the queued key that opened it
 *   (the Esc that opened the pause menu would close it again).
 * - **Auto-repeat is ignored** unless `repeat` is set: holding Enter must not
 *   fire through Title → Level Select → a level, and holding Esc must not
 *   flicker the pause menu.
 */
export function onKeys(
  scene: Phaser.Scene,
  keys: string[],
  action: (event: KeyboardEvent) => void,
  options: KeyOptions = {},
): void {
  const accept = keyFilter(options);
  for (const key of keys) {
    scene.input.keyboard?.on(`keydown-${key}`, (event: KeyboardEvent) => {
      if (accept(event)) action(event);
    });
  }
}

/** Like `onKeys`, for every key (`keydown`), e.g. to read digits. */
export function onAnyKey(
  scene: Phaser.Scene,
  action: (event: KeyboardEvent) => void,
  options: KeyOptions = {},
): void {
  const accept = keyFilter(options);
  scene.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
    if (accept(event)) action(event);
  });
}

/**
 * One listener's filter. Key events carry a `timeStamp` on the same clock as
 * `performance.now()`, so "pressed before this was bound" is a comparison.
 */
export function keyFilter(options: KeyOptions = {}): (event: KeyboardEvent) => boolean {
  const handled = new WeakSet<KeyboardEvent>();
  const boundAt = now();
  const readyAt = boundAt + (options.graceMs ?? 0);
  return (event) => {
    if (handled.has(event)) return false;
    handled.add(event);
    if (event.timeStamp > 0 && event.timeStamp < boundAt) return false;
    if (event.repeat && !options.repeat) return false;
    return now() >= readyAt;
  };
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/** Menu confirm: no auto-repeat, each press once. */
export function onMenuKeys(
  scene: Phaser.Scene,
  keys: string[],
  action: () => void,
  graceMs = 0,
): void {
  onKeys(scene, keys, () => action(), { graceMs });
}

/** The confirm keys the controls table promises for Title and Level Select. */
export const CONFIRM_KEYS = ['ENTER', 'SPACE', 'Z', 'W', 'UP'];

/** `M` mutes on menu screens too, with a small on-screen note. */
export function bindMuteKey(scene: Phaser.Scene): void {
  let note: Phaser.GameObjects.Text | undefined;
  onKeys(scene, ['M'], () => {
    const muted = toggleMute();
    note?.destroy();
    note = scene.add
      .text(GAME.WIDTH - 16, 14, muted ? 'Sound off  (M)' : 'Sound on  (M)', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#7ef2d0',
        backgroundColor: '#0b1220cc',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.overlay + 1);
    scene.tweens.add({ targets: note, alpha: 0, delay: 1200, duration: 400 });
  });
}
