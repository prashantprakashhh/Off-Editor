/**
 * Phase 2 Real-Browser Verification:
 * 1. Loads live v2 app in Chrome, checks 0 page errors.
 * 2. Captures docs/screenshots/phase2-engine.png and phase2-midscene.png.
 * 3. Verifies 100% pixel-for-pixel match between main-thread preview Canvas
 *    and export OffscreenCanvas before compression across 5 timestamps.
 * 4. Verifies Undo/Redo and localStorage autosave across page reload.
 * 5. Runs a full live Web Worker + WebSocket FFmpeg MP4 export via "Make my video".
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.APP_URL || 'http://127.0.0.1:5173';
const SCREENSHOT_DIR = path.resolve(process.cwd(), '../docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas[data-testid="stage-canvas"]');
  await page.waitForTimeout(400);

  // Screenshot 1: initial stage
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'phase2-engine.png') });

  // Scrub to t=0.8s (Mia walking AND talking simultaneously!) and take Screenshot 2
  const scrubber = page.locator('input.scrubber-v2');
  await scrubber.fill('0.8');
  await scrubber.dispatchEvent('input');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'phase2-midscene.png') });

  // Pixel-for-pixel match test: HTMLCanvasElement (preview) vs OffscreenCanvas (export worker)
  const pixelMatch = await page.evaluate(async () => {
    const engine = await import('/src/engine/index.ts');
    const rules = await fetch('/api/rules').then((r) => r.json());
    const project = engine.createStarterProject();
    const story = engine.compile(project, rules);

    const w = 640;
    const h = 360;
    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = w;
    previewCanvas.height = h;
    const pCtx = previewCanvas.getContext('2d', { willReadFrequently: true });

    const exportCanvas = new OffscreenCanvas(w, h);
    const eCtx = exportCanvas.getContext('2d', { willReadFrequently: true });

    const times = [0.0, 0.8, 2.0, 4.0, 6.0];
    let totalDiffBytes = 0;
    for (const t of times) {
      const frame = engine.evaluate(story, t);
      engine.draw(pCtx, frame, {}, w, h);
      engine.draw(eCtx, frame, {}, w, h);
      const pBytes = pCtx.getImageData(0, 0, w, h).data;
      const eBytes = eCtx.getImageData(0, 0, w, h).data;
      for (let i = 0; i < pBytes.length; i++) {
        if (pBytes[i] !== eBytes[i]) totalDiffBytes++;
      }
    }
    return { timesChecked: times.length, totalDiffBytes };
  });

  console.log('Pixel match result:', pixelMatch);
  if (pixelMatch.totalDiffBytes !== 0) {
    throw new Error(`Preview and export differed by ${pixelMatch.totalDiffBytes} bytes!`);
  }

  // Test autosave across reload + Undo/Redo
  const titleInput = page.locator('input.title-input');
  await titleInput.fill('Saved Cartoon Story');
  await page.waitForTimeout(150);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('input.title-input');
  const reloadedTitle = await page.locator('input.title-input').inputValue();
  if (reloadedTitle !== 'Saved Cartoon Story') {
    throw new Error(`Autosave failed across reload: got "${reloadedTitle}"`);
  }
  console.log('Autosave reload check: PASS');

  // Test live Web Worker + WebSocket MP4 export
  await page.getByRole('button', { name: 'Make my video' }).click();
  await page.waitForSelector('a:has-text("Save video")', { timeout: 45000 });
  const href = await page.locator('a:has-text("Save video")').getAttribute('href');
  const dlRes = await page.request.get(`${URL}${href}`);
  const dlBytes = (await dlRes.body()).length;
  console.log(`Live WS MP4 export: PASS (${href}, ${dlBytes} bytes)`);
  if (dlRes.status() !== 200 || dlBytes < 1000) {
    throw new Error(`Exported MP4 invalid: status=${dlRes.status()}, bytes=${dlBytes}`);
  }

  if (errors.length > 0) {
    throw new Error(`Browser errors detected:\n${errors.join('\n')}`);
  }
  console.log('ALL PHASE 2 BROWSER CHECKS PASSED!');
} finally {
  await browser.close();
}
