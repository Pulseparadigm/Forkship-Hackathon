import { expect, test, type Page } from '@playwright/test';

/**
 * QA regression suite. Each test is one case from docs/QA_REPORT.md (QA-xx).
 * They drive the real production build and assert on game state, so a
 * regression in menus, mechanics or progression shows up here.
 */

type W = { __DECODIFY__?: any };

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function boot(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => Boolean((window as W).__DECODIFY__?.isBooted));
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Title'));
  await page.waitForTimeout(300);
}

async function startLevel(page: Page, levelId: string): Promise<void> {
  await page.evaluate((id) => {
    const game = (window as W).__DECODIFY__;
    game.scene.getScenes(true).forEach((s: any) => game.scene.stop(s.scene.key));
    game.scene.start('Game', { levelId: id });
  }, levelId);
  await waitForLevel(page, levelId);
}

async function waitForLevel(page: Page, levelId: string): Promise<void> {
  await page.waitForFunction((id) => {
    const game = (window as W).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    return (
      game.scene.isActive('Game') && scene?.levelDef?.id === id && scene.player && !scene.dying
    );
  }, levelId);
  await page.waitForTimeout(250);
}

/** Wait for a respawn after a death (a new Player object that is alive). */
async function waitForRespawn(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const scene = (window as W).__DECODIFY__.scene.getScene('Game');
    return scene.dying === true;
  });
  await page.waitForFunction(() => {
    const game = (window as W).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    return game.scene.isActive('Game') && !scene.dying && scene.player && !scene.player.dead;
  });
  await page.waitForTimeout(250);
}

function g<T>(page: Page, fn: (scene: any, game: any) => T): Promise<T> {
  return page.evaluate((src) => {
    const game = (window as W).__DECODIFY__;
    // eslint-disable-next-line no-new-func
    return new Function('scene', 'game', `return (${src})(scene, game);`)(
      game.scene.getScene('Game'),
      game,
    );
  }, fn.toString()) as Promise<T>;
}

/** Teleport Pix to tile (x, y) centre. */
async function place(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(
    ([tx, ty]) => {
      const scene = (window as W).__DECODIFY__.scene.getScene('Game');
      scene.player.body.reset(tx * 32 + 16, ty * 32 + 16);
    },
    [x, y],
  );
}

async function fall(page: Page): Promise<void> {
  await g(page, (scene) => scene.player.body.reset(scene.player.x, scene.level.heightPx + 400));
}

/* ================================================================ menus */

test.describe('menus', () => {
  test('QA-01 locked levels cannot be started; Esc returns to title', async ({ page }) => {
    const errors = collectErrors(page);
    await page.addInitScript(() => localStorage.clear());
    await boot(page);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await page.keyboard.press('ArrowRight'); // 1-2, locked on a fresh save
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    console.log(
      'QA-01 active:',
      await g(page, (_s, game) =>
        game.scene
          .getScenes(true)
          .map((x: any) => x.scene.key)
          .join(','),
      ),
    );
    expect(await g(page, (_s, game) => game.scene.isActive('LevelSelect'))).toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await g(page, (_s, game) => game.scene.isActive('Title'))).toBe(true);
    expect(errors).toEqual([]);
  });

  test('QA-02 level select picks the right level after revisiting and after U', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.addInitScript(() => localStorage.clear());
    await boot(page);
    // Visit level select, leave, come back, unlock all (U restarts the scene).
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyU');
    await page.waitForTimeout(400);
    const cardCount = await g(page, (_s, game) => game.scene.getScene('LevelSelect').cards.length);
    expect(cardCount).toBe(5);
    // Third card is 2-1.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await waitForLevel(page, '2-1');
    expect(errors).toEqual([]);
  });

  test('QA-03 quick-play digit starts the matching card', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        'decodify.save.v1',
        JSON.stringify({ version: 1, unlocked: ['1-1', '1-2', '2-1', '2-2', '2-3'], best: {} }),
      ),
    );
    await boot(page);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await page.keyboard.press('Digit5');
    await waitForLevel(page, '2-3');
  });
});

/* ================================================================ pause */

test.describe('pause', () => {
  test('QA-04 keys pressed while paused do not fire on resume', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    expect(await g(page, (s) => s.level.phase)).toBe(0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyX');
    await page.keyboard.press('KeyC');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await g(page, (s) => s.level.phase)).toBe(0);
    expect(await g(page, (s) => s.player.dashing)).toBe(false);
  });

  test('QA-05 M mutes from the pause menu as advertised', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('decodify.muted.v1'));
    await boot(page);
    await startLevel(page, '1-1');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => localStorage.getItem('decodify.muted.v1'))).toBe('1');
    await page.keyboard.press('KeyM');
    expect(await page.evaluate(() => localStorage.getItem('decodify.muted.v1'))).toBe('0');
  });

  test('QA-06 M mutes in game and the choice persists', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('decodify.muted.v1'));
    await boot(page);
    await startLevel(page, '1-1');
    await page.keyboard.press('KeyM');
    expect(await page.evaluate(() => localStorage.getItem('decodify.muted.v1'))).toBe('1');
    await page.keyboard.press('KeyM');
  });

  test('QA-07 pause R restarts fresh; Q quits to level select', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    await page.waitForTimeout(600);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyR');
    await waitForLevel(page, '2-1');
    expect(await g(page, (s) => s.player.x < 5 * 32)).toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(400);
    expect(await g(page, (_s, game) => game.scene.isActive('LevelSelect'))).toBe(true);
  });
});

/* ========================================================== phase shift */

test.describe('phase shift', () => {
  test('QA-08 shift is refused while inside an incoming block', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    // B bridge tiles (ghost in phase A) at x30-36, row 15.
    const phase = await g(page, (s) => {
      s.player.body.reset(31 * 32 + 16, 15 * 32 + 14);
      s.player.body.setAllowGravity(false);
      s.tryPhaseShift(s.time.now + 10_000);
      return s.level.phase;
    });
    expect(phase).toBe(0);
  });

  test('QA-09 shifting while standing on a block drops you', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    await place(page, 16, 14); // on the cyan bridge
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyX');
    await page.waitForTimeout(300);
    const st = await g(page, (s) => ({
      phase: s.level.phase,
      vy: s.player.body.velocity.y,
      y: s.player.y,
    }));
    expect(st.phase).toBe(1);
    expect(st.y > 15 * 32 || st.vy > 0).toBe(true);
  });

  test('QA-10 X does nothing in levels without phase blocks', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    await page.keyboard.press('KeyX');
    await page.waitForTimeout(200);
    expect(await g(page, (s) => ({ enabled: s.phaseEnabled, phase: s.level.phase }))).toEqual({
      enabled: false,
      phase: 0,
    });
  });
});

/* ================================================================= dash */

test.describe('dash', () => {
  test('QA-11 ground dash covers distance and recharges', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    const x0 = await g(page, (s) => s.player.x);
    await page.keyboard.press('KeyC');
    await page.waitForTimeout(300);
    const x1 = await g(page, (s) => s.player.x);
    expect(x1 - x0).toBeGreaterThan(70);
    expect(await g(page, (s) => s.player.dashReady)).toBe(true);
  });

  test('QA-12 only one air dash per jump; landing refills it', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    await page.keyboard.down('Space');
    await page.waitForTimeout(150);
    await page.keyboard.press('KeyC');
    await page.waitForTimeout(200);
    expect(await g(page, (s) => s.player.dashReady)).toBe(false);
    const x = await g(page, (s) => s.player.x);
    await page.keyboard.press('KeyC');
    await page.waitForTimeout(120);
    expect(Math.abs((await g(page, (s) => s.player.x)) - x)).toBeLessThan(40);
    await page.keyboard.up('Space');
    await page.waitForTimeout(700);
    expect(await g(page, (s) => s.player.dashReady)).toBe(true);
  });
});

/* ======================================================= enemies/hazards */

test.describe('enemies and hazards', () => {
  test('QA-13 Glitch only hurts in its own phase', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    // Glitch "a" near x47. Make it a ghost first (phase B).
    const ghostHit = await g(page, (s) => {
      s.level.setPhase(1, false);
      s.applyPhaseColliders();
      const gl = s.groups.enemies.getChildren().find((e: any) => e.phase === 0);
      const before = s.player.isInvulnerable(s.time.now);
      s.player.body.reset(gl.x, gl.y);
      return { before, tangible: gl.isTangible() };
    });
    expect(ghostHit.tangible).toBe(false);
    await page.waitForTimeout(200);
    expect(await g(page, (s) => s.player.isInvulnerable(s.time.now))).toBe(false);

    await g(page, (s) => {
      s.level.setPhase(0, false);
      s.applyPhaseColliders();
      const gl = s.groups.enemies.getChildren().find((e: any) => e.phase === 0);
      s.player.body.reset(gl.x + 6, gl.y);
    });
    await page.waitForTimeout(150);
    expect(await g(page, (s) => s.player.isInvulnerable(s.time.now))).toBe(true);
  });

  test('QA-14 stomping a drone scores 150', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    const before = Number(
      await g(page, (s) => s.scene.get('Hud').scoreText.text.replace(/\D/g, '')),
    );
    const res = await g(page, (s) => {
      const d = s.groups.enemies.getChildren().find((e: any) => e.texture.key === 'drone');
      s.player.body.reset(d.x, d.y - 34);
      s.player.body.setVelocityY(300);
      return { found: Boolean(d) };
    });
    expect(res.found).toBe(true);
    await page.waitForTimeout(200);
    const after = await g(page, (s) => ({
      alive: s.groups.enemies.getChildren().some((e: any) => e.texture.key === 'drone' && e.alive),
    }));
    expect(after.alive).toBe(false);
    const score = Number(
      await g(page, (s) => s.scene.get('Hud').scoreText.text.replace(/\D/g, '')),
    );
    expect(score - before).toBe(150);
  });

  test('QA-15 lasers kill only while on', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-2');
    // Watch every frame: a death may only ever happen while the beam is on.
    await g(page, (s) => {
      const laser = s.groups.hazards
        .getChildren()
        .find((h: any) => h.onMs && Math.floor(h.x / 32) === 24);
      const w = window as any;
      w.__laser = { offStates: 0, deathState: '' };
      s.events.on('update', () => {
        if (laser.beamState !== 'on') w.__laser.offStates += 1;
        if (s.dying && !w.__laser.deathState) w.__laser.deathState = laser.beamState;
      });
      // Stand in the beam while it is off.
      const stand = () => {
        if (laser.beamState === 'on' || s.dying) return;
        s.player.body.reset(24 * 32 + 16, 14 * 32 + 16);
        s.events.off('update', stand);
      };
      s.events.on('update', stand);
    });
    await page.waitForFunction(() => (window as any).__laser.deathState !== '', null, {
      timeout: 6000,
    });
    const laser = await page.evaluate(() => (window as any).__laser);
    expect(laser.offStates).toBeGreaterThan(0); // Pix stood in it while it was off
    expect(laser.deathState).toBe('on'); // ...and died only once it fired
  });
});

/* ================================================ progression & session */

test.describe('progression', () => {
  test('QA-16 shards stay collected after a death', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    await place(page, 44, 10);
    await page.waitForTimeout(200);
    const found = await page.evaluate(() => {
      const s = (window as W).__DECODIFY__.scene.getScene('Game');
      return s.shardTotal;
    });
    expect(found).toBe(3);
    await fall(page);
    await waitForRespawn(page);
    const after = await g(page, (s) => ({
      pickups: s.groups.shards.getChildren().length,
      hud: s.scene.get('Hud').shardsText.text,
    }));
    expect(after.pickups).toBe(2);
    expect(after.hud).toBe('◆◇◇');
  });

  test('QA-17 coins cannot be farmed by dying', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    await place(page, 4, 14);
    await page.waitForTimeout(200);
    const coins1 = await g(page, (s) => s.scene.get('Hud').coinsText.text);
    expect(coins1).toBe('1');
    await fall(page);
    await waitForRespawn(page);
    await place(page, 4, 14);
    await page.waitForTimeout(200);
    const coins2 = await g(page, (s) => s.scene.get('Hud').coinsText.text);
    expect(coins2).toBe('1');
  });

  test('QA-18 checkpoint restores position and phase', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    await g(page, (s) => {
      s.level.setPhase(1, false);
      s.applyPhaseColliders();
    });
    await place(page, 38, 14);
    await page.waitForTimeout(300);
    await fall(page);
    await waitForRespawn(page);
    const st = await g(page, (s) => ({ x: Math.floor(s.player.x / 32), phase: s.level.phase }));
    expect(st).toEqual({ x: 38, phase: 1 });
  });

  test('QA-19 R restarts the level fresh (timer, deaths, shards reset)', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    await place(page, 44, 10);
    await page.waitForTimeout(300);
    await fall(page);
    await waitForRespawn(page);
    await page.keyboard.press('KeyR');
    await waitForLevel(page, '2-1');
    const st = await g(page, (s) => ({
      x: Math.floor(s.player.x / 32),
      shards: s.groups.shards.getChildren().length,
      hud: s.scene.get('Hud').shardsText.text,
    }));
    expect(st).toEqual({ x: 2, shards: 3, hud: '◇◇◇' });
  });

  test('QA-20 game over, then Try again starts a fresh run', async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startLevel(page, '2-1');
    for (let i = 0; i < 3; i++) {
      await fall(page);
      if (i < 2) await waitForRespawn(page);
    }
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Result'));
    const r = await g(page, (_s, game) => game.scene.getScene('Result').result);
    expect(r.outcome).toBe('gameover');
    expect(r.deaths).toBe(3);
    await page.keyboard.press('KeyR');
    await waitForLevel(page, '2-1');
    const hud = await g(page, (s) => s.scene.get('Hud').livesText.text);
    expect(hud).toBe('♥♥♥');
    expect(errors).toEqual([]);
  });

  test('QA-21 all shards decode the message; result shows Next across worlds', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-2');
    for (const [x, y] of [
      [17, 8],
      [36, 7],
      [59, 10],
    ]) {
      await g(page, (s) => s.player.body.setAllowGravity(false));
      await place(page, x, y);
      await page.waitForTimeout(150);
    }
    await g(page, (s) => {
      s.player.body.setAllowGravity(true);
      s.player.body.reset(s.level.goal.x, s.level.goal.y - 30);
    });
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Result'));
    await page.waitForTimeout(400);
    const texts = await g(page, (_s, game) =>
      game.scene
        .getScene('Result')
        .children.list.flatMap((o: any) => (o.type === 'Container' ? o.list : [o]))
        .filter((o: any) => o.type === 'Text')
        .map((o: any) => o.text)
        .join('\n'),
    );
    expect(texts).toContain('DECODED');
    expect(texts).toContain('Next: Signal Lost');
  });

  test('QA-22 finishing the final level offers level select, not Next', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-3');
    await g(page, (s) => s.player.body.reset(s.level.goal.x, s.level.goal.y - 30));
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Result'));
    await page.waitForTimeout(300);
    const texts = await g(page, (_s, game) =>
      game.scene
        .getScene('Result')
        .children.list.flatMap((o: any) => (o.type === 'Container' ? o.list : [o]))
        .filter((o: any) => o.type === 'Text')
        .map((o: any) => o.text)
        .join('\n'),
    );
    expect(texts).toContain('Back to level select');
    expect(texts).not.toContain('Next:');
  });
});

/* ================================================================= misc */

test('QA-23 tuning panel opens and lists the new knobs', async ({ page }) => {
  const errors = collectErrors(page);
  await boot(page);
  await startLevel(page, '2-1');
  await page.keyboard.press('Backquote');
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/qa-tuning.png` });
  const texts = await g(page, (s) => s.tuning?.text?.text ?? '');
  expect(texts).toContain('dash speed');
  expect(errors).toEqual([]);
});

/* ============================================== regressions (QA report) */

test.describe('regressions', () => {
  test('QA-24 Space starts from the title; arrows and A/D move the level selection', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.clear());
    await boot(page);
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    expect(await g(page, (_s, game) => game.scene.isActive('LevelSelect'))).toBe(true);
    const sel = () => g(page, (_s, game) => game.scene.getScene('LevelSelect').selected);
    // Keys are handled on the next game frame: poll instead of reading at once.
    await page.keyboard.press('ArrowRight');
    await expect.poll(sel).toBe(1);
    await page.keyboard.press('KeyD');
    await expect.poll(sel).toBe(2);
    await page.keyboard.press('KeyA');
    await page.keyboard.press('ArrowLeft');
    await expect.poll(sel).toBe(0);
  });

  test('QA-25 a half-armed progress reset does not survive leaving the title', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem(
          'decodify.save.v1',
          JSON.stringify({ version: 1, unlocked: ['1-1', '1-2'], best: {} }),
        );
      }
    });
    await boot(page);
    await page.keyboard.press('KeyR'); // arm
    await page.keyboard.press('Enter'); // leave before it disarms
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape'); // back to title
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyR'); // a single press must only arm again
    await page.waitForTimeout(100);
    const save = await page.evaluate(() => localStorage.getItem('decodify.save.v1') ?? '');
    expect(save).toContain('1-2');
  });

  test('QA-26 a game over from enemy hits counts as a death', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    for (let i = 0; i < 3; i++) {
      await g(page, (s) => {
        s.level.setPhase(0, false);
        s.applyPhaseColliders();
        s.player.invulnUntil = 0;
        const gl = s.groups.enemies.getChildren().find((e: any) => e.phase === 0);
        s.player.body.reset(gl.x + 6, gl.y);
      });
      await page.waitForTimeout(250);
    }
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Result'));
    const r = await g(page, (_s, game) => game.scene.getScene('Result').result);
    expect(r.outcome).toBe('gameover');
    expect(r.deaths).toBeGreaterThanOrEqual(1);
  });

  test('QA-27 the HUD pause button is ignored during a death', async ({ page }) => {
    await boot(page);
    await startLevel(page, '2-1');
    await fall(page);
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.getScene('Game').dying);
    await g(page, (_s, game) => game.scene.getScene('Hud').pauseGame());
    await page.waitForTimeout(100);
    expect(await g(page, (_s, game) => game.scene.isActive('Pause'))).toBe(false);
    await waitForRespawn(page);
  });

  test('QA-28 hints still show after leaving a level with the tuning panel open', async ({
    page,
  }) => {
    await boot(page);
    await startLevel(page, '2-1');
    await page.keyboard.press('Backquote');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyR');
    await waitForLevel(page, '2-1');
    await page.waitForFunction(
      () => (window as W).__DECODIFY__.scene.getScene('Hud').toast.alpha > 0.5,
      null,
      { timeout: 3000 },
    );
  });
});

/* ============================================= round 2 (QA-29 .. QA-41) */

/** HUD numbers: [coins, score]. */
async function hudStats(page: Page): Promise<[number, number]> {
  return g(page, (_s, game) => {
    const hud = game.scene.getScene('Hud');
    return [Number(hud.coinsText.text), Number(hud.scoreText.text.replace('SCORE ', ''))];
  });
}

/** Teleport onto the first coin of the level and wait for the pickup. */
async function grabCoin(page: Page): Promise<void> {
  await g(page, (s) => {
    const coin = s.groups.coins.getChildren().find((c: any) => !c.collected);
    s.player.body.reset(coin.x, coin.y);
  });
  await page.waitForTimeout(200);
}

async function loseLifeByFalling(page: Page): Promise<void> {
  await fall(page);
  await waitForRespawn(page);
}

async function waitForResult(page: Page): Promise<any> {
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Result'));
  return g(page, (_s, game) => game.scene.getScene('Result').result);
}

/** Record extreme player velocities, frame by frame, inside the page. */
async function trackVelocity(page: Page): Promise<void> {
  await g(page, (s) => {
    (window as any).__vel = { minY: 0, maxAbsX: 0 };
    s.events.on('update', () => {
      const v = s.player.body.velocity;
      const rec = (window as any).__vel;
      rec.minY = Math.min(rec.minY, v.y);
      rec.maxAbsX = Math.max(rec.maxAbsX, Math.abs(v.x));
    });
  });
}

test.describe('round 2', () => {
  test('QA-29 R and pause-Restart do not keep coins or score from the abandoned attempt', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startLevel(page, '1-1');
    await grabCoin(page);
    expect((await hudStats(page))[0]).toBe(1);
    await page.keyboard.press('KeyR');
    await waitForLevel(page, '1-1');
    expect(await hudStats(page)).toEqual([0, 0]);
    // Again through the pause menu.
    await grabCoin(page);
    expect((await hudStats(page))[1]).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyR');
    await waitForLevel(page, '1-1');
    expect(await hudStats(page)).toEqual([0, 0]);
    expect(errors).toEqual([]);
  });

  test('QA-30 R during the last death cannot dodge the game over', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    await loseLifeByFalling(page);
    await loseLifeByFalling(page);
    await fall(page);
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.getScene('Game').dying);
    await page.keyboard.press('KeyR');
    const r = await waitForResult(page);
    expect(r.outcome).toBe('gameover');
    expect(r.deaths).toBe(3);
  });

  test('QA-31 a last-life hit stops the player like any death', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    await loseLifeByFalling(page);
    await loseLifeByFalling(page);
    await g(page, (s) => {
      const e = s.groups.enemies.getChildren()[0];
      s.player.body.reset(e.x + 4, e.y);
    });
    await page.waitForFunction(
      () => (window as W).__DECODIFY__.scene.getScene('Game').dying,
      null,
      {
        timeout: 2000,
      },
    );
    expect(await g(page, (s) => s.player.dead)).toBe(true);
    // No pausing with zero lives.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    expect(await g(page, (_s, game) => game.scene.isActive('Pause'))).toBe(false);
    const r = await waitForResult(page);
    expect(r.outcome).toBe('gameover');
    expect(r.deaths).toBe(3);
  });

  test('QA-32 Down / S drops through a one-way platform, never through solid ground', async ({
    page,
  }) => {
    await boot(page);
    await startLevel(page, '1-1');
    // On solid ground: holding Down changes nothing.
    await place(page, 5, 14);
    await page.waitForTimeout(400);
    const groundY = await g(page, (s) => s.player.body.bottom);
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(400);
    await page.keyboard.up('ArrowDown');
    expect(await g(page, (s) => s.player.body.bottom)).toBeCloseTo(groundY, 0);
    // On the one-way ledge (row 12, columns 26-30).
    await place(page, 27, 11);
    await page.waitForTimeout(500);
    expect(await g(page, (s) => s.player.body.bottom)).toBeCloseTo(12 * 32, 0);
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyS');
    expect(await g(page, (s) => s.player.body.bottom)).toBeCloseTo(15 * 32, 0);
  });

  test('QA-33 W, Z and Up confirm on Title and Level Select, as the controls table says', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.clear());
    await boot(page);
    await page.keyboard.press('KeyW');
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('LevelSelect'));
    await page.waitForTimeout(200);
    await page.keyboard.press('ArrowUp');
    await waitForLevel(page, '1-1');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyQ');
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('LevelSelect'));
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyZ');
    await waitForLevel(page, '1-1');
  });

  test('QA-34 holding Enter does not auto-repeat through the menus', async ({ page }) => {
    await page.addInitScript(() => localStorage.clear());
    await boot(page);
    await page.keyboard.down('Enter');
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('LevelSelect'));
    await page.waitForTimeout(200);
    await page.keyboard.down('Enter'); // auto-repeat (repeat: true)
    await page.keyboard.down('Enter');
    await page.waitForTimeout(300);
    await page.keyboard.up('Enter');
    expect(await g(page, (_s, game) => game.scene.isActive('LevelSelect'))).toBe(true);
    expect(await g(page, (_s, game) => game.scene.isActive('Game'))).toBe(false);
  });

  test('QA-35 a key held as the level ends does not skip the result screen', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    await page.keyboard.down('Enter'); // held while running into the goal
    await g(page, (s) => s.player.body.reset(s.level.goal.x, s.level.goal.y));
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Result'));
    await page.keyboard.down('Enter'); // auto-repeat arrives (repeat: true)
    await page.keyboard.down('Enter');
    await page.waitForTimeout(200);
    expect(await g(page, (_s, game) => game.scene.isActive('Result'))).toBe(true);
    await page.keyboard.up('Enter');
    await page.keyboard.press('Enter'); // a deliberate press works
    await waitForLevel(page, '1-2');
  });

  test('QA-36 M mutes on the title and level select too, and is remembered', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.removeItem('decodify.muted.v1');
      }
    });
    await boot(page);
    await page.keyboard.press('KeyM');
    expect(await page.evaluate(() => localStorage.getItem('decodify.muted.v1'))).toBe('1');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('LevelSelect'));
    await page.keyboard.press('KeyM');
    expect(await page.evaluate(() => localStorage.getItem('decodify.muted.v1'))).toBe('0');
    await page.reload();
    await page.waitForFunction(() => Boolean((window as W).__DECODIFY__?.isBooted));
    expect(await page.evaluate(() => localStorage.getItem('decodify.muted.v1'))).toBe('0');
  });

  test('QA-37 a second hint is not cut short by the first one’s fade-out', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    await g(page, (_s, game) => game.scene.getScene('Hud').showToast('first'));
    await page.waitForTimeout(3000);
    await g(page, (_s, game) => game.scene.getScene('Hud').showToast('second'));
    await page.waitForTimeout(2200); // past the first toast's old fade-out time
    const toast = await g(page, (_s, game) => {
      const t = game.scene.getScene('Hud').toast;
      return { text: t.text, alpha: t.alpha };
    });
    expect(toast.text).toBe('second');
    expect(toast.alpha).toBeGreaterThan(0.9);
  });

  test('QA-38 the dash speed and spring power knobs are not clipped by the fall cap', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        'decodify.tuning.v1',
        JSON.stringify({ dashSpeed: 700, springVelocity: 1000 }),
      ),
    );
    await boot(page);
    await startLevel(page, '1-1');
    await trackVelocity(page);
    await place(page, 5, 14);
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyC');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as any).__vel.maxAbsX)).toBeGreaterThan(690);
    // The spring at (51, 14).
    await g(page, (s) => {
      // No walker to stomp on the way down: measure the spring alone.
      s.groups.enemies
        .getChildren()
        .slice()
        .forEach((e: any) => e.destroy());
      // Read the vertical speed one physics step after the launch: gravity has
      // taken ~32 px/s, and any cap has been applied. Frame-rate independent.
      const rec = (window as any).__vel;
      const bounce = s.player.springBounce.bind(s.player);
      s.player.springBounce = () => {
        bounce();
        s.player.jumpCutDone = true; // no early-release cut: measure the spring itself
        if (rec.afterStep !== undefined) return;
        let steps = 0;
        const onStep = () => {
          steps += 1;
          if (steps < 2) return; // step 1 is the one the launch happened in
          rec.afterStep = s.player.body.velocity.y;
          s.physics.world.off('worldstep', onStep);
        };
        s.physics.world.on('worldstep', onStep);
      };
      const spring = s.groups.springs.getChildren()[0];
      s.player.body.reset(spring.x, spring.y - 80);
    });
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => (window as any).__vel.afterStep);
    expect(after).toBeLessThan(-950); // 1000 - 32 = -968; clipped by the fall cap it was -900
  });

  test('QA-39 default dash and spring feel is unchanged by the fix', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    await trackVelocity(page);
    await place(page, 5, 14);
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyC');
    await page.waitForTimeout(300);
    const dash = await page.evaluate(() => (window as any).__vel.maxAbsX);
    expect(dash).toBeGreaterThan(570);
    expect(dash).toBeLessThan(590); // what the capped 640 really was: 583
    await g(page, (s) => {
      // No walker to stomp on the way down: measure the spring alone.
      s.groups.enemies
        .getChildren()
        .slice()
        .forEach((e: any) => e.destroy());
      // Read the vertical speed one physics step after the launch: gravity has
      // taken ~32 px/s, and any cap has been applied. Frame-rate independent.
      const rec = (window as any).__vel;
      const bounce = s.player.springBounce.bind(s.player);
      s.player.springBounce = () => {
        bounce();
        s.player.jumpCutDone = true; // no early-release cut: measure the spring itself
        if (rec.afterStep !== undefined) return;
        let steps = 0;
        const onStep = () => {
          steps += 1;
          if (steps < 2) return; // step 1 is the one the launch happened in
          rec.afterStep = s.player.body.velocity.y;
          s.physics.world.off('worldstep', onStep);
        };
        s.physics.world.on('worldstep', onStep);
      };
      const spring = s.groups.springs.getChildren()[0];
      s.player.body.reset(spring.x, spring.y - 80);
    });
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => (window as any).__vel.afterStep);
    expect(after).toBeCloseTo(-900 + 1900 / 60, 0); // -868: same launch as before the fix
  });

  test('QA-40 losing window focus pauses the game', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Pause'), null, {
      timeout: 2000,
    });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    expect(await g(page, (_s, game) => game.scene.isActive('Game'))).toBe(true);
  });

  test('QA-41 a level best stores that level’s score, whatever the route', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.removeItem('decodify.save.v1');
      }
    });
    await boot(page);
    await startLevel(page, '1-1');
    await grabCoin(page);
    await g(page, (s) => s.player.body.reset(s.level.goal.x, s.level.goal.y));
    const first = await waitForResult(page);
    expect(first.score).toBeGreaterThan(0);
    await page.keyboard.press('Enter'); // Next: 1-2, arriving with 1-1's score
    await waitForLevel(page, '1-2');
    await g(page, (s) => s.player.body.reset(s.level.goal.x, s.level.goal.y));
    const second = await waitForResult(page);
    expect(first.coins).toBe(1);
    expect(second.coins).toBe(0); // this level's coins, not the run's
    expect(second.score).toBe(first.score); // run total carries over
    expect(second.levelScore).toBe(0); // nothing earned in 1-2 itself
    const best = await page.evaluate(
      () => JSON.parse(localStorage.getItem('decodify.save.v1') ?? '{}').best,
    );
    expect(best['1-1'].score).toBe(first.score);
    expect(best['1-2'].score).toBe(0);
  });
});

/* ======================================== round 3: Phaser key re-dispatch */

/** Dispatch raw key events synchronously, i.e. all inside one game frame. */
async function keysInOneFrame(page: Page, events: Array<[string, string, number]>): Promise<void> {
  await page.evaluate((list) => {
    for (const [type, code, keyCode] of list) {
      const event = new KeyboardEvent(type, { code, key: code, bubbles: true });
      Object.defineProperty(event, 'keyCode', { get: () => keyCode });
      window.dispatchEvent(event);
    }
  }, events);
}

test.describe('round 3', () => {
  test('QA-42 several keys inside one frame move the level selection exactly once each', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.clear());
    await boot(page);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('LevelSelect'));
    await page.waitForTimeout(200);
    // → down, → up, D down: Phaser re-dispatches the queued → when D arrives.
    await keysInOneFrame(page, [
      ['keydown', 'ArrowRight', 39],
      ['keyup', 'ArrowRight', 39],
      ['keydown', 'KeyD', 68],
      ['keyup', 'KeyD', 68],
    ]);
    await page.waitForTimeout(200);
    expect(await g(page, (_s, game) => game.scene.getScene('LevelSelect').selected)).toBe(2);
  });

  test('QA-43 the Esc that opens the pause menu cannot also close it', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    // The moment the pause menu is created, another key event arrives in the
    // same frame: Phaser hands the new scene the queued Esc as well.
    await page.evaluate(() => {
      const pause = (window as W).__DECODIFY__.scene.getScene('Pause');
      pause.events.once('create', () => {
        const event = new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape' });
        Object.defineProperty(event, 'keyCode', { get: () => 27 });
        window.dispatchEvent(event);
      });
    });
    await keysInOneFrame(page, [['keydown', 'Escape', 27]]);
    await page.waitForTimeout(300);
    expect(await g(page, (_s, game) => game.scene.isActive('Pause'))).toBe(true);
    // Holding Esc (auto-repeat) does not flicker it closed either.
    const repeat = await page.evaluate(() => {
      const event = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', repeat: true });
      Object.defineProperty(event, 'keyCode', { get: () => 27 });
      window.dispatchEvent(event);
      return true;
    });
    expect(repeat).toBe(true);
    await page.waitForTimeout(200);
    expect(await g(page, (_s, game) => game.scene.isActive('Pause'))).toBe(true);
  });

  test('QA-44 a jump while pressed into a wall rises fully (no seam ceiling)', async ({ page }) => {
    await boot(page);
    await startLevel(page, '1-1');
    // The 2-tile wall at columns 55-56, rows 13-14: stand just left of it.
    await place(page, 54, 14);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(400);
    const startY = await g(page, (s) => s.player.body.bottom);
    await g(page, (s) => {
      const w = window as any;
      w.__peak = s.player.body.bottom;
      s.events.on('update', () => (w.__peak = Math.min(w.__peak, s.player.body.bottom)));
    });
    await page.keyboard.down('Space');
    await page.waitForTimeout(500);
    await page.keyboard.up('Space');
    await page.keyboard.up('ArrowRight');
    const rise = startY - (await page.evaluate(() => (window as any).__peak));
    expect(rise).toBeGreaterThan(64); // a full jump clears the 2-tile wall (was ~8 px)
  });
});
