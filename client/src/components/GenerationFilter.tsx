import { toggleGeneration } from '../lib/generations';
import type { GenerationFilter as GenerationFilterValue } from '../lib/generations';

interface GenerationFilterProps {
  generationCount: number;
  filter: GenerationFilterValue;
  onChange: (filter: GenerationFilterValue) => void;
}

const chip = (active: boolean) =>
  `rounded-full px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
    active
      ? 'bg-emerald-600 text-white shadow-sm'
      : 'bg-white text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50'
  }`;

/** Chips that limit the tree to some generations. Nothing selected means all of them. */
export function GenerationFilter({ generationCount, filter, onChange }: GenerationFilterProps) {
  if (generationCount < 2) return null;

  return (
    <div
      role="group"
      aria-label="Filter by generation"
      className="flex flex-wrap items-center gap-1.5"
    >
      <span
        aria-hidden="true"
        className="mr-1 text-xs font-medium tracking-wide text-slate-500 uppercase"
      >
        Generations
      </span>
      <button
        type="button"
        aria-pressed={filter === null}
        className={chip(filter === null)}
        onClick={() => onChange(null)}
      >
        All
      </button>
      {Array.from({ length: generationCount }, (_, index) => index + 1).map((generation) => {
        const active = filter !== null && filter.has(generation);
        return (
          <button
            key={generation}
            type="button"
            aria-pressed={active}
            className={chip(active)}
            onClick={() => onChange(toggleGeneration(filter, generation, generationCount))}
          >
            Gen {generation}
          </button>
        );
      })}
    </div>
  );
}
