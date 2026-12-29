/**
 * Main-thread controller for the streamed video export worker.
 */
import type { Project, RulesBundle } from '../engine';
import type { ExportWorkerEvent } from './exportWorker';

export interface ExportHandle {
  cancel: () => void;
}

export function startStreamedExport(
  project: Project,
  rules: RulesBundle,
  format: 'mp4' | 'gif',
  onEvent: (ev: ExportWorkerEvent) => void
): ExportHandle {
  const worker = new Worker(new URL('./exportWorker.ts', import.meta.url), { type: 'module' });
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${proto}//${window.location.host}/api/export/stream`;

  worker.onmessage = (ev: MessageEvent<ExportWorkerEvent>) => {
    onEvent(ev.data);
    if (ev.data.type === 'done' || ev.data.type === 'error' || ev.data.type === 'cancelled') {
      worker.terminate();
    }
  };
  worker.onerror = (err) => {
    onEvent({ type: 'error', message: err.message || 'Export worker failed.' });
    worker.terminate();
  };

  worker.postMessage({
    type: 'start',
    project,
    rules,
    format,
    fps: rules.world.defaultFps,
    wsUrl,
    assetOrigin: window.location.origin,
  });

  return {
    cancel: () => {
      worker.postMessage({ type: 'cancel' });
    },
  };
}
