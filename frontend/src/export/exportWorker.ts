/**
 * Web Worker for streamed video export.
 * Uses the EXACT SAME compile(), evaluate(), and draw() functions from ../engine
 * on an OffscreenCanvas and streams RGBA frames to Python over WebSocket with
 * per-frame backpressure ACK so RAM stays flat even for 60s–180s videos.
 */
import { compile, draw, evaluate } from '../engine';
import type { AssetImageMap, Canvas2DLike, Project, RulesBundle } from '../engine';

export interface ExportWorkerRequest {
  type: 'start' | 'cancel';
  project?: Project;
  rules?: RulesBundle;
  format?: 'mp4' | 'gif';
  fps?: number;
  wsUrl?: string;
  assetOrigin?: string;
}

export interface ExportWorkerEvent {
  type: 'progress' | 'done' | 'error' | 'cancelled';
  frame?: number;
  totalFrames?: number;
  percent?: number;
  thumbnailDataUrl?: string;
  filename?: string;
  url?: string;
  format?: string;
  message?: string;
}

let cancelled = false;
let activeSocket: WebSocket | null = null;

function outputDimensions(aspect: Project['format']): { width: number; height: number } {
  if (aspect === '9:16') return { width: 1080, height: 1920 };
  if (aspect === '1:1') return { width: 1080, height: 1080 };
  return { width: 1920, height: 1080 };
}

async function loadSpriteBitmaps(rules: RulesBundle, origin: string): Promise<AssetImageMap> {
  const map: AssetImageMap = {};
  const files = new Set<string>();
  for (const a of [...rules.characters, ...rules.props]) {
    if (a.spriteFile) files.add(a.spriteFile);
  }
  await Promise.all(
    Array.from(files).map(async (file) => {
      try {
        const res = await fetch(`${origin}/assets/${file}`);
        if (!res.ok) return;
        const blob = await res.blob();
        const bmp = await createImageBitmap(blob);
        map[file] = bmp;
      } catch {
        // Fallback to procedural paper drawing if bitmap unavailable
      }
    })
  );
  return map;
}

async function runExport(req: ExportWorkerRequest): Promise<void> {
  cancelled = false;
  const project = req.project!;
  const rules = req.rules!;
  const format = req.format ?? 'mp4';
  const fps = req.fps ?? rules.world.defaultFps ?? 24;
  const wsUrl = req.wsUrl!;
  const assetOrigin = req.assetOrigin ?? '';

  const story = compile(project, rules);
  const { width, height } = outputDimensions(project.format);
  const totalFrames = Math.max(1, Math.round(story.totalDuration * fps));

  const assets = await loadSpriteBitmaps(rules, assetOrigin);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    postMessage({ type: 'error', message: 'Could not start drawing surface for export.' } satisfies ExportWorkerEvent);
    return;
  }

  // Thumbnail canvas (tiny moving preview)
  const thumbW = 160;
  const thumbH = Math.max(90, Math.round((height / width) * thumbW));
  const thumbCanvas = new OffscreenCanvas(thumbW, thumbH);
  const thumbCtx = thumbCanvas.getContext('2d');

  const ws = new WebSocket(wsUrl);
  activeSocket = ws;
  ws.binaryType = 'arraybuffer';

  const waitForMessage = (): Promise<Record<string, unknown>> =>
    new Promise((resolve, reject) => {
      const onMsg = (ev: MessageEvent) => {
        cleanup();
        try {
          resolve(JSON.parse(String(ev.data)) as Record<string, unknown>);
        } catch (err) {
          reject(err);
        }
      };
      const onErr = () => {
        cleanup();
        reject(new Error('Lost connection while saving video.'));
      };
      const onClose = () => {
        cleanup();
        reject(new Error('Video saver closed unexpectedly.'));
      };
      const cleanup = () => {
        ws.removeEventListener('message', onMsg);
        ws.removeEventListener('error', onErr);
        ws.removeEventListener('close', onClose);
      };
      ws.addEventListener('message', onMsg);
      ws.addEventListener('error', onErr);
      ws.addEventListener('close', onClose);
    });

  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error('Could not connect to local video saver.'));
  });

  ws.send(
    JSON.stringify({
      type: 'start',
      width,
      height,
      fps,
      duration: story.totalDuration,
      format,
      audioTracks: story.audioTracks,
    })
  );

  const ready = await waitForMessage();
  if (ready.type === 'error') {
    throw new Error(String(ready.message || 'Could not start video export.'));
  }

  for (let i = 0; i < totalFrames; i++) {
    if (cancelled) {
      ws.send(JSON.stringify({ type: 'cancel' }));
      ws.close();
      postMessage({ type: 'cancelled' } satisfies ExportWorkerEvent);
      return;
    }

    const t = i / fps;
    const frameState = evaluate(story, t);
    draw(ctx as unknown as Canvas2DLike, frameState, assets, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);

    // Stream raw RGBA bytes and wait for backpressure ACK
    ws.send(imgData.data.buffer);
    const ack = await waitForMessage();
    if (ack.type === 'error') {
      throw new Error(String(ack.message || 'Export stopped unexpectedly.'));
    }

    // Send progress + moving thumbnail every 6 frames (or on first/last)
    if (i === 0 || i === totalFrames - 1 || i % 6 === 0) {
      let thumbnailDataUrl: string | undefined;
      if (thumbCtx) {
        thumbCtx.clearRect(0, 0, thumbW, thumbH);
        thumbCtx.drawImage(canvas, 0, 0, thumbW, thumbH);
        const blob = await thumbCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 });
        const reader = new FileReaderSync();
        thumbnailDataUrl = reader.readAsDataURL(blob);
      }
      postMessage({
        type: 'progress',
        frame: i + 1,
        totalFrames,
        percent: Math.round(((i + 1) / totalFrames) * 100),
        thumbnailDataUrl,
      } satisfies ExportWorkerEvent);
    }
  }

  ws.send(JSON.stringify({ type: 'finish' }));
  const done = await waitForMessage();
  ws.close();
  activeSocket = null;

  if (done.type === 'done') {
    postMessage({
      type: 'done',
      filename: String(done.filename),
      url: String(done.url),
      format: String(done.format),
      frame: totalFrames,
      totalFrames,
      percent: 100,
    } satisfies ExportWorkerEvent);
  } else {
    throw new Error(String(done.message || 'Could not finish video.'));
  }
}

self.onmessage = (ev: MessageEvent<ExportWorkerRequest>) => {
  const req = ev.data;
  if (req.type === 'cancel') {
    cancelled = true;
    if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
      activeSocket.send(JSON.stringify({ type: 'cancel' }));
    }
    return;
  }
  if (req.type === 'start') {
    runExport(req).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Something went wrong while making your video.';
      postMessage({ type: 'error', message: msg } satisfies ExportWorkerEvent);
    });
  }
};
