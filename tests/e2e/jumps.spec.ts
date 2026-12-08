import { expect, test, type Page } from '@playwright/test';

/**
 * Reachability probes for the trickiest jumps in World 2. Each probe places
 * Pix on a platform and runs a tiny in-page autopilot that presses the real
 * game keys (arrows, Space, X, C) on the game's own frame clock, reacting to
 * what a player sees: shift once your feet clear the target step, dash near
 * the top of the jump. It then checks Pix landed on the intended target.
 *
 * Driving on game frames (not wall-clock sleeps) keeps the probes stable on a
 * slow or busy machine. They guard level edits against making a required jump
 * impossible.
 */

interface Probe {
  name: string;
  level: string;
  /** Start position in tiles (x = column, row = the floor row Pix stands on). */
  from: { x: number; row: number };
  phase: 0 | 1;
  dir: 1 | -1;
  /** Frames (60 fps) of running before the jump. */
  runup: number;
  /** Shift phase in mid-air, once the feet are above the target step. */
  shift?: boolean;
  /** Dash near the top of the jump. */
  dash?: boolean;
  /** Target platform: inclusive column range and floor row. */
  to: { x1: number; x2: number; row: number };
}

const PROBES: Probe[] = [
  {
    name: '2-1 pink to cyan hop over spikes',
    level: '2-1',
    from: { x: 52, row: 13 },
    phase: 1,
    dir: 1,
    runup: 4,
    shift: true,
    to: { x1: 55, x2: 56, row: 12 },
  },
  {
    name: '2-2 cyan to pink hop',
    level: '2-2',
    from: { x: 42, row: 13 },
    phase: 0,
    dir: 1,
    runup: 5,
    shift: true,
    to: { x1: 46, x2: 47, row: 12 },
  },
  {
    name: '2-2 pink to cyan hop',
    level: '2-2',
    from: { x: 46, row: 12 },
    phase: 1,
    dir: 1,
    runup: 5,
    shift: true,
    to: { x1: 50, x2: 51, row: 13 },
  },
  {
    name: '2-2 dash gap',
    level: '2-2',
    from: { x: 62, row: 15 },
    phase: 0,
    dir: 1,
    runup: 23,
    dash: true,
    to: { x1: 73, x2: 80, row: 15 },
  },
  {
    name: '2-3 P3 to P4 (mid-air shift)',
    level: '2-3',
    from: { x: 19, row: 28 },
    phase: 0,
    dir: 1,
    runup: 7,
    shift: true,
    to: { x1: 25, x2: 28, row: 26 },
  },
  {
    name: '2-3 P4 to P5 (mid-air shift)',
    level: '2-3',
    from: { x: 25, row: 26 },
    phase: 1,
    dir: 1,
    runup: 7,
    shift: true,
    to: { x1: 31, x2: 34, row: 24 },
  },
  {
    name: '2-3 P10 to P11',
    level: '2-3',
    from: { x: 16, row: 10 },
    phase: 0,
    dir: 1,
    runup: 7,
    shift: true,
    to: { x1: 22, x2: 25, row: 8 },
  },
  {
    name: '2-3 dash branch to shard 3',
    level: '2-3',
    from: { x: 18, row: 10 },
    phase: 0,
    dir: -1,
    runup: 5,
    dash: true,
    to: { x1: 9, x2: 12, row: 7 },
  },
];

async function setup(page: Page, probe: Probe): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() =>
    Boolean((window as { __DECODIFY__?: any }).__DECODIFY__?.isBooted),
  );
  await page.evaluate((p) => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    game.scene.getScenes(true).forEach((s: any) => game.scene.stop(s.scene.key));
    game.scene.start('Game', { levelId: p.level });
  }, probe);
  await page.waitForFunction(
    (id) =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game')?.levelDef?.id === id,
    probe.level,
  );
  await page.waitForTimeout(300);
  await page.evaluate((p) => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    // Remove hazards and enemies: we are testing geometry, not timing.
    [...scene.groups.hazards.getChildren()].forEach((h: any) => h.destroy());
    [...scene.groups.enemies.getChildren()].forEach((e: any) => e.destroy());
    if (scene.level.phase !== p.phase) {
      scene.level.setPhase(p.phase, false);
      scene.applyPhaseColliders();
    }
    scene.player.body.reset(p.from.x * 32 + 16, p.from.row * 32 - 16);
  }, probe);
  await page.waitForTimeout(400);
}

/** Runs inside the page: a frame-driven autopilot for one jump. */
function autopilot(p: Probe): void {
  const w = window as unknown as { __DECODIFY__?: any; __probe?: { done: boolean; log: string } };
  const scene = w.__DECODIFY__.scene.getScene('Game');
  const key = (code: string, type: 'keydown' | 'keyup') =>
    window.dispatchEvent(new KeyboardEvent(type, { code }));
  const tap = (code: string) => {
    key(code, 'keydown');
    key(code, 'keyup');
  };
  const run = p.dir > 0 ? 'ArrowRight' : 'ArrowLeft';
  const targetPhase = p.phase === 0 ? 1 : 0;
  const top = p.to.row * 32;
  let frame = 0;
  let jumped = -1;
  let shifted = false;
  let dashed = false;
  let released = false;
  let groundedFrames = 0;
  w.__probe = { done: false, log: '' };

  const step = () => {
    const body = scene.player.body;
    frame += 1;
    if (frame === 1) key(run, 'keydown');
    if (frame === 1 + p.runup) {
      key('Space', 'keydown');
      jumped = frame;
    }
    const airborne = jumped > 0 && frame > jumped + 2;

    if (p.shift && airborne && !shifted) {
      if (scene.level.phase === targetPhase) shifted = true;
      else if (body.bottom <= top - 2 && frame % 3 === 0) tap('KeyX');
    }
    if (p.dash && airborne && !dashed && body.velocity.y > -160) {
      tap('KeyC');
      dashed = true;
    }

    const col = Math.floor(scene.player.x / 32);
    const over = p.dir > 0 ? col >= p.to.x1 : col <= p.to.x2;
    if (!released && airborne && (over || frame > 240)) {
      key(run, 'keyup');
      key('Space', 'keyup');
      released = true;
    }

    groundedFrames = released && body.blocked.down ? groundedFrames + 1 : 0;
    if (groundedFrames > 20 || frame > 400 || scene.player.dead) {
      scene.events.off('update', step);
      key(run, 'keyup');
      key('Space', 'keyup');
      w.__probe = {
        done: true,
        log: JSON.stringify({
          frame,
          col,
          bottom: Math.round(body.bottom),
          phase: scene.level.phase,
        }),
      };
    }
  };
  scene.events.on('update', step);
}

for (const probe of PROBES) {
  test(`reachable: ${probe.name}`, async ({ page }) => {
    await setup(page, probe);
    await page.evaluate(autopilot, probe);
    await page.waitForFunction(
      () => (window as unknown as { __probe?: { done: boolean } }).__probe?.done,
      null,
      { timeout: 20_000 },
    );

    const where = await page.evaluate(() => {
      const w = window as unknown as { __DECODIFY__?: any; __probe?: { log: string } };
      const scene = w.__DECODIFY__.scene.getScene('Game');
      const b = scene.player.body;
      return {
        col: Math.floor(scene.player.x / 32),
        bottom: Math.round(b.bottom),
        grounded: b.blocked.down,
        log: w.__probe?.log,
      };
    });

    expect(where.grounded, JSON.stringify(where)).toBe(true);
    expect(where.bottom, JSON.stringify(where)).toBe(probe.to.row * 32);
    expect(where.col, JSON.stringify(where)).toBeGreaterThanOrEqual(probe.to.x1);
    expect(where.col, JSON.stringify(where)).toBeLessThanOrEqual(probe.to.x2);
  });
}
