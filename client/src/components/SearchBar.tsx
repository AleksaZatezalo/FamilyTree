import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { displayName, lifespanLabel } from '@familytree/shared';
import type { FamilyMember } from '@familytree/shared';
import { describeError } from '../api/client';
import { useMemberSearch } from '../api/members';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { Chip } from './ui/Feedback';
import { CloseIcon, SearchIcon } from './ui/icons';

const MAX_RESULTS = 8;
const DEBOUNCE_MS = 250;

interface SearchBarProps {
  familyId: string;
  onSelectMember: (member: FamilyMember) => void;
}

/** Search box with a result list (ARIA combobox). The server does the searching. */
export function SearchBar({ familyId, onSelectMember }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = useId();

  const trimmed = query.trim();
  const debounced = useDebouncedValue(trimmed, DEBOUNCE_MS);
  const search = useMemberSearch(familyId, { q: debounced }, true);

  const settled = debounced === trimmed;
  const results = settled ? (search.data?.slice(0, MAX_RESULTS) ?? []) : [];
  const hidden = settled && search.data ? Math.max(0, search.data.length - MAX_RESULTS) : 0;
  const searching = trimmed !== '' && (!settled || search.isFetching);
  const showPanel = open && trimmed !== '';
  const showOptions = showPanel && results.length > 0;

  const optionId = (index: number) => `${listId}-option-${index}`;

  const choose = (member: FamilyMember) => {
    onSelectMember(member);
    setQuery('');
    setOpen(false);
    setActiveIndex(-1);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (results.length === 0) return;
        event.preventDefault();
        setOpen(true);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActiveIndex((current) =>
          current === -1
            ? step === 1
              ? 0
              : results.length - 1
            : (current + step + results.length) % results.length,
        );
        break;
      }
      case 'Enter': {
        const member = results[activeIndex >= 0 ? activeIndex : 0];
        if (showOptions && member) {
          event.preventDefault();
          choose(member);
        }
        break;
      }
      case 'Escape':
        if (showPanel) {
          event.preventDefault();
          setOpen(false);
          setActiveIndex(-1);
        } else if (query !== '') {
          event.preventDefault();
          setQuery('');
        }
        break;
    }
  };

  return (
    <div className="relative w-full max-w-md">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        role="combobox"
        aria-label="Search members"
        aria-autocomplete="list"
        aria-expanded={showOptions}
        aria-controls={showOptions ? listId : undefined}
        aria-activedescendant={showOptions && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Search by name, place or year…"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="block w-full rounded-lg border border-slate-300 bg-white py-2 pr-9 pl-9 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none"
      />
      {query !== '' && (
        <button
          type="button"
          aria-label="Clear search"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setQuery('');
            setActiveIndex(-1);
          }}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <CloseIcon className="size-4" />
        </button>
      )}

      <div role="status" className="sr-only">
        {settled && search.data && trimmed !== ''
          ? `${search.data.length} ${search.data.length === 1 ? 'result' : 'results'}`
          : ''}
      </div>

      {showPanel && (
        <div className="absolute z-40 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          {showOptions && (
            <ul
              id={listId}
              role="listbox"
              aria-label="Search results"
              className="max-h-80 overflow-y-auto p-1"
            >
              {results.map((member, index) => {
                const details = [lifespanLabel(member), member.birthPlace]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <li
                    key={member.id}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(member)}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 ${
                      index === activeIndex ? 'bg-emerald-50' : ''
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">
                        {displayName(member)}
                        {member.maidenName ? ` (née ${member.maidenName})` : ''}
                      </span>
                      {details && (
                        <span className="block truncate text-xs text-slate-500">{details}</span>
                      )}
                    </span>
                    <Chip tone="emerald">Gen {member.generation}</Chip>
                  </li>
                );
              })}
            </ul>
          )}
          {searching && results.length === 0 && (
            <p className="px-4 py-3 text-sm text-slate-500">Searching…</p>
          )}
          {!searching && search.isError && (
            <p role="alert" className="px-4 py-3 text-sm text-red-700">
              {describeError(search.error).message}
            </p>
          )}
          {!searching && !search.isError && settled && search.data?.length === 0 && (
            <p className="px-4 py-3 text-sm text-slate-500">No members match “{trimmed}”.</p>
          )}
          {hidden > 0 && (
            <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
              {hidden} more. Keep typing to narrow it down.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
