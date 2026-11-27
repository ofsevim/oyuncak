import { expect, test, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ context }) => {
  await context.route(/googleapis\.com|firebaseio\.com/, route => route.abort());
  await context.addInitScript(() => {
    localStorage.setItem('oyuncak.nickname.asked', '1');
    localStorage.setItem('oyuncak.preferences.v1', JSON.stringify({ shareScores: false, reducedMotion: true, breakMinutes: 0 }));
  });
});

async function pauseClock(page: Page) {
  await page.clock.install();
  const now = await page.evaluate(() => Date.now());
  await page.clock.setFixedTime(now);
  await page.clock.pauseAt(now);
  await page.clock.setSystemTime(now);
  await page.clock.runFor(500);
}

test('memory starts a fresh pair after a hint hides a previously revealed card', async ({ page }) => {
  await page.goto('/games/memory');
  const cards = page.locator('.garden-memory-card');
  await expect(cards).toHaveCount(16);
  await pauseClock(page);
  await cards.first().press('Enter');
  await page.getByRole('button', { name: /İpucu/ }).press('Enter');
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  await page.clock.runFor(1550);
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'false');
  await cards.nth(1).press('Enter');
  await expect(page.getByText('⚡ 0 hamle', { exact: true })).toBeVisible();
});

async function finishMemoryRound(page: Page) {
  await page.goto('/games/memory');
  const cards = page.locator('.garden-memory-card');
  await expect(cards).toHaveCount(16);
  await page.getByRole('button', { name: /İpucu/ }).press('Enter');
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  const faces = await cards.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'false');
  let matched = 0;
  for (const face of new Set(faces)) {
    const pair = faces.flatMap((value, index) => value === face ? [index] : []);
    expect(pair).toHaveLength(2);
    await cards.nth(pair[0]).press('Enter');
    await cards.nth(pair[1]).press('Enter');
    matched += 1;
    await expect(page.getByText(`✓ ${matched}/8`, { exact: true })).toBeVisible();
  }
  return cards;
}

test('memory success puts keyboard focus in the dialog and traps Tab', async ({ page }) => {
  const cards = await finishMemoryRound(page);
  const dialog = page.getByRole('dialog', { name: /hamlede/ });
  const continueButton = dialog.getByRole('button', { name: 'Devam Et' });
  const exit = dialog.getByRole('button', { name: 'Oyunlara Dön' });
  await expect(continueButton).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(exit).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(continueButton).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(cards).toHaveCount(25);
  await expect(dialog).toHaveCount(0);
});

test('memory success lets the player return to the games list by keyboard', async ({ page }) => {
  await finishMemoryRound(page);
  const dialog = page.getByRole('dialog', { name: /hamlede/ });
  await expect(dialog.getByRole('button', { name: 'Devam Et' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Oyunlara Dön' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/games\/?$/);
  await expect(dialog).toHaveCount(0);
});

test('counting removes floating badges after an immediate wrong guess', async ({ page }) => {
  await page.goto('/games/counting');
  await page.getByRole('button', { name: 'BAŞLA!' }).press('Enter');
  const items = page.locator('[aria-label$=" say"]');
  await expect(items.first()).toBeVisible();
  await pauseClock(page);
  const count = await items.count();
  await items.first().press('Enter');
  const badge = page.locator('.garden-game-content .pointer-events-none').getByText('1', { exact: true });
  await expect(badge).toHaveCount(1);
  const wrong = page.getByRole('button', { name: /^\d+$/ }).filter({ hasNotText: new RegExp(`^${count}$`) }).first();
  await wrong.press('Enter');
  await expect(wrong).toBeDisabled();
  await page.clock.runFor(2400);
  await expect(badge).toHaveCount(0);
});

test('timed shape matching locks every choice before advancing an expired round', async ({ page }) => {
  await page.goto('/games/shapematch');
  await page.getByRole('button', { name: /Zamanlı/ }).press('Enter');
  await pauseClock(page);
  await page.getByRole('button', { name: 'BAŞLA!' }).press('Enter');
  const options = page.locator('.garden-game-content button.w-20');
  await expect(options).toHaveCount(3);
  await page.clock.runFor(15_200);
  for (const option of await options.all()) await expect(option).toBeDisabled({ timeout: 500 });
  await page.clock.runFor(800);
  for (const option of await options.all()) await expect(option).toBeEnabled();
});

test('math cancels the previous question when the difficulty changes during feedback', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => .5; });
  await page.goto('/games/math');
  const startButton = page.getByRole('button', { name: 'Başla!' });
  await startButton.waitFor();
  await pauseClock(page);
  await startButton.press('Enter');
  const firstAnswer = page.getByRole('button', { name: '12', exact: true });
  await firstAnswer.press('Enter');
  await expect(firstAnswer).toBeDisabled();
  await page.getByRole('button', { name: /Zorluk Değiştir/ }).press('Enter');
  await page.getByRole('button', { name: /Zor \(1-50\)/ }).press('Enter');
  await startButton.press('Enter');
  const newQuestion = page.getByText('? - 26 = 0', { exact: true });
  await expect(newQuestion).toBeVisible();
  await page.clock.runFor(1_500);
  await expect(page.getByText('⏱️ 11s', { exact: true })).toBeVisible();
  await expect(newQuestion).toBeVisible();
});

test('whack displays the streak until it earns a score multiplier', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => .5; });
  await page.goto('/games/whack');
  await page.getByRole('button', { name: /Kolay/ }).press('Enter');
  await pauseClock(page);
  await page.getByRole('button', { name: 'BAŞLA!' }).press('Enter');
  for (let hits = 1; hits <= 5; hits++) {
    await page.clock.runFor(860);
    await page.getByRole('button', { name: /Hamster yakala/ }).press('Enter');
    await expect(page.getByText(`⚡ ${hits < 5 ? hits : 6}`, { exact: true })).toBeVisible();
    if (hits === 3 || hits === 4) {
      await expect(page.getByText(`🔥 ${hits} Seri`, { exact: true })).toBeVisible({ timeout: 500 });
      await expect(page.getByText('🔥 x1', { exact: true })).toHaveCount(0);
    }
  }
  await page.clock.runFor(500);
  await expect(page.getByText('🔥 x2', { exact: true })).toBeVisible();
});

test('balloon excess pops during feedback advance a single round', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => .5; });
  await page.goto('/games/balloon');
  const startButton = page.getByRole('button', { name: 'BAŞLA!' });
  await startButton.waitFor();
  await pauseClock(page);
  await startButton.press('Enter');
  await page.clock.runFor(3_100);
  const balloons = page.getByRole('button', { name: 'Sarı balon' });
  await expect(balloons).toHaveCount(15);
  for (let pop = 0; pop < 12; pop++) await balloons.first().dispatchEvent('pointerdown');
  await expect(page.getByText('✅ 10/10', { exact: true })).toBeVisible({ timeout: 500 });
  await page.clock.runFor(1_050);
  await expect(page.getByText('✅ 0/10', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: / balon$/ })).toHaveCount(12);
});

test('balloon freeze stays active until the newest freeze expires', async ({ page }) => {
  await page.goto('/games/balloon');
  await page.evaluate(() => { Math.random = () => .02; });
  const startButton = page.getByRole('button', { name: 'BAŞLA!' });
  await startButton.waitFor();
  await pauseClock(page);
  await startButton.press('Enter');
  const freeze = page.getByRole('button', { name: 'freeze balon' }).first();
  const animation = page.locator('.balloon-rise-animate').first();
  await freeze.dispatchEvent('pointerdown');
  await expect(animation).toHaveCSS('animation-play-state', 'paused');
  await page.clock.runFor(2_000);
  await freeze.dispatchEvent('pointerdown');
  await page.clock.runFor(1_100);
  await expect(animation).toHaveCSS('animation-play-state', 'paused', { timeout: 500 });
  await page.clock.runFor(2_000);
  await expect(animation).toHaveCSS('animation-play-state', 'running');
});

test('brick breaker keeps paddle controls visible on landscape touch screens', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'requires a touch screen');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/games/brick-breaker');
  await page.getByRole('button', { name: 'Oyunu Başlat', exact: true }).press('Enter');
  await expect(page.getByRole('button', { name: 'Raketi Sola Kaydır' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Topu Fırlat' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Raketi Sağa Kaydır' })).toBeVisible();
});
