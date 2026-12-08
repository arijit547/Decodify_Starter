import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke & progression tests.
 *
 * Verifies:
 *  1. Boot -> 1-1 -> movement, jump, Packet Dash (Shift), Phase-Shift (E), 0 errors.
 *  2. Existing starter contract: completing 1-1 unlocks 1-2 and Enter starts 1-2.
 *  3. Judge shortcut (U) unlocks all 5 campaign stages and 1-3, 2-1, 2-2 boot cleanly.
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

test('completing 1-1 unlocks 1-2 and Enter starts the next level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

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

  await page.keyboard.press('Enter');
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

test('U judge shortcut unlocks all 5 stages and 1-3, 2-1, 2-2 boot cleanly', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevelSelect(page);

  await page.keyboard.press('KeyU');
  await page.waitForTimeout(450);

  const unlocked = await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return save?.unlocked ?? [];
  });
  expect(unlocked).toEqual(expect.arrayContaining(['1-1', '1-2', '1-3', '2-1', '2-2']));

  // Verify quick-launch into 1-3 (Digit3), 2-1 (Digit4), and 2-2 (Digit5)
  for (const [digit, expectedId] of [
    ['Digit3', '1-3'],
    ['Digit4', '2-1'],
    ['Digit5', '2-2'],
  ] as const) {
    await page.keyboard.press(digit);
    await page.waitForFunction(
      (id) => {
        const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
        const scene = game.scene.getScene('Game');
        return game.scene.isActive('Game') && scene?.levelDef?.id === id;
      },
      expectedId,
      { timeout: 8000 },
    );

    const entityCount = await page.evaluate(() => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return (
        (scene?.groups?.shards?.getLength() ?? 0) +
        (scene?.groups?.enemies?.getLength() ?? 0) +
        (scene?.groups?.phaseBlocks?.getLength() ?? 0)
      );
    });
    expect(entityCount).toBeGreaterThan(0);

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
