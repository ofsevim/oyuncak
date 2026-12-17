import { test, expect } from '@playwright/test';
import { GAME_CATALOG } from '@/data/gameCatalog';
test.use({ serviceWorkers:'block' });

const activeSelectors: Record<string,string> = {
  balloon:'button[aria-label$=" balon"]', basketball:'[aria-label="Basketbol Sahası"]',
  'tank-arena':'iframe[title="Tank Arena"]', whack:'.garden-game-content .grid',
  runner:'[data-game-area]', tetris:'button[aria-label="Sert düşüş"]', snake:'[aria-label="Snake Game Board"]',
  'odd-one-out':'.garden-game-content .grid button', shapematch:'.garden-game-content button.w-20',
  simonsays:'button[aria-label$="düğme"]', memory:'.garden-memory-card',
  '2048':'button[aria-label="Yeniden başlat"]', piano:'button[aria-label="Do notası"]',
  counting:'.garden-game-content button.relative.touch-manipulation', math:'.garden-answer', codingturtle:'.garden-game-content button.w-14',
  spaceshooter:'.garden-game-content canvas', 'connect-four':'button[aria-label="1. sütuna taş bırak"]',
  'word-search':'button[aria-label^="1. satır"]', 'color-sort':'button[aria-label^="1. tüp:"]',
  'brick-breaker':'.garden-game-content canvas', maze:'[aria-label="Labirent tahtası"]',
  'letter-hunt':'button[aria-label^="1. seçenek:"]', clock:'button[aria-label^="1. seçenek:"]',
  'slide-puzzle':'[aria-label="Kaydırmalı yapboz tahtası"]',
};

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    if (window !== window.top) return;
    localStorage.setItem('oyuncak.nickname.asked', '1');
    localStorage.setItem('oyuncak.preferences.v1', JSON.stringify({ shareScores: false, reducedMotion: false, breakMinutes: 0 }));
  });
  await context.route(/googleapis\.com|firebaseio\.com/, route => route.abort());
});

for (const game of GAME_CATALOG) {
  test(`${game.id} starts and lets the player return from pause`, async ({ page, isMobile }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    if (game.id === 'runner' && isMobile) await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(`/games/${game.id}`);
    // The route loads GamesMenu lazily before it mounts the game workspace.
    await expect(page.getByRole('heading', { level: 1, name: game.title, exact: true }))
      .toBeAttached({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Oyunlara Dön', exact: true })).toBeVisible();
    await expect(page.getByText('Yükleniyor…', { exact: true })).toHaveCount(0);
    // Immediate-play games are explicit; a missing/late start button is a failure.
    const start = page.getByRole('button', { name: /BAŞLA|Başla|Başlat|Oyna/ }).first();
    if (!['memory','piano','basketball','tank-arena'].includes(game.id)) {
      await expect(start).toBeVisible();
      await start.click();
      await expect(start).toHaveCount(0);
    }
    await expect(page.locator(activeSelectors[game.id]).first()).toBeVisible();
    if (game.id === 'tank-arena') await expect(page.frameLocator('iframe[title="Tank Arena"]').locator('canvas')).toBeVisible({ timeout: 15_000 });
    const emptyControls = await page.locator('.garden-game-content button:visible').evaluateAll(buttons =>
      buttons.filter(button => !(button.getAttribute('aria-label') || button.getAttribute('title') || (button as HTMLElement).innerText.trim()))
        .map(button => button.outerHTML.slice(0,200)));
    expect(emptyControls,'play controls must carry visible content or an accessible name').toEqual([]);
    await expect(page.getByText('Bir şeyler yanlış gitti', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Oyunu duraklat' }).click();
    const pause = page.getByRole('dialog', { name: 'Oyun duraklatıldı' });
    const exit = pause.getByRole('button', { name: 'Oyunlara Dön' });
    await expect(exit).toBeInViewport();
    if (game.id === 'runner' && isMobile) {
      await page.screenshot({ path: testInfo.outputPath('runner-landscape-pause.png') });
    }
    await exit.click();
    await expect(page).toHaveURL(/\/games\/?$/);
    await expect(pause).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('balloon runs its countdown, pauses, finishes and restarts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  await page.goto('/games/balloon');
  await page.clock.resume();
  await page.getByRole('button', { name: /Kolay/ }).click();
  await page.getByRole('button', { name: /BAŞLA/ }).click();
  await page.clock.pauseAt(Date.now());
  await page.clock.runFor(50);
  await expect(page.getByRole('button', { name: / balon$/ }).first()).toBeAttached();
  await page.clock.runFor(1050);
  await expect(page.getByText('⏱️ 44s', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Oyunu duraklat' }).click();
  const timer = page.getByText(/⏱️ \d+s/);
  const pausedTime = await timer.textContent();
  await page.clock.runFor(2000);
  await expect(timer).toHaveText(pausedTime!);
  await page.getByRole('button', { name: 'Devam et', exact: true }).click();
  await page.clock.runFor(45_000);
  await expect(page.getByRole('heading', { name: 'Süre Doldu!' })).toBeVisible();
  await page.getByRole('button', { name: /Tekrar Oyna/ }).click();
  await page.clock.runFor(100);
  await expect(page.getByRole('button', { name: / balon$/ }).first()).toBeAttached();
  expect(errors).toEqual([]);
});
