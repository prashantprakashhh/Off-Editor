/**
 * Pure interaction helpers driven by RulesBundle:
 * - Magnetic drop snapping (ghost preview + auto-action when dragging a character near a prop)
 * - Verb wheel options for a tapped character
 * - Plain-language beat-to-sentence formatting
 * Zero React or DOM dependencies.
 */
import type {
  Actor,
  ActorAssetRule,
  Beat,
  BodyPose,
  Facing,
  RulesBundle,
  Scene,
  Vec2,
} from './types';

export interface MagneticSnap {
  targetId: string;
  targetName: string;
  action: string;
  label: string;
  pose: BodyPose;
  standFoot: Vec2;
  facing: Facing;
  distance: number;
}

export interface VerbWheelOption {
  id: string;
  label: string;
  action: string;
  pose: BodyPose;
  targetId?: string;
  targetName?: string;
  requiresText?: boolean;
  priority: number;
}

function getAssetMap(rules: RulesBundle): Map<string, ActorAssetRule> {
  return new Map([...rules.characters, ...rules.props].map((a) => [a.id, a]));
}

export function findMagneticSnap(
  draggedActor: Actor,
  candidateFoot: Vec2,
  scene: Scene,
  rules: RulesBundle
): MagneticSnap | null {
  const assets = getAssetMap(rules);
  const draggedAsset = assets.get(draggedActor.assetId);
  if (!draggedAsset || draggedAsset.category !== 'Character') return null;

  const actionsMap = new Map(rules.actions.map((a) => [a.id, a]));
  const setting = rules.settings.find((s) => s.id === scene.setting) ?? rules.settings[0];
  let best: MagneticSnap | null = null;

  for (const other of scene.actors) {
    if (other.id === draggedActor.id) continue;
    const otherAsset = assets.get(other.assetId);
    if (!otherAsset || otherAsset.interactionPoints.length === 0) continue;

    for (const ip of otherAsset.interactionPoints) {
      if (draggedAsset.canPerform.length > 0 && !draggedAsset.canPerform.includes(ip.action)) {
        continue;
      }
      const standX = Math.max(60, Math.min(rules.world.width - 60, other.foot.x + ip.standOffset.x));
      const standY = setting
        ? Math.max(setting.floorMinY, Math.min(setting.floorMaxY, other.foot.y + ip.standOffset.y))
        : other.foot.y + ip.standOffset.y;

      const dStand = Math.hypot(candidateFoot.x - standX, candidateFoot.y - standY);
      const dProp = Math.hypot(candidateFoot.x - other.foot.x, candidateFoot.y - other.foot.y);
      const dist = Math.min(dStand, dProp);

      if (dist <= ip.radius && (!best || dist < best.distance)) {
        const actRule = actionsMap.get(ip.action);
        const verb = actRule?.label ?? ip.action;
        best = {
          targetId: other.id,
          targetName: other.name,
          action: ip.action,
          label: `${verb} ${other.name}`,
          pose: ip.action as BodyPose,
          standFoot: { x: standX, y: standY },
          facing: ip.facing,
          distance: dist,
        };
      }
    }
  }
  return best;
}

export function getVerbWheelOptions(
  actor: Actor,
  currentFoot: Vec2,
  scene: Scene,
  rules: RulesBundle
): VerbWheelOption[] {
  const assets = getAssetMap(rules);
  const actorAsset = assets.get(actor.assetId);
  const actionsMap = new Map(rules.actions.map((a) => [a.id, a]));
  const options: VerbWheelOption[] = [];

  if (actorAsset && actorAsset.category === 'Character') {
    // 1) Contextual nearby prop & friend interactions (sorted closest first)
    const nearby: Array<{ opt: VerbWheelOption; dist: number }> = [];
    for (const other of scene.actors) {
      if (other.id === actor.id) continue;
      const otherAsset = assets.get(other.assetId);
      if (!otherAsset) continue;
      const dist = Math.hypot(currentFoot.x - other.foot.x, currentFoot.y - other.foot.y);
      for (const ip of otherAsset.interactionPoints) {
        if (actorAsset.canPerform.length > 0 && !actorAsset.canPerform.includes(ip.action)) {
          continue;
        }
        if (dist <= ip.radius * 2.2) {
          const rule = actionsMap.get(ip.action);
          const verb = rule?.label ?? ip.action;
          nearby.push({
            dist,
            opt: {
              id: `${ip.action}_${other.id}`,
              label: `${verb} ${other.name}`,
              action: ip.action,
              pose: ip.action as BodyPose,
              targetId: other.id,
              targetName: other.name,
              priority: 1,
            },
          });
        }
      }
    }
    nearby.sort((a, b) => a.dist - b.dist);
    for (const item of nearby.slice(0, 4)) {
      options.push(item.opt);
    }

    // 2) Core expressive actions always available
    options.push({
      id: 'say',
      label: 'Say...',
      action: 'say',
      pose: 'talk',
      requiresText: true,
      priority: 2,
    });
    if (actorAsset.canPerform.length === 0 || actorAsset.canPerform.includes('wave')) {
      options.push({ id: 'wave', label: 'Wave', action: 'wave', pose: 'wave', priority: 3 });
    }
    if (actorAsset.canPerform.length === 0 || actorAsset.canPerform.includes('dance')) {
      options.push({ id: 'dance', label: 'Dance', action: 'dance', pose: 'dance', priority: 4 });
    }
    if (actorAsset.canPerform.length === 0 || actorAsset.canPerform.includes('jump')) {
      options.push({ id: 'jump', label: 'Jump', action: 'jump', pose: 'jump', priority: 5 });
    }
  }

  return options.slice(0, 7);
}

export function beatToSentence(beat: Beat, scene: Scene, rules: RulesBundle): string {
  const actor = scene.actors.find((a) => a.id === beat.actor);
  const actorName = actor?.name ?? 'Someone';
  const target = beat.target ? scene.actors.find((a) => a.id === beat.target) : undefined;
  const actionRule = rules.actions.find((a) => a.id === beat.do);

  if (beat.do === 'say') {
    const line = beat.text?.trim() || '...';
    return `${actorName} says "${line}"`;
  }
  if (beat.do === 'walkTo') {
    if (target) return `${actorName} walks to ${target.name}`;
    return `${actorName} walks across`;
  }
  const verb = actionRule?.thirdPerson ?? beat.do;
  if (target) {
    return `${actorName} ${verb} ${target.name}`;
  }
  return `${actorName} ${verb}`;
}
