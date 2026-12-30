// SpriteGraph Studio v2 — Pop-up Paper Theatre
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  canvasToWorld,
  compile,
  draw,
  evaluate,
  findMagneticSnap,
  getVerbWheelOptions,
  hitTest,
} from './engine';
import type {
  ActorAssetRule,
  AspectFormat,
  AssetImageMap,
  Beat,
  Canvas2DLike,
  FrameState,
  MagneticSnap,
  Project,
  RulesBundle,
  SceneTransition,
  VerbWheelOption,
} from './engine';
import { STORY_TEMPLATES } from './engine/templates';
import {
  MUSIC_TRACKS,
  playPaperPop,
  playPaperRustle,
  renderMusicToWavBlob,
} from './audio/soundSynth';
import { startStreamedExport } from './export/exportClient';
import type { ExportHandle } from './export/exportClient';
import { STRINGS } from './i18n/strings';
import { ProjectStore } from './store/projectStore';
import {
  FilmIcon,
  MusicIcon,
  PlusIcon,
  RedoIcon,
  UndoIcon,
  VolumeIcon,
  VolumeOffIcon,
} from './components/Icons';
import { OpeningNightOverlay } from './components/OpeningNightOverlay';
import { OwnPictureModal } from './components/OwnPictureModal';
import { SentenceBar } from './components/SentenceBar';
import { StoryRibbon } from './components/StoryRibbon';
import { SunDial } from './components/SunDial';
import { ToyBoxDrawer } from './components/ToyBoxDrawer';
import { VerbWheel } from './components/VerbWheel';
import { VoiceRecorderModal } from './components/VoiceRecorderModal';

const store = new ProjectStore();
const HINTS_KEY = 'spritegraph_v2_hints_seen';

function loadSeenHints(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(HINTS_KEY) || '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
}

export default function App() {
  const [storeState, setStoreState] = useState(() => store.getState());
  const [rules, setRules] = useState<RulesBundle | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [displayTime, setDisplayTime] = useState(0);
  const [toyBoxOpen, setToyBoxOpen] = useState(false);
  const [typePromptOpen, setTypePromptOpen] = useState(false);
  const [ownPicOpen, setOwnPicOpen] = useState(false);
  const [voiceBeatId, setVoiceBeatId] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<'mp4' | 'gif'>('mp4');
  const [paperSounds, setPaperSounds] = useState(false); // off by default
  const [notice, setNotice] = useState<{ text: string; fix?: () => void; fixLabel?: string } | null>(null);
  const [firstLaunchBanner, setFirstLaunchBanner] = useState(false);
  const [seenHints, setSeenHints] = useState<Record<string, boolean>>(() => loadSeenHints());
  const [verbWheelPos, setVerbWheelPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverOption, setHoverOption] = useState<VerbWheelOption | null>(null);
  const [magneticSnap, setMagneticSnap] = useState<MagneticSnap | null>(null);
  const [pageTurning, setPageTurning] = useState(false);
  const [exportState, setExportState] = useState<{
    active: boolean;
    percent: number;
    thumbnail?: string;
    url?: string;
    filename?: string;
    format?: 'mp4' | 'gif';
    error?: string;
  }>({ active: false, percent: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const assetsRef = useRef<AssetImageMap>({});
  const timeRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const lastFrameRef = useRef<FrameState | null>(null);
  const exportHandleRef = useRef<ExportHandle | null>(null);
  const unfoldStartRef = useRef<Record<string, number>>({});
  const firstLaunchAutoStarted = useRef(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const playedBeatsRef = useRef<Set<string>>(new Set());

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    actorId: string | null;
    offsetX: number;
    offsetY: number;
    beforeProject: Project | null;
  }>({ active: false, moved: false, actorId: null, offsetX: 0, offsetY: 0, beforeProject: null });

  const showNotice = useCallback((text: string, fix?: () => void, fixLabel?: string) => {
    setNotice({ text, fix, fixLabel });
    if (!fix) {
      window.setTimeout(() => {
        setNotice((cur) => (cur?.text === text ? null : cur));
      }, 3600);
    }
  }, []);

  const markHintSeen = useCallback((key: string) => {
    setSeenHints((prev) => {
      if (prev[key]) return prev;
      const next = { ...prev, [key]: true };
      try {
        localStorage.setItem(HINTS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => store.subscribe(setStoreState), []);

  const fetchRules = useCallback(async () => {
    try {
      const r = await fetch('/api/rules');
      const bundle: RulesBundle = await r.json();
      setRules(bundle);
      for (const a of [...bundle.characters, ...bundle.props]) {
        if (a.spriteFile && !assetsRef.current[a.spriteFile]) {
          const img = new Image();
          img.src = `/assets/${a.spriteFile}`;
          assetsRef.current[a.spriteFile] = img;
        }
      }
    } catch {
      showNotice('Could not reach the local story service.');
    }
  }, [showNotice]);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  const compiledStory = useMemo(() => {
    if (!rules) return null;
    return compile(storeState.project, rules);
  }, [storeState.project, rules]);

  // First launch opens Mia's big idea and plays automatically once
  useEffect(() => {
    if (rules && compiledStory && storeState.isFirstLaunch && !firstLaunchAutoStarted.current) {
      firstLaunchAutoStarted.current = true;
      setIsPlaying(true);
    }
  }, [rules, compiledStory, storeState.isFirstLaunch]);

  const compiledRef = useRef(compiledStory);
  compiledRef.current = compiledStory;
  const selectedRef = useRef(storeState.selectedActorId);
  selectedRef.current = storeState.selectedActorId;
  const hoverOptRef = useRef(hoverOption);
  hoverOptRef.current = hoverOption;
  const magneticRef = useRef(magneticSnap);
  magneticRef.current = magneticSnap;

  const drawAtTime = useCallback((t: number) => {
    const canvas = canvasRef.current;
    const story = compiledRef.current;
    if (!canvas || !story) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frame = evaluate(story, t);
    frame.selectedActorId = isPlayingRef.current ? null : selectedRef.current;

    // Live verb-wheel hover preview on stage
    const hovered = hoverOptRef.current;
    if (!isPlayingRef.current && hovered && selectedRef.current) {
      const target = frame.actors.find((a) => a.id === selectedRef.current);
      if (target) {
        target.bodyPose = hovered.pose;
        target.bodyPhase = (performance.now() / 1000) % 2;
        if (hovered.action === 'say') {
          target.mouthViseme = 'C';
          target.speechText = '...';
        }
      }
    }

    // Translucent magnetic drop ghost
    const snap = magneticRef.current;
    if (!isPlayingRef.current && snap && dragRef.current.actorId) {
      const baseActor = frame.actors.find((a) => a.id === dragRef.current.actorId);
      if (baseActor) {
        frame.ghostActor = {
          ...baseActor,
          foot: snap.standFoot,
          facing: snap.facing,
          bodyPose: snap.pose,
          bounds: {
            x: snap.standFoot.x - baseActor.width / 2,
            y: snap.standFoot.y - baseActor.height,
            width: baseActor.width,
            height: baseActor.height,
          },
        };
      }
    }

    // Pop-up book unfold spring for newly dropped items
    const now = performance.now();
    const unfoldMap: Record<string, number> = {};
    for (const [aid, startMs] of Object.entries(unfoldStartRef.current)) {
      const u = Math.min(1, (now - startMs) / 260);
      if (u >= 1) {
        delete unfoldStartRef.current[aid];
      } else {
        // Elastic pop-up overshoot
        unfoldMap[aid] = u < 0.7 ? (u / 0.7) * 1.08 : 1.08 - ((u - 0.7) / 0.3) * 0.08;
      }
    }
    if (Object.keys(unfoldMap).length > 0) {
      frame.unfoldProgress = unfoldMap;
    }

    lastFrameRef.current = frame;
    draw(ctx as unknown as Canvas2DLike, frame, assetsRef.current, canvas.width, canvas.height);
  }, []);

  useEffect(() => {
    drawAtTime(timeRef.current);
  }, [compiledStory, storeState.selectedActorId, hoverOption, magneticSnap, drawAtTime]);

  // Animate hover pose or pop-up unfold smoothly while paused
  useEffect(() => {
    if (isPlaying) return;
    if (!hoverOption && Object.keys(unfoldStartRef.current).length === 0) return;
    let raf = 0;
    const step = () => {
      drawAtTime(timeRef.current);
      if (hoverOptRef.current || Object.keys(unfoldStartRef.current).length > 0) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, hoverOption, storeState.project, drawAtTime]);

  // 60 FPS playback loop (never re-renders React on every frame)
  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (!isPlaying) {
      activeAudioRef.current?.pause();
      playedBeatsRef.current.clear();
      drawAtTime(timeRef.current);
      return;
    }

    setVerbWheelPos(null);
    setToyBoxOpen(false);
    setTypePromptOpen(false);

    let raf = 0;
    let last = performance.now();
    let lastHud = last;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const story = compiledRef.current;
      if (story) {
        let nextT = timeRef.current + dt;

        // Play attached voice recordings in sync
        for (const tr of story.audioTracks) {
          const key = `${tr.filename}_${tr.startTime}`;
          if (nextT >= tr.startTime && !playedBeatsRef.current.has(key)) {
            playedBeatsRef.current.add(key);
            const el = new Audio(`/audio/${tr.filename}`);
            el.volume = tr.volume;
            activeAudioRef.current = el;
            el.play().catch(() => {});
          }
        }

        if (nextT >= story.totalDuration) {
          if (firstLaunchAutoStarted.current && store.getState().isFirstLaunch) {
            timeRef.current = 0;
            setDisplayTime(0);
            setIsPlaying(false);
            setFirstLaunchBanner(true);
            return;
          }
          nextT = 0;
          playedBeatsRef.current.clear();
        }
        timeRef.current = nextT;
        drawAtTime(nextT);
        if (now - lastHud > 90) {
          lastHud = now;
          setDisplayTime(nextT);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, drawAtTime]);

  // Keyboard shortcuts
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
      } else if (e.key === 'Escape') {
        setVerbWheelPos(null);
        setTypePromptOpen(false);
        setToyBoxOpen(false);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedRef.current) {
        store.removeActor(selectedRef.current);
        setVerbWheelPos(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const scene = storeState.project.scenes[storeState.activeSceneIndex];

  const getWorldPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const normX = (clientX - rect.left) / rect.width;
    const normY = (clientY - rect.top) / rect.height;
    const frame = lastFrameRef.current;
    if (!frame) return { x: normX * 1920, y: normY * 1080 };
    return canvasToWorld(frame, normX, normY);
  };

  const openWheelForActor = (actorId: string) => {
    const frame = lastFrameRef.current;
    if (!frame) return;
    const evalActor = frame.actors.find((a) => a.id === actorId);
    if (!evalActor || (evalActor.kind !== 'character' && evalActor.kind !== 'animal')) {
      setVerbWheelPos(null);
      return;
    }
    const px = ((evalActor.foot.x - frame.camera.x) / frame.camera.width) * 100;
    const py = ((evalActor.foot.y - evalActor.height * 0.55 - frame.camera.y) / frame.camera.height) * 100;
    setVerbWheelPos({
      x: Math.max(18, Math.min(82, px)),
      y: Math.max(22, Math.min(72, py)),
    });
    setFirstLaunchBanner(false);
    markHintSeen('tap');
  };

  const onCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    const frame = lastFrameRef.current;
    if (!frame) return;
    const pt = getWorldPoint(e.clientX, e.clientY);
    const hitId = hitTest(frame, pt.x, pt.y);
    store.selectActor(hitId);
    if (!hitId) {
      setVerbWheelPos(null);
      return;
    }
    const actor = scene?.actors.find((a) => a.id === hitId);
    if (!actor) return;
    dragRef.current = {
      active: true,
      moved: false,
      actorId: hitId,
      offsetX: pt.x - actor.foot.x,
      offsetY: pt.y - actor.foot.y,
      beforeProject: JSON.parse(JSON.stringify(storeState.project)) as Project,
    };
  };

  const onCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !dragRef.current.actorId || !rules || !scene) return;
    const pt = getWorldPoint(e.clientX, e.clientY);
    const setting = lastFrameRef.current?.setting;
    const actor = scene.actors.find((a) => a.id === dragRef.current.actorId);
    if (!actor) return;

    const isFlying = rules.props.find((p) => p.id === actor.assetId)?.kind === 'flying';
    const nx = Math.max(60, Math.min(1860, pt.x - dragRef.current.offsetX));
    const ny = setting
      ? isFlying
        ? Math.max(setting.skyMinY, Math.min(setting.skyMaxY, pt.y - dragRef.current.offsetY))
        : Math.max(setting.floorMinY, Math.min(setting.floorMaxY, pt.y - dragRef.current.offsetY))
      : pt.y - dragRef.current.offsetY;

    dragRef.current.moved = true;
    setVerbWheelPos(null);
    store.previewMoveActor(actor.id, { x: nx, y: ny });

    // Check magnetic snap to nearby props
    const snap = findMagneticSnap(actor, { x: nx, y: ny }, scene, rules);
    setMagneticSnap(snap);
  };

  const onCanvasMouseUp = () => {
    if (!dragRef.current.active) return;
    const { actorId, moved, beforeProject } = dragRef.current;
    const snap = magneticSnap;
    dragRef.current = { active: false, moved: false, actorId: null, offsetX: 0, offsetY: 0, beforeProject: null };
    setMagneticSnap(null);

    if (!actorId) return;
    if (!moved) {
      openWheelForActor(actorId);
      return;
    }

    if (beforeProject) {
      store.commitDragSnapshot(beforeProject);
    }

    if (snap) {
      store.previewMoveActor(actorId, snap.standFoot);
      store.addBeat({
        id: `beat_${Date.now().toString(36)}`,
        actor: actorId,
        do: snap.action,
        target: snap.targetId,
      });
      playPaperPop(paperSounds);
      showNotice(`${scene.actors.find((a) => a.id === actorId)?.name ?? 'Character'} — ${snap.label}!`);
    }
  };

  const handleDropFromToyBox = (asset: ActorAssetRule, dropX?: number, dropY?: number) => {
    if (!rules || !scene) return;
    const setting = rules.settings.find((s) => s.id === scene.setting) ?? rules.settings[0];
    const isFlying = asset.kind === 'flying';
    const fx = dropX ?? Math.round(480 + Math.random() * 900);
    const fy = dropY
      ? isFlying
        ? Math.max(setting.skyMinY, Math.min(setting.skyMaxY, dropY))
        : Math.max(setting.floorMinY, Math.min(setting.floorMaxY, dropY))
      : isFlying
        ? Math.round((setting.skyMinY + setting.skyMaxY) / 2)
        : Math.round((setting.floorMinY + setting.floorMaxY) / 2);

    const id = `${asset.id}_${Date.now().toString(36)}`;
    unfoldStartRef.current[id] = performance.now();
    store.addActor({
      id,
      assetId: asset.id,
      name: asset.label,
      foot: { x: fx, y: fy },
      size: 1,
    });
    playPaperPop(paperSounds);
    setFirstLaunchBanner(false);
    drawAtTime(timeRef.current);
  };

  const handleSelectVerbOption = (opt: VerbWheelOption, spokenText?: string) => {
    if (!storeState.selectedActorId) return;
    const newBeat: Beat = {
      id: `beat_${Date.now().toString(36)}`,
      actor: storeState.selectedActorId,
      do: opt.action,
      target: opt.targetId,
      text: spokenText,
      audio: null,
    };
    store.addBeat(newBeat);
    setVerbWheelPos(null);
    playPaperPop(paperSounds);
  };

  const handleMakeVideo = async () => {
    if (!rules || !compiledStory) return;
    setIsPlaying(false);
    setVerbWheelPos(null);

    // Automatic quiet check before making video
    try {
      const checkRes = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...storeState.project, totalDuration: compiledStory.totalDuration }),
      });
      const report = await checkRes.json();
      if (!report.conforms && report.violations?.length > 0) {
        const first = report.violations[0];
        showNotice(
          first.message,
          first.actorId && first.suggestedY != null
            ? () => {
                store.commit((p) => {
                  const sc = p.scenes.find((s) => s.id === first.sceneId) ?? p.scenes[0];
                  const a = sc.actors.find((x) => x.id === first.actorId);
                  if (a) a.foot.y = Math.round(first.suggestedY);
                });
                setNotice(null);
              }
            : undefined,
          first.fixLabel || STRINGS.fixButton
        );
        return;
      }
    } catch {
      // Proceed even if check fails transiently
    }

    // If background music is chosen for MP4, synthesize WAV and upload quietly
    const projectForExport: Project = JSON.parse(JSON.stringify(storeState.project)) as Project;
    if (exportFormat === 'mp4' && projectForExport.music) {
      const wavBlob = renderMusicToWavBlob(projectForExport.music, compiledStory.totalDuration);
      if (wavBlob) {
        try {
          const fd = new FormData();
          fd.append('file', wavBlob, `${projectForExport.music}.wav`);
          await fetch('/api/audio/upload', { method: 'POST', body: fd });
        } catch {
          // ignore
        }
      }
    }

    setExportState({ active: true, percent: 0, format: exportFormat });
    exportHandleRef.current = startStreamedExport(projectForExport, rules, exportFormat, (ev) => {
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
          format: (ev.format as 'mp4' | 'gif') ?? exportFormat,
        });
      } else if (ev.type === 'cancelled') {
        setExportState({ active: false, percent: 0 });
        showNotice('Stopped making video.');
      } else if (ev.type === 'error') {
        setExportState({ active: false, percent: 0, error: ev.message });
      }
    });
  };

  const handleSavePack = () => {
    const pack = {
      packVersion: 1,
      title: storeState.project.title,
      project: storeState.project,
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${storeState.project.title.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'story'}.sgpack.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Saved toy box pack.');
  };

  const handleOpenPackFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { project?: Project };
      if (parsed.project) {
        store.applyProject(parsed.project);
      } else {
        store.loadFromJson(text);
      }
      showNotice(`Opened "${file.name}".`);
    } catch {
      showNotice('That file could not be opened as a pack.');
    }
  };

  const selectedActor = scene?.actors.find((a) => a.id === storeState.selectedActorId) ?? null;
  const wheelOptions = useMemo(() => {
    if (!selectedActor || !rules || !scene) return [];
    const evalFoot = lastFrameRef.current?.actors.find((a) => a.id === selectedActor.id)?.foot ?? selectedActor.foot;
    return getVerbWheelOptions(selectedActor, evalFoot, scene, rules);
  }, [selectedActor, rules, scene]);

  const voiceBeat = scene?.beats.find((b) => b.id === voiceBeatId) ?? null;
  const voiceActorName = voiceBeat
    ? scene.actors.find((a) => a.id === voiceBeat.actor)?.name ?? 'Character'
    : '';

  const aspectSize =
    storeState.project.format === '9:16'
      ? { w: 540, h: 960 }
      : storeState.project.format === '1:1'
        ? { w: 720, h: 720 }
        : { w: 1280, h: 720 };

  // Show one contextual hint at a time, only when relevant
  const activeHint = !isPlaying
    ? !seenHints.tap && !firstLaunchBanner
      ? STRINGS.hintTapCharacter
      : seenHints.tap && !seenHints.type
        ? STRINGS.hintTypeMoment
        : seenHints.tap && seenHints.type && !seenHints.sun
          ? STRINGS.hintSunDial
          : null
    : null;

  return (
    <div className={`theatre-root ${isPlaying ? 'house-lights-down' : ''}`}>
      <header className="theatre-topbar">
        <div className="topbar-left">
          <input
            aria-label="Story title"
            className="story-title-input"
            value={storeState.project.title}
            onChange={(e) => store.setTitle(e.target.value)}
          />
          <span className="quiet-saved">{storeState.savedAt ? STRINGS.saved : STRINGS.ready}</span>

          <div className="scene-tabs" role="tablist" aria-label="Scenes">
            {storeState.project.scenes.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={idx === storeState.activeSceneIndex}
                className={`scene-tab ${idx === storeState.activeSceneIndex ? 'active' : ''}`}
                onClick={() => {
                  setPageTurning(true);
                  playPaperRustle(paperSounds);
                  store.setActiveSceneIndex(idx);
                  window.setTimeout(() => setPageTurning(false), 260);
                }}
              >
                {STRINGS.sceneLabel} {idx + 1}
              </button>
            ))}
            <button
              type="button"
              className="scene-tab scene-tab-add"
              title={STRINGS.newScene}
              aria-label={STRINGS.newScene}
              onClick={() => {
                playPaperRustle(paperSounds);
                store.addScene('park');
              }}
            >
              <PlusIcon size={14} />
            </button>
          </div>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="btn-paper icon-btn"
            onClick={() => store.undo()}
            disabled={!store.canUndo()}
            aria-label={STRINGS.undo}
            title={STRINGS.undo}
          >
            <UndoIcon size={18} />
          </button>
          <button
            type="button"
            className="btn-paper icon-btn"
            onClick={() => store.redo()}
            disabled={!store.canRedo()}
            aria-label={STRINGS.redo}
            title={STRINGS.redo}
          >
            <RedoIcon size={18} />
          </button>

          <select
            aria-label={STRINGS.musicLabel}
            className="select-paper"
            value={storeState.project.music ?? ''}
            onChange={(e) => store.setMusic(e.target.value || null)}
          >
            <option value="">{STRINGS.noMusic}</option>
            {MUSIC_TRACKS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Stage shape"
            className="select-paper"
            value={storeState.project.format}
            onChange={(e) => store.setFormat(e.target.value as AspectFormat)}
          >
            <option value="16:9">{STRINGS.formatWide}</option>
            <option value="9:16">{STRINGS.formatTall}</option>
            <option value="1:1">{STRINGS.formatSquare}</option>
          </select>

          {storeState.project.scenes.length > 1 && (
            <select
              aria-label={STRINGS.transitionLabel}
              className="select-paper"
              value={scene?.transition ?? 'pageTurn'}
              onChange={(e) => store.setSceneTransition(e.target.value as SceneTransition)}
            >
              <option value="pageTurn">Page turn</option>
              <option value="curtain">Curtain</option>
              <option value="iris">Circle fade</option>
              <option value="slide">Paper slide</option>
              <option value="cut">Quick cut</option>
            </select>
          )}

          <button
            type="button"
            className="btn-paper icon-btn"
            aria-label={paperSounds ? STRINGS.paperSoundsOn : STRINGS.paperSoundsOff}
            title={paperSounds ? STRINGS.paperSoundsOn : STRINGS.paperSoundsOff}
            onClick={() => setPaperSounds((s) => !s)}
          >
            {paperSounds ? <VolumeIcon size={18} /> : <VolumeOffIcon size={18} />}
          </button>

          <select
            aria-label="Video type"
            className="select-paper"
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as 'mp4' | 'gif')}
          >
            <option value="mp4">{STRINGS.exportMp4}</option>
            <option value="gif">{STRINGS.exportGif}</option>
          </select>

          <button
            type="button"
            className="btn-paper btn-coral make-video-btn"
            onClick={handleMakeVideo}
            disabled={exportState.active || !rules}
          >
            <FilmIcon size={18} />
            <span>{exportState.active ? `${exportState.percent}%` : STRINGS.makeMyVideo}</span>
          </button>
        </div>
      </header>

      <main className="theatre-center">
        {!isPlaying && scene && (
          <SunDial
            timeOfDay={scene.timeOfDay}
            onChangeLive={(t) => {
              store.setTimeOfDay(t, false);
              markHintSeen('sun');
            }}
            onCommit={(t) => {
              store.setTimeOfDay(t, true);
              markHintSeen('sun');
            }}
          />
        )}

        <div
          className={`paper-stage-frame ${pageTurning ? 'page-turn-anim' : ''}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const raw = e.dataTransfer.getData('application/x-sg-actor');
            if (!raw) return;
            const asset = JSON.parse(raw) as ActorAssetRule;
            const pt = getWorldPoint(e.clientX, e.clientY);
            handleDropFromToyBox(asset, pt.x, pt.y);
          }}
        >
          <canvas
            ref={canvasRef}
            width={aspectSize.w}
            height={aspectSize.h}
            data-testid="stage-canvas"
            aria-label={`Paper theatre stage showing ${storeState.project.title}`}
            onMouseDown={onCanvasMouseDown}
            onMouseMove={onCanvasMouseMove}
            onMouseUp={onCanvasMouseUp}
            onMouseLeave={onCanvasMouseUp}
          />

          {!isPlaying && verbWheelPos && selectedActor && wheelOptions.length > 0 && (
            <VerbWheel
              actorName={selectedActor.name}
              screenX={verbWheelPos.x}
              screenY={verbWheelPos.y}
              options={wheelOptions}
              onHoverOption={setHoverOption}
              onSelectOption={handleSelectVerbOption}
              onClose={() => {
                setHoverOption(null);
                setVerbWheelPos(null);
              }}
            />
          )}

          {magneticSnap && (
            <div className="magnetic-pill">{magneticSnap.label}</div>
          )}

          {firstLaunchBanner && !isPlaying && (
            <div className="first-launch-banner" role="status">
              <span>{STRINGS.firstLaunchPrompt}</span>
              <button
                type="button"
                className="btn-paper"
                onClick={() => setFirstLaunchBanner(false)}
              >
                {STRINGS.dismiss}
              </button>
            </div>
          )}

          {activeHint && !notice && (
            <div className="hint-strip" role="status">
              <span>{activeHint}</span>
            </div>
          )}

          {notice && (
            <div className="paper-toast" role="alert">
              <span>{notice.text}</span>
              {notice.fix && (
                <button type="button" className="btn-paper btn-blue" onClick={notice.fix}>
                  {notice.fixLabel ?? STRINGS.fixButton}
                </button>
              )}
            </div>
          )}

          {exportState.active && (
            <div className="export-progress-overlay" role="status">
              {exportState.thumbnail && (
                <img src={exportState.thumbnail} alt="Video preview" className="export-thumb" />
              )}
              <div className="export-progress-label">
                {STRINGS.makingVideo} {exportState.percent}%
              </div>
              <button
                type="button"
                className="btn-paper"
                onClick={() => exportHandleRef.current?.cancel()}
              >
                {STRINGS.cancel}
              </button>
            </div>
          )}

          {exportState.url && !exportState.active && (
            <OpeningNightOverlay
              url={exportState.url}
              filename={exportState.filename || 'cartoon.mp4'}
              format={exportState.format || 'mp4'}
              onClose={() => setExportState({ active: false, percent: 0 })}
            />
          )}

          {exportState.error && (
            <div className="export-progress-overlay" role="alert">
              <div className="export-progress-label">{exportState.error}</div>
              <button
                type="button"
                className="btn-paper"
                onClick={() => setExportState({ active: false, percent: 0 })}
              >
                {STRINGS.dismiss}
              </button>
            </div>
          )}
        </div>
      </main>

      {typePromptOpen && scene && rules && (
        <SentenceBar
          scene={scene}
          rules={rules}
          onAddBeats={(beats) => {
            store.addBeats(beats);
            playPaperPop(paperSounds);
            markHintSeen('type');
          }}
          onClose={() => setTypePromptOpen(false)}
        />
      )}

      {scene && (
        <StoryRibbon
          scene={scene}
          story={compiledStory}
          rules={rules}
          assets={assetsRef.current}
          isPlaying={isPlaying}
          currentTime={displayTime}
          selectedBeatId={storeState.selectedBeatId}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onScrub={(t) => {
            timeRef.current = t;
            setDisplayTime(t);
            drawAtTime(t);
          }}
          onSelectBeat={(beat) => {
            store.selectBeat(beat?.id ?? null);
            if (beat?.do === 'say') {
              setVoiceBeatId(beat.id);
            }
          }}
          onReorderBeats={(from, to) => store.reorderBeats(from, to)}
          onToggleStack={(beatId) => store.toggleBeatWithPrevious(beatId)}
          onResizeBeat={(beatId, secs) => store.updateBeat(beatId, { seconds: secs })}
          onRemoveBeat={(beatId) => store.removeBeat(beatId)}
          onOpenTypePrompt={() => {
            setTypePromptOpen((o) => !o);
            markHintSeen('type');
          }}
          onRecordBeatAudio={(beat) => setVoiceBeatId(beat.id)}
        />
      )}

      {!isPlaying && (
        <ToyBoxDrawer
          open={toyBoxOpen}
          rules={rules}
          activeSettingId={scene?.setting ?? 'office'}
          templates={STORY_TEMPLATES}
          onToggle={() => setToyBoxOpen((o) => !o)}
          onAddActor={(asset) => handleDropFromToyBox(asset)}
          onSelectSetting={(st) => {
            setPageTurning(true);
            playPaperRustle(paperSounds);
            store.setSetting(st.id);
            window.setTimeout(() => setPageTurning(false), 260);
          }}
          onApplyTemplate={(tplProject) => {
            store.applyProject(tplProject);
            setToyBoxOpen(false);
            timeRef.current = 0;
            setDisplayTime(0);
            playPaperRustle(paperSounds);
          }}
          onOpenPictureModal={() => {
            setToyBoxOpen(false);
            setOwnPicOpen(true);
          }}
          onSavePack={handleSavePack}
          onOpenPackFile={handleOpenPackFile}
        />
      )}

      {voiceBeat && (
        <VoiceRecorderModal
          beat={voiceBeat}
          actorName={voiceActorName}
          onUpdateBeat={(patch) => store.updateBeat(voiceBeat.id, patch)}
          onClose={() => setVoiceBeatId(null)}
        />
      )}

      {ownPicOpen && (
        <OwnPictureModal
          onUploaded={fetchRules}
          onClose={() => setOwnPicOpen(false)}
        />
      )}

      {/* Quiet music indicator when a track is selected */}
      {storeState.project.music && isPlaying && (
        <div className="music-playing-badge" aria-hidden="true">
          <MusicIcon size={14} />
        </div>
      )}
    </div>
  );
}
