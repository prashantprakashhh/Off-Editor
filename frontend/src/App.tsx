/**
 * Phase 2 v2-engine-backed App shell (strict TypeScript).
 * - Loads /api/rules once at startup.
 * - Runs pure TS engine (compile / evaluate / draw / hitTest) at 60 FPS via refs
 *   without re-rendering React on every animation frame.
 * - Uses ProjectStore with undo/redo, localStorage autosave, and JSON save/load.
 * - Exports via Web Worker + WebSocket FFmpeg stream with progress thumbnail & Cancel.
 * (Full paper-theatre visual design, verb wheel, story ribbon, and SVG puppet art arrive in Phase 3.)
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  canvasToWorld,
  compile,
  draw,
  evaluate,
  hitTest,
} from './engine';
import type {
  AspectFormat,
  AssetImageMap,
  Canvas2DLike,
  FrameState,
  Project,
  RulesBundle,
} from './engine';
import { startStreamedExport } from './export/exportClient';
import type { ExportHandle } from './export/exportClient';
import { ProjectStore } from './store/projectStore';

const store = new ProjectStore();

export default function App() {
  const [storeState, setStoreState] = useState(() => store.getState());
  const [rules, setRules] = useState<RulesBundle | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [displayTime, setDisplayTime] = useState(0);
  const [notice, setNotice] = useState('');
  const [exportState, setExportState] = useState<{
    active: boolean;
    percent: number;
    thumbnail?: string;
    url?: string;
    filename?: string;
    error?: string;
  }>({ active: false, percent: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const assetsRef = useRef<AssetImageMap>({});
  const timeRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const lastFrameRef = useRef<FrameState | null>(null);
  const exportHandleRef = useRef<ExportHandle | null>(null);
  const dragRef = useRef<{
    active: boolean;
    actorId: string | null;
    offsetX: number;
    offsetY: number;
    beforeProject: Project | null;
  }>({ active: false, actorId: null, offsetX: 0, offsetY: 0, beforeProject: null });

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3200);
  };

  useEffect(() => store.subscribe(setStoreState), []);

  // Load rules bundle once at startup
  useEffect(() => {
    fetch('/api/rules')
      .then((r) => r.json())
      .then((bundle: RulesBundle) => {
        setRules(bundle);
        for (const a of [...bundle.characters, ...bundle.props]) {
          if (a.spriteFile && !assetsRef.current[a.spriteFile]) {
            const img = new Image();
            img.src = `/assets/${a.spriteFile}`;
            assetsRef.current[a.spriteFile] = img;
          }
        }
      })
      .catch(() => showNotice('Could not reach the local story service.'));
  }, []);

  // Compile story whenever project or rules change
  const compiledStory = useMemo(() => {
    if (!rules) return null;
    return compile(storeState.project, rules);
  }, [storeState.project, rules]);

  const compiledRef = useRef(compiledStory);
  compiledRef.current = compiledStory;
  const selectedRef = useRef(storeState.selectedActorId);
  selectedRef.current = storeState.selectedActorId;

  // Draw one frame directly to canvas without triggering React re-renders
  const drawAtTime = (t: number) => {
    const canvas = canvasRef.current;
    const story = compiledRef.current;
    if (!canvas || !story) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frame = evaluate(story, t);
    frame.selectedActorId = isPlayingRef.current ? null : selectedRef.current;
    lastFrameRef.current = frame;
    draw(ctx as unknown as Canvas2DLike, frame, assetsRef.current, canvas.width, canvas.height);
  };

  // Re-draw when project/selection/rules change while paused
  useEffect(() => {
    drawAtTime(timeRef.current);
  }, [compiledStory, storeState.selectedActorId]);

  // 60 FPS playback loop — updates canvas directly via refs; throttles HUD clock to ~10 Hz
  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (!isPlaying) {
      drawAtTime(timeRef.current);
      return;
    }
    let raf = 0;
    let last = performance.now();
    let lastHud = last;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const story = compiledRef.current;
      if (story) {
        let nextT = timeRef.current + dt;
        if (nextT >= story.totalDuration) nextT = 0;
        timeRef.current = nextT;
        drawAtTime(nextT);
        if (now - lastHud > 100) {
          lastHud = now;
          setDisplayTime(nextT);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  // Keyboard shortcuts: Space (play/pause), Cmd/Ctrl+Z (undo), Cmd/Ctrl+Shift+Z (redo), Delete
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedRef.current) {
        store.removeActor(selectedRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const getWorldPoint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    const frame = lastFrameRef.current;
    if (!frame) return { x: normX * 1920, y: normY * 1080 };
    return canvasToWorld(frame, normX, normY);
  };

  const onCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const frame = lastFrameRef.current;
    if (!frame) return;
    const pt = getWorldPoint(e);
    const hitId = hitTest(frame, pt.x, pt.y);
    store.selectActor(hitId);
    if (!hitId) return;

    const actor = storeState.project.scenes[storeState.activeSceneIndex]?.actors.find((a) => a.id === hitId);
    if (!actor) return;
    dragRef.current = {
      active: true,
      actorId: hitId,
      offsetX: pt.x - actor.foot.x,
      offsetY: pt.y - actor.foot.y,
      beforeProject: JSON.parse(JSON.stringify(storeState.project)) as Project,
    };
  };

  const onCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !dragRef.current.actorId) return;
    const pt = getWorldPoint(e);
    const setting = lastFrameRef.current?.setting;
    const nx = Math.max(60, Math.min(1860, pt.x - dragRef.current.offsetX));
    const ny = setting
      ? Math.max(setting.floorMinY, Math.min(setting.floorMaxY, pt.y - dragRef.current.offsetY))
      : Math.max(700, Math.min(1020, pt.y - dragRef.current.offsetY));
    store.previewMoveActor(dragRef.current.actorId, { x: nx, y: ny });
  };

  const onCanvasMouseUp = () => {
    if (dragRef.current.active && dragRef.current.beforeProject) {
      store.commitDragSnapshot(dragRef.current.beforeProject);
    }
    dragRef.current = { active: false, actorId: null, offsetX: 0, offsetY: 0, beforeProject: null };
  };

  const handleScrub = (nextT: number) => {
    timeRef.current = nextT;
    setDisplayTime(nextT);
    drawAtTime(nextT);
  };

  const handleMakeVideo = (format: 'mp4' | 'gif') => {
    if (!rules || !compiledStory) return;
    setIsPlaying(false);
    setExportState({ active: true, percent: 0 });
    exportHandleRef.current = startStreamedExport(storeState.project, rules, format, (ev) => {
      if (ev.type === 'progress') {
        setExportState((s) => ({
          ...s,
          percent: ev.percent ?? s.percent,
          thumbnail: ev.thumbnailDataUrl ?? s.thumbnail,
        }));
      } else if (ev.type === 'done') {
        setExportState({
          active: false,
          percent: 100,
          url: ev.url,
          filename: ev.filename,
        });
        showNotice(`Video ready: ${ev.filename}`);
      } else if (ev.type === 'cancelled') {
        setExportState({ active: false, percent: 0 });
        showNotice('Export cancelled.');
      } else if (ev.type === 'error') {
        setExportState({ active: false, percent: 0, error: ev.message });
      }
    });
  };

  const scene = storeState.project.scenes[storeState.activeSceneIndex];
  const duration = compiledStory?.totalDuration ?? 5;
  const aspectSize =
    storeState.project.format === '9:16'
      ? { w: 540, h: 960 }
      : storeState.project.format === '1:1'
        ? { w: 720, h: 720 }
        : { w: 1280, h: 720 };

  return (
    <div className="studio-v2">
      <header className="topbar-v2">
        <div className="brand-v2">
          <input
            aria-label="Story title"
            className="title-input"
            value={storeState.project.title}
            onChange={(e) => store.setTitle(e.target.value)}
          />
          <span className="saved-pill">{storeState.savedAt ? 'Saved' : 'Ready'}</span>
        </div>

        <div className="topbar-actions">
          <button className="btn-v2" onClick={() => store.undo()} disabled={!store.canUndo()} title="Undo">
            Undo
          </button>
          <button className="btn-v2" onClick={() => store.redo()} disabled={!store.canRedo()} title="Redo">
            Redo
          </button>
          <select
            aria-label="Stage shape"
            className="select-v2"
            value={storeState.project.format}
            onChange={(e) => store.setFormat(e.target.value as AspectFormat)}
          >
            <option value="16:9">Wide (16:9)</option>
            <option value="9:16">Tall (9:16)</option>
            <option value="1:1">Square (1:1)</option>
          </select>
          <button className="btn-v2" onClick={() => store.resetStarter()}>
            Reset story
          </button>
          <button
            className="btn-v2 btn-coral"
            onClick={() => handleMakeVideo('mp4')}
            disabled={exportState.active || !rules}
          >
            {exportState.active ? `Making video ${exportState.percent}%` : 'Make my video'}
          </button>
        </div>
      </header>

      <main className="stage-shell">
        <div className="stage-frame">
          <canvas
            ref={canvasRef}
            width={aspectSize.w}
            height={aspectSize.h}
            data-testid="stage-canvas"
            onMouseDown={onCanvasMouseDown}
            onMouseMove={onCanvasMouseMove}
            onMouseUp={onCanvasMouseUp}
            onMouseLeave={onCanvasMouseUp}
          />
          {notice && <div className="paper-toast">{notice}</div>}
          {exportState.active && (
            <div className="export-overlay">
              {exportState.thumbnail && <img src={exportState.thumbnail} alt="Preview" className="export-thumb" />}
              <div style={{ fontWeight: 700 }}>Making your video... {exportState.percent}%</div>
              <button className="btn-v2" onClick={() => exportHandleRef.current?.cancel()}>
                Cancel
              </button>
            </div>
          )}
          {exportState.url && !exportState.active && (
            <div className="export-overlay">
              <div style={{ fontWeight: 700 }}>Your video is ready!</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <a className="btn-v2 btn-coral" href={exportState.url} download={exportState.filename}>
                  Save video
                </a>
                <button className="btn-v2" onClick={() => setExportState({ active: false, percent: 0 })}>
                  Close
                </button>
              </div>
            </div>
          )}
          {exportState.error && (
            <div className="export-overlay">
              <div>{exportState.error}</div>
              <button className="btn-v2" onClick={() => setExportState({ active: false, percent: 0 })}>
                Dismiss
              </button>
            </div>
          )}
        </div>
      </main>

      <footer className="ribbon-v2">
        <button className="btn-v2 btn-blue" onClick={() => setIsPlaying((p) => !p)}>
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <span className="clock-v2">
          {displayTime.toFixed(1)}s / {duration.toFixed(1)}s
        </span>
        <input
          aria-label="Story progress"
          className="scrubber-v2"
          type="range"
          min={0}
          max={duration}
          step={0.05}
          value={displayTime}
          onChange={(e) => handleScrub(Number(e.target.value))}
        />
        <div className="actor-pills">
          {scene?.actors.map((a) => (
            <button
              key={a.id}
              className={`pill-v2 ${storeState.selectedActorId === a.id ? 'active' : ''}`}
              onClick={() => store.selectActor(a.id)}
            >
              {a.name}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}
