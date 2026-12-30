import { describe, expect, it } from 'vitest';
import { compile, evaluate, findMagneticSnap, getVerbWheelOptions } from '../index';
import { parseSentence } from '../sentenceParser';
import { STORY_TEMPLATES } from '../templates';
import type { Project, RulesBundle } from '../types';

const RULES: RulesBundle = {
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
    { id: 'say', label: 'Say', thirdPerson: 'says', gerund: 'talking', channel: 'mouth', defaultSeconds: 2, canCombineWith: ['walkTo', 'work'] },
    { id: 'work', label: 'Work', thirdPerson: 'works at', gerund: 'working', channel: 'body', defaultSeconds: 2.5, canCombineWith: ['say'] },
    { id: 'leave', label: 'Leave', thirdPerson: 'leaves through', gerund: 'leaving', channel: 'body', defaultSeconds: 1.8, canCombineWith: [] },
    { id: 'wave', label: 'Wave', thirdPerson: 'waves to', gerund: 'waving', channel: 'body', defaultSeconds: 1.5, canCombineWith: [] },
  ],
  characters: [
    {
      id: 'mia', label: 'Mia', category: 'Character', kind: 'character', width: 140, height: 280, walkSpeed: 380,
      primaryColor: '#2B45E8', accentColor: '#FF5A4F', frameCount: 1, canPerform: ['walkTo', 'say', 'work', 'leave', 'wave'],
      interactionPoints: [{ id: 'w', action: 'wave', standOffset: { x: -200, y: 0 }, facing: 'right', radius: 360 }],
    },
    {
      id: 'sam', label: 'Sam', category: 'Character', kind: 'character', width: 148, height: 295, walkSpeed: 350,
      primaryColor: '#FFD23F', accentColor: '#17203A', frameCount: 1, canPerform: ['walkTo', 'say', 'work', 'leave', 'wave'],
      interactionPoints: [{ id: 'w', action: 'wave', standOffset: { x: -200, y: 0 }, facing: 'right', radius: 360 }],
    },
  ],
  props: [
    {
      id: 'desk', label: 'Desk', category: 'Prop', kind: 'prop', width: 260, height: 175, walkSpeed: 0,
      primaryColor: '#2B45E8', accentColor: '#E9EEF2', frameCount: 1, canPerform: [],
      interactionPoints: [{ id: 'dw', action: 'work', standOffset: { x: -135, y: 8 }, facing: 'right', radius: 240 }],
    },
    {
      id: 'door', label: 'Door', category: 'Prop', kind: 'prop', width: 170, height: 330, walkSpeed: 0,
      primaryColor: '#FF5A4F', accentColor: '#FFD23F', frameCount: 1, canPerform: [],
      interactionPoints: [{ id: 'dl', action: 'leave', standOffset: { x: -95, y: 10 }, facing: 'right', radius: 220 }],
    },
  ],
};

describe('Phase 3-5 interactions, sentence grammar, and templates', () => {
  it('parses the full 6-line acceptance script into a valid, compiled story', () => {
    const project: Project = {
      version: 2,
      title: 'Lunch script',
      format: '16:9',
      scenes: [{
        id: 'sc1',
        setting: 'office',
        timeOfDay: 0.6,
        actors: [
          { id: 'desk_1', assetId: 'desk', name: 'Desk', foot: { x: 960, y: 900 }, size: 1 },
          { id: 'door_1', assetId: 'door', name: 'Door', foot: { x: 1720, y: 880 }, size: 1 },
          { id: 'mia_1', assetId: 'mia', name: 'Mia', foot: { x: 320, y: 910 }, size: 1 },
          { id: 'sam_1', assetId: 'sam', name: 'Sam', foot: { x: 1460, y: 920 }, size: 1 },
        ],
        beats: [],
      }],
    };

    const scriptLines = [
      'Mia walks to the desk',
      'Mia works for 2 seconds',
      'Sam walks to Mia',
      'Sam says "Lunch?"',
      'Mia says "Finally!"',
      'Mia and Sam leave',
    ];

    for (const line of scriptLines) {
      const parsed = parseSentence(line, project.scenes[0], RULES);
      expect(parsed.ok, `Failed on "${line}"`).toBe(true);
      if (parsed.ok) {
        project.scenes[0].beats.push(...parsed.beats);
      }
    }

    // 6 lines -> 7 beats ("Mia and Sam leave" creates 2 parallel beats)
    expect(project.scenes[0].beats.length).toBe(7);
    expect(project.scenes[0].beats[6].with).toBe('previous');

    const story = compile(project, RULES);
    expect(story.totalDuration).toBeGreaterThan(8);

    // At the end, both Mia and Sam have exited through the door
    const endFrame = evaluate(story, story.totalDuration);
    expect(endFrame.actors.find((a) => a.id === 'mia_1')!.visible).toBe(false);
    expect(endFrame.actors.find((a) => a.id === 'sam_1')!.visible).toBe(false);
  });

  it('offers 3 closest suggestions when a sentence is not understood', () => {
    const sc = STORY_TEMPLATES[0].project.scenes[0];
    const res = parseSentence('Mia teleports to Mars', sc, RULES);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.suggestions.length).toBe(3);
    }
  });

  it('finds magnetic snap near Desk and populates verb wheel options', () => {
    const sc = STORY_TEMPLATES[0].project.scenes[0];
    const mia = sc.actors.find((a) => a.id === 'mia_1')!;
    const snap = findMagneticSnap(mia, { x: 1080, y: 905 }, sc, RULES);
    expect(snap).not.toBeNull();
    expect(snap?.action).toBe('work');

    const wheel = getVerbWheelOptions(mia, { x: 1080, y: 905 }, sc, RULES);
    expect(wheel.some((w) => w.action === 'work')).toBe(true);
    expect(wheel.some((w) => w.action === 'say')).toBe(true);
  });

  it('ships 6 complete story templates that all compile cleanly', () => {
    expect(STORY_TEMPLATES.length).toBe(6);
    for (const tpl of STORY_TEMPLATES) {
      const story = compile(tpl.project, RULES);
      expect(story.totalDuration).toBeGreaterThan(2);
    }
  });
});
