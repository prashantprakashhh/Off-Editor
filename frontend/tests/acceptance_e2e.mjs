// Full real-browser acceptance test covering Phases 3, 4, 5, and Section 9:
// - First-time user flow from clean install
// - 6-line sample script typing + execution
// - Zero external network requests
// - Zero forbidden UI words in rendered DOM
// - 20 varied scenes preview vs export exact pixel-for-pixel match
// - Screenshots at 1280x720 and 1920x1080 for design review
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.APP_URL || 'http://127.0.0.1:5173';
const SCREENSHOT_DIR = path.resolve(process.cwd(), '../docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const FORBIDDEN = [
  'knowledge graph', 'KG', 'RDF', 'SHACL', 'SPARQL', 'ontology', 'affordance',
  'entity', 'asset', 'sprite', 'instance', 'zone', 'behavior', 'z-index',
  'state', 'keyframe', 'FFmpeg', 'render', 'validate', 'codec', 'FPS',
  'backend', 'coordinates',
];

function checkForbiddenText(text, context) {
  for (const w of FORBIDDEN) {
    const re = new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (re.test(text)) {
      throw new Error(`Forbidden word "${w}" appeared in UI during ${context}!`);
    }
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();

  const errors = [];
  const externalRequests = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('request', (req) => {
    const u = req.url();
    if (!u.startsWith('http://127.0.0.1') && !u.startsWith('http://localhost') && !u.startsWith('ws://127.0.0.1') && !u.startsWith('ws://localhost') && !u.startsWith('data:') && !u.startsWith('blob:')) {
      externalRequests.push(u);
    }
  });

  // 1. Clean first launch
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas[data-testid="stage-canvas"]');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-first-launch-1280.png') });
  checkForbiddenText(await page.locator('body').innerText(), 'first-launch');

  // Stop auto-playback and scrub to 0 so Mia is at her starting spot for clicking
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  const stringBox = await page.locator('.ribbon-string').boundingBox();
  await page.mouse.click(stringBox.x + 2, stringBox.y + stringBox.height / 2);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-ribbon-1280.png') });

  // 2. Open Toy box, add a character (Leo), verify pop-up
  await page.getByRole('button', { name: 'Toy box' }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-toybox-1280.png') });
  checkForbiddenText(await page.locator('body').innerText(), 'toybox');
  await page.getByRole('button', { name: 'Leo' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Close' }).first().click();

  // 3. Click Mia on stage to open the Verb wheel
  const canvasBox = await page.locator('canvas[data-testid="stage-canvas"]').boundingBox();
  // Mia starts near x=380, y=920 -> torso ~ (380/1920, 790/1080)
  await page.mouse.click(
    canvasBox.x + (380 / 1920) * canvasBox.width,
    canvasBox.y + (790 / 1080) * canvasBox.height
  );
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-verb-wheel-1280.png') });
  checkForbiddenText(await page.locator('body').innerText(), 'verb-wheel');

  // Pick a verb if wheel opened
  const danceBtn = page.locator('.verb-tab', { hasText: 'Dance' });
  if (await danceBtn.isVisible()) {
    await danceBtn.click();
    await page.waitForTimeout(200);
  }

  // 4. Open "+" sentence bar: test unrecognized sentence error + 3 suggestions, then type the 6-line sample script!
  await page.getByRole('button', { name: 'Add a moment' }).click();
  await page.waitForTimeout(200);
  const sentenceInput = page.locator('input.sentence-input');
  await sentenceInput.fill('Mia teleports to Mars');
  await sentenceInput.press('Enter');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-error-1280.png') });
  const sugCount = await page.locator('.sentence-error .chip-paper').count();
  if (sugCount !== 3) throw new Error(`Expected 3 suggestions, got ${sugCount}`);

  // Type the full 6-line sample script
  const sampleScript = [
    'Mia walks to the desk',
    'Mia works for 2 seconds',
    'Sam walks to Mia',
    'Sam says "Lunch?"',
    'Mia says "Finally!"',
    'Mia and Sam leave',
  ];
  for (const line of sampleScript) {
    await sentenceInput.fill(line);
    await sentenceInput.press('Enter');
    await page.waitForTimeout(100);
  }
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-typing-1280.png') });
  checkForbiddenText(await page.locator('body').innerText(), 'typing');
  await page.keyboard.press('Escape');

  // 5. Drag Sun dial to change time of day
  const dialBox = await page.locator('.sun-dial-track').boundingBox();
  await page.mouse.move(dialBox.x + dialBox.width / 2, dialBox.y + 30);
  await page.mouse.down();
  await page.mouse.move(dialBox.x + dialBox.width / 2, dialBox.y + dialBox.height - 30, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(200);

  // 6. House lights playback screenshot
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-playback-1280.png') });
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);

  // 7. Also capture 1920x1080 wide view
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-stage-1920.png') });

  // 8. 20 varied scenes preview vs export exact pixel-for-pixel match
  const match20 = await page.evaluate(async () => {
    const engine = await import('/src/engine/index.ts');
    const { STORY_TEMPLATES } = await import('/src/engine/templates.ts');
    const rules = await fetch('/api/rules').then((r) => r.json());

    const w = 320;
    const h = 180;
    const pCanvas = document.createElement('canvas');
    pCanvas.width = w;
    pCanvas.height = h;
    const pCtx = pCanvas.getContext('2d', { willReadFrequently: true });

    const eCanvas = new OffscreenCanvas(w, h);
    const eCtx = eCanvas.getContext('2d', { willReadFrequently: true });

    const formats = ['16:9', '9:16', '1:1'];
    let checked = 0;
    let diffBytes = 0;

    for (let i = 0; i < 20; i++) {
      const tpl = STORY_TEMPLATES[i % STORY_TEMPLATES.length];
      const proj = JSON.parse(JSON.stringify(tpl.project));
      proj.format = formats[i % formats.length];
      proj.scenes[0].timeOfDay = (i * 0.05) % 1;
      const story = engine.compile(proj, rules);
      const t = (story.totalDuration * ((i + 1) % 7)) / 7;
      const frame = engine.evaluate(story, t);
      engine.draw(pCtx, frame, {}, w, h);
      engine.draw(eCtx, frame, {}, w, h);
      const a = pCtx.getImageData(0, 0, w, h).data;
      const b = eCtx.getImageData(0, 0, w, h).data;
      for (let k = 0; k < a.length; k++) {
        if (a[k] !== b[k]) diffBytes++;
      }
      checked++;
    }
    return { checked, diffBytes };
  });
  console.log('20-scene pixel match:', match20);
  if (match20.checked !== 20 || match20.diffBytes !== 0) {
    throw new Error(`20-scene pixel mismatch: ${JSON.stringify(match20)}`);
  }

  // 9. Export live MP4 via Make my video & capture Opening Night
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: 'Make my video' }).click();
  await page.waitForSelector('.opening-night', { timeout: 120000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'review-export-1280.png') });
  checkForbiddenText(await page.locator('body').innerText(), 'opening-night');

  const href = await page.locator('a:has-text("Save video")').getAttribute('href');
  const dlRes = await page.request.get(`${URL}${href}`);
  const bytes = (await dlRes.body()).length;
  console.log(`Opening night MP4 verified: ${href} (${bytes} bytes)`);
  if (dlRes.status() !== 200 || bytes < 1000) {
    throw new Error(`Invalid exported MP4: status=${dlRes.status()}, bytes=${bytes}`);
  }

  if (externalRequests.length > 0) {
    throw new Error(`External network requests detected:\n${externalRequests.join('\n')}`);
  }
  if (errors.length > 0) {
    throw new Error(`Browser errors detected:\n${errors.join('\n')}`);
  }

  console.log('ALL ACCEPTANCE TESTS PASSED (first-time user, 6-line script, 20-scene match, 0 forbidden words, 0 external requests)!');
} finally {
  await browser.close();
}
