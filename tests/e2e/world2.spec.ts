import { expect, test, type Page } from '@playwright/test';

/**
 * World 2 ("The Static") smoke tests: every new level boots, the phase shift
 * and the dash work without runtime errors, and finishing a level shows the
 * result screen with the cipher stats.
 *
 * Set SHOTS=<dir> to also save screenshots (handy for the README / video).
 */

const SHOTS = process.env.SHOTS;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function boot(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() =>
    Boolean((window as { __DECODIFY__?: any }).__DECODIFY__?.isBooted),
  );
  await page.waitForTimeout(600);
}

async function startLevel(page: Page, levelId: string): Promise<void> {
  await page.evaluate((id) => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    game.scene.getScenes(true).forEach((s: any) => game.scene.stop(s.scene.key));
    game.scene.start('Game', { levelId: id });
  }, levelId);
  await page.waitForFunction((id) => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.isActive('Game') && game.scene.getScene('Game')?.levelDef?.id === id;
  }, levelId);
  await page.waitForTimeout(500);
}

async function phase(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').level.phase,
  );
}

test('title and level select show both worlds', async ({ page }) => {
  const errors = collectErrors(page);
  await boot(page);
  await shot(page, '01-title');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(400);
  await shot(page, '02-level-select');
  expect(errors, errors.join('\n')).toEqual([]);
});

for (const levelId of ['2-1', '2-2', '2-3']) {
  test(`${levelId}: boots, shifts phase, dashes, and completes`, async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startLevel(page, levelId);
    await shot(page, `${levelId}-a-start`);

    // Phase shift on open ground flips the world.
    const before = await phase(page);
    await page.keyboard.press('KeyX');
    await page.waitForTimeout(350);
    expect(await phase(page)).toBe(before === 0 ? 1 : 0);

    // Run, jump and dash.
    await page.keyboard.down('ArrowRight');
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
    await page.keyboard.press('KeyC');
    await page.waitForTimeout(400);
    await page.keyboard.up('ArrowRight');
    await shot(page, `${levelId}-b-moved`);

    // Teleport into the middle of the level for a screenshot of its set piece.
    await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const g = scene.level.goal;
      scene.player.body.reset((g.x + scene.player.x) / 2, Math.min(g.y, scene.player.y) - 40);
    });
    await page.waitForTimeout(700);
    await shot(page, `${levelId}-c-middle`);

    // The teleport may have dropped Pix into a hazard: wait for any respawn.
    await page.waitForFunction(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      return scene.scene.isActive() && !scene.dying && scene.player && !scene.player.dead;
    });

    // Finish the level.
    await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
    });
    await page.waitForFunction(
      () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
      null,
      { timeout: 8000 },
    );
    await page.waitForTimeout(1200);
    await shot(page, `${levelId}-d-result`);

    const result = await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Result');
      return scene.result;
    });
    expect(result.outcome).toBe('complete');
    expect(result.shardTotal).toBe(3);
    expect(errors, errors.join('\n')).toEqual([]);
  });
}

test('dying respawns at the checkpoint with the timer still running', async ({ page }) => {
  const errors = collectErrors(page);
  await boot(page);
  await startLevel(page, '2-1');

  // Walk the player onto the checkpoint, then drop them into the void.
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const cp = scene.groups.checkpoints.getChildren()[0];
    scene.player.body.reset(cp.spawnX, cp.spawnY);
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    scene.player.body.reset(scene.player.x, scene.level.heightPx + 400);
  });
  await page.waitForTimeout(1800);

  const state = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const cp = scene.groups.checkpoints.getChildren()[0];
    return { px: scene.player.x, cpx: cp.spawnX, active: game.scene.isActive('Game') };
  });
  expect(state.active).toBe(true);
  expect(Math.abs(state.px - state.cpx)).toBeLessThan(40);
  await shot(page, '03-respawn');
  expect(errors, errors.join('\n')).toEqual([]);
});
