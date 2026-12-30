import { describe, expect, it } from 'vitest';
import { STRINGS } from '../strings';

/**
 * Exact forbidden UI words from docs/BRIEF.md Section 5.
 * Users must NEVER see any of these in the interface.
 */
export const FORBIDDEN_UI_WORDS = [
  'knowledge graph',
  'KG',
  'RDF',
  'SHACL',
  'SPARQL',
  'ontology',
  'affordance',
  'entity',
  'asset',
  'sprite',
  'instance',
  'zone',
  'behavior',
  'z-index',
  'state',
  'keyframe',
  'FFmpeg',
  'render',
  'validate',
  'codec',
  'FPS',
  'backend',
  'coordinates',
];

export function findForbiddenWords(text: string): string[] {
  const hits: string[] = [];
  for (const word of FORBIDDEN_UI_WORDS) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(text)) {
      hits.push(word);
    }
  }
  return hits;
}

describe('Forbidden UI words scan', () => {
  it('contains zero forbidden technical words anywhere in STRINGS', () => {
    const allText = Object.values(STRINGS).join(' | ');
    const found = findForbiddenWords(allText);
    expect(found).toEqual([]);
  });
});
