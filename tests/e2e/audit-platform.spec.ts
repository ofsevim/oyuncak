import { expect, test } from '@playwright/test';

test.use({ deviceScaleFactor: 2, serviceWorkers: 'block' });

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    if (window !== window.top) return;
    localStorage.setItem('oyuncak.nickname.asked', '1');
    localStorage.setItem('oyuncak.preferences.v1', JSON.stringify({ shareScores: false, reducedMotion: false, breakMinutes: 0 }));
  });
  await context.route(/googleapis\.com|firebaseio\.com/, (route) => route.abort());
});

test('drawing export keeps the sticker within the page at 2× pixel density', async ({ page }) => {
  await page.addInitScript(() => {
    const root = window as Window & { exportedDrawing?: string };
    const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download && this.href.startsWith('data:image/png')) root.exportedDrawing = this.href;
      else originalClick.call(this);
    };
  });
  await page.goto('/draw');
  await page.getByRole('button', { name: 'Sticker menüsünü aç veya kapat' }).click();
  await page.getByRole('button', { name: /stickerını ekle/ }).first().click();
  await page.getByRole('button', { name: 'İndir', exact: true }).click();
  const containsStickerNearCenter = await page.evaluate(async () => {
    const png = (window as Window & { exportedDrawing?: string }).exportedDrawing;
    if (!png) return false;
    const image = new Image();
    image.src = png;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(Math.floor(canvas.width * 0.35), Math.floor(canvas.height * 0.35),
      Math.floor(canvas.width * 0.3), Math.floor(canvas.height * 0.3));
    return data.some((channel, index) => index % 4 !== 3 && channel < 225);
  });
  expect(containsStickerNearCenter).toBe(true);
});

test('resizing the drawing surface preserves its pixels and undo history', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto('/draw');
  const canvas = page.getByRole('region', { name: 'Çizim alanı' }).locator('canvas').first();
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 35, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + 75, box.y + 75);
  await page.mouse.up();
  const undo = page.getByRole('button', { name: 'Geri Al' });
  await expect(undo).toBeEnabled();
  const pixels = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  const original = await pixels();
  await page.setViewportSize({ width: 360, height: 620 });
  await expect.poll(async () => (await canvas.boundingBox())?.width).toBeLessThan(box.width);
  await expect(undo).toBeEnabled();
  expect(await pixels()).toBe(original);
  await undo.click();
  expect(await pixels()).not.toBe(original);
});

test('drawings saved with stickers can be reopened after reloading', async ({ page }) => {
  await page.goto('/draw');
  await page.getByRole('button', { name: 'Sticker menüsünü aç veya kapat' }).click();
  await page.getByRole('button', { name: /stickerını ekle/ }).first().click();
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await expect(page.getByText('🖼️ Galeriye Kaydedildi!')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Galerim', exact: true }).click();
  const gallery = page.getByRole('dialog', { name: 'Çizim Galerim' });
  await expect(gallery.getByRole('img', { name: /^Çizim / })).toBeVisible();
  await gallery.getByRole('button', { name: /çizimini aç$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Çizim önizlemesi' }).getByRole('img')).toBeVisible();
});

test.describe('packaged Tank Arena', () => {
  test.use({ serviceWorkers: 'allow' });

  test('loads the isolated game, sprites, controls and audio offline without a referrer', async ({ context, page }) => {
    await context.addInitScript(() => {
      if (window !== window.top) {
        Object.defineProperty(document, 'referrer', { value: '' });
        return;
      }
      const root = window as Window & { playedSamples?: number; receivedSamples?: number; canPlaySamples?: boolean };
      window.addEventListener('message', (event) => {
        if (event.origin === 'null' && event.data?.type === 'battlecity:sound' && event.data.sound === 'bullet_shot') {
          root.receivedSamples = (root.receivedSamples ?? 0) + 1;
        }
      });
      const AudioConstructor = window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioConstructor) return;
      root.canPlaySamples = true;
      const createSource = AudioConstructor.prototype.createBufferSource;
      AudioConstructor.prototype.createBufferSource = function () {
        const source = createSource.call(this);
        const start = source.start.bind(source);
        source.start = (...options) => {
          if (source.buffer) root.playedSamples = (root.playedSamples ?? 0) + 1;
          start(...options);
        };
        return source;
      };
    });
    await page.goto('/');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true);
    await page.goto('/games/tank-arena');

    const element = page.getByTitle('Tank Arena', { exact: true });
    await expect(element).toHaveAttribute('sandbox', 'allow-scripts');
    const iframe = await (await element.elementHandle())?.contentFrame();
    expect(iframe).toBeTruthy();
    await iframe!.waitForFunction(() => {
      const game = window as typeof window & { ImageManager?: { getLoadingProgress: () => number } };
      return window.origin === 'null' && game.ImageManager?.getLoadingProgress() === 100;
    });
    expect(await iframe!.evaluate(() => document.referrer)).toBe('');
    await page.getByRole('button', { name: 'Oyun sesini kapat' }).click();
    await iframe!.waitForFunction(() => (window as Window & { oyuncakMuted?: boolean }).oyuncakMuted, undefined, { timeout: 5_000 });
    await page.getByRole('button', { name: 'Oyun sesini aç' }).click();
    await iframe!.waitForFunction(() => !(window as Window & { oyuncakMuted?: boolean }).oyuncakMuted);
    await iframe!.evaluate(() =>
      (window as Window & { SoundManager?: { play: (sample: string) => void } }).SoundManager?.play('bullet_shot'));
    await page.waitForFunction(() => {
      const root = window as Window & { playedSamples?: number; receivedSamples?: number; canPlaySamples?: boolean };
      return Boolean(root.receivedSamples && (!root.canPlaySamples || root.playedSamples));
    });
  });
});
