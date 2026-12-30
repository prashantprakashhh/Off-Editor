// Fixed KG-fed sentence grammar parser and autocomplete (zero AI)
import type { Actor, Beat, RulesBundle, Scene } from './types';

export interface ParseSuccess {
  ok: true;
  beats: Beat[];
  summary: string;
}

export interface ParseFailure {
  ok: false;
  message: string;
  suggestions: string[];
}

export type ParseResult = ParseSuccess | ParseFailure;

const VERB_PATTERNS: Array<{ pattern: RegExp; action: string }> = [
  { pattern: /^(?:walks?\s+to|goes?\s+to|moves?\s+to|heads?\s+to)\b/i, action: 'walkTo' },
  { pattern: /^(?:says?|speaks?|shouts?|whispers?)\b/i, action: 'say' },
  { pattern: /^(?:works?(?:\s+at|\s+on)?|types?(?:\s+at|\s+on)?)\b/i, action: 'work' },
  { pattern: /^(?:sits?(?:\s+on|\s+in)?)\b/i, action: 'sit' },
  { pattern: /^(?:leaves?(?:\s+through)?|exits?(?:\s+through)?|opens?\s+(?:the\s+)?door\s+and\s+leaves?)\b/i, action: 'leave' },
  { pattern: /^(?:knocks?(?:\s+on)?)\b/i, action: 'knock' },
  { pattern: /^(?:picks?\s+up|grabs?|takes?)\b/i, action: 'pickUp' },
  { pattern: /^(?:puts?\s+down(?:\s+on)?|drops?(?:\s+on)?|sets?\s+down(?:\s+on)?)\b/i, action: 'putDown' },
  { pattern: /^(?:gives?(?:\s+to)?|hands?(?:\s+to)?)\b/i, action: 'give' },
  { pattern: /^(?:kicks?)\b/i, action: 'kick' },
  { pattern: /^(?:drinks?(?:\s+from)?|sips?(?:\s+from)?)\b/i, action: 'drink' },
  { pattern: /^(?:reads?)\b/i, action: 'read' },
  { pattern: /^(?:switches?(?:\s+on|\s+off)?|turns?\s+(?:on|off)|toggles?)\b/i, action: 'switchLamp' },
  { pattern: /^(?:rides?)\b/i, action: 'ride' },
  { pattern: /^(?:pets?|pats?)\b/i, action: 'pet' },
  { pattern: /^(?:waves?(?:\s+to|\s+at)?)\b/i, action: 'wave' },
  { pattern: /^(?:talks?(?:\s+to|\s+with)?|chats?(?:\s+to|\s+with)?)\b/i, action: 'talk' },
  { pattern: /^(?:dances?)\b/i, action: 'dance' },
  { pattern: /^(?:jumps?|hops?|leaps?)\b/i, action: 'jump' },
];

function makeBeatId(idx = 0): string {
  return `beat_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/^the\s+/i, '').replace(/[.!?]+$/, '').trim();
}

function findActorByName(nameRaw: string, actors: Actor[]): Actor | undefined {
  const target = norm(nameRaw);
  if (!target) return undefined;
  return (
    actors.find((a) => norm(a.name) === target) ??
    actors.find((a) => norm(a.assetId) === target) ??
    actors.find((a) => norm(a.name).startsWith(target))
  );
}

function findTargetForAction(
  targetRaw: string,
  action: string,
  actors: Actor[],
  rules: RulesBundle,
  excludeIds: Set<string>
): Actor | undefined {
  const clean = norm(targetRaw);
  if (clean) {
    const exact = findActorByName(clean, actors.filter((a) => !excludeIds.has(a.id)));
    if (exact) return exact;
  }
  // Auto-pick matching prop on stage for implicit targets like "Mia works for 2 seconds" or "Mia and Sam leave"
  const assetMap = new Map([...rules.characters, ...rules.props].map((a) => [a.id, a]));
  return actors.find((a) => {
    if (excludeIds.has(a.id)) return false;
    const meta = assetMap.get(a.assetId);
    return meta?.interactionPoints.some((ip) => ip.action === action);
  });
}

function scoreSimilarity(a: string, b: string): number {
  const wa = new Set(norm(a).split(/\s+/).filter(Boolean));
  const wb = new Set(norm(b).split(/\s+/).filter(Boolean));
  let hits = 0;
  for (const w of wa) {
    if (wb.has(w)) hits += 2;
    else if (Array.from(wb).some((x) => x.startsWith(w.slice(0, 3)))) hits += 1;
  }
  return hits;
}

export function buildClosestSuggestions(input: string, scene: Scene, rules: RulesBundle): string[] {
  const chars = scene.actors.filter((a) => rules.characters.some((c) => c.id === a.assetId));
  const props = scene.actors.filter((a) => rules.props.some((p) => p.id === a.assetId));
  const firstChar = chars[0]?.name ?? scene.actors[0]?.name ?? 'Mia';
  const secondChar = chars[1]?.name;
  const firstProp = props[0]?.name;

  const candidates: string[] = [];
  if (firstProp) {
    candidates.push(`${firstChar} walks to the ${firstProp.toLowerCase()}`);
    const propMeta = rules.props.find((p) => p.id === props[0]?.assetId);
    const firstIp = propMeta?.interactionPoints[0];
    if (firstIp) {
      const act = rules.actions.find((a) => a.id === firstIp.action);
      if (act) {
        candidates.push(`${firstChar} ${act.thirdPerson} the ${firstProp.toLowerCase()}`);
      }
    }
  }
  candidates.push(`${firstChar} says "Hello!"`);
  candidates.push(`${firstChar} dances`);
  if (secondChar) {
    candidates.push(`${secondChar} walks to ${firstChar}`);
    candidates.push(`${firstChar} waves to ${secondChar}`);
    candidates.push(`${firstChar} and ${secondChar} leave`);
  }

  return candidates
    .sort((x, y) => scoreSimilarity(input, y) - scoreSimilarity(input, x))
    .slice(0, 3);
}

export function parseSentence(rawInput: string, scene: Scene, rules: RulesBundle): ParseResult {
  const input = rawInput.trim();
  if (!input) {
    return {
      ok: false,
      message: 'Type what should happen next.',
      suggestions: buildClosestSuggestions('', scene, rules),
    };
  }

  // Extract optional trailing "for N seconds"
  let seconds: number | undefined;
  let working = input;
  const durMatch = working.match(/\s+for\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)\s*[.!?]*$/i);
  if (durMatch) {
    seconds = Math.max(0.5, Math.min(30, Number(durMatch[1])));
    working = working.slice(0, durMatch.index).trim();
  }

  // Match leading actor(s): either "Mia and Sam ..." or "Mia ..."
  let subjectActors: Actor[] = [];
  let rest = '';

  const pairMatch = working.match(/^([A-Za-z0-9_'-]+)\s+and\s+([A-Za-z0-9_'-]+)\s+(.+)$/i);
  if (pairMatch) {
    const a1 = findActorByName(pairMatch[1], scene.actors);
    const a2 = findActorByName(pairMatch[2], scene.actors);
    if (a1 && a2) {
      subjectActors = [a1, a2];
      rest = pairMatch[3].trim();
    }
  }

  if (subjectActors.length === 0) {
    // Try longest matching actor name prefix
    const sortedActors = [...scene.actors].sort((a, b) => b.name.length - a.name.length);
    for (const actor of sortedActors) {
      const escaped = actor.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`^${escaped}\\b\\s*(.*)$`, 'i');
      const m = working.match(re);
      if (m && m[1].trim()) {
        subjectActors = [actor];
        rest = m[1].trim();
        break;
      }
    }
  }

  if (subjectActors.length === 0) {
    return {
      ok: false,
      message: "I couldn't tell who is acting in that line.",
      suggestions: buildClosestSuggestions(input, scene, rules),
    };
  }

  // Match verb
  let matchedAction: string | null = null;
  let remainder = '';
  for (const vp of VERB_PATTERNS) {
    const m = rest.match(vp.pattern);
    if (m) {
      matchedAction = vp.action;
      remainder = rest.slice(m[0].length).trim();
      break;
    }
  }

  if (!matchedAction) {
    return {
      ok: false,
      message: "I didn't recognize that action.",
      suggestions: buildClosestSuggestions(input, scene, rules),
    };
  }

  // Handle "say" with quoted or unquoted speech
  if (matchedAction === 'say') {
    const quoteMatch = remainder.match(/^["'“](.+)["'”]$/);
    const spoken = (quoteMatch ? quoteMatch[1] : remainder).trim();
    if (!spoken) {
      return {
        ok: false,
        message: 'Add the words they should say in quotes.',
        suggestions: buildClosestSuggestions(input, scene, rules),
      };
    }
    const beats: Beat[] = subjectActors.map((actor, idx) => ({
      id: makeBeatId(idx),
      actor: actor.id,
      do: 'say',
      text: spoken,
      audio: null,
      seconds,
      with: idx > 0 ? 'previous' : undefined,
    }));
    return { ok: true, beats, summary: input };
  }

  const subjectIds = new Set(subjectActors.map((a) => a.id));
  const targetActor = findTargetForAction(remainder, matchedAction, scene.actors, rules, subjectIds);

  if (matchedAction === 'walkTo' && !targetActor) {
    return {
      ok: false,
      message: `I couldn't find "${remainder || 'that place'}" on the stage.`,
      suggestions: buildClosestSuggestions(input, scene, rules),
    };
  }

  const beats: Beat[] = subjectActors.map((actor, idx) => ({
    id: makeBeatId(idx),
    actor: actor.id,
    do: matchedAction!,
    target: targetActor?.id,
    seconds,
    with: idx > 0 ? 'previous' : undefined,
  }));

  return { ok: true, beats, summary: input };
}

export function getAutocompleteOptions(partial: string, scene: Scene, rules: RulesBundle): string[] {
  const q = partial.trim().toLowerCase();
  const suggestions = buildClosestSuggestions(partial, scene, rules);
  const chars = scene.actors.filter((a) => rules.characters.some((c) => c.id === a.assetId));
  const props = scene.actors.filter((a) => rules.props.some((p) => p.id === a.assetId));

  const pool = new Set<string>(suggestions);
  for (const ch of chars) {
    pool.add(`${ch.name} says "Hello!"`);
    pool.add(`${ch.name} dances`);
    pool.add(`${ch.name} waves`);
    for (const pr of props) {
      pool.add(`${ch.name} walks to the ${pr.name.toLowerCase()}`);
    }
  }
  const list = Array.from(pool);
  if (!q) return list.slice(0, 5);
  return list.filter((item) => item.toLowerCase().includes(q)).slice(0, 5);
}
