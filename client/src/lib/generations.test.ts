import { bakerFamily } from '../test/builders';
import {
  clampGenerations,
  filterByGenerations,
  isGenerationShown,
  showGeneration,
  toggleGeneration,
} from './generations';

describe('generation filter', () => {
  const { members, relationships } = bakerFamily();

  it('shows everything without a filter', () => {
    const result = filterByGenerations(members, relationships, null);
    expect(result.members).toHaveLength(members.length);
    expect(result.relationships).toHaveLength(relationships.length);
  });

  it('keeps only members of the selected generations', () => {
    const result = filterByGenerations(members, relationships, new Set([2, 4]));
    expect(new Set(result.members.map((member) => member.generation))).toEqual(new Set([2, 4]));
    expect(result.members.map((member) => member.id)).toContain('arthur');
    expect(result.members.map((member) => member.id)).not.toContain('charles');
  });

  it('hides relationships that have a hidden end', () => {
    const result = filterByGenerations(members, relationships, new Set([3]));
    const shown = new Set(result.members.map((member) => member.id));
    expect(result.relationships.length).toBeGreaterThan(0);
    expect(result.relationships.every((rel) => rel.type === 'PARTNERSHIP')).toBe(true);
    expect(result.relationships.every((rel) => shown.has(rel.fromId) && shown.has(rel.toId))).toBe(
      true,
    );

    const adjacent = filterByGenerations(members, relationships, new Set([2, 3]));
    expect(adjacent.relationships.some((rel) => rel.type === 'PARENT_CHILD')).toBe(true);
  });

  it('selects a single generation when clicking a chip while all are shown', () => {
    expect(toggleGeneration(null, 2, 4)).toEqual(new Set([2]));
  });

  it('adds and removes generations and falls back to "all"', () => {
    const two = toggleGeneration(new Set([2]), 3, 4);
    expect(two).toEqual(new Set([2, 3]));
    expect(toggleGeneration(two, 2, 4)).toEqual(new Set([3]));
    expect(toggleGeneration(new Set([3]), 3, 4)).toBeNull();
    expect(toggleGeneration(new Set([1, 2, 3]), 4, 4)).toBeNull();
    expect(toggleGeneration(null, 1, 1)).toBeNull();
  });

  it('reveals the generation of a search result', () => {
    expect(showGeneration(null, 3, 4)).toBeNull();
    expect(showGeneration(new Set([1]), 1, 4)).toEqual(new Set([1]));
    expect(showGeneration(new Set([1]), 3, 4)).toEqual(new Set([1, 3]));
    expect(showGeneration(new Set([1, 2, 3]), 4, 4)).toBeNull();
  });

  it('forgets generations that do not exist any more', () => {
    expect(clampGenerations(new Set([1, 5]), 3)).toEqual(new Set([1]));
    expect(clampGenerations(new Set([5]), 3)).toBeNull();
    expect(clampGenerations(null, 3)).toBeNull();
  });

  it('tells whether a generation is shown', () => {
    expect(isGenerationShown(null, 9)).toBe(true);
    expect(isGenerationShown(new Set([2]), 2)).toBe(true);
    expect(isGenerationShown(new Set([2]), 3)).toBe(false);
  });
});
