/**
 * Phase 0 browser test:
 * 1. Verifies v1 runs in real Chrome and captures docs/screenshots/phase0-v1-baseline.png
 * 2. Reproduces frontend v1 bugs #2, #3, #7, and #8 (expected to FAIL on v1).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.APP_URL || 'http://127.0.0.1:5173';
const SCREENSHOT_DIR = path.resolve(process.cwd(), '../docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const results = [];
function record(name, passed, detail) {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'} | ${name} — ${detail}`);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(500);

  // Capture Phase 0 v1 baseline screenshot
  const shotPath = path.join(SCREENSHOT_DIR, 'phase0-v1-baseline.png');
  await page.screenshot({ path: shotPath, fullPage: false });
  console.log(`Saved screenshot: ${shotPath}`);

  // Bug #2: Dragged desk slides back during playback (endX/endY not updated on drag)
  {
    const canvas = page.locator('canvas');
    const box = await canvas.boundingBox();
    // Starter desk is at (600, 405), size 128x96 on 960x540 canvas
    const sx = box.x + (640 / 960) * box.width;
    const sy = box.y + (440 / 540) * box.height;
    const tx = box.x + (320 / 960) * box.width;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(tx, sy, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(150);

    // Read inspector inputs for Start X and End X
    const startX = await page.locator('.inspector input[type="number"]').nth(0).inputValue();
    const endX = await page.locator('.inspector input[type="number"]').nth(2).inputValue();
    const staysPut = Math.abs(Number(startX) - Number(endX)) < 5;
    record('Bug #2 (Dragged desk stays put)', staysPut, `Start X=${startX}, End X=${endX}`);
  }

  // Reset demo for Bug #7
  await page.getByRole('button', { name: 'Reset Demo' }).click();
  await page.waitForTimeout(150);

  // Bug #7: Can't click a character where they appear mid-scene
  {
    // Select Street Lamp first so Hero is not selected
    await page.locator('.track-row', { hasText: 'Street Lamp' }).click();
    // Scrub timeline to 2.5s (50% of 5s: Hero moves from x=140 to x=555 -> mid x ≈ 347.5, y=405)
    const scrubber = page.locator('input.scrubber');
    await scrubber.fill('2.5');
    await scrubber.dispatchEvent('input');
    await page.waitForTimeout(150);

    const box = await page.locator('canvas').boundingBox();
    // Click Hero's mid-scene visual center: x ≈ 347.5 + 32 = 380, y ≈ 405 + 48 = 453
    const clickX = box.x + (380 / 960) * box.width;
    const clickY = box.y + (453 / 540) * box.height;
    await page.mouse.click(clickX, clickY);
    await page.waitForTimeout(150);

    const selectedName = await page.locator('.inspector .card').first().innerText();
    const selectedHero = selectedName.includes('Noir Agent (Hero)');
    record('Bug #7 (Click character mid-scene)', selectedHero, `Selected Entity card shows Hero=${selectedHero}`);
  }

  // Bug #3: Hero talks for only 0.4s of 5s speech (walk overrides talk in v1)
  {
    // In v1 App.jsx, walk takes priority over talk for progress < 0.92 (4.6s of 5s), no separate mouth channel.
    // Check whether v1 has separate body/mouth channels (it doesn't: only single "State Override" select).
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.jsx'), 'utf8');
    const walkOverridesTalk = appSrc.includes('if (dist > 4 && progress < 0.92 && isPlaying)') &&
                              appSrc.includes('else if (ent.lipSync && isSpeakingAt(currentTime) && isPlaying)');
    record('Bug #3 (Walk and talk simultaneously)', !walkOverridesTalk, walkOverridesTalk ? 'v1 AutoWalk if/else blocks talk during 92% of walk' : 'Simultaneous walk+talk supported');
  }

  // Bug #8: Refreshing loses all work (no autosave)
  {
    const beforeCount = await page.locator('.track-row').count();
    // Delete selected entity
    await page.locator('.track-row', { hasText: 'Street Lamp' }).click();
    await page.getByRole('button', { name: 'Del' }).click();
    const afterDelete = await page.locator('.track-row').count();
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const afterReload = await page.locator('.track-row').count();
    const persisted = afterDelete === beforeCount - 1 && afterReload === afterDelete;
    record('Bug #8 (Refresh preserves work / autosave)', persisted, `before=${beforeCount}, afterDelete=${afterDelete}, afterReload=${afterReload}`);
  }
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.passed).length;
console.log(`\nSummary: ${results.length - failed}/${results.length} passed (${failed} reproduced bugs failing as expected on v1).`);
process.exit(failed > 0 ? 1 : 0);
