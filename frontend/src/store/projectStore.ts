/**
 * Single project store with built-in undo/redo, localStorage autosave,
 * scene management, story ribbon operations, and JSON project/pack save & load.
 */
import { createStarterProject, validateProject } from '../engine/schema';
import type {
  Actor,
  AspectFormat,
  Beat,
  Project,
  SceneTransition,
  Vec2,
} from '../engine/types';

export const AUTOSAVE_KEY = 'spritegraph_studio_v2_project';
const MAX_HISTORY = 100;

export interface StoreState {
  project: Project;
  activeSceneIndex: number;
  selectedActorId: string | null;
  selectedBeatId: string | null;
  past: Project[];
  future: Project[];
  savedAt: number | null;
  isFirstLaunch: boolean;
}

type Listener = (state: StoreState) => void;

function cloneProject(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project;
}

export class ProjectStore {
  private state: StoreState;
  private listeners = new Set<Listener>();
  private storage: Storage | null;

  constructor(storage?: Storage | null) {
    this.storage = storage !== undefined ? storage : (typeof window !== 'undefined' ? window.localStorage : null);
    const loaded = this.loadAutosave();
    const initial = loaded ?? createStarterProject();
    this.state = {
      project: initial,
      activeSceneIndex: 0,
      selectedActorId: null,
      selectedBeatId: null,
      past: [],
      future: [],
      savedAt: loaded ? Date.now() : null,
      isFirstLaunch: !loaded,
    };
  }

  getState(): StoreState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const l of this.listeners) l(this.state);
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(AUTOSAVE_KEY, JSON.stringify(this.state.project));
      this.state = { ...this.state, savedAt: Date.now() };
    } catch {
      // Ignore storage quota errors
    }
  }

  private loadAutosave(): Project | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(AUTOSAVE_KEY);
      if (!raw) return null;
      return validateProject(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  commit(mutator: (draft: Project) => void, recordHistory = true): void {
    const prev = cloneProject(this.state.project);
    const next = cloneProject(this.state.project);
    mutator(next);
    const past = recordHistory ? [...this.state.past.slice(-(MAX_HISTORY - 1)), prev] : this.state.past;
    this.state = {
      ...this.state,
      project: next,
      past,
      future: recordHistory ? [] : this.state.future,
      isFirstLaunch: false,
    };
    this.persist();
    this.emit();
  }

  previewMoveActor(actorId: string, foot: Vec2): void {
    const next = cloneProject(this.state.project);
    const scene = next.scenes[this.state.activeSceneIndex];
    const actor = scene?.actors.find((a) => a.id === actorId);
    if (!actor) return;
    actor.foot = { x: Math.round(foot.x), y: Math.round(foot.y) };
    this.state = { ...this.state, project: next };
    this.emit();
  }

  commitDragSnapshot(beforeDragProject: Project): void {
    const past = [...this.state.past.slice(-(MAX_HISTORY - 1)), beforeDragProject];
    this.state = { ...this.state, past, future: [], isFirstLaunch: false };
    this.persist();
    this.emit();
  }

  selectActor(actorId: string | null): void {
    if (this.state.selectedActorId === actorId) return;
    this.state = { ...this.state, selectedActorId: actorId };
    this.emit();
  }

  selectBeat(beatId: string | null): void {
    if (this.state.selectedBeatId === beatId) return;
    this.state = { ...this.state, selectedBeatId: beatId };
    this.emit();
  }

  setActiveSceneIndex(idx: number): void {
    const clamped = Math.max(0, Math.min(this.state.project.scenes.length - 1, idx));
    this.state = { ...this.state, activeSceneIndex: clamped, selectedActorId: null, selectedBeatId: null };
    this.emit();
  }

  canUndo(): boolean {
    return this.state.past.length > 0;
  }

  canRedo(): boolean {
    return this.state.future.length > 0;
  }

  undo(): void {
    if (this.state.past.length === 0) return;
    const prev = this.state.past[this.state.past.length - 1];
    const past = this.state.past.slice(0, -1);
    const future = [cloneProject(this.state.project), ...this.state.future.slice(0, MAX_HISTORY - 1)];
    const activeSceneIndex = Math.min(this.state.activeSceneIndex, prev.scenes.length - 1);
    this.state = { ...this.state, project: prev, activeSceneIndex, past, future };
    this.persist();
    this.emit();
  }

  redo(): void {
    if (this.state.future.length === 0) return;
    const [next, ...rest] = this.state.future;
    const past = [...this.state.past.slice(-(MAX_HISTORY - 1)), cloneProject(this.state.project)];
    const activeSceneIndex = Math.min(this.state.activeSceneIndex, next.scenes.length - 1);
    this.state = { ...this.state, project: next, activeSceneIndex, past, future: rest };
    this.persist();
    this.emit();
  }

  addActor(actor: Actor): void {
    this.commit((p) => {
      p.scenes[this.state.activeSceneIndex].actors.push(actor);
    });
    this.selectActor(actor.id);
  }

  removeActor(actorId: string): void {
    this.commit((p) => {
      const sc = p.scenes[this.state.activeSceneIndex];
      sc.actors = sc.actors.filter((a) => a.id !== actorId);
      sc.beats = sc.beats.filter((b) => b.actor !== actorId && b.target !== actorId);
    });
    if (this.state.selectedActorId === actorId) {
      this.selectActor(null);
    }
  }

  addBeat(beat: Beat): void {
    this.commit((p) => {
      p.scenes[this.state.activeSceneIndex].beats.push(beat);
    });
    this.selectBeat(beat.id);
  }

  addBeats(beats: Beat[]): void {
    if (beats.length === 0) return;
    this.commit((p) => {
      p.scenes[this.state.activeSceneIndex].beats.push(...beats);
    });
    this.selectBeat(beats[beats.length - 1].id);
  }

  updateBeat(beatId: string, patch: Partial<Beat>): void {
    this.commit((p) => {
      const sc = p.scenes[this.state.activeSceneIndex];
      const idx = sc.beats.findIndex((b) => b.id === beatId);
      if (idx >= 0) {
        sc.beats[idx] = { ...sc.beats[idx], ...patch };
      }
    });
  }

  removeBeat(beatId: string): void {
    this.commit((p) => {
      const sc = p.scenes[this.state.activeSceneIndex];
      sc.beats = sc.beats.filter((b) => b.id !== beatId);
    });
    if (this.state.selectedBeatId === beatId) {
      this.selectBeat(null);
    }
  }

  reorderBeats(fromIndex: number, toIndex: number): void {
    if (fromIndex === toIndex) return;
    this.commit((p) => {
      const beats = p.scenes[this.state.activeSceneIndex].beats;
      if (fromIndex < 0 || fromIndex >= beats.length || toIndex < 0 || toIndex >= beats.length) return;
      const [moved] = beats.splice(fromIndex, 1);
      beats.splice(toIndex, 0, moved);
    });
  }

  toggleBeatWithPrevious(beatId: string): void {
    this.commit((p) => {
      const beats = p.scenes[this.state.activeSceneIndex].beats;
      const idx = beats.findIndex((b) => b.id === beatId);
      if (idx <= 0) return;
      beats[idx] = {
        ...beats[idx],
        with: beats[idx].with === 'previous' ? undefined : 'previous',
      };
    });
  }

  addScene(settingId = 'park'): void {
    this.commit((p) => {
      const prevScene = p.scenes[this.state.activeSceneIndex];
      const copiedActors = prevScene
        ? prevScene.actors.filter((a) => a.assetId === 'mia' || a.assetId === 'sam').map((a) => ({ ...a, foot: { ...a.foot } }))
        : [{ id: `mia_${Date.now()}`, assetId: 'mia', name: 'Mia', foot: { x: 420, y: 920 }, size: 1 }];
      p.scenes.push({
        id: `scene_${Date.now().toString(36)}`,
        setting: settingId,
        timeOfDay: 0.6,
        transition: 'pageTurn',
        actors: copiedActors,
        beats: [],
      });
    });
    this.setActiveSceneIndex(this.state.project.scenes.length - 1);
  }

  removeScene(index: number): void {
    if (this.state.project.scenes.length <= 1) return;
    this.commit((p) => {
      p.scenes.splice(index, 1);
    });
    this.setActiveSceneIndex(Math.max(0, index - 1));
  }

  setSceneTransition(transition: SceneTransition): void {
    this.commit((p) => {
      p.scenes[this.state.activeSceneIndex].transition = transition;
    });
  }

  setTitle(title: string): void {
    this.commit((p) => {
      p.title = title;
    });
  }

  setFormat(format: AspectFormat): void {
    this.commit((p) => {
      p.format = format;
    });
  }

  setMusic(musicId: string | null): void {
    this.commit((p) => {
      p.music = musicId;
    });
  }

  setSetting(settingId: string): void {
    this.commit((p) => {
      p.scenes[this.state.activeSceneIndex].setting = settingId;
    });
  }

  setTimeOfDay(timeOfDay: number, recordHistory = true): void {
    const clamped = Math.max(0, Math.min(1, Number(timeOfDay.toFixed(3))));
    if (recordHistory) {
      this.commit((p) => {
        p.scenes[this.state.activeSceneIndex].timeOfDay = clamped;
      });
    } else {
      const next = cloneProject(this.state.project);
      next.scenes[this.state.activeSceneIndex].timeOfDay = clamped;
      this.state = { ...this.state, project: next };
      this.emit();
    }
  }

  applyProject(project: Project): void {
    const validated = validateProject(project);
    this.commit((p) => {
      Object.assign(p, validated);
    });
    this.state = { ...this.state, activeSceneIndex: 0, selectedActorId: null, selectedBeatId: null };
    this.emit();
  }

  resetStarter(): void {
    this.applyProject(createStarterProject());
  }

  loadFromJson(jsonText: string): void {
    const parsed = validateProject(JSON.parse(jsonText));
    this.applyProject(parsed);
  }

  exportToJson(): string {
    return JSON.stringify(this.state.project, null, 2);
  }
}
