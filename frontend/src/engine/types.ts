/**
 * Pure TypeScript types for SpriteGraph Studio v2.
 * Zero React or DOM dependencies.
 */

export type AspectFormat = '16:9' | '9:16' | '1:1';
export type Facing = 'left' | 'right';
export type MouthViseme = 'X' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
export type Mood = 'neutral' | 'happy' | 'sad' | 'angry' | 'surprised' | 'thinking';
export type BubbleStyle =
  | 'paper'
  | 'shout'
  | 'thought'
  | 'whisper'
  | 'comic'
  | 'ribbon'
  | 'stamp'
  | 'poster';
export type SceneTransition = 'pageTurn' | 'curtain' | 'iris' | 'slide' | 'cut';

export type BodyPose =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sit'
  | 'work'
  | 'wave'
  | 'point'
  | 'jump'
  | 'dance'
  | 'pickUp'
  | 'putDown'
  | 'carry'
  | 'give'
  | 'kick'
  | 'drink'
  | 'read'
  | 'switchLamp'
  | 'ride'
  | 'pet'
  | 'knock'
  | 'leave'
  | 'talk';

export interface Vec2 {
  x: number;
  y: number;
}

export interface LipSyncCue {
  start: number;
  end: number;
  speaking: boolean;
  viseme: MouthViseme;
}

export interface BeatAudio {
  filename: string;
  duration: number;
  cues: LipSyncCue[];
  volume?: number;
}

export interface Actor {
  id: string;
  assetId: string;
  name: string;
  foot: Vec2;
  size: number;
  facing?: Facing;
  mood?: Mood;
}

export interface Beat {
  id: string;
  actor: string;
  do: string;
  target?: string;
  to?: Vec2;
  text?: string;
  bubbleStyle?: BubbleStyle;
  audio?: BeatAudio | null;
  seconds?: number;
  with?: 'previous';
  mood?: Mood;
}

export interface Scene {
  id: string;
  setting: string;
  timeOfDay: number; // 0 = midnight, 0.5 = noon, 0.7 = golden afternoon, 1 = midnight
  transition?: SceneTransition;
  actors: Actor[];
  beats: Beat[];
}

export interface Project {
  version: 2;
  title: string;
  format: AspectFormat;
  music?: string | null;
  scenes: Scene[];
}

// ---------------------------------------------------------------------------
// Rules Bundle (delivered by GET /api/rules)
// ---------------------------------------------------------------------------

export interface WorldConfig {
  width: number;
  height: number;
  maxDurationSeconds: number;
  minDurationSeconds: number;
  defaultWalkSpeed: number;
  defaultFps: number;
}

export interface SettingRule {
  id: string;
  label: string;
  floorMinY: number;
  floorMaxY: number;
  horizonY: number;
  skyMinY: number;
  skyMaxY: number;
  farScale: number;
  nearScale: number;
  lightAngleDeg: number;
  wallColor: string;
  floorColor: string;
  spriteFile?: string | null;
}

export interface ActionRule {
  id: string;
  label: string;
  thirdPerson: string;
  gerund: string;
  channel: 'body' | 'mouth';
  defaultSeconds: number;
  canCombineWith: string[];
}

export interface InteractionPointRule {
  id: string;
  action: string;
  standOffset: Vec2;
  seatOffset?: Vec2;
  handOffset?: Vec2;
  facing: Facing;
  radius: number;
}

export interface ActorAssetRule {
  id: string;
  label: string;
  category: string;
  kind: 'character' | 'animal' | 'prop' | 'flying';
  width: number;
  height: number;
  walkSpeed: number;
  primaryColor: string;
  accentColor: string;
  spriteFile?: string | null;
  frameCount: number;
  canPerform: string[];
  interactionPoints: InteractionPointRule[];
}

export interface RulesBundle {
  version: 2;
  world: WorldConfig;
  settings: SettingRule[];
  actions: ActionRule[];
  characters: ActorAssetRule[];
  props: ActorAssetRule[];
}

// ---------------------------------------------------------------------------
// Compiled Story & FrameState (output of compile() and evaluate())
// ---------------------------------------------------------------------------

export interface BodySegment {
  beatId: string;
  startTime: number;
  endTime: number;
  pose: BodyPose;
  fromFoot: Vec2;
  toFoot: Vec2;
  facing: Facing;
  targetActorId?: string;
  seatOffset?: Vec2;
  mood?: Mood;
  walkDistance: number;
  exitAfter?: boolean;
}

export interface MouthSegment {
  beatId: string;
  startTime: number;
  endTime: number;
  text: string;
  bubbleStyle?: BubbleStyle;
  cues: LipSyncCue[];
  audioFilename?: string;
}

export interface PropStateEvent {
  time: number;
  propActorId: string;
  kind: 'lampToggle' | 'doorOpen' | 'ballKick' | 'pickUp' | 'putDown';
  byActorId: string;
  deltaX?: number;
  targetFoot?: Vec2;
}

export interface AudioTrackPlan {
  filename: string;
  startTime: number;
  volume: number;
  kind: 'voice' | 'music' | 'sfx';
}

export interface CompiledScene {
  sceneId: string;
  setting: SettingRule;
  timeOfDay: number;
  transition?: SceneTransition;
  startTime: number;
  endTime: number;
  actors: Actor[];
  actorAssets: Record<string, ActorAssetRule>;
  bodyTracks: Record<string, BodySegment[]>;
  mouthTracks: Record<string, MouthSegment[]>;
  propEvents: PropStateEvent[];
}

export interface CompiledStory {
  project: Project;
  world: WorldConfig;
  totalDuration: number;
  scenes: CompiledScene[];
  audioTracks: AudioTrackPlan[];
}

export interface ActorFrameState {
  id: string;
  assetId: string;
  name: string;
  kind: 'character' | 'animal' | 'prop' | 'flying';
  foot: Vec2;
  scale: number;
  width: number;
  height: number;
  facing: Facing;
  depth: number;
  bodyPose: BodyPose;
  bodyPhase: number;
  mouthViseme: MouthViseme;
  speaking: boolean;
  speechText: string | null;
  bubbleStyle?: BubbleStyle;
  mood: Mood;
  visible: boolean;
  primaryColor: string;
  accentColor: string;
  spriteFile?: string | null;
  frameCount: number;
  propState: {
    lampOn: boolean;
    doorOpen: number; // 0..1
    heldBy?: string | null;
  };
  /** World-space bounding box computed at this exact time (for hitTest) */
  bounds: { x: number; y: number; width: number; height: number };
}

export interface CameraFrame {
  /** Crop rectangle inside the 1920x1080 world */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FrameState {
  time: number;
  sceneId: string;
  setting: SettingRule;
  timeOfDay: number;
  worldWidth: number;
  worldHeight: number;
  format: AspectFormat;
  camera: CameraFrame;
  /** Depth-sorted back-to-front */
  actors: ActorFrameState[];
  selectedActorId?: string | null;
  /** Optional translucent magnetic-drop ghost preview (never set during export) */
  ghostActor?: ActorFrameState | null;
  /** Optional pop-up unfold animation progress 0..1 per actor (never set during export) */
  unfoldProgress?: Record<string, number>;
  /** Optional transition progress 0..1 between scenes */
  transitionOverlay?: { kind: SceneTransition; progress: number } | null;
}

/** Minimal structural 2D context interface so renderer.ts has zero DOM dependency */
export interface Canvas2DLike {
  save(): void;
  restore(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  arc(x: number, y: number, r: number, startAngle: number, endAngle: number): void;
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, start: number, end: number): void;
  fill(): void;
  stroke(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  rotate(angle: number): void;
  setLineDash(segments: number[]): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  measureText(text: string): { width: number };
  drawImage(
    image: unknown,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ): void;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): {
    addColorStop(offset: number, color: string): void;
  };
  fillStyle: string | unknown;
  strokeStyle: string | unknown;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  globalAlpha: number;
}

export interface SpriteImageLike {
  width: number;
  height: number;
  complete?: boolean;
}

export type AssetImageMap = Record<string, SpriteImageLike>;
