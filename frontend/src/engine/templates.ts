// 6 original finished story templates including the 15-second opening story
import type { Project } from './types';

export interface StoryTemplate {
  id: string;
  title: string;
  tagline: string;
  project: Project;
}

export const STORY_TEMPLATES: StoryTemplate[] = [
  {
    id: 'mias_big_idea',
    title: "Mia's big idea",
    tagline: 'A 15-second comedy in the sunny studio',
    project: {
      version: 2,
      title: "Mia's big idea",
      format: '16:9',
      music: 'pizzicato',
      scenes: [
        {
          id: 'scene_1',
          setting: 'office',
          timeOfDay: 0.65,
          transition: 'pageTurn',
          actors: [
            { id: 'desk_1', assetId: 'desk', name: 'Desk', foot: { x: 1180, y: 900 }, size: 1 },
            { id: 'lamp_1', assetId: 'lamp', name: 'Lamp', foot: { x: 1470, y: 880 }, size: 1 },
            { id: 'door_1', assetId: 'door', name: 'Door', foot: { x: 1740, y: 870 }, size: 1 },
            { id: 'mia_1', assetId: 'mia', name: 'Mia', foot: { x: 340, y: 920 }, size: 1, facing: 'right' },
            { id: 'sam_1', assetId: 'sam', name: 'Sam', foot: { x: 1580, y: 940 }, size: 1, facing: 'left' },
          ],
          beats: [
            { id: 'b1', actor: 'mia_1', do: 'walkTo', target: 'desk_1' },
            { id: 'b2', actor: 'mia_1', do: 'say', text: 'I invented a self-making sandwich!', bubbleStyle: 'paper', audio: null, with: 'previous' },
            { id: 'b3', actor: 'mia_1', do: 'work', target: 'desk_1', seconds: 2.2 },
            { id: 'b4', actor: 'sam_1', do: 'walkTo', target: 'mia_1' },
            { id: 'b5', actor: 'sam_1', do: 'say', text: 'Where is it?', bubbleStyle: 'comic', audio: null },
            { id: 'b6', actor: 'mia_1', do: 'say', text: 'It walked away for lunch!', bubbleStyle: 'shout', audio: null },
            { id: 'b7', actor: 'mia_1', do: 'dance', seconds: 2.0 },
            { id: 'b8', actor: 'sam_1', do: 'wave', target: 'mia_1', seconds: 1.5, with: 'previous' },
          ],
        },
      ],
    },
  },
  {
    id: 'lunch_break',
    title: 'Lunch break',
    tagline: 'Mia and Sam head out together',
    project: {
      version: 2,
      title: 'Lunch break',
      format: '16:9',
      music: 'marimba',
      scenes: [
        {
          id: 'scene_lunch',
          setting: 'office',
          timeOfDay: 0.55,
          transition: 'pageTurn',
          actors: [
            { id: 'desk_1', assetId: 'desk', name: 'Desk', foot: { x: 960, y: 900 }, size: 1 },
            { id: 'door_1', assetId: 'door', name: 'Door', foot: { x: 1700, y: 880 }, size: 1 },
            { id: 'mia_1', assetId: 'mia', name: 'Mia', foot: { x: 360, y: 910 }, size: 1, facing: 'right' },
            { id: 'sam_1', assetId: 'sam', name: 'Sam', foot: { x: 1450, y: 920 }, size: 1, facing: 'left' },
          ],
          beats: [
            { id: 'l1', actor: 'mia_1', do: 'walkTo', target: 'desk_1' },
            { id: 'l2', actor: 'mia_1', do: 'work', target: 'desk_1', seconds: 2.0 },
            { id: 'l3', actor: 'sam_1', do: 'walkTo', target: 'mia_1' },
            { id: 'l4', actor: 'sam_1', do: 'say', text: 'Lunch?', audio: null },
            { id: 'l5', actor: 'mia_1', do: 'say', text: 'Finally!', audio: null },
            { id: 'l6', actor: 'mia_1', do: 'leave', target: 'door_1' },
            { id: 'l7', actor: 'sam_1', do: 'leave', target: 'door_1', with: 'previous' },
          ],
        },
      ],
    },
  },
  {
    id: 'park_fetch',
    title: 'Park fetch',
    tagline: 'Pip chases a ball across Paper Park',
    project: {
      version: 2,
      title: 'Park fetch',
      format: '16:9',
      music: 'marimba',
      scenes: [
        {
          id: 'scene_park',
          setting: 'park',
          timeOfDay: 0.45,
          transition: 'iris',
          actors: [
            { id: 'mia_1', assetId: 'mia', name: 'Mia', foot: { x: 420, y: 920 }, size: 1 },
            { id: 'pip_1', assetId: 'pip_dog', name: 'Pip', foot: { x: 640, y: 930 }, size: 1 },
            { id: 'ball_1', assetId: 'ball', name: 'Ball', foot: { x: 860, y: 940 }, size: 1 },
            { id: 'bird_1', assetId: 'paper_bird', name: 'Paper Bird', foot: { x: 260, y: 260 }, size: 1 },
          ],
          beats: [
            { id: 'p1', actor: 'mia_1', do: 'pet', target: 'pip_1', seconds: 1.6 },
            { id: 'p2', actor: 'mia_1', do: 'say', text: 'Ready, Pip?', audio: null, with: 'previous' },
            { id: 'p3', actor: 'mia_1', do: 'kick', target: 'ball_1', seconds: 1.2 },
            { id: 'p4', actor: 'pip_1', do: 'walkTo', target: 'ball_1' },
            { id: 'p5', actor: 'pip_1', do: 'jump', seconds: 1.0 },
          ],
        },
      ],
    },
  },
  {
    id: 'science_demo',
    title: 'The science demo',
    tagline: 'A quick classroom explainer',
    project: {
      version: 2,
      title: 'The science demo',
      format: '16:9',
      music: 'waltz',
      scenes: [
        {
          id: 'scene_class',
          setting: 'classroom',
          timeOfDay: 0.5,
          transition: 'curtain',
          actors: [
            { id: 'nadia_1', assetId: 'nadia', name: 'Nadia', foot: { x: 560, y: 910 }, size: 1 },
            { id: 'leo_1', assetId: 'leo', name: 'Leo', foot: { x: 1260, y: 920 }, size: 1, facing: 'left' },
            { id: 'book_1', assetId: 'book', name: 'Book', foot: { x: 880, y: 910 }, size: 1 },
          ],
          beats: [
            { id: 's1', actor: 'nadia_1', do: 'read', target: 'book_1', seconds: 2.0 },
            { id: 's2', actor: 'nadia_1', do: 'say', text: 'Light travels faster than sound!', bubbleStyle: 'ribbon', audio: null, with: 'previous' },
            { id: 's3', actor: 'leo_1', do: 'say', text: 'That explains thunder!', bubbleStyle: 'thought', audio: null },
            { id: 's4', actor: 'leo_1', do: 'wave', target: 'nadia_1', seconds: 1.5 },
          ],
        },
      ],
    },
  },
  {
    id: 'midnight_lamp',
    title: 'Midnight lamp',
    tagline: 'A cozy night-time mystery',
    project: {
      version: 2,
      title: 'Midnight lamp',
      format: '16:9',
      music: 'tiptoe',
      scenes: [
        {
          id: 'scene_night',
          setting: 'library',
          timeOfDay: 0.12,
          transition: 'slide',
          actors: [
            { id: 'sam_1', assetId: 'sam', name: 'Sam', foot: { x: 420, y: 920 }, size: 1 },
            { id: 'lamp_1', assetId: 'lamp', name: 'Lamp', foot: { x: 960, y: 890 }, size: 1 },
            { id: 'chair_1', assetId: 'chair', name: 'Chair', foot: { x: 1260, y: 900 }, size: 1 },
          ],
          beats: [
            { id: 'n1', actor: 'sam_1', do: 'switchLamp', target: 'lamp_1' },
            { id: 'n2', actor: 'sam_1', do: 'say', text: 'Who turned out the lights?', bubbleStyle: 'whisper', audio: null },
            { id: 'n3', actor: 'sam_1', do: 'switchLamp', target: 'lamp_1' },
            { id: 'n4', actor: 'sam_1', do: 'sit', target: 'chair_1', seconds: 2.0 },
          ],
        },
      ],
    },
  },
  {
    id: 'bike_race',
    title: 'Paper street ride',
    tagline: 'Cruising across Paper Street at sunset',
    project: {
      version: 2,
      title: 'Paper street ride',
      format: '16:9',
      music: 'pizzicato',
      scenes: [
        {
          id: 'scene_street',
          setting: 'city_street',
          timeOfDay: 0.78,
          transition: 'pageTurn',
          actors: [
            { id: 'mia_1', assetId: 'mia', name: 'Mia', foot: { x: 380, y: 930 }, size: 1 },
            { id: 'bike_1', assetId: 'bike', name: 'Bike', foot: { x: 640, y: 930 }, size: 1 },
            { id: 'sam_1', assetId: 'sam', name: 'Sam', foot: { x: 1480, y: 910 }, size: 1, facing: 'left' },
          ],
          beats: [
            { id: 'r1', actor: 'mia_1', do: 'ride', target: 'bike_1', seconds: 2.8 },
            { id: 'r2', actor: 'mia_1', do: 'say', text: 'Watch this!', bubbleStyle: 'shout', audio: null, with: 'previous' },
            { id: 'r3', actor: 'sam_1', do: 'wave', target: 'mia_1', seconds: 1.5 },
          ],
        },
      ],
    },
  },
];
