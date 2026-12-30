/**
 * Pure deterministic evaluator: evaluate(story, timeSeconds) -> FrameState.
 * Same input ALWAYS produces the exact same FrameState (preview, thumbnails,
 * click hit-testing, and export all share this function).
 * Zero React or DOM dependencies.
 */
import type {
  ActorFrameState,
  BodyPose,
  CameraFrame,
  CompiledScene,
  CompiledStory,
  Facing,
  FrameState,
  Mood,
  MouthViseme,
  Vec2,
} from './types';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function computePerspectiveScale(footY: number, floorMinY: number, floorMaxY: number, farScale: number, nearScale: number): number {
  const span = Math.max(1, floorMaxY - floorMinY);
  const ratio = clamp((footY - floorMinY) / span, 0, 1);
  return lerp(farScale, nearScale, ratio);
}

function findSceneAt(story: CompiledStory, time: number): CompiledScene {
  for (const sc of story.scenes) {
    if (time >= sc.startTime && time <= sc.endTime) {
      return sc;
    }
  }
  return story.scenes[story.scenes.length - 1];
}

function computeCamera(
  format: CompiledStory['project']['format'],
  worldW: number,
  worldH: number,
  focusX: number
): CameraFrame {
  if (format === '16:9') {
    return { x: 0, y: 0, width: worldW, height: worldH };
  }
  const cropW = format === '9:16' ? Math.round((worldH * 9) / 16) : worldH;
  const maxX = Math.max(0, worldW - cropW);
  const cx = clamp(Math.round(focusX - cropW / 2), 0, maxX);
  return { x: cx, y: 0, width: cropW, height: worldH };
}

export function evaluate(story: CompiledStory, timeSeconds: number): FrameState {
  const tClamped = clamp(timeSeconds, 0, story.totalDuration);
  const scene = findSceneAt(story, tClamped);
  const localT = clamp(tClamped - scene.startTime, 0, scene.endTime - scene.startTime);

  // Track prop states up to localT
  const lampOnMap = new Map<string, boolean>();
  const doorOpenMap = new Map<string, number>();
  const ballOffsetMap = new Map<string, number>();
  const heldByMap = new Map<string, string | null>();

  for (const ev of scene.propEvents) {
    if (ev.time > localT) continue;
    if (ev.kind === 'lampToggle') {
      lampOnMap.set(ev.propActorId, !(lampOnMap.get(ev.propActorId) ?? true));
    } else if (ev.kind === 'doorOpen') {
      const dt = localT - ev.time;
      const openVal = dt < 0.4 ? dt / 0.4 : dt < 1.4 ? 1 : Math.max(0, 1 - (dt - 1.4) / 0.4);
      doorOpenMap.set(ev.propActorId, openVal);
    } else if (ev.kind === 'ballKick') {
      const dt = clamp((localT - ev.time) / 0.9, 0, 1);
      const eased = 1 - Math.pow(1 - dt, 3);
      ballOffsetMap.set(ev.propActorId, (ballOffsetMap.get(ev.propActorId) ?? 0) + (ev.deltaX ?? 350) * eased);
    } else if (ev.kind === 'pickUp') {
      heldByMap.set(ev.propActorId, ev.byActorId);
    } else if (ev.kind === 'putDown') {
      heldByMap.set(ev.propActorId, null);
    }
  }

  const evaluatedActors: ActorFrameState[] = [];
  let focusXSum = 0;
  let focusCount = 0;

  // First pass: evaluate characters & animals so held props can follow them
  const actorFootById = new Map<string, Vec2>();

  for (const actor of scene.actors) {
    const asset = scene.actorAssets[actor.id];
    const bodySegs = scene.bodyTracks[actor.id] ?? [];
    const mouthSegs = scene.mouthTracks[actor.id] ?? [];

    let foot: Vec2 = { x: actor.foot.x, y: actor.foot.y };
    let facing: Facing = actor.facing ?? 'right';
    let bodyPose: BodyPose = 'idle';
    let bodyPhase = localT;
    let mood: Mood = actor.mood ?? 'neutral';
    let visible = true;

    // Evaluate body channel
    for (const seg of bodySegs) {
      if (localT < seg.startTime) break;
      if (localT >= seg.startTime && localT <= seg.endTime) {
        const dur = Math.max(0.001, seg.endTime - seg.startTime);
        const u = clamp((localT - seg.startTime) / dur, 0, 1);
        const e = seg.pose === 'walk' || seg.pose === 'ride' ? u : smoothstep(u);
        foot = {
          x: lerp(seg.fromFoot.x, seg.toFoot.x, e),
          y: lerp(seg.fromFoot.y, seg.toFoot.y, e),
        };
        if (seg.seatOffset) {
          foot = { x: foot.x + seg.seatOffset.x * 0.25, y: foot.y };
        }
        facing = seg.facing;
        bodyPose = seg.pose;
        // Walk cycle phase proportional to distance travelled so feet never slide
        bodyPhase = seg.pose === 'walk' ? (seg.walkDistance * u) / 95 : (localT - seg.startTime);
        if (seg.mood) mood = seg.mood;
        if (seg.exitAfter && u >= 0.95) {
          visible = false;
        }
        break;
      } else {
        // Past segment: remain at its end foot and facing
        foot = { x: seg.toFoot.x, y: seg.toFoot.y };
        facing = seg.facing;
        if (seg.mood) mood = seg.mood;
        if (seg.exitAfter) {
          visible = false;
        }
      }
    }

    // Airborne props float smoothly in sky
    if (asset.kind === 'flying') {
      foot = {
        x: ((actor.foot.x + localT * 180) % (story.world.width + 160)) - 80,
        y: actor.foot.y + Math.sin(localT * 3.5) * 28,
      };
      facing = 'right';
    }

    // Ball kick offset
    const ballDx = ballOffsetMap.get(actor.id);
    if (ballDx) {
      foot = {
        x: clamp(foot.x + ballDx, 40, story.world.width - 40),
        y: foot.y,
      };
    }

    // Evaluate mouth channel (completely independent of body channel!)
    let mouthViseme: MouthViseme = 'X';
    let speaking = false;
    let speechText: string | null = null;
    let bubbleStyle: ActorFrameState['bubbleStyle'] = 'paper';

    for (const mseg of mouthSegs) {
      if (localT >= mseg.startTime && localT <= mseg.endTime) {
        speechText = mseg.text || null;
        bubbleStyle = mseg.bubbleStyle ?? 'paper';
        const relT = localT - mseg.startTime;
        for (const cue of mseg.cues) {
          if (relT >= cue.start && relT <= cue.end) {
            mouthViseme = cue.viseme;
            speaking = cue.speaking;
            break;
          }
        }
        break;
      }
    }

    actorFootById.set(actor.id, foot);

    const persp =
      asset.kind === 'flying'
        ? 1.0
        : computePerspectiveScale(
            foot.y,
            scene.setting.floorMinY,
            scene.setting.floorMaxY,
            scene.setting.farScale,
            scene.setting.nearScale
          );
    const scale = actor.size * persp;
    const w = asset.width * scale;
    const h = asset.height * scale;

    // Track focus for 9:16 / 1:1 virtual camera
    if (visible && (asset.kind === 'character' || asset.kind === 'animal')) {
      const weight = bodyPose !== 'idle' || speaking ? 3 : 1;
      focusXSum += foot.x * weight;
      focusCount += weight;
    }

    evaluatedActors.push({
      id: actor.id,
      assetId: actor.assetId,
      name: actor.name,
      kind: asset.kind,
      foot,
      scale,
      width: w,
      height: h,
      facing,
      depth: asset.kind === 'flying' ? -1000 + foot.y : foot.y,
      bodyPose,
      bodyPhase,
      mouthViseme,
      speaking,
      speechText,
      bubbleStyle,
      mood,
      visible,
      primaryColor: asset.primaryColor,
      accentColor: asset.accentColor,
      spriteFile: asset.spriteFile,
      frameCount: asset.frameCount,
      propState: {
        lampOn: lampOnMap.get(actor.id) ?? true,
        doorOpen: doorOpenMap.get(actor.id) ?? 0,
        heldBy: heldByMap.get(actor.id) ?? null,
      },
      bounds: {
        x: foot.x - w / 2,
        y: foot.y - h,
        width: w,
        height: h,
      },
    });
  }

  // Second pass: attach any held props to their carrier's hand
  for (const a of evaluatedActors) {
    if (a.propState.heldBy) {
      const carrierFoot = actorFootById.get(a.propState.heldBy);
      if (carrierFoot) {
        a.foot = { x: carrierFoot.x + 48, y: carrierFoot.y - 110 };
        a.depth = carrierFoot.y + 1;
        a.bounds = {
          x: a.foot.x - a.width / 2,
          y: a.foot.y - a.height,
          width: a.width,
          height: a.height,
        };
      }
    }
  }

  // Depth sort back-to-front by foot Y
  evaluatedActors.sort((a, b) => a.depth - b.depth);

  const focusX = focusCount > 0 ? focusXSum / focusCount : story.world.width / 2;
  const camera = computeCamera(story.project.format, story.world.width, story.world.height, focusX);

  // Compute scene transition overlay during first 0.55s of scenes after the first
  let transitionOverlay: FrameState['transitionOverlay'] = null;
  if (story.scenes.length > 1 && scene.startTime > 0 && localT < 0.55) {
    transitionOverlay = {
      kind: scene.transition ?? 'pageTurn',
      progress: clamp(localT / 0.55, 0, 1),
    };
  }

  return {
    time: tClamped,
    sceneId: scene.sceneId,
    setting: scene.setting,
    timeOfDay: scene.timeOfDay,
    worldWidth: story.world.width,
    worldHeight: story.world.height,
    format: story.project.format,
    camera,
    actors: evaluatedActors,
    transitionOverlay,
  };
}
