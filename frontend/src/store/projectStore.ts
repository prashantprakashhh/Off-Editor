/**
 * Single project store with built-in undo/redo, localStorage autosave,
 * and JSON project save/load. Fixes v1 Bug #2 and Bug #8.
 */
import { createStarterProject, validateProject } from '../engine/schema';
import type { Actor, AspectFormat, Beat, Project, Vec2 } from '../engine/types';

export const AUTOSAVE_KEY = 'spritegraph_studio_v2_project';
const MAX_HISTORY = 100;

export interface StoreState {
  project: Project;
  activeSceneIndex: number;
  selectedActorId: string | null;
  past: Project[];
  future: Project[];
  savedAt: number | null;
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
    const initial = this.loadAutosave() ?? createStarterProject();
    this.state = {
      project: initial,
      activeSceneIndex: 0,
      selectedActorId: initial.scenes[0]?.actors.find((a) => a.assetId === 'mia')?.id ?? initial.scenes[0]?.actors[0]?.id ?? null,
      past: [],
      future: [],
      savedAt: null,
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

  /** Commit a project mutation onto the undo stack and autosave. */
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
    };
    this.persist();
    this.emit();
  }

  /** Live preview update during drag (does not push undo stack until commitDrag). */
  previewMoveActor(actorId: string, foot: Vec2): void {
    const next = cloneProject(this.state.project);
    const scene = next.scenes[this.state.activeSceneIndex];
    const actor = scene?.actors.find((a) => a.id === actorId);
    if (!actor) return;
    actor.foot = { x: Math.round(foot.x), y: Math.round(foot.y) };
    this.state = { ...this.state, project: next };
    this.emit();
  }

  /** Push a pre-drag snapshot onto undo stack and autosave after drag ends. */
  commitDragSnapshot(beforeDragProject: Project): void {
    const past = [...this.state.past.slice(-(MAX_HISTORY - 1)), beforeDragProject];
    this.state = { ...this.state, past, future: [] };
    this.persist();
    this.emit();
  }

  selectActor(actorId: string | null): void {
    if (this.state.selectedActorId === actorId) return;
    this.state = { ...this.state, selectedActorId: actorId };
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
    this.state = { ...this.state, project: prev, past, future };
    this.persist();
    this.emit();
  }

  redo(): void {
    if (this.state.future.length === 0) return;
    const [next, ...rest] = this.state.future;
    const past = [...this.state.past.slice(-(MAX_HISTORY - 1)), cloneProject(this.state.project)];
    this.state = { ...this.state, project: next, past, future: rest };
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
  }

  removeBeat(beatId: string): void {
    this.commit((p) => {
      const sc = p.scenes[this.state.activeSceneIndex];
      sc.beats = sc.beats.filter((b) => b.id !== beatId);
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

  setSetting(settingId: string): void {
    this.commit((p) => {
      p.scenes[this.state.activeSceneIndex].setting = settingId;
    });
  }

  setTimeOfDay(timeOfDay: number): void {
    this.commit((p) => {
      p.scenes[this.state.activeSceneIndex].timeOfDay = Math.max(0, Math.min(1, timeOfDay));
    });
  }

  resetStarter(): void {
    const starter = createStarterProject();
    this.commit((p) => {
      Object.assign(p, starter);
    });
    this.selectActor(starter.scenes[0].actors.find((a) => a.assetId === 'mia')?.id ?? null);
  }

  loadFromJson(jsonText: string): void {
    const parsed = validateProject(JSON.parse(jsonText));
    this.commit((p) => {
      Object.assign(p, parsed);
    });
    this.state = { ...this.state, activeSceneIndex: 0 };
    this.emit();
  }

  exportToJson(): string {
    return JSON.stringify(this.state.project, null, 2);
  }
}
