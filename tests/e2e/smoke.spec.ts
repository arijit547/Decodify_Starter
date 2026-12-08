import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke & progression tests.
 *
 * Verifies:
 *  1. Boot -> 1-1 -> movement, jump, Packet Dash (Shift), Phase-Shift (E), 0 errors.
 *  2. Defeating the first boss reveals the exit, which unlocks 1-2.
 *  3. Judge shortcut (U) unlocks all eight campaign stages and their bosses.
 *  4. Pressing G on Level Select forges & completes AI Vault offline with 0 errors.
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function clickGame(page: Page, x: number, y: number): Promise<void> {
  const canvas = await page.locator('#game canvas').boundingBox();
  if (!canvas) throw new Error('Game canvas is unavailable');
  await page.mouse.click(canvas.x + x * canvas.width / 960, canvas.y + y * canvas.height / 540);
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(700);
  await expect.poll(() => activeScenes(page)).toContain('Title');
}

async function bootToLevelSelect(page: Page): Promise<void> {
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  expect(await activeScenes(page)).toContain('LevelSelect');
}

async function bootToLevel(page: Page): Promise<void> {
  await bootToLevelSelect(page);

  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);

  const scenes = await activeScenes(page);
  expect(scenes).toContain('Game');
  expect(scenes).toContain('Hud');
}

test('loading and menu buttons take the player to the expected screens', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  let releaseArt!: () => void;
  const artGate = new Promise<void>((resolve) => { releaseArt = resolve; });
  await page.route('**/assets/menu-city.webp', async (route) => {
    await artGate;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('progressbar', { name: 'Loading Decodify' })).toBeVisible();
    await expect(page.locator('#boot-status')).toHaveText('Loading artwork', { timeout: 8000 });
  } finally {
    releaseArt();
  }
  await expect.poll(() => activeScenes(page)).toContain('Title');
  await expect(page.locator('#boot-splash')).toHaveCount(0);

  await clickGame(page, 735, 280);
  expect(await activeScenes(page)).toEqual(['Title']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'How to Play' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await clickGame(page, 194, 369);
  await expect(page.getByRole('tab', { name: 'Game' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Avatar' }).click();
  await expect(page.locator('#dcd-avatar-grid')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await clickGame(page, 194, 425);
  await expect(page.getByRole('dialog', { name: 'Leaderboard' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit Player' }).click();
  await expect(page.locator('#dcd-name-input')).toBeVisible();
  await page.keyboard.press('Escape');

  await clickGame(page, 194, 253);
  await expect.poll(() => activeScenes(page)).toContain('LevelSelect');
  const currentLevel = () => page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('LevelSelect');
    return { level: scene.detailTag.text, status: scene.statusText.text };
  });
  expect(await currentLevel()).toEqual({ level: 'LEVEL 1-1', status: '' });
  await clickGame(page, 321, 167);
  expect(await currentLevel()).toEqual({ level: 'LEVEL 1-2', status: 'Clear Boot Sequence to unlock.' });
  await clickGame(page, 779, 448);
  expect(await activeScenes(page)).toContain('LevelSelect');
  await clickGame(page, 865, 47);
  await expect.poll(() => activeScenes(page)).toContain('Title');

  await clickGame(page, 194, 253);
  await expect.poll(() => activeScenes(page)).toContain('LevelSelect');
  await clickGame(page, 779, 448);
  await expect.poll(() => activeScenes(page)).toContain('Hud');
  await clickGame(page, 913, 29);
  await expect.poll(() => activeScenes(page)).toContain('Pause');
  await clickGame(page, 480, 296);
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await activeScenes(page)).toContain('Pause');
  await clickGame(page, 480, 186);
  await expect.poll(() => activeScenes(page)).not.toContain('Pause');

  await clickGame(page, 913, 29);
  await expect.poll(() => activeScenes(page)).toContain('Pause');
  await clickGame(page, 480, 406);
  await expect.poll(() => activeScenes(page)).toContain('LevelSelect');
  expect(await currentLevel()).toEqual({ level: 'LEVEL 1-1', status: '' });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('boots, starts 1-1, and survives movement, dash, and phase-shift input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(250);
  await page.keyboard.press('Space');
  await page.waitForTimeout(140);
  // Trigger Double Jump in mid-air
  await page.keyboard.press('Space');
  await page.waitForTimeout(120);
  await page.keyboard.press('ShiftLeft');
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(150);
  await page.keyboard.up('ArrowRight');

  const phaseBit = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.getScene('Game')?.phase?.bit;
  });
  expect(phaseBit).toBe(1);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('only repeated stomps defeat the boss and unlock the final checkpoint', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.getScene('Game').boss.engaged;
  });
  const exitState = () => page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const { level } = game.scene.getScene('Game');
    return [level.goal.visible, level.goal.body.enable, game.scene.isActive('Result')];
  });
  expect(await exitState()).toEqual([false, false, false]);

  // Keep the boss in recovery to test hit registration with reproducible spacing.
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const { boss } = game.scene.getScene('Game');
    boss.aiState = 'recover';
    boss.stateTimerMs = 30_000;
  });
  const bossHp = () => page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.getScene('Game').boss.hp;
  });
  for (const key of ['KeyF', 'KeyV']) {
    const lastAttack = await page.evaluate(() => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const { boss, player } = game.scene.getScene('Game');
      player.body.reset(boss.x - 38, boss.y + 8);
      return player.attackCooldownUntil;
    });
    await page.keyboard.press(key);
    await page.waitForFunction((previous) => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      return game.scene.getScene('Game').player.attackCooldownUntil > previous;
    }, lastAttack);
    expect(await bossHp()).toBe(90);
    await page.waitForFunction(() => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const { player, time } = game.scene.getScene('Game');
      return time.now >= player.attackCooldownUntil;
    });
  }

  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const { boss, player } = game.scene.getScene('Game');
    player.body.reset(boss.x, boss.y - 95);
  });
  await expect.poll(bossHp).toBe(0);
  expect(await exitState()).toEqual([true, true, false]);
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('1-2');
  expect(result.best['1-1']).toBeTruthy();

  await clickGame(page, 153, 464);
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === '1-2';
    },
    null,
    { timeout: 8000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('all eight campaign stages have a boss and a hidden final checkpoint', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await bootToLevelSelect(page);

  await page.keyboard.press('KeyU');
  await page.waitForTimeout(450);

  const unlocked = await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return save?.unlocked ?? [];
  });
  const campaign = ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2'];
  expect(unlocked).toEqual(expect.arrayContaining(campaign));

  for (const [index, expectedId] of campaign.entries()) {
    await page.keyboard.press(`Digit${index + 1}`);
    await page.waitForFunction(
      (id) => {
        const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
        const scene = game.scene.getScene('Game');
        return game.scene.isActive('Game') && scene?.levelDef?.id === id;
      },
      expectedId,
      { timeout: 8000 },
    );

    const encounter = await page.evaluate(() => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return { hp: scene.boss.hp, visible: scene.level.goal.visible, enabled: scene.level.goal.body.enable };
    });
    expect(encounter.hp).toBeGreaterThan(0);
    expect(encounter.visible).toBe(false);
    expect(encounter.enabled).toBe(false);

    // Pause -> Quit back to LevelSelect
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyQ');
    await page.waitForFunction(
      () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('LevelSelect'),
      null,
      { timeout: 6000 },
    );
  }

  expect(errors, errors.join('\n')).toEqual([]);
});

test('pressing G forges and completes AI Vault offline with zero errors', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevelSelect(page);

  await page.keyboard.press('KeyG');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === 'ai-vault';
    },
    null,
    { timeout: 10_000 },
  );

  // Verify Phase-Shift works inside AI Vault and reaching goal completes cleanly
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const outcome = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.getScene('Result')?.result?.outcome ?? null;
  });
  expect(outcome).toBe('complete');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('profile modal allows editing custom player name with WASD/Space letters and saves cleanly', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevelSelect(page);

  await page.keyboard.press('KeyO');
  await page.getByRole('tab', { name: 'Profile' }).click();
  const nameInput = page.locator('#dcd-name-input');
  await expect(nameInput).toBeVisible();
  await nameInput.click();
  await nameInput.fill('');
  await page.keyboard.type('ARIJIT DEV');
  await expect(nameInput).toHaveValue('ARIJIT DEV');

  await page.locator('#dcd-save-btn').click();
  await expect(nameInput).toBeHidden();

  const savedName = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('decodify.profile.v1') ?? 'null');
    return raw?.name ?? null;
  });
  expect(savedName).toBe('ARIJIT DEV');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('boss bullets chip away at player HP without taking a life', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  const shot = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const { boss, player, level, groups, physics } = scene;
    boss.body.reset(level.goal.x - 64, level.goal.y - 30);
    player.body.reset(level.goal.x + 40, level.goal.y - 26);

    const hud = game.scene.getScene('Hud');
    const livesBefore = hud.livesText.text;
    return new Promise<{ moving: boolean; hp: number; hpLabel: string; livesUnchanged: boolean }>((resolve) => {
      let moving = false;
      const finish = () => {
        clearTimeout(timeout);
        physics.world.off('worldstep', inspect);
        resolve({
          moving,
          hp: scene.bossPlayerHp,
          hpLabel: hud.playerHpText.text,
          livesUnchanged: livesBefore === hud.livesText.text,
        });
      };
      const inspect = () => {
        moving ||= groups.bossProjectiles.getChildren().some((bullet: any) => bullet.body.velocity.x > 200);
        if (moving && scene.bossPlayerHp < 100) finish();
      };
      const timeout = setTimeout(finish, 10_000);
      physics.world.on('worldstep', inspect);
      boss.engage();
      boss.startMove('shoot');
    });
  });

  expect(shot).toEqual({ moving: true, hp: 90, hpLabel: '90/100 HP', livesUnchanged: true });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('boss backsteps, lands an ambush leap, and uses laser and katana attacks', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await bootToLevel(page);
  const moves = await page.evaluate(async () => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const { boss, player, level, events } = game.scene.getScene('Game');
    const { x, y } = level.goal;
    const watch = (condition: () => boolean) => new Promise<boolean>((resolve) => {
      const finish = (seen: boolean) => {
        clearTimeout(timeout);
        events.off('postupdate', sample);
        resolve(seen);
      };
      const sample = () => {
        if (condition()) finish(true);
      };
      const timeout = setTimeout(() => finish(false), 10_000);
      events.on('postupdate', sample);
    });

    boss.body.reset(x - 64, y - 30);
    player.body.reset(x + 40, y - 26);
    boss.engage();
    const dodge = watch(() => boss.x < x - 96 && boss.y < y - 36);
    boss.startMove('dodge');
    if (!await dodge) return 'dodge';

    boss.body.reset(x - 64, y - 30);
    const laser = watch(() => boss.laserHitDone);
    boss.startMove('laser');
    if (!await laser) return 'laser';

    boss.finishMove();
    player.body.reset(x + 40, y - 26);
    let airborne = false;
    const leap = watch(() => {
      airborne ||= boss.activeMove === 'leap' && boss.y < y - 65;
      return airborne && boss.katanaHitDone && boss.x > x - 32;
    });
    boss.startMove('leap');
    return await leap ? 'complete' : 'leap or katana';
  });
  expect(moves).toBe('complete');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('a surprise firebird aims at the runner and its shot can be jumped over', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await bootToLevel(page);

  for (const dodge of [false, true]) {
    if (dodge) {
      await page.keyboard.press('KeyR');
      await page.waitForFunction(() => {
        const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
        const scene = game.scene.getScene('Game');
        return scene.children.getChildren().some((child: any) =>
          child.texture?.key === 'firebird' && !child.visible,
        );
      });
    }

    const encounter = await page.evaluate((jump) => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const { player, events, children, groups, time } = game.scene.getScene('Game');
      const bird = children.getChildren().find((child: any) => child.texture?.key === 'firebird');
      const hidden = !bird.visible;
      const side = jump ? 1 : -1;
      const x = bird.homeX + side * 54;
      groups.enemies.clear(true, true);
      groups.devilTraps.clear(true, true);
      player.body.reset(x, bird.floorY - 23);

      return new Promise<{ warning: boolean; aimed: boolean; hurt: boolean; cleared: boolean }>((resolve) => {
        let warning = false;
        let aimed = false;
        let hurt = false;
        let cleared = false;
        const finish = () => {
          clearTimeout(timeout);
          events.off('postupdate', inspect);
          if (jump) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
          resolve({ warning, aimed, hurt, cleared });
        };
        const inspect = () => {
          const fireball = groups.trapFireballs.getChildren()[0];
          warning ||= hidden && bird.visible && !fireball;
          if (!aimed && fireball && fireball.body.velocity.x * side > 200) {
            aimed = true;
            if (jump) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
          }
          hurt ||= player.isInvulnerable(time.now);
          cleared ||= Boolean(fireball && (fireball.x - x) * side > 16 && player.body.bottom < fireball.y - 7);
          if (hurt || cleared) finish();
        };
        const timeout = setTimeout(finish, 10_000);
        events.on('postupdate', inspect);
      });
    }, dodge);

    expect(encounter).toEqual({ warning: true, aimed: true, hurt: !dodge, cleared: dodge });
  }

  expect(errors, errors.join('\n')).toEqual([]);
});
