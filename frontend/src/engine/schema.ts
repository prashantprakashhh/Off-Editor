/**
 * Versioned v2 project JSON validator, v1 -> v2 migration, and starter story.
 * Pure TypeScript — zero React or DOM dependencies.
 */
import type { AspectFormat, Beat, Project, Scene } from './types';

function makeId(prefix: string, idx: number): string {
  return `${prefix}_${idx}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createStarterProject(): Project {
  return {
    version: 2,
    title: "Mia's big idea",
    format: '16:9',
    scenes: [
      {
        id: 'scene_1',
        setting: 'office',
        timeOfDay: 0.65,
        actors: [
          { id: 'desk_1', assetId: 'desk', name: 'Desk', foot: { x: 1220, y: 900 }, size: 1 },
          { id: 'lamp_1', assetId: 'lamp', name: 'Lamp', foot: { x: 1520, y: 880 }, size: 1 },
          { id: 'mia_1', assetId: 'mia', name: 'Mia', foot: { x: 380, y: 920 }, size: 1, facing: 'right' },
          { id: 'sam_1', assetId: 'sam', name: 'Sam', foot: { x: 1680, y: 930 }, size: 1, facing: 'left' },
        ],
        beats: [
          { id: 'beat_1', actor: 'mia_1', do: 'walkTo', target: 'desk_1' },
          { id: 'beat_2', actor: 'mia_1', do: 'say', text: 'I have a brilliant idea!', audio: null, with: 'previous' },
          { id: 'beat_3', actor: 'mia_1', do: 'work', target: 'desk_1', seconds: 2.2 },
          { id: 'beat_4', actor: 'sam_1', do: 'walkTo', target: 'mia_1' },
          { id: 'beat_5', actor: 'sam_1', do: 'say', text: 'Show me!', audio: null },
          { id: 'beat_6', actor: 'mia_1', do: 'dance', seconds: 2.0 },
        ],
      },
    ],
  };
}

export function validateProject(raw: unknown): Project {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Project file is empty or unreadable.');
  }
  const obj = raw as Record<string, unknown>;

  // Support migrating legacy v1 scene format automatically
  if (obj.version !== 2 && Array.isArray(obj.entities)) {
    return migrateV1ToV2(obj);
  }

  if (obj.version !== 2) {
    throw new Error(`Unsupported project version: ${String(obj.version)}`);
  }

  const format = (['16:9', '9:16', '1:1'].includes(String(obj.format)) ? obj.format : '16:9') as AspectFormat;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Untitled story';

  if (!Array.isArray(obj.scenes) || obj.scenes.length === 0) {
    throw new Error('Project must contain at least one scene.');
  }

  const scenes: Scene[] = obj.scenes.map((scRaw, scIdx) => {
    const sc = (scRaw && typeof scRaw === 'object' ? scRaw : {}) as Record<string, unknown>;
    const actorsRaw = Array.isArray(sc.actors) ? sc.actors : [];
    const beatsRaw = Array.isArray(sc.beats) ? sc.beats : [];

    const actors = actorsRaw.map((aRaw, aIdx) => {
      const a = (aRaw && typeof aRaw === 'object' ? aRaw : {}) as Record<string, unknown>;
      const footRaw = (a.foot && typeof a.foot === 'object' ? a.foot : {}) as Record<string, unknown>;
      return {
        id: typeof a.id === 'string' && a.id ? a.id : makeId('actor', aIdx),
        assetId: typeof a.assetId === 'string' && a.assetId ? a.assetId : 'mia',
        name: typeof a.name === 'string' && a.name ? a.name : 'Character',
        foot: {
          x: Number.isFinite(Number(footRaw.x)) ? Number(footRaw.x) : 400,
          y: Number.isFinite(Number(footRaw.y)) ? Number(footRaw.y) : 900,
        },
        size: Number.isFinite(Number(a.size)) && Number(a.size) > 0 ? Number(a.size) : 1,
        facing: a.facing === 'left' ? ('left' as const) : a.facing === 'right' ? ('right' as const) : undefined,
        mood: typeof a.mood === 'string' ? (a.mood as Scene['actors'][number]['mood']) : undefined,
      };
    });

    const beats: Beat[] = beatsRaw.map((bRaw, bIdx) => {
      const b = (bRaw && typeof bRaw === 'object' ? bRaw : {}) as Record<string, unknown>;
      const toRaw = b.to && typeof b.to === 'object' ? (b.to as Record<string, unknown>) : null;
      return {
        id: typeof b.id === 'string' && b.id ? b.id : makeId('beat', bIdx),
        actor: typeof b.actor === 'string' ? b.actor : (actors[0]?.id ?? ''),
        do: typeof b.do === 'string' ? b.do : 'wave',
        target: typeof b.target === 'string' ? b.target : undefined,
        to: toRaw && Number.isFinite(Number(toRaw.x)) && Number.isFinite(Number(toRaw.y))
          ? { x: Number(toRaw.x), y: Number(toRaw.y) }
          : undefined,
        text: typeof b.text === 'string' ? b.text : undefined,
        audio: b.audio && typeof b.audio === 'object' ? (b.audio as Beat['audio']) : null,
        seconds: Number.isFinite(Number(b.seconds)) && Number(b.seconds) > 0 ? Number(b.seconds) : undefined,
        with: b.with === 'previous' ? 'previous' : undefined,
        mood: typeof b.mood === 'string' ? (b.mood as Beat['mood']) : undefined,
      };
    });

    return {
      id: typeof sc.id === 'string' && sc.id ? sc.id : makeId('scene', scIdx),
      setting: typeof sc.setting === 'string' && sc.setting ? sc.setting : 'office',
      timeOfDay: Number.isFinite(Number(sc.timeOfDay)) ? Math.max(0, Math.min(1, Number(sc.timeOfDay))) : 0.65,
      actors,
      beats,
    };
  });

  return { version: 2, title, format, scenes };
}

/** Migrate a legacy v1 (960x540) scene payload into a v2 (1920x1080 foot-point) project. */
export function migrateV1ToV2(v1: Record<string, unknown>): Project {
  const entities = Array.isArray(v1.entities) ? (v1.entities as Record<string, unknown>[]) : [];
  let setting = 'office';
  const actors: Scene['actors'] = [];
  const beats: Beat[] = [];

  const assetMap: Record<string, string> = {
    hero_agent: 'mia',
    partner_agent: 'sam',
    desk_laptop: 'desk',
    prop_streetlamp: 'lamp',
    bird_pigeon: 'paper_bird',
  };

  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    const assetId = String(e.assetId ?? '');
    if (assetId === 'bg_city_noir') {
      setting = 'city_street';
      continue;
    }
    if (assetId === 'bg_office_studio') {
      setting = 'office';
      continue;
    }
    const mappedAsset = assetMap[assetId] ?? assetId;
    const id = String(e.instanceId || `actor_${i}`);
    // Convert 960x540 top-left into 1920x1080 foot-point
    const fx = Math.round(Number(e.x ?? 200) * 2 + 64);
    const fy = Math.min(1020, Math.max(720, Math.round(Number(e.y ?? 405) * 2 + 120)));
    actors.push({
      id,
      assetId: mappedAsset,
      name: String(e.name || mappedAsset),
      foot: { x: fx, y: fy },
      size: Number(e.scale ?? 1) || 1,
    });
    const ex = e.endX != null ? Math.round(Number(e.endX) * 2 + 64) : fx;
    const ey = e.endY != null ? Math.min(1020, Math.max(720, Math.round(Number(e.endY) * 2 + 120))) : fy;
    if (Math.hypot(ex - fx, ey - fy) > 10) {
      beats.push({
        id: `migrated_walk_${i}`,
        actor: id,
        do: 'walkTo',
        to: { x: ex, y: ey },
      });
    }
  }

  return {
    version: 2,
    title: 'Imported v1 story',
    format: '16:9',
    scenes: [
      {
        id: 'scene_1',
        setting,
        timeOfDay: 0.7,
        actors,
        beats,
      },
    ],
  };
}
