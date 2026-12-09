import type { Relationship } from '@familytree/shared';

/** The generations that are shown; `null` means all of them. */
export type GenerationFilter = ReadonlySet<number> | null;

function normalise(selected: Set<number>, count: number): GenerationFilter {
  for (const generation of selected) {
    if (generation < 1 || generation > count) selected.delete(generation);
  }
  const everything = Array.from({ length: count }, (_, index) => index + 1).every((generation) =>
    selected.has(generation),
  );
  return selected.size === 0 || everything ? null : selected;
}

export function isGenerationShown(filter: GenerationFilter, generation: number): boolean {
  return filter === null || filter.has(generation);
}

/** Clicking a chip: from "all" it selects just that generation, otherwise it adds or removes it. */
export function toggleGeneration(
  filter: GenerationFilter,
  generation: number,
  count: number,
): GenerationFilter {
  if (filter === null) return normalise(new Set([generation]), count);
  const next = new Set(filter);
  if (next.has(generation)) next.delete(generation);
  else next.add(generation);
  return normalise(next, count);
}

/** Makes sure a generation is shown, e.g. when a search result lives in a hidden one. */
export function showGeneration(
  filter: GenerationFilter,
  generation: number,
  count: number,
): GenerationFilter {
  if (filter === null || filter.has(generation)) return filter;
  return normalise(new Set([...filter, generation]), count);
}

/** Drops generations that no longer exist, e.g. after members were deleted. */
export function clampGenerations(filter: GenerationFilter, count: number): GenerationFilter {
  return filter === null ? null : normalise(new Set(filter), count);
}

/** Only members of the selected generations; relationships need both ends to stay. */
export function filterByGenerations<Member extends { id: string; generation: number }>(
  members: readonly Member[],
  relationships: readonly Relationship[],
  filter: GenerationFilter,
): { members: Member[]; relationships: Relationship[] } {
  if (filter === null) return { members: [...members], relationships: [...relationships] };
  const visible = members.filter((member) => filter.has(member.generation));
  const ids = new Set(visible.map((member) => member.id));
  return {
    members: visible,
    relationships: relationships.filter((rel) => ids.has(rel.fromId) && ids.has(rel.toId)),
  };
}
