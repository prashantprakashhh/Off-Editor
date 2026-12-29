import { describe, expect, it } from 'vitest';
import {
  compile,
  createStarterProject,
  evaluate,
  hitTest,
  validateProject,
} from '../index';
import type { Project, RulesBundle } from '../types';
import { ProjectStore } from '../../store/projectStore';

const TEST_RULES: RulesBundle = {
  version: 2,
  world: {
    width: 1920,
    height: 1080,
    maxDurationSeconds: 180,
    minDurationSeconds: 0.5,
    defaultWalkSpeed: 360,
    defaultFps: 24,
  },
  settings: [
    {
      id: 'office',
      label: 'Sunny Studio',
      floorMinY: 720,
      floorMaxY: 1020,
      horizonY: 680,
      skyMinY: 80,
      skyMaxY: 520,
      farScale: 0.82,
      nearScale: 1.12,
      lightAngleDeg: 35,
      wallColor: '#DCE6EF',
      floorColor: '#C5D2DF',
    },
  ],
  actions: [
    { id: 'walkTo', label: 'Walk to', thirdPerson: 'walks to', gerund: 'walking', channel: 'body', defaultSeconds: 2, canCombineWith: ['say'] },
    { id: 'say', label: 'Say', thirdPerson: 'says', gerund: 'talking', channel: 'mouth', defaultSeconds: 2, canCombineWith: ['walkTo', 'work', 'sit'] },
    { id: 'work', label: 'Work', thirdPerson: 'works at', gerund: 'working', channel: 'body', defaultSeconds: 2.5, canCombineWith: ['say'] },
    { id: 'sit', label: 'Sit', thirdPerson: 'sits on', gerund: 'sitting', channel: 'body', defaultSeconds: 2.5, canCombineWith: ['say'] },
    { id: 'leave', label: 'Leave', thirdPerson: 'leaves through', gerund: 'leaving', channel: 'body', defaultSeconds: 1.8, canCombineWith: [] },
    { id: 'knock', label: 'Knock', thirdPerson: 'knocks on', gerund: 'knocking', channel: 'body', defaultSeconds: 1.4, canCombineWith: [] },
    { id: 'pickUp', label: 'Pick up', thirdPerson: 'picks up', gerund: 'picking up', channel: 'body', defaultSeconds: 1.0, canCombineWith: [] },
    { id: 'putDown', label: 'Put down', thirdPerson: 'puts down', gerund: 'putting down', channel: 'body', defaultSeconds: 1.0, canCombineWith: [] },
    { id: 'give', label: 'Give', thirdPerson: 'gives to', gerund: 'giving', channel: 'body', defaultSeconds: 1.4, canCombineWith: [] },
    { id: 'kick', label: 'Kick', thirdPerson: 'kicks', gerund: 'kicking', channel: 'body', defaultSeconds: 1.2, canCombineWith: [] },
    { id: 'drink', label: 'Drink', thirdPerson: 'drinks from', gerund: 'drinking', channel: 'body', defaultSeconds: 1.8, canCombineWith: [] },
    { id: 'read', label: 'Read', thirdPerson: 'reads', gerund: 'reading', channel: 'body', defaultSeconds: 2.5, canCombineWith: [] },
    { id: 'switchLamp', label: 'Switch', thirdPerson: 'switches', gerund: 'switching', channel: 'body', defaultSeconds: 0.9, canCombineWith: [] },
    { id: 'ride', label: 'Ride', thirdPerson: 'rides', gerund: 'riding', channel: 'body', defaultSeconds: 3.0, canCombineWith: [] },
    { id: 'pet', label: 'Pet', thirdPerson: 'pets', gerund: 'petting', channel: 'body', defaultSeconds: 1.8, canCombineWith: [] },
    { id: 'wave', label: 'Wave', thirdPerson: 'waves to', gerund: 'waving', channel: 'body', defaultSeconds: 1.5, canCombineWith: [] },
    { id: 'talk', label: 'Talk to', thirdPerson: 'talks to', gerund: 'talking', channel: 'body', defaultSeconds: 2.5, canCombineWith: ['say'] },
    { id: 'dance', label: 'Dance', thirdPerson: 'dances', gerund: 'dancing', channel: 'body', defaultSeconds: 2.0, canCombineWith: ['say'] },
  ],
  characters: [
    {
      id: 'mia', label: 'Mia', category: 'Character', kind: 'character', width: 140, height: 280, walkSpeed: 380,
      primaryColor: '#2B45E8', accentColor: '#FF5A4F', frameCount: 1, canPerform: [],
      interactionPoints: [
        { id: 'wave_pt', action: 'wave', standOffset: { x: -220, y: 0 }, facing: 'right', radius: 400 },
        { id: 'talk_pt', action: 'talk', standOffset: { x: -150, y: 0 }, facing: 'right', radius: 260 },
        { id: 'give_pt', action: 'give', standOffset: { x: -120, y: 0 }, facing: 'right', radius: 220 },
      ],
    },
    {
      id: 'sam', label: 'Sam', category: 'Character', kind: 'character', width: 148, height: 295, walkSpeed: 350,
      primaryColor: '#FFD23F', accentColor: '#17203A', frameCount: 1, canPerform: [],
      interactionPoints: [
        { id: 'talk_pt', action: 'talk', standOffset: { x: -150, y: 0 }, facing: 'right', radius: 260 },
        { id: 'give_pt', action: 'give', standOffset: { x: -120, y: 0 }, facing: 'right', radius: 220 },
        { id: 'wave_pt', action: 'wave', standOffset: { x: -220, y: 0 }, facing: 'right', radius: 400 },
      ],
    },
    {
      id: 'pip_dog', label: 'Pip', category: 'Character', kind: 'animal', width: 120, height: 115, walkSpeed: 440,
      primaryColor: '#FF5A4F', accentColor: '#FFD23F', frameCount: 1, canPerform: [],
      interactionPoints: [{ id: 'pet_pt', action: 'pet', standOffset: { x: -105, y: 0 }, facing: 'right', radius: 200 }],
    },
  ],
  props: [
    {
      id: 'desk', label: 'Desk', category: 'Prop', kind: 'prop', width: 260, height: 175, walkSpeed: 0,
      primaryColor: '#2B45E8', accentColor: '#E9EEF2', frameCount: 1, canPerform: [],
      interactionPoints: [
        { id: 'desk_work', action: 'work', standOffset: { x: -135, y: 8 }, facing: 'right', radius: 240 },
        { id: 'desk_put_down', action: 'putDown', standOffset: { x: -125, y: 10 }, facing: 'right', radius: 220 },
      ],
    },
    {
      id: 'chair', label: 'Chair', category: 'Prop', kind: 'prop', width: 135, height: 170, walkSpeed: 0,
      primaryColor: '#FFD23F', accentColor: '#17203A', frameCount: 1, canPerform: [],
      interactionPoints: [{ id: 'chair_sit', action: 'sit', standOffset: { x: 0, y: 6 }, seatOffset: { x: 0, y: -68 }, facing: 'right', radius: 190 }],
    },
    {
      id: 'door', label: 'Door', category: 'Prop', kind: 'prop', width: 170, height: 330, walkSpeed: 0,
      primaryColor: '#FF5A4F', accentColor: '#FFD23F', frameCount: 1, canPerform: [],
      interactionPoints: [
        { id: 'door_leave', action: 'leave', standOffset: { x: -95, y: 10 }, facing: 'right', radius: 220 },
        { id: 'door_knock', action: 'knock', standOffset: { x: -105, y: 10 }, facing: 'right', radius: 220 },
      ],
    },
    {
      id: 'lamp', label: 'Lamp', category: 'Prop', kind: 'prop', width: 95, height: 265, walkSpeed: 0,
      primaryColor: '#FFD23F', accentColor: '#17203A', frameCount: 1, canPerform: [],
      interactionPoints: [{ id: 'lamp_switch', action: 'switchLamp', standOffset: { x: -95, y: 4 }, facing: 'right', radius: 200 }],
    },
    {
      id: 'ball', label: 'Ball', category: 'Prop', kind: 'prop', width: 64, height: 64, walkSpeed: 0,
      primaryColor: '#FFD23F', accentColor: '#FF5A4F', frameCount: 1, canPerform: [],
      interactionPoints: [
        { id: 'ball_kick', action: 'kick', standOffset: { x: -72, y: 0 }, facing: 'right', radius: 180 },
        { id: 'ball_pick_up', action: 'pickUp', standOffset: { x: -72, y: 0 }, facing: 'right', radius: 180 },
      ],
    },
    {
      id: 'cup', label: 'Mug', category: 'Prop', kind: 'prop', width: 54, height: 60, walkSpeed: 0,
      primaryColor: '#FF5A4F', accentColor: '#E9EEF2', frameCount: 1, canPerform: [],
      interactionPoints: [
        { id: 'cup_drink', action: 'drink', standOffset: { x: -75, y: 0 }, facing: 'right', radius: 170 },
        { id: 'cup_pick_up', action: 'pickUp', standOffset: { x: -75, y: 0 }, facing: 'right', radius: 170 },
      ],
    },
    {
      id: 'book', label: 'Book', category: 'Prop', kind: 'prop', width: 76, height: 62, walkSpeed: 0,
      primaryColor: '#2B45E8', accentColor: '#FFD23F', frameCount: 1, canPerform: [],
      interactionPoints: [{ id: 'book_read', action: 'read', standOffset: { x: -85, y: 0 }, facing: 'right', radius: 180 }],
    },
    {
      id: 'bike', label: 'Bike', category: 'Prop', kind: 'prop', width: 210, height: 145, walkSpeed: 0,
      primaryColor: '#FF5A4F', accentColor: '#17203A', frameCount: 1, canPerform: [],
      interactionPoints: [{ id: 'bike_ride', action: 'ride', standOffset: { x: 0, y: 0 }, facing: 'right', radius: 210 }],
    },
  ],
};

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear() { map.clear(); },
    getItem(k: string) { return map.get(k) ?? null; },
    key(i: number) { return Array.from(map.keys())[i] ?? null; },
    removeItem(k: string) { map.delete(k); },
    setItem(k: string, v: string) { map.set(k, v); },
  };
}

describe('SpriteGraph v2 pure TypeScript engine', () => {
  it('Bug #3: allows walking and talking at the same time (separate body and mouth channels)', () => {
    const project = createStarterProject();
    const story = compile(project, TEST_RULES);
    // Beat 1 is Mia walking to desk, Beat 2 is Mia saying "I have a brilliant idea!" with: 'previous'
    let walkingAndSpeakingSamples = 0;
    const samples = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4];
    for (const t of samples) {
      const f = evaluate(story, t);
      const mia = f.actors.find((a) => a.id === 'mia_1')!;
      expect(mia.bodyPose).toBe('walk');
      expect(mia.speechText).toBe('I have a brilliant idea!');
      if (mia.speaking && mia.mouthViseme !== 'X') {
        walkingAndSpeakingSamples++;
      }
    }
    expect(walkingAndSpeakingSamples).toBeGreaterThanOrEqual(4);
  });

  it('Bug #2: dragged prop stays where it is put across the entire playback', () => {
    const store = new ProjectStore(makeMemoryStorage());
    const before = JSON.parse(JSON.stringify(store.getState().project)) as Project;
    store.previewMoveActor('desk_1', { x: 740, y: 910 });
    store.commitDragSnapshot(before);

    const story = compile(store.getState().project, TEST_RULES);
    for (const t of [0, 1.5, 3.0, story.totalDuration]) {
      const f = evaluate(story, t);
      const desk = f.actors.find((a) => a.id === 'desk_1')!;
      expect(desk.foot.x).toBe(740);
      expect(desk.foot.y).toBe(910);
    }
  });

  it('Bug #7: hitTest matches where a character appears mid-scene, not their start position', () => {
    const project = createStarterProject();
    const story = compile(project, TEST_RULES);
    // At t=1.0s Mia has walked well right of her x=380 start
    const frame = evaluate(story, 1.0);
    const mia = frame.actors.find((a) => a.id === 'mia_1')!;
    expect(mia.foot.x).toBeGreaterThan(650);

    // Clicking Mia's current mid-scene torso hits Mia
    expect(hitTest(frame, mia.foot.x, mia.foot.y - 140)).toBe('mia_1');
    // Clicking Mia's old start position (380, 780) no longer hits Mia
    expect(hitTest(frame, 380, 780)).not.toBe('mia_1');
  });

  it('Bug #8: ProjectStore autosaves, survives reload, and supports undo/redo', () => {
    const mem = makeMemoryStorage();
    const store1 = new ProjectStore(mem);
    const initialCount = store1.getState().project.scenes[0].actors.length;

    store1.removeActor('lamp_1');
    expect(store1.getState().project.scenes[0].actors.length).toBe(initialCount - 1);

    // Simulated page reload reads from same storage
    const store2 = new ProjectStore(mem);
    expect(store2.getState().project.scenes[0].actors.length).toBe(initialCount - 1);

    // Undo and redo work cleanly
    store1.undo();
    expect(store1.getState().project.scenes[0].actors.length).toBe(initialCount);
    store1.redo();
    expect(store1.getState().project.scenes[0].actors.length).toBe(initialCount - 1);
  });

  it('is 100% deterministic: repeated evaluate() calls return identical FrameStates', () => {
    const project = createStarterProject();
    const story = compile(project, TEST_RULES);
    for (const t of [0, 0.75, 2.5, 4.1, story.totalDuration]) {
      const a = evaluate(story, t);
      const b = evaluate(story, t);
      expect(a).toEqual(b);
    }
  });

  it('handles all 15 required KG interactions cleanly', () => {
    const project: Project = {
      version: 2,
      title: 'All 15 interactions',
      format: '16:9',
      scenes: [{
        id: 'sc1',
        setting: 'office',
        timeOfDay: 0.5,
        actors: [
          { id: 'mia', assetId: 'mia', name: 'Mia', foot: { x: 200, y: 900 }, size: 1 },
          { id: 'sam', assetId: 'sam', name: 'Sam', foot: { x: 1600, y: 900 }, size: 1 },
          { id: 'pip', assetId: 'pip_dog', name: 'Pip', foot: { x: 400, y: 910 }, size: 1 },
          { id: 'desk', assetId: 'desk', name: 'Desk', foot: { x: 650, y: 890 }, size: 1 },
          { id: 'chair', assetId: 'chair', name: 'Chair', foot: { x: 820, y: 890 }, size: 1 },
          { id: 'door', assetId: 'door', name: 'Door', foot: { x: 1760, y: 880 }, size: 1 },
          { id: 'lamp', assetId: 'lamp', name: 'Lamp', foot: { x: 960, y: 880 }, size: 1 },
          { id: 'ball', assetId: 'ball', name: 'Ball', foot: { x: 1080, y: 920 }, size: 1 },
          { id: 'cup', assetId: 'cup', name: 'Mug', foot: { x: 520, y: 900 }, size: 1 },
          { id: 'book', assetId: 'book', name: 'Book', foot: { x: 1200, y: 900 }, size: 1 },
          { id: 'bike', assetId: 'bike', name: 'Bike', foot: { x: 1320, y: 930 }, size: 1 },
        ],
        beats: [
          { id: 'b1', actor: 'mia', do: 'work', target: 'desk', seconds: 1 },
          { id: 'b2', actor: 'mia', do: 'sit', target: 'chair', seconds: 1 },
          { id: 'b3', actor: 'mia', do: 'knock', target: 'door', seconds: 1 },
          { id: 'b4', actor: 'mia', do: 'pickUp', target: 'cup', seconds: 0.8 },
          { id: 'b5', actor: 'mia', do: 'putDown', target: 'desk', seconds: 0.8 },
          { id: 'b6', actor: 'mia', do: 'give', target: 'sam', seconds: 1 },
          { id: 'b7', actor: 'mia', do: 'kick', target: 'ball', seconds: 1 },
          { id: 'b8', actor: 'mia', do: 'drink', target: 'cup', seconds: 1 },
          { id: 'b9', actor: 'mia', do: 'read', target: 'book', seconds: 1 },
          { id: 'b10', actor: 'mia', do: 'switchLamp', target: 'lamp', seconds: 0.8 },
          { id: 'b11', actor: 'mia', do: 'ride', target: 'bike', seconds: 1.5 },
          { id: 'b12', actor: 'mia', do: 'pet', target: 'pip', seconds: 1 },
          { id: 'b13', actor: 'mia', do: 'wave', target: 'sam', seconds: 1 },
          { id: 'b14', actor: 'mia', do: 'talk', target: 'sam', seconds: 1 },
          { id: 'b15', actor: 'mia', do: 'leave', target: 'door', seconds: 1.2 },
        ],
      }],
    };
    const story = compile(project, TEST_RULES);
    expect(story.totalDuration).toBeGreaterThan(15);
    const endFrame = evaluate(story, story.totalDuration);
    // Lamp was toggled off, ball moved forward, Mia exited through door
    expect(endFrame.actors.find((a) => a.id === 'lamp')!.propState.lampOn).toBe(false);
    expect(endFrame.actors.find((a) => a.id === 'ball')!.foot.x).toBeGreaterThan(1150);
    expect(endFrame.actors.find((a) => a.id === 'mia')!.visible).toBe(false);
  });

  it('migrates legacy v1 scene JSON into v2 format and computes 9:16 / 1:1 virtual cameras', () => {
    const v1 = {
      duration: 5,
      entities: [
        { instanceId: 'bg1', assetId: 'bg_city_noir', x: 0, y: 0 },
        { instanceId: 'h1', assetId: 'hero_agent', name: 'Hero', x: 140, y: 405, endX: 500, endY: 405 },
      ],
    };
    const migrated = validateProject(v1);
    expect(migrated.version).toBe(2);
    expect(migrated.scenes[0].setting).toBe('city_street');
    expect(migrated.scenes[0].beats.length).toBe(1);

    migrated.format = '9:16';
    const fTall = evaluate(compile(migrated, TEST_RULES), 0.5);
    expect(fTall.camera.width).toBe(608);
    expect(fTall.camera.height).toBe(1080);

    migrated.format = '1:1';
    const fSq = evaluate(compile(migrated, TEST_RULES), 0.5);
    expect(fSq.camera.width).toBe(1080);
    expect(fSq.camera.height).toBe(1080);
  });
});
