import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { FamilySummary } from '@familytree/shared';
import { formatDate } from '../../lib/dates';
import { PencilIcon, TrashIcon } from '../ui/icons';

interface FamilyCardProps {
  family: FamilySummary;
  onRename: (family: FamilySummary) => void;
  onDelete: (family: FamilySummary) => void;
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
    >
      {children}
    </button>
  );
}

export function FamilyCard({ family, onRename, onDelete }: FamilyCardProps) {
  const members = `${family.memberCount} ${family.memberCount === 1 ? 'member' : 'members'}`;

  return (
    <li className="relative">
      <Link
        to={`/families/${family.id}`}
        className="block h-full rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        <span className="flex items-center gap-3 pr-16">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-xl"
          >
            🌳
          </span>
          <span className="min-w-0 truncate text-base font-semibold text-slate-900">
            {family.name}
          </span>
        </span>
        <span className="mt-3 block text-sm text-slate-500">
          {members} · Created {formatDate(family.createdAt.slice(0, 10))}
        </span>
        {family.description && (
          <span className="mt-2 block line-clamp-2 text-sm text-slate-600">
            {family.description}
          </span>
        )}
      </Link>
      <div className="absolute top-4 right-3 flex gap-0.5">
        <IconButton label={`Rename ${family.name}`} onClick={() => onRename(family)}>
          <PencilIcon className="size-4" />
        </IconButton>
        <IconButton label={`Delete ${family.name}`} onClick={() => onDelete(family)}>
          <TrashIcon className="size-4" />
        </IconButton>
      </div>
    </li>
  );
}
