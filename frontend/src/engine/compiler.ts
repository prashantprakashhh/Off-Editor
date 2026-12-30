/**
 * Pure scene compiler: turns a v2 Project + RulesBundle into a CompiledStory
 * with exact start/end times, foot paths, separate body & mouth channels,
 * prop state events, and audio track plan.
 * Zero React or DOM dependencies.
 */
import type {
  ActionRule,
  ActorAssetRule,
  AudioTrackPlan,
  BodyPose,
  BodySegment,
  CompiledScene,
  CompiledStory,
  Facing,
  InteractionPointRule,
  LipSyncCue,
  MouthSegment,
  MouthViseme,
  Project,
  PropStateEvent,
  RulesBundle,
  SettingRule,
  Vec2,
} from './types';

const SYNTH_VISEMES: MouthViseme[] = ['B', 'C', 'D', 'E', 'F', 'C', 'A'];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Generate natural mouth viseme cues for spoken text when no audio file is attached. */
export function synthesizeTextLipSync(text: string, durationSec: number): LipSyncCue[] {
  const clean = text.trim();
  if (!clean) {
    return [{ start: 0, end: durationSec, speaking: false, viseme: 'X' }];
  }
  const words = clean.split(/\s+/);
  const cues: LipSyncCue[] = [];
  const step = Math.max(0.08, durationSec / Math.max(1, words.length * 3));
  let t = 0;
  let idx = 0;
  while (t < durationSec) {
    const end = Math.min(durationSec, t + step);
    const isPause = idx % 5 === 4;
    cues.push({
      start: Number(t.toFixed(3)),
      end: Number(end.toFixed(3)),
      speaking: !isPause,
      viseme: isPause ? 'X' : SYNTH_VISEMES[idx % SYNTH_VISEMES.length],
    });
    t = end;
    idx++;
  }
  return cues;
}

export function estimateReadingSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Number(clamp(words / 2.6 + 0.5, 1.2, 12.0).toFixed(2));
}

function findInteractionPoint(
  targetAsset: ActorAssetRule | undefined,
  requestedAction: string
): InteractionPointRule | undefined {
  if (!targetAsset || targetAsset.interactionPoints.length === 0) return undefined;
  if (requestedAction === 'use') {
    return targetAsset.interactionPoints[0];
  }
  return targetAsset.interactionPoints.find((ip) => ip.action === requestedAction);
}

function fallbackAsset(assetId: string): ActorAssetRule {
  return {
    id: assetId,
    label: assetId,
    category: 'Prop',
    kind: 'prop',
    width: 140,
    height: 180,
    walkSpeed: 360,
    primaryColor: '#2B45E8',
    accentColor: '#FF5A4F',
    spriteFile: null,
    frameCount: 1,
    canPerform: [],
    interactionPoints: [],
  };
}

export function compile(project: Project, rules: RulesBundle): CompiledStory {
  const settingsMap = new Map<string, SettingRule>(rules.settings.map((s) => [s.id, s]));
  const actionsMap = new Map<string, ActionRule>(rules.actions.map((a) => [a.id, a]));
  const assetsMap = new Map<string, ActorAssetRule>(
    [...rules.characters, ...rules.props].map((a) => [a.id, a])
  );

  const defaultSetting: SettingRule = rules.settings[0] ?? {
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
  };

  const compiledScenes: CompiledScene[] = [];
  const audioTracks: AudioTrackPlan[] = [];
  let globalCursor = 0;

  for (const scene of project.scenes) {
    const setting = settingsMap.get(scene.setting) ?? defaultSetting;
    const actorAssets: Record<string, ActorAssetRule> = {};
    const currentFoot: Record<string, Vec2> = {};
    const currentFacing: Record<string, Facing> = {};
    const bodyTracks: Record<string, BodySegment[]> = {};
    const mouthTracks: Record<string, MouthSegment[]> = {};
    const propEvents: PropStateEvent[] = [];

    for (const actor of scene.actors) {
      const asset = assetsMap.get(actor.assetId) ?? fallbackAsset(actor.assetId);
      actorAssets[actor.id] = asset;
      currentFoot[actor.id] = { x: actor.foot.x, y: actor.foot.y };
      currentFacing[actor.id] = actor.facing ?? 'right';
      bodyTracks[actor.id] = [];
      mouthTracks[actor.id] = [];
    }

    const actorsById = new Map(scene.actors.map((a) => [a.id, a]));
    let sceneCursor = 0;
    let prevBeatStart = 0;
    let sceneEnd = 0;

    for (const beat of scene.beats) {
      const actor = actorsById.get(beat.actor);
      if (!actor) continue;
      const actorAsset = actorAssets[actor.id];
      const startTime = beat.with === 'previous' ? prevBeatStart : sceneCursor;
      let cursor = startTime;

      const targetActor = beat.target ? actorsById.get(beat.target) : undefined;
      const targetAsset = targetActor ? actorAssets[targetActor.id] : undefined;
      const targetFoot = targetActor ? currentFoot[targetActor.id] : undefined;

      // Resolve generic "use" to target's primary interaction action
      let actionId = beat.do;
      const ip = findInteractionPoint(targetAsset, actionId);
      if (actionId === 'use' && ip) {
        actionId = ip.action;
      }
      const actionRule = actionsMap.get(actionId);

      // MOUTH CHANNEL: "say" runs independently of body poses!
      if (actionId === 'say') {
        const text = beat.text ?? '';
        const dur = beat.audio?.duration
          ? beat.audio.duration
          : beat.seconds ?? estimateReadingSeconds(text);
        const cues: LipSyncCue[] =
          beat.audio && beat.audio.cues.length > 0
            ? beat.audio.cues
            : synthesizeTextLipSync(text, dur);

        mouthTracks[actor.id].push({
          beatId: beat.id,
          startTime: cursor,
          endTime: cursor + dur,
          text,
          bubbleStyle: beat.bubbleStyle,
          cues,
          audioFilename: beat.audio?.filename,
        });

        if (beat.audio?.filename) {
          audioTracks.push({
            filename: beat.audio.filename,
            startTime: globalCursor + cursor,
            volume: beat.audio.volume ?? 1.0,
            kind: 'voice',
          });
        }

        const beatEnd = cursor + dur;
        prevBeatStart = startTime;
        sceneCursor = Math.max(sceneCursor, beatEnd);
        sceneEnd = Math.max(sceneEnd, beatEnd);
        continue;
      }

      // BODY CHANNEL: WalkTo or interaction requiring walking into place
      const fromFoot = { ...currentFoot[actor.id] };
      let destFoot: Vec2 | null = null;
      let endFacing: Facing = currentFacing[actor.id];

      if (actionId === 'walkTo') {
        if (beat.to) {
          destFoot = {
            x: clamp(beat.to.x, 60, rules.world.width - 60),
            y: clamp(beat.to.y, setting.floorMinY, setting.floorMaxY),
          };
        } else if (targetActor && targetFoot) {
          const primaryIp = targetAsset?.interactionPoints[0];
          const offsetX = primaryIp
            ? primaryIp.standOffset.x
            : fromFoot.x <= targetFoot.x
              ? -150
              : 150;
          const offsetY = primaryIp ? primaryIp.standOffset.y : 0;
          destFoot = {
            x: clamp(targetFoot.x + offsetX, 60, rules.world.width - 60),
            y: clamp(targetFoot.y + offsetY, setting.floorMinY, setting.floorMaxY),
          };
        }

        if (destFoot) {
          const d = dist(fromFoot, destFoot);
          const speed = actorAsset.walkSpeed || rules.world.defaultWalkSpeed || 360;
          const walkDur = beat.seconds ?? Math.max(0.35, Number((d / speed).toFixed(2)));
          endFacing = destFoot.x < fromFoot.x ? 'left' : destFoot.x > fromFoot.x ? 'right' : currentFacing[actor.id];
          bodyTracks[actor.id].push({
            beatId: beat.id,
            startTime: cursor,
            endTime: cursor + walkDur,
            pose: 'walk',
            fromFoot,
            toFoot: destFoot,
            facing: endFacing,
            targetActorId: targetActor?.id,
            mood: beat.mood,
            walkDistance: d,
          });
          currentFoot[actor.id] = destFoot;
          currentFacing[actor.id] = endFacing;
          cursor += walkDur;
        }
      } else {
        // Interaction or standalone body action (work, sit, leave, knock, pickUp, putDown, give, kick, drink, read, switchLamp, ride, pet, wave, talk, dance, jump)
        if (targetActor && targetFoot && ip) {
          const standFoot: Vec2 = {
            x: clamp(targetFoot.x + ip.standOffset.x, 60, rules.world.width - 60),
            y: clamp(targetFoot.y + ip.standOffset.y, setting.floorMinY, setting.floorMaxY),
          };
          const d = dist(fromFoot, standFoot);
          if (d > 24) {
            const speed = actorAsset.walkSpeed || rules.world.defaultWalkSpeed || 360;
            const walkDur = Math.max(0.35, Number((d / speed).toFixed(2)));
            const walkFacing: Facing = standFoot.x < fromFoot.x ? 'left' : 'right';
            bodyTracks[actor.id].push({
              beatId: `${beat.id}_approach`,
              startTime: cursor,
              endTime: cursor + walkDur,
              pose: 'walk',
              fromFoot,
              toFoot: standFoot,
              facing: walkFacing,
              targetActorId: targetActor.id,
              walkDistance: d,
            });
            currentFoot[actor.id] = standFoot;
            cursor += walkDur;
          }
          endFacing = ip.facing;
        } else if (targetActor && targetFoot) {
          endFacing = targetFoot.x < currentFoot[actor.id].x ? 'left' : 'right';
        }

        const actDur = beat.seconds ?? actionRule?.defaultSeconds ?? 2.0;
        const startPos = { ...currentFoot[actor.id] };
        let endPos = { ...startPos };

        if (actionId === 'ride') {
          // Riding moves forward across the stage
          const rideDist = 420;
          endPos = {
            x: clamp(startPos.x + (endFacing === 'right' ? rideDist : -rideDist), 80, rules.world.width - 80),
            y: startPos.y,
          };
          if (targetActor) {
            currentFoot[targetActor.id] = { ...endPos };
          }
        }

        bodyTracks[actor.id].push({
          beatId: beat.id,
          startTime: cursor,
          endTime: cursor + actDur,
          pose: (actionId as BodyPose) || 'idle',
          fromFoot: startPos,
          toFoot: endPos,
          facing: endFacing,
          targetActorId: targetActor?.id,
          seatOffset: ip?.seatOffset,
          mood: beat.mood,
          walkDistance: dist(startPos, endPos),
          exitAfter: actionId === 'leave',
        });

        // Prop side-effect events
        if (targetActor) {
          if (actionId === 'switchLamp') {
            propEvents.push({ time: cursor + actDur * 0.4, propActorId: targetActor.id, kind: 'lampToggle', byActorId: actor.id });
          } else if (actionId === 'leave') {
            propEvents.push({ time: cursor, propActorId: targetActor.id, kind: 'doorOpen', byActorId: actor.id });
          } else if (actionId === 'kick') {
            propEvents.push({
              time: cursor + actDur * 0.35,
              propActorId: targetActor.id,
              kind: 'ballKick',
              byActorId: actor.id,
              deltaX: endFacing === 'right' ? 380 : -380,
            });
          } else if (actionId === 'pickUp') {
            propEvents.push({ time: cursor + actDur * 0.4, propActorId: targetActor.id, kind: 'pickUp', byActorId: actor.id });
          } else if (actionId === 'putDown') {
            propEvents.push({
              time: cursor + actDur * 0.5,
              propActorId: targetActor.id,
              kind: 'putDown',
              byActorId: actor.id,
              targetFoot: { x: targetFoot ? targetFoot.x : startPos.x + 60, y: startPos.y },
            });
          }
        }

        currentFoot[actor.id] = endPos;
        currentFacing[actor.id] = endFacing;
        cursor += actDur;
      }

      prevBeatStart = startTime;
      sceneCursor = Math.max(sceneCursor, cursor);
      sceneEnd = Math.max(sceneEnd, cursor);
    }

    const sceneDuration = Math.max(2.0, Number(sceneEnd.toFixed(2)));
    compiledScenes.push({
      sceneId: scene.id,
      setting,
      timeOfDay: scene.timeOfDay,
      transition: scene.transition,
      startTime: globalCursor,
      endTime: globalCursor + sceneDuration,
      actors: scene.actors,
      actorAssets,
      bodyTracks,
      mouthTracks,
      propEvents,
    });
    globalCursor += sceneDuration;
  }

  const totalDuration = Math.min(
    rules.world.maxDurationSeconds,
    Math.max(rules.world.minDurationSeconds, Number(globalCursor.toFixed(2)))
  );

  return {
    project,
    world: rules.world,
    totalDuration,
    scenes: compiledScenes,
    audioTracks,
  };
}
