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
    // Wait for the first corridor laser to be fully off, stand in it.
    await page.waitForFunction(() => {
      const s = (window as W).__DECODIFY__.scene.getScene('Game');
      const l = s.groups.hazards
        .getChildren()
        .find((h: any) => h.onMs && Math.floor(h.x / 32) === 24);
      return l && l.beamState === 'off';
    });
    await place(page, 24, 14);
    await page.waitForTimeout(150);
    expect(await g(page, (s) => s.dying)).toBe(false);
    // Now wait for it to switch on.
    await page.waitForFunction(
      () => {
        const s = (window as W).__DECODIFY__.scene.getScene('Game');
        return s.dying === true;
      },
      null,
      { timeout: 5000 },
    );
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
    await page.keyboard.press('ArrowRight');
    expect(await sel()).toBe(1);
    await page.keyboard.press('KeyD');
    expect(await sel()).toBe(2);
    await page.keyboard.press('KeyA');
    await page.keyboard.press('ArrowLeft');
    expect(await sel()).toBe(0);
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
